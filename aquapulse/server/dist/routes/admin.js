import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit } from '../db.js';
import { getConnectedClientsCount } from '../realtime.js';
import { requireAdmin } from '../security.js';
import { seedDatabase } from '../seed.js';
export const adminRouter = Router();
// All routes require administrator privileges
adminRouter.use(requireAdmin);
adminRouter.get('/users', (_req, res) => {
    const users = db
        .prepare(`SELECT u.id, u.name, u.email, u.role, u.locality, u.language, u.is_demo, u.is_active, u.created_at,
              (SELECT COUNT(*) FROM complaints c WHERE c.user_id = u.id) as complaints_count
       FROM users u
       ORDER BY u.created_at DESC`)
        .all();
    res.json({
        users: users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            locality: u.locality,
            language: u.language,
            isDemo: Boolean(u.is_demo),
            isActive: Boolean(u.is_active),
            complaintsCount: u.complaints_count,
            createdAt: u.created_at,
        })),
    });
});
adminRouter.patch('/users/:id', (req, res) => {
    const targetId = String(req.params.id);
    const schema = z.object({
        role: z.enum(['citizen', 'admin']).optional(),
        isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid user update payload.' });
        return;
    }
    if (targetId === req.user.id && parsed.data.isActive === false) {
        res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
        return;
    }
    const row = db.prepare('SELECT id, role, is_active, name FROM users WHERE id = ?').get(targetId);
    if (!row) {
        res.status(404).json({ error: 'User not found.' });
        return;
    }
    const role = parsed.data.role || row.role;
    const isActive = parsed.data.isActive !== undefined ? (parsed.data.isActive ? 1 : 0) : row.is_active;
    db.prepare('UPDATE users SET role = ?, is_active = ? WHERE id = ?').run(role, isActive, targetId);
    logAudit({
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: 'admin',
        action: 'user_updated',
        targetType: 'user',
        targetId,
        details: `role=${role}, isActive=${isActive}`,
    });
    res.json({ success: true, id: targetId, role, isActive: Boolean(isActive) });
});
adminRouter.get('/repeated-issues', (_req, res) => {
    const clusters = db
        .prepare(`SELECT locality, category,
              COUNT(*) as total_count,
              SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) as open_count,
              MAX(created_at) as latest_at
       FROM complaints
       GROUP BY locality, category
       HAVING total_count >= 2
       ORDER BY open_count DESC, total_count DESC`)
        .all();
    const linkedDuplicates = db
        .prepare(`SELECT id, title, locality, category, status, duplicate_of_id, created_at
       FROM complaints
       WHERE duplicate_of_id IS NOT NULL
       ORDER BY created_at DESC`)
        .all();
    res.json({ clusters, linkedDuplicates });
});
adminRouter.get('/audit-logs', (_req, res) => {
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 80').all();
    res.json({ logs });
});
adminRouter.get('/system-health', (_req, res) => {
    res.json({
        uptimeSeconds: Math.round(process.uptime()),
        realtimeClients: getConnectedClientsCount(),
        nodeVersion: process.version,
        timestamp: new Date().toISOString(),
    });
});
adminRouter.post('/reset-demo', (req, res) => {
    seedDatabase(true);
    logAudit({
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: 'admin',
        action: 'demo_data_reset',
        targetType: 'system',
        details: 'Sample demonstration dataset restored to initial state',
    });
    res.json({ success: true, message: 'Sample demonstration data has been reset.' });
});
