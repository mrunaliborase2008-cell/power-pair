import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../security.js';
export const notificationsRouter = Router();
notificationsRouter.get('/', requireAuth, (req, res) => {
    const rows = db
        .prepare(`SELECT * FROM notifications
       WHERE user_id = ? OR user_id IS NULL
       ORDER BY created_at DESC
       LIMIT 50`)
        .all(req.user.id);
    const unreadCount = rows.filter((r) => !r.is_read).length;
    res.json({
        unreadCount,
        notifications: rows.map((r) => ({
            id: r.id,
            title: r.title,
            message: r.message,
            type: r.type,
            locality: r.locality || '',
            relatedComplaintId: r.related_complaint_id || null,
            relatedAlertId: r.related_alert_id || null,
            isRead: Boolean(r.is_read),
            isBroadcast: r.user_id === null,
            isDemo: Boolean(r.is_demo),
            createdAt: r.created_at,
        })),
    });
});
notificationsRouter.patch('/:id/read', requireAuth, (req, res) => {
    const id = String(req.params.id);
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND (user_id = ? OR user_id IS NULL)`).run(id, req.user.id);
    res.json({ success: true });
});
notificationsRouter.patch('/read-all', requireAuth, (req, res) => {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id IS NULL`).run(req.user.id);
    res.json({ success: true });
});
