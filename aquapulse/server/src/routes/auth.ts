import { Router } from 'express';
import { z } from 'zod';
import { db, logAudit } from '../db.js';
import {
  hashPassword,
  loadUserById,
  requireAuth,
  sanitizeUser,
  signToken,
  verifyPassword,
} from '../security.js';
import { generateShortId, sanitizeText } from '../utils.js';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100)
    .regex(/[A-Za-z]/, 'Password must contain a letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  locality: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(24).optional(),
  language: z.enum(['en', 'hi', 'mr']).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  locality: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(24).optional(),
  language: z.enum(['en', 'hi', 'mr']).optional(),
  notifyLocalityAlerts: z.boolean().optional(),
  notifyStatusUpdates: z.boolean().optional(),
  privacyAnonymousPublic: z.boolean().optional(),
});

authRouter.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = generateShortId('USR');
  const name = sanitizeText(parsed.data.name);
  const locality = sanitizeText(parsed.data.locality);
  const phone = parsed.data.phone ? sanitizeText(parsed.data.phone) : null;
  const language = parsed.data.language || 'en';
  const passwordHash = hashPassword(parsed.data.password);
  const createdAt = new Date().toISOString();

  // Security: Public registration ALWAYS creates a 'citizen' role, never 'admin'.
  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role, locality, phone, language, is_demo, is_active, created_at)
     VALUES (?, ?, ?, ?, 'citizen', ?, ?, ?, 0, 1, ?)`
  ).run(id, name, email, passwordHash, locality, phone, language, createdAt);

  // Welcome notification
  db.prepare(
    `INSERT INTO notifications (id, user_id, title, message, type, locality, is_read, is_demo, created_at)
     VALUES (?, ?, ?, ?, 'system', ?, 0, 0, ?)`
  ).run(
    generateShortId('NOT'),
    id,
    'Welcome to AquaPulse',
    'Your citizen account is ready. Report water issues, track status in real time, and stay updated on ward alerts.',
    locality,
    createdAt
  );

  logAudit({
    actorId: id,
    actorName: name,
    actorRole: 'citizen',
    action: 'user_register',
    targetType: 'user',
    targetId: id,
    details: `Registered citizen in ${locality}`,
  });

  const user = loadUserById(id)!;
  const token = signToken(id, 'citizen');
  res.status(201).json({ token, user: sanitizeUser(user) });
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const row = db
    .prepare(
      `SELECT id, password_hash, role, is_active, name FROM users WHERE email = ?`
    )
    .get(email) as { id: string; password_hash: string; role: 'citizen' | 'admin'; is_active: number; name: string } | undefined;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!row.is_active) {
    res.status(403).json({ error: 'This account has been deactivated. Please contact an administrator.' });
    return;
  }

  const user = loadUserById(row.id)!;
  const token = signToken(row.id, row.role);
  logAudit({
    actorId: row.id,
    actorName: row.name,
    actorRole: row.role,
    action: 'user_login',
    targetType: 'user',
    targetId: row.id,
  });

  res.json({ token, user: sanitizeUser(user) });
});

// Explicit hackathon demo login endpoint (uses pre-seeded demo records clearly marked is_demo=1)
authRouter.post('/demo', (req, res) => {
  const requestedRole = req.body?.role === 'admin' ? 'admin' : 'citizen';
  const email = requestedRole === 'admin' ? 'admin@aquapulse.demo' : 'citizen@aquapulse.demo';
  const row = db.prepare('SELECT id, role, is_active FROM users WHERE email = ? AND is_demo = 1').get(email) as
    | { id: string; role: 'citizen' | 'admin'; is_active: number }
    | undefined;

  if (!row || !row.is_active) {
    res.status(404).json({ error: 'Demo account is not available. Contact administrator.' });
    return;
  }

  const user = loadUserById(row.id)!;
  const token = signToken(row.id, row.role);
  res.json({ token, user: sanitizeUser(user), isDemoSession: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user!) });
});

authRouter.patch('/profile', requireAuth, (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update' });
    return;
  }

  const current = req.user!;
  const name = parsed.data.name ? sanitizeText(parsed.data.name) : current.name;
  const locality = parsed.data.locality ? sanitizeText(parsed.data.locality) : current.locality;
  const phone = parsed.data.phone !== undefined ? sanitizeText(parsed.data.phone) || null : (current.phone ?? null);
  const language = parsed.data.language || current.language;
  const notifyAlerts =
    parsed.data.notifyLocalityAlerts !== undefined ? (parsed.data.notifyLocalityAlerts ? 1 : 0) : current.notify_locality_alerts;
  const notifyStatus =
    parsed.data.notifyStatusUpdates !== undefined ? (parsed.data.notifyStatusUpdates ? 1 : 0) : current.notify_status_updates;
  const privacyAnon =
    parsed.data.privacyAnonymousPublic !== undefined
      ? parsed.data.privacyAnonymousPublic
        ? 1
        : 0
      : current.privacy_anonymous_public;

  db.prepare(
    `UPDATE users SET name = ?, locality = ?, phone = ?, language = ?,
      notify_locality_alerts = ?, notify_status_updates = ?, privacy_anonymous_public = ?
     WHERE id = ?`
  ).run(name, locality, phone, language, notifyAlerts, notifyStatus, privacyAnon, current.id);

  const updated = loadUserById(current.id)!;
  res.json({ user: sanitizeUser(updated) });
});
