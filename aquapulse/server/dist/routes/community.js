import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { broadcastEvent } from '../realtime.js';
import { optionalAuth, requireAdmin, requireAuth } from '../security.js';
import { generateShortId, maskDisplayName, sanitizeText } from '../utils.js';
export const communityRouter = Router();
const tipSchema = z.object({
    title: z.string().trim().min(5).max(120),
    content: z.string().trim().min(15).max(1000),
    category: z.enum(['household', 'rainwater', 'garden', 'leak_prevention', 'awareness']),
    estimatedSavings: z.string().trim().max(60).optional(),
});
communityRouter.get('/tips', optionalAuth, (req, res) => {
    const { category } = req.query;
    const rows = typeof category === 'string' && category && category !== 'all'
        ? db.prepare('SELECT * FROM community_tips WHERE category = ? ORDER BY likes_count DESC, created_at DESC').all(category)
        : db.prepare('SELECT * FROM community_tips ORDER BY likes_count DESC, created_at DESC').all();
    const likedSet = new Set();
    if (req.user) {
        const likes = db
            .prepare('SELECT tip_id FROM tip_likes WHERE user_id = ?')
            .all(req.user.id);
        for (const l of likes)
            likedSet.add(l.tip_id);
    }
    res.json({
        tips: rows.map((r) => ({
            id: r.id,
            authorName: r.author_name,
            title: r.title,
            content: r.content,
            category: r.category,
            estimatedSavings: r.estimated_savings || '',
            isVerified: Boolean(r.is_verified),
            likesCount: r.likes_count,
            hasLiked: likedSet.has(r.id),
            isDemo: Boolean(r.is_demo),
            createdAt: r.created_at,
        })),
    });
});
communityRouter.post('/tips', requireAuth, (req, res) => {
    const parsed = tipSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid tip data.' });
        return;
    }
    const dup = db
        .prepare(`SELECT id FROM community_tips WHERE user_id = ? AND LOWER(title) = LOWER(?) AND created_at >= datetime('now', '-1 day')`)
        .get(req.user.id, parsed.data.title);
    if (dup) {
        res.status(429).json({ error: 'You have already posted a tip with this title recently.' });
        return;
    }
    const id = generateShortId('TIP');
    const now = new Date().toISOString();
    const authorName = maskDisplayName(req.user.name, Boolean(req.user.privacy_anonymous_public));
    db.prepare(`INSERT INTO community_tips
     (id, user_id, author_name, title, content, category, estimated_savings, is_verified, likes_count, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`).run(id, req.user.id, authorName, sanitizeText(parsed.data.title), sanitizeText(parsed.data.content), parsed.data.category, parsed.data.estimatedSavings ? sanitizeText(parsed.data.estimatedSavings) : null, req.user.role === 'admin' ? 1 : 0, now);
    const tip = {
        id,
        authorName,
        title: sanitizeText(parsed.data.title),
        content: sanitizeText(parsed.data.content),
        category: parsed.data.category,
        estimatedSavings: parsed.data.estimatedSavings ? sanitizeText(parsed.data.estimatedSavings) : '',
        isVerified: req.user.role === 'admin',
        likesCount: 0,
        hasLiked: false,
        isDemo: false,
        createdAt: now,
    };
    broadcastEvent('tip:created', { tip });
    res.status(201).json({ tip });
});
communityRouter.post('/tips/:id/like', requireAuth, (req, res) => {
    const id = String(req.params.id);
    const exists = db.prepare('SELECT id FROM community_tips WHERE id = ?').get(id);
    if (!exists) {
        res.status(404).json({ error: 'Tip not found.' });
        return;
    }
    const liked = db.prepare('SELECT 1 FROM tip_likes WHERE tip_id = ? AND user_id = ?').get(id, req.user.id);
    let hasLiked = false;
    if (liked) {
        db.prepare('DELETE FROM tip_likes WHERE tip_id = ? AND user_id = ?').run(id, req.user.id);
        db.prepare('UPDATE community_tips SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(id);
    }
    else {
        db.prepare('INSERT INTO tip_likes (tip_id, user_id, created_at) VALUES (?, ?, ?)').run(id, req.user.id, new Date().toISOString());
        db.prepare('UPDATE community_tips SET likes_count = likes_count + 1 WHERE id = ?').run(id);
        hasLiked = true;
    }
    const row = db.prepare('SELECT likes_count FROM community_tips WHERE id = ?').get(id);
    res.json({ id, hasLiked, likesCount: row.likes_count });
});
communityRouter.patch('/tips/:id/verify', requireAdmin, (req, res) => {
    const id = String(req.params.id);
    const row = db.prepare('SELECT id, is_verified FROM community_tips WHERE id = ?').get(id);
    if (!row) {
        res.status(404).json({ error: 'Tip not found.' });
        return;
    }
    const next = row.is_verified ? 0 : 1;
    db.prepare('UPDATE community_tips SET is_verified = ? WHERE id = ?').run(next, id);
    res.json({ id, isVerified: Boolean(next) });
});
communityRouter.get('/campaigns', optionalAuth, (req, res) => {
    const rows = db.prepare('SELECT * FROM campaigns ORDER BY status ASC, start_date DESC').all();
    const joinedSet = new Set();
    if (req.user) {
        const joined = db
            .prepare('SELECT campaign_id FROM campaign_participants WHERE user_id = ?')
            .all(req.user.id);
        for (const j of joined)
            joinedSet.add(j.campaign_id);
    }
    res.json({
        campaigns: rows.map((r) => ({
            id: r.id,
            title: r.title,
            description: r.description,
            locality: r.locality,
            targetParticipants: r.target_participants,
            participantsCount: r.participants_count,
            startDate: r.start_date,
            endDate: r.end_date,
            status: r.status,
            impactGoal: r.impact_goal,
            hasJoined: joinedSet.has(r.id),
            isDemo: Boolean(r.is_demo),
        })),
    });
});
communityRouter.post('/campaigns/:id/join', requireAuth, (req, res) => {
    const id = String(req.params.id);
    const exists = db.prepare('SELECT id FROM campaigns WHERE id = ?').get(id);
    if (!exists) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
    }
    const joined = db
        .prepare('SELECT 1 FROM campaign_participants WHERE campaign_id = ? AND user_id = ?')
        .get(id, req.user.id);
    let hasJoined = false;
    if (joined) {
        db.prepare('DELETE FROM campaign_participants WHERE campaign_id = ? AND user_id = ?').run(id, req.user.id);
        db.prepare('UPDATE campaigns SET participants_count = MAX(0, participants_count - 1) WHERE id = ?').run(id);
    }
    else {
        db.prepare('INSERT INTO campaign_participants (campaign_id, user_id, joined_at) VALUES (?, ?, ?)').run(id, req.user.id, new Date().toISOString());
        db.prepare('UPDATE campaigns SET participants_count = participants_count + 1 WHERE id = ?').run(id);
        hasJoined = true;
    }
    const updated = db.prepare('SELECT participants_count FROM campaigns WHERE id = ?').get(id);
    res.json({ id, hasJoined, participantsCount: updated.participants_count });
});
