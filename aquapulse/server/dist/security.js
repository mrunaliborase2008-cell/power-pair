import crypto from 'node:crypto';
import { config } from './config.js';
import { db } from './db.js';
// --- Password Hashing (scrypt + per-user random salt) ---
export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
}
export function verifyPassword(password, storedHash) {
    const parts = storedHash.split(':');
    if (parts.length !== 2)
        return false;
    const [salt, keyHex] = parts;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length)
        return false;
    return crypto.timingSafeEqual(keyBuf, derived);
}
// --- Minimal Zero-Dependency HS256 JWT (timing-safe) ---
function base64UrlEncode(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}
function base64UrlDecode(input) {
    const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
    return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}
export function signToken(userId, role) {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(JSON.stringify({
        sub: userId,
        role,
        iat: now,
        exp: now + config.jwtExpiresInSeconds,
    }));
    const data = `${header}.${payload}`;
    const signature = crypto
        .createHmac('sha256', config.jwtSecret)
        .update(data)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
    return `${data}.${signature}`;
}
export function verifyToken(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 3)
            return null;
        const [header, payload, signature] = parts;
        const expectedSig = crypto
            .createHmac('sha256', config.jwtSecret)
            .update(`${header}.${payload}`)
            .digest('base64')
            .replace(/=/g, '')
            .replace(/\+/g, '-')
            .replace(/\//g, '_');
        const a = Buffer.from(signature);
        const b = Buffer.from(expectedSig);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
            return null;
        const decoded = JSON.parse(base64UrlDecode(payload));
        if (!decoded.sub || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
            return null;
        }
        return decoded;
    }
    catch {
        return null;
    }
}
function extractToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    if (typeof req.query.token === 'string' && req.path === '/stream') {
        return req.query.token.trim();
    }
    return null;
}
export function loadUserById(userId) {
    return db
        .prepare(`SELECT id, name, email, role, locality, phone, language,
              notify_locality_alerts, notify_status_updates, privacy_anonymous_public,
              is_demo, is_active, created_at
       FROM users WHERE id = ?`)
        .get(userId);
}
export function sanitizeUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        locality: user.locality,
        phone: user.phone || '',
        language: user.language,
        notifyLocalityAlerts: Boolean(user.notify_locality_alerts),
        notifyStatusUpdates: Boolean(user.notify_status_updates),
        privacyAnonymousPublic: Boolean(user.privacy_anonymous_public),
        isDemo: Boolean(user.is_demo),
        isActive: Boolean(user.is_active),
        createdAt: user.created_at,
    };
}
export function optionalAuth(req, _res, next) {
    const token = extractToken(req);
    if (token) {
        const payload = verifyToken(token);
        if (payload) {
            const user = loadUserById(payload.sub);
            if (user && user.is_active) {
                req.user = user;
            }
        }
    }
    next();
}
export function requireAuth(req, res, next) {
    const token = extractToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required. Please sign in.' });
        return;
    }
    const payload = verifyToken(token);
    if (!payload) {
        res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
        return;
    }
    const user = loadUserById(payload.sub);
    if (!user || !user.is_active) {
        res.status(401).json({ error: 'Account not found or disabled.' });
        return;
    }
    req.user = user;
    next();
}
export function requireAdmin(req, res, next) {
    requireAuth(req, res, () => {
        if (req.user?.role !== 'admin') {
            res.status(403).json({ error: 'Administrator privileges are required for this action.' });
            return;
        }
        next();
    });
}
// --- Image Magic-Byte Verification for Secure Uploads ---
export function detectImageMime(buffer) {
    if (buffer.length < 12)
        return null;
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return { mime: 'image/jpeg', ext: '.jpg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a) {
        return { mime: 'image/png', ext: '.png' };
    }
    // WEBP: RIFF....WEBP
    if (buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46 &&
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50) {
        return { mime: 'image/webp', ext: '.webp' };
    }
    return null;
}
