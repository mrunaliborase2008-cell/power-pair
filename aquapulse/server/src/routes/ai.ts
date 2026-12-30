import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { db } from '../db.js';
import { analyzeComplaint, chatWithAquaBot, generateAlertRecommendations, generateMonthlySummary } from '../ai.js';
import { optionalAuth, requireAdmin } from '../security.js';

export const aiRouter = Router();

aiRouter.get('/status', (_req, res) => {
  res.json({
    geminiConfigured: Boolean(config.geminiApiKey),
    model: config.geminiApiKey ? config.geminiModel : 'rule_based_fallback',
    notice: config.geminiApiKey
      ? 'Live Google Gemini AI is connected.'
      : 'Running in transparent local fallback mode (set GEMINI_API_KEY in server/.env for live Gemini responses).',
  });
});

aiRouter.post('/analyze', optionalAuth, async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(8).max(2000),
    locality: z.string().trim().min(2).max(100),
    latitude: z.coerce.number().optional(),
    longitude: z.coerce.number().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Provide complaint title, description, and locality.' });
    return;
  }

  const analysis = await analyzeComplaint(parsed.data);
  res.json({ analysis });
});

aiRouter.post('/chat', optionalAuth, async (req, res) => {
  const schema = z.object({
    message: z.string().trim().min(1).max(1000),
    language: z.enum(['en', 'hi', 'mr']).optional(),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(1500),
        })
      )
      .max(12)
      .optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid message for AquaBot.' });
    return;
  }

  const result = await chatWithAquaBot({
    message: parsed.data.message,
    history: parsed.data.history,
    language: parsed.data.language || req.user?.language || 'en',
  });
  res.json(result);
});

aiRouter.get('/monthly-summary', optionalAuth, async (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
         SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) as pending
       FROM complaints`
    )
    .get() as { total: number; resolved: number; pending: number };

  const avgRes = db
    .prepare(
      `SELECT AVG((julianday(resolved_at) - julianday(created_at)) * 24) as avg_hours
       FROM complaints WHERE resolved_at IS NOT NULL`
    )
    .get() as { avg_hours: number | null };

  const topCat = db
    .prepare(`SELECT category, COUNT(*) as cnt FROM complaints GROUP BY category ORDER BY cnt DESC LIMIT 1`)
    .get() as { category: string; cnt: number } | undefined;

  const topLoc = db
    .prepare(`SELECT locality, COUNT(*) as cnt FROM complaints GROUP BY locality ORDER BY cnt DESC LIMIT 1`)
    .get() as { locality: string; cnt: number } | undefined;

  const hotspots = db
    .prepare(
      `SELECT locality, COUNT(*) as count FROM complaints
       WHERE status != 'resolved'
       GROUP BY locality ORDER BY count DESC LIMIT 3`
    )
    .all() as Array<{ locality: string; count: number }>;

  const total = totals.total || 0;
  const resolved = totals.resolved || 0;
  const pending = totals.pending || 0;
  const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;
  const avgResolutionHours = avgRes.avg_hours ? Number(avgRes.avg_hours.toFixed(1)) : 0;

  const result = await generateMonthlySummary({
    total,
    resolved,
    pending,
    resolutionRate,
    avgResolutionHours,
    topCategory: topCat?.category || 'water_leakage',
    topLocality: topLoc?.locality || 'Ward 1 - Shivajinagar',
    hotspots,
  });

  res.json({
    ...result,
    statsSnapshot: { total, resolved, pending, resolutionRate, avgResolutionHours },
  });
});

aiRouter.get('/alert-recommendations', requireAdmin, (_req, res) => {
  res.json({ recommendations: generateAlertRecommendations() });
});
