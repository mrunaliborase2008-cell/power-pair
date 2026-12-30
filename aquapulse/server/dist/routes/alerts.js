import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit } from '../db.js';
import { broadcastEvent } from '../realtime.js';
import { optionalAuth, requireAdmin } from '../security.js';
import { generateAlertRecommendations } from '../ai.js';
import { generateShortId, sanitizeText } from '../utils.js';
export const alertsRouter = Router();
const createAlertSchema = z.object({
    title: z.string().trim().min(5).max(160),
    message: z.string().trim().min(10).max(1200),
    alertType: z.enum([
        'supply_interruption',
        'scheduled_maintenance',
        'shortage_alert',
        'pipeline_repair',
        'quality_advisory',
    ]),
    severity: z.enum(['info', 'warning', 'critical']).default('warning'),
    locality: z.string().trim().min(2).max(100),
    startsAt: z.string().optional(),
    endsAt: z.string().optional(),
    isVerified: z.boolean().optional(),
    verificationSource: z.string().trim().max(160).optional(),
});
function formatAlert(row) {
    return {
        id: row.id,
        title: row.title,
        message: row.message,
        alertType: row.alert_type,
        severity: row.severity,
        locality: row.locality,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        isVerified: Boolean(row.is_verified),
        verificationSource: row.verification_source || '',
        isActive: Boolean(row.is_active),
        publishedByName: row.published_by_name,
        isDemo: Boolean(row.is_demo),
        createdAt: row.created_at,
    };
}
alertsRouter.get('/', optionalAuth, (req, res) => {
    const { locality, alertType, severity, includeInactive } = req.query;
    const where = [];
    const params = [];
    if (includeInactive !== 'true' || req.user?.role !== 'admin') {
        where.push('is_active = 1');
    }
    if (typeof locality === 'string' && locality && locality !== 'all' && locality !== 'All Wards') {
        where.push('(locality = ? OR locality = "All Wards")');
        params.push(locality);
    }
    if (typeof alertType === 'string' && alertType && alertType !== 'all') {
        where.push('alert_type = ?');
        params.push(alertType);
    }
    if (typeof severity === 'string' && severity && severity !== 'all') {
        where.push('severity = ?');
        params.push(severity);
    }
    const rows = db
        .prepare(`SELECT * FROM alerts ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 100`)
        .all(...params);
    res.json({ alerts: rows.map(formatAlert) });
});
alertsRouter.get('/recommendations', requireAdmin, (_req, res) => {
    res.json({ recommendations: generateAlertRecommendations() });
});
alertsRouter.post('/', requireAdmin, (req, res) => {
    const parsed = createAlertSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid alert payload.' });
        return;
    }
    const id = generateShortId('ALT');
    const now = new Date().toISOString();
    const title = sanitizeText(parsed.data.title);
    const message = sanitizeText(parsed.data.message);
    const locality = sanitizeText(parsed.data.locality);
    const isVerified = parsed.data.isVerified ? 1 : 0;
    const source = parsed.data.verificationSource ? sanitizeText(parsed.data.verificationSource) : null;
    db.prepare(`INSERT INTO alerts (
      id, title, message, alert_type, severity, locality, starts_at, ends_at,
      is_verified, verification_source, is_active, published_by_id, published_by_name, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?)`).run(id, title, message, parsed.data.alertType, parsed.data.severity, locality, parsed.data.startsAt || now, parsed.data.endsAt || null, isVerified, source, req.user.id, req.user.name, now);
    // Fan out locality-based in-app notifications to subscribed users
    const targets = locality === 'All Wards'
        ? db.prepare(`SELECT id FROM users WHERE notify_locality_alerts = 1 AND is_active = 1`).all()
        : db
            .prepare(`SELECT id FROM users WHERE locality = ? AND notify_locality_alerts = 1 AND is_active = 1`)
            .all(locality);
    const insertNotif = db.prepare(`INSERT INTO notifications
     (id, user_id, title, message, type, locality, related_alert_id, is_read, is_demo, created_at)
     VALUES (?, ?, ?, ?, 'locality_alert', ?, ?, 0, 0, ?)`);
    for (const t of targets) {
        insertNotif.run(generateShortId('NOT'), t.id, `${parsed.data.severity.toUpperCase()} Alert: ${title}`, message, locality, id, now);
    }
    logAudit({
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: 'admin',
        action: 'alert_published',
        targetType: 'alert',
        targetId: id,
        details: `${parsed.data.alertType} (${parsed.data.severity}) for ${locality}`,
    });
    const saved = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
    const formatted = formatAlert(saved);
    broadcastEvent('alert:created', { alert: formatted }, { locality });
    broadcastEvent('notification:new', { alertId: id, locality }, { locality });
    res.status(201).json({ alert: formatted, notifiedUsers: targets.length });
});
alertsRouter.patch('/:id/toggle', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const existing = db.prepare('SELECT id, is_active FROM alerts WHERE id = ?').get(id);
    if (!existing) {
        res.status(404).json({ error: 'Alert not found.' });
        return;
    }
    const next = existing.is_active ? 0 : 1;
    db.prepare('UPDATE alerts SET is_active = ? WHERE id = ?').run(next, id);
    const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
    broadcastEvent('alert:updated', { alert: formatAlert(updated) });
    res.json({ alert: formatAlert(updated) });
});
alertsRouter.delete('/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    db.prepare('DELETE FROM alerts WHERE id = ?').run(id);
    broadcastEvent('alert:deleted', { id });
    res.json({ success: true, id });
});
