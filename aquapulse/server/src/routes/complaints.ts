import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { db, logAudit } from '../db.js';
import { broadcastEvent } from '../realtime.js';
import { detectImageMime, optionalAuth, requireAdmin, requireAuth } from '../security.js';
import { analyzeComplaint, findSimilarComplaints } from '../ai.js';
import {
  approximateCoord,
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  DEPARTMENTS,
  generateId,
  generateShortId,
  maskDisplayName,
  sanitizeText,
  type ComplaintCategory,
} from '../utils.js';

export const complaintsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
});

const createComplaintSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(140),
  description: z.string().trim().min(15, 'Description must be at least 15 characters').max(2000),
  category: z.enum(COMPLAINT_CATEGORIES),
  priority: z.enum(COMPLAINT_PRIORITIES).default('medium'),
  locality: z.string().trim().min(2).max(100),
  addressNote: z.string().trim().max(240).optional(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  duplicateOfId: z.string().trim().max(40).optional(),
  anonymous: z.union([z.boolean(), z.string()]).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(COMPLAINT_STATUSES),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
  assignedDepartment: z.string().trim().max(120).optional(),
  adminNotes: z.string().trim().max(1000).optional(),
  historyNote: z.string().trim().min(3).max(400).optional(),
});

interface RawComplaint {
  id: string;
  user_id: string;
  reporter_display_name: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: string;
  status: string;
  locality: string;
  address_note: string | null;
  latitude: number;
  longitude: number;
  assigned_department: string | null;
  image_filename: string | null;
  image_original_name: string | null;
  image_mime: string | null;
  ai_summary: string | null;
  ai_suggested_category: string | null;
  ai_suggested_priority: string | null;
  ai_recommended_department: string | null;
  ai_mode: string | null;
  duplicate_of_id: string | null;
  supports_count: number;
  admin_notes: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

// Safe privacy-preserving projection: never exposes email, phone, user_id (to public), or exact private residence
function formatComplaint(row: RawComplaint, viewer?: { id: string; role: 'citizen' | 'admin' }, supportedSet?: Set<string>) {
  const isOwner = viewer?.id === row.user_id;
  const isAdmin = viewer?.role === 'admin';
  const showExact = isOwner || isAdmin;

  return {
    id: row.id,
    reporterDisplayName: row.reporter_display_name,
    isOwner,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    locality: row.locality,
    addressNote: showExact ? row.address_note || '' : '',
    latitude: showExact ? row.latitude : approximateCoord(row.latitude, row.id + 'lat'),
    longitude: showExact ? row.longitude : approximateCoord(row.longitude, row.id + 'lng'),
    coordinatesApproximate: !showExact,
    assignedDepartment: row.assigned_department || null,
    imageUrl: row.image_filename ? `/api/complaints/evidence/${encodeURIComponent(row.image_filename)}` : null,
    aiSummary: row.ai_summary || null,
    aiSuggestedCategory: row.ai_suggested_category || null,
    aiSuggestedPriority: row.ai_suggested_priority || null,
    aiRecommendedDepartment: row.ai_recommended_department || null,
    aiMode: row.ai_mode || 'none',
    duplicateOfId: row.duplicate_of_id || null,
    supportsCount: row.supports_count,
    hasSupported: supportedSet ? supportedSet.has(row.id) : false,
    adminNotes: row.admin_notes || '',
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at || null,
  };
}

// List complaints with search & multi-filter
complaintsRouter.get('/', optionalAuth, (req, res) => {
  const { category, status, locality, priority, search, dateFrom, dateTo, mine, demoOnly, limit = '100' } = req.query;

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (typeof category === 'string' && category && category !== 'all') {
    where.push('category = ?');
    params.push(category);
  }
  if (typeof status === 'string' && status && status !== 'all') {
    where.push('status = ?');
    params.push(status);
  }
  if (typeof locality === 'string' && locality && locality !== 'all' && locality !== 'All Wards') {
    where.push('locality = ?');
    params.push(locality);
  }
  if (typeof priority === 'string' && priority && priority !== 'all') {
    where.push('priority = ?');
    params.push(priority);
  }
  if (typeof dateFrom === 'string' && dateFrom) {
    where.push('date(created_at) >= date(?)');
    params.push(dateFrom);
  }
  if (typeof dateTo === 'string' && dateTo) {
    where.push('date(created_at) <= date(?)');
    params.push(dateTo);
  }
  if (mine === 'true' && req.user) {
    where.push('user_id = ?');
    params.push(req.user.id);
  }
  if (demoOnly === 'true') {
    where.push('is_demo = 1');
  } else if (demoOnly === 'false') {
    where.push('is_demo = 0');
  }
  if (typeof search === 'string' && search.trim()) {
    const pattern = `%${search.trim()}%`;
    where.push('(id LIKE ? OR title LIKE ? OR description LIKE ? OR locality LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  const maxLimit = Math.min(Math.max(Number(limit) || 100, 1), 250);
  const sql = `SELECT * FROM complaints ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?`;
  params.push(maxLimit);

  const rows = db.prepare(sql).all(...params) as unknown as RawComplaint[];

  const supportedSet = new Set<string>();
  if (req.user) {
    const sups = db
      .prepare('SELECT complaint_id FROM complaint_supports WHERE user_id = ?')
      .all(req.user.id) as Array<{ complaint_id: string }>;
    for (const s of sups) supportedSet.add(s.complaint_id);
  }

  res.json({
    complaints: rows.map((r) => formatComplaint(r, req.user, supportedSet)),
    total: rows.length,
  });
});

// Verified public water facilities for the Interactive Map
complaintsRouter.get('/facilities/list', (_req, res) => {
  const facilities = db.prepare('SELECT * FROM water_facilities ORDER BY name ASC').all();
  res.json({
    facilities: facilities.map((f: any) => ({
      id: f.id,
      name: f.name,
      facilityType: f.facility_type,
      locality: f.locality,
      latitude: f.latitude,
      longitude: f.longitude,
      status: f.status,
      capacityNote: f.capacity_note,
      isVerified: Boolean(f.is_verified),
      isDemo: Boolean(f.is_demo),
    })),
  });
});

// Serve evidence image securely (prevent path traversal + nosniff)
complaintsRouter.get('/evidence/:filename', (req, res) => {
  const rawName = req.params.filename;
  const safeName = path.basename(rawName);
  if (!safeName || safeName !== rawName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }

  const filePath = path.join(config.uploadDir, safeName);
  if (!filePath.startsWith(config.uploadDir) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Evidence image not found' });
    return;
  }

  const row = db
    .prepare('SELECT image_mime FROM complaints WHERE image_filename = ?')
    .get(safeName) as { image_mime: string } | undefined;

  res.setHeader('Content-Type', row?.image_mime || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(filePath);
});

// Check similar/duplicate complaints before submitting
complaintsRouter.post('/check-duplicates', optionalAuth, (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(2000).default(''),
    locality: z.string().trim().optional(),
    category: z.string().trim().optional(),
    latitude: z.coerce.number().optional(),
    longitude: z.coerce.number().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a title to check duplicates.' });
    return;
  }
  const matches = findSimilarComplaints(parsed.data);
  res.json({ duplicates: matches });
});

// Track complaint by unique ID (with full status history)
complaintsRouter.get('/:id', optionalAuth, (req, res) => {
  const id = String(req.params.id).trim().toUpperCase();
  const row = db.prepare('SELECT * FROM complaints WHERE UPPER(id) = ?').get(id) as RawComplaint | undefined;
  if (!row) {
    res.status(404).json({ error: `No complaint found with ID "${id}".` });
    return;
  }

  const history = db
    .prepare(
      `SELECT id, status, note, changed_by_name, changed_by_role, created_at
       FROM complaint_status_history
       WHERE complaint_id = ?
       ORDER BY created_at ASC`
    )
    .all(row.id) as Array<{
    id: string;
    status: string;
    note: string;
    changed_by_name: string;
    changed_by_role: string;
    created_at: string;
  }>;

  const supportedSet = new Set<string>();
  if (req.user) {
    const sup = db
      .prepare('SELECT 1 FROM complaint_supports WHERE complaint_id = ? AND user_id = ?')
      .get(row.id, req.user.id);
    if (sup) supportedSet.add(row.id);
  }

  res.json({
    complaint: formatComplaint(row, req.user, supportedSet),
    history: history.map((h) => ({
      id: h.id,
      status: h.status,
      note: h.note,
      changedByName: h.changed_by_name,
      changedByRole: h.changed_by_role,
      createdAt: h.created_at,
    })),
  });
});

// Submit a new complaint (with optional secure evidence image upload + auto AI triage)
complaintsRouter.post('/', requireAuth, upload.single('image'), async (req, res) => {
  const parsed = createComplaintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please check complaint form fields.' });
    return;
  }

  // Anti-spam check: prevent exact duplicate title from same user within last 10 minutes
  const recentDup = db
    .prepare(
      `SELECT id FROM complaints
       WHERE user_id = ? AND LOWER(title) = LOWER(?) AND created_at >= datetime('now', '-10 minutes')`
    )
    .get(req.user!.id, parsed.data.title) as { id: string } | undefined;

  if (recentDup) {
    res.status(429).json({
      error: `You already submitted a very similar complaint (${recentDup.id}) moments ago. Please track it instead of duplicating.`,
    });
    return;
  }

  let imageFilename: string | null = null;
  let imageOriginalName: string | null = null;
  let imageMime: string | null = null;

  if (req.file) {
    const detected = detectImageMime(req.file.buffer);
    if (!detected) {
      res.status(400).json({
        error: 'Unsupported image file. Only genuine PNG, JPEG, or WebP images up to 5 MB are allowed.',
      });
      return;
    }
    imageFilename = `${crypto.randomUUID()}${detected.ext}`;
    imageOriginalName = sanitizeText(path.basename(req.file.originalname)).slice(0, 100);
    imageMime = detected.mime;
    fs.writeFileSync(path.join(config.uploadDir, imageFilename), req.file.buffer);
  }

  const title = sanitizeText(parsed.data.title);
  const description = sanitizeText(parsed.data.description);
  const locality = sanitizeText(parsed.data.locality);
  const addressNote = parsed.data.addressNote ? sanitizeText(parsed.data.addressNote) : null;
  const anonymous =
    parsed.data.anonymous === true ||
    parsed.data.anonymous === 'true' ||
    Boolean(req.user!.privacy_anonymous_public);

  const aiResult = await analyzeComplaint({
    title,
    description,
    locality,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
  });

  const complaintId = generateId('AQP');
  const displayName = maskDisplayName(req.user!.name, anonymous);
  const now = new Date().toISOString();
  const isDemoRecord = 0; // Real submissions are ALWAYS marked is_demo = 0

  db.prepare(
    `INSERT INTO complaints (
      id, user_id, reporter_display_name, title, description, category, priority, status,
      locality, address_note, latitude, longitude, assigned_department,
      image_filename, image_original_name, image_mime,
      ai_summary, ai_suggested_category, ai_suggested_priority, ai_recommended_department, ai_mode,
      duplicate_of_id, supports_count, is_demo, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  ).run(
    complaintId,
    req.user!.id,
    displayName,
    title,
    description,
    parsed.data.category,
    parsed.data.priority,
    locality,
    addressNote,
    parsed.data.latitude,
    parsed.data.longitude,
    DEPARTMENTS[parsed.data.category],
    imageFilename,
    imageOriginalName,
    imageMime,
    aiResult.summary,
    aiResult.category,
    aiResult.priority,
    aiResult.recommendedDepartment,
    aiResult.aiMode,
    parsed.data.duplicateOfId || null,
    isDemoRecord,
    now,
    now
  );

  // Auto-record reporter's support
  db.prepare(
    'INSERT OR IGNORE INTO complaint_supports (complaint_id, user_id, created_at) VALUES (?, ?, ?)'
  ).run(complaintId, req.user!.id, now);

  // Initial status history entry
  db.prepare(
    `INSERT INTO complaint_status_history
     (id, complaint_id, status, note, changed_by_name, changed_by_role, created_at)
     VALUES (?, ?, 'submitted', ?, ?, 'citizen', ?)`
  ).run(
    generateShortId('HIS'),
    complaintId,
    `Report submitted and triaged via ${aiResult.aiMode === 'gemini' ? 'Gemini AI' : 'AquaPulse Smart Triage'}.`,
    displayName,
    now
  );

  // Notify reporter
  db.prepare(
    `INSERT INTO notifications
     (id, user_id, title, message, type, locality, related_complaint_id, is_read, is_demo, created_at)
     VALUES (?, ?, ?, ?, 'status_update', ?, ?, 0, 0, ?)`
  ).run(
    generateShortId('NOT'),
    req.user!.id,
    `Complaint Registered: ${complaintId}`,
    `Your report "${title}" has been saved and routed for review (${DEPARTMENTS[parsed.data.category]}).`,
    locality,
    complaintId,
    now
  );

  // Notify admins
  const admins = db.prepare(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1`).all() as Array<{ id: string }>;
  for (const admin of admins) {
    db.prepare(
      `INSERT INTO notifications
       (id, user_id, title, message, type, locality, related_complaint_id, is_read, is_demo, created_at)
       VALUES (?, ?, ?, ?, 'announcement', ?, ?, 0, 0, ?)`
    ).run(
      generateShortId('NOT'),
      admin.id,
      `New ${parsed.data.priority.toUpperCase()} Report: ${complaintId}`,
      `${parsed.data.category.replace(/_/g, ' ')} in ${locality} — "${title}"`,
      locality,
      complaintId,
      now
    );
  }

  logAudit({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    action: 'complaint_created',
    targetType: 'complaint',
    targetId: complaintId,
    details: `${parsed.data.category} (${parsed.data.priority}) in ${locality}`,
  });

  const saved = db.prepare('SELECT * FROM complaints WHERE id = ?').get(complaintId) as unknown as RawComplaint;
  const publicPayload = formatComplaint(saved);
  broadcastEvent('complaint:created', { complaint: publicPayload });
  broadcastEvent('notification:new', { complaintId, locality }, { userId: req.user!.id });
  broadcastEvent('notification:new', { complaintId, locality }, { role: 'admin' });

  res.status(201).json({
    complaint: formatComplaint(saved, req.user, new Set([complaintId])),
    aiAnalysis: aiResult,
  });
});

// Citizen community support / confirm existing report (prevents duplicate flooding)
complaintsRouter.post('/:id/support', requireAuth, (req, res) => {
  const id = String(req.params.id).trim().toUpperCase();
  const row = db.prepare('SELECT id, supports_count FROM complaints WHERE UPPER(id) = ?').get(id) as
    | { id: string; supports_count: number }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT 1 FROM complaint_supports WHERE complaint_id = ? AND user_id = ?')
    .get(row.id, req.user!.id);

  let supported = false;
  if (existing) {
    db.prepare('DELETE FROM complaint_supports WHERE complaint_id = ? AND user_id = ?').run(row.id, req.user!.id);
    db.prepare('UPDATE complaints SET supports_count = MAX(0, supports_count - 1) WHERE id = ?').run(row.id);
    supported = false;
  } else {
    db.prepare(
      'INSERT INTO complaint_supports (complaint_id, user_id, created_at) VALUES (?, ?, ?)'
    ).run(row.id, req.user!.id, new Date().toISOString());
    db.prepare('UPDATE complaints SET supports_count = supports_count + 1 WHERE id = ?').run(row.id);
    supported = true;
  }

  const updated = db.prepare('SELECT supports_count FROM complaints WHERE id = ?').get(row.id) as {
    supports_count: number;
  };
  broadcastEvent('complaint:supported', { id: row.id, supportsCount: updated.supports_count });

  res.json({ id: row.id, supported, supportsCount: updated.supports_count });
});

// Admin-only: update complaint status, priority, department, and notes
complaintsRouter.patch('/:id/status', requireAdmin, (req, res) => {
  const id = String(req.params.id).trim().toUpperCase();
  const parsed = updateStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status update payload.' });
    return;
  }

  const row = db.prepare('SELECT * FROM complaints WHERE UPPER(id) = ?').get(id) as RawComplaint | undefined;
  if (!row) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  const now = new Date().toISOString();
  const newPriority = parsed.data.priority || row.priority;
  const newDept =
    parsed.data.assignedDepartment !== undefined
      ? sanitizeText(parsed.data.assignedDepartment) || null
      : row.assigned_department;
  const newNotes =
    parsed.data.adminNotes !== undefined ? sanitizeText(parsed.data.adminNotes) || null : row.admin_notes;
  const resolvedAt =
    parsed.data.status === 'resolved'
      ? row.resolved_at || now
      : null;

  db.prepare(
    `UPDATE complaints
     SET status = ?, priority = ?, assigned_department = ?, admin_notes = ?, updated_at = ?, resolved_at = ?
     WHERE id = ?`
  ).run(parsed.data.status, newPriority, newDept, newNotes, now, resolvedAt, row.id);

  const historyNote =
    parsed.data.historyNote ||
    `Status updated to "${parsed.data.status.replace(/_/g, ' ')}"${newDept ? ` — Dept: ${newDept}` : ''}.`;

  db.prepare(
    `INSERT INTO complaint_status_history
     (id, complaint_id, status, note, changed_by_name, changed_by_role, created_at)
     VALUES (?, ?, ?, ?, ?, 'admin', ?)`
  ).run(generateShortId('HIS'), row.id, parsed.data.status, sanitizeText(historyNote), req.user!.name, now);

  // Real-time notification to complaint reporter
  db.prepare(
    `INSERT INTO notifications
     (id, user_id, title, message, type, locality, related_complaint_id, is_read, is_demo, created_at)
     VALUES (?, ?, ?, ?, 'status_update', ?, ?, 0, ?, ?)`
  ).run(
    generateShortId('NOT'),
    row.user_id,
    `Update on ${row.id}: ${parsed.data.status.replace(/_/g, ' ').toUpperCase()}`,
    historyNote,
    row.locality,
    row.id,
    row.is_demo,
    now
  );

  logAudit({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'admin',
    action: 'complaint_status_updated',
    targetType: 'complaint',
    targetId: row.id,
    details: `${row.status} -> ${parsed.data.status}`,
  });

  const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(row.id) as unknown as RawComplaint;
  broadcastEvent('complaint:updated', { complaint: formatComplaint(updated) });
  broadcastEvent('notification:new', { complaintId: row.id }, { userId: row.user_id });

  res.json({ complaint: formatComplaint(updated, req.user) });
});

// Admin-only: delete spam/invalid complaint
complaintsRouter.delete('/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id).trim().toUpperCase();
  const row = db.prepare('SELECT id, image_filename FROM complaints WHERE UPPER(id) = ?').get(id) as
    | { id: string; image_filename: string | null }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Complaint not found.' });
    return;
  }

  db.prepare('DELETE FROM complaints WHERE id = ?').run(row.id);
  if (row.image_filename) {
    const filePath = path.join(config.uploadDir, path.basename(row.image_filename));
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  logAudit({
    actorId: req.user!.id,
    actorName: req.user!.name,
    actorRole: 'admin',
    action: 'complaint_deleted',
    targetType: 'complaint',
    targetId: row.id,
  });

  broadcastEvent('complaint:deleted', { id: row.id });
  res.json({ success: true, id: row.id });
});
