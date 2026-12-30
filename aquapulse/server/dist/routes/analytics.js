import { Router } from 'express';
import { db, logAudit } from '../db.js';
import { optionalAuth, requireAdmin } from '../security.js';
import { escapeCsvCell } from '../utils.js';
export const analyticsRouter = Router();
analyticsRouter.get('/summary', optionalAuth, (_req, res) => {
    const totals = db
        .prepare(`SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
         SUM(CASE WHEN status IN ('submitted', 'under_review', 'assigned', 'in_progress') THEN 1 ELSE 0 END) as pending,
         SUM(CASE WHEN priority = 'critical' AND status != 'resolved' THEN 1 ELSE 0 END) as critical_open,
         SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END) as demo_count,
         SUM(CASE WHEN is_demo = 0 THEN 1 ELSE 0 END) as real_count
       FROM complaints`)
        .get();
    const activeAlerts = db.prepare('SELECT COUNT(*) as cnt FROM alerts WHERE is_active = 1').get();
    const totalUsers = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
    const totalSupports = db.prepare('SELECT COALESCE(SUM(supports_count), 0) as cnt FROM complaints').get();
    const avgRes = db
        .prepare(`SELECT AVG((julianday(resolved_at) - julianday(created_at)) * 24) as avg_hours
       FROM complaints WHERE resolved_at IS NOT NULL`)
        .get();
    const byCategory = db
        .prepare(`SELECT category,
              COUNT(*) as count,
              SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved
       FROM complaints
       GROUP BY category
       ORDER BY count DESC`)
        .all();
    const byLocality = db
        .prepare(`SELECT locality,
              COUNT(*) as total,
              SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
              SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) as pending,
              AVG(latitude) as lat,
              AVG(longitude) as lng
       FROM complaints
       GROUP BY locality
       ORDER BY total DESC`)
        .all();
    const byStatus = db
        .prepare(`SELECT status, COUNT(*) as count FROM complaints GROUP BY status`)
        .all();
    const byPriority = db
        .prepare(`SELECT priority, COUNT(*) as count FROM complaints GROUP BY priority`)
        .all();
    const monthlyTrends = db
        .prepare(`SELECT strftime('%Y-%m', created_at) as month,
              COUNT(*) as total,
              SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
              SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) as pending
       FROM complaints
       GROUP BY month
       ORDER BY month ASC`)
        .all();
    const hotspots = db
        .prepare(`SELECT locality,
              category,
              COUNT(*) as open_count,
              AVG(latitude) as lat,
              AVG(longitude) as lng
       FROM complaints
       WHERE status != 'resolved'
       GROUP BY locality, category
       ORDER BY open_count DESC
       LIMIT 6`)
        .all();
    const total = totals.total || 0;
    const resolved = totals.resolved || 0;
    res.json({
        overview: {
            totalComplaints: total,
            resolvedComplaints: resolved,
            pendingComplaints: totals.pending || 0,
            criticalOpen: totals.critical_open || 0,
            activeAlerts: activeAlerts.cnt || 0,
            registeredCitizens: totalUsers.cnt || 0,
            communityConfirmations: totalSupports.cnt || 0,
            resolutionRate: total > 0 ? Math.round((resolved / total) * 100) : 0,
            avgResolutionHours: avgRes.avg_hours ? Number(avgRes.avg_hours.toFixed(1)) : 0,
            demoRecordsCount: totals.demo_count || 0,
            realRecordsCount: totals.real_count || 0,
        },
        byCategory,
        byLocality,
        byStatus,
        byPriority,
        monthlyTrends,
        hotspots,
    });
});
// Admin-only CSV report exports
analyticsRouter.get('/export/csv', requireAdmin, (req, res) => {
    const reportType = String(req.query.type || 'complaints');
    let headers = [];
    let rows = [];
    let filename = `aquapulse-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
    if (reportType === 'locality') {
        headers = ['Locality / Ward', 'Total Complaints', 'Resolved', 'Pending', 'Resolution Rate (%)'];
        const data = db
            .prepare(`SELECT locality,
                COUNT(*) as total,
                SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
                SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) as pending
         FROM complaints GROUP BY locality ORDER BY total DESC`)
            .all();
        rows = data.map((d) => [
            d.locality,
            d.total,
            d.resolved,
            d.pending,
            d.total > 0 ? Math.round((d.resolved / d.total) * 100) : 0,
        ]);
    }
    else if (reportType === 'monthly') {
        headers = ['Month', 'Total Complaints', 'Resolved', 'Pending', 'Resolution Rate (%)'];
        const data = db
            .prepare(`SELECT strftime('%Y-%m', created_at) as month,
                COUNT(*) as total,
                SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
                SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) as pending
         FROM complaints GROUP BY month ORDER BY month ASC`)
            .all();
        rows = data.map((d) => [
            d.month,
            d.total,
            d.resolved,
            d.pending,
            d.total > 0 ? Math.round((d.resolved / d.total) * 100) : 0,
        ]);
    }
    else if (reportType === 'performance') {
        headers = ['Category', 'Total', 'Resolved', 'Avg Resolution Hours'];
        const data = db
            .prepare(`SELECT category,
                COUNT(*) as total,
                SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
                AVG(CASE WHEN resolved_at IS NOT NULL THEN (julianday(resolved_at) - julianday(created_at)) * 24 END) as avg_h
         FROM complaints GROUP BY category ORDER BY total DESC`)
            .all();
        rows = data.map((d) => [d.category, d.total, d.resolved, d.avg_h ? Number(d.avg_h).toFixed(1) : 'N/A']);
    }
    else {
        headers = [
            'Complaint ID',
            'Title',
            'Category',
            'Priority',
            'Status',
            'Locality',
            'Assigned Department',
            'Supports',
            'Record Type',
            'Created At',
            'Resolved At',
        ];
        const data = db.prepare('SELECT * FROM complaints ORDER BY created_at DESC').all();
        rows = data.map((d) => [
            d.id,
            d.title,
            d.category,
            d.priority,
            d.status,
            d.locality,
            d.assigned_department || 'Unassigned',
            d.supports_count,
            d.is_demo ? 'SAMPLE DEMO DATA' : 'LIVE',
            d.created_at,
            d.resolved_at || '',
        ]);
    }
    const csvLines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
    const csv = csvLines.join('\r\n');
    logAudit({
        actorId: req.user.id,
        actorName: req.user.name,
        actorRole: 'admin',
        action: 'report_exported_csv',
        targetType: 'report',
        targetId: reportType,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(csv);
});
