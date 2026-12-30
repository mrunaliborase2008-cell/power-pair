import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { initializeSchema } from './db.js';
import { seedDatabase } from './seed.js';
import { addSseClient } from './realtime.js';
import { optionalAuth } from './security.js';
import { authRouter } from './routes/auth.js';
import { complaintsRouter } from './routes/complaints.js';
import { alertsRouter } from './routes/alerts.js';
import { aiRouter } from './routes/ai.js';
import { communityRouter } from './routes/community.js';
import { notificationsRouter } from './routes/notifications.js';
import { analyticsRouter } from './routes/analytics.js';
import { adminRouter } from './routes/admin.js';
import { LOCALITIES } from './utils.js';
initializeSchema();
if (config.seedDemoData) {
    seedDatabase(false);
}
const app = express();
// Trust proxy in production deployments (Render/Railway/Nginx)
app.set('trust proxy', 1);
// Security headers (relaxed CSP for OpenStreetMap tiles, Google Fonts & Leaflet icons)
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://unpkg.com'],
            connectSrc: ["'self'", 'https://generativelanguage.googleapis.com', 'https://nominatim.openstreetmap.org'],
        },
    },
}));
app.use(cors({
    origin: (origin, cb) => {
        if (!origin || config.corsOrigins.includes(origin) || config.nodeEnv !== 'production') {
            cb(null, true);
        }
        else {
            cb(new Error('Origin not allowed by CORS'));
        }
    },
    credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
// Rate limiting
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 400,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests from this IP. Please slow down and try again shortly.' },
});
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 45,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a few minutes.' },
});
const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI rate limit reached. Please wait a moment before sending another request.' },
});
app.use('/api', apiLimiter);
// Health & metadata
app.get('/api/health', (_req, res) => {
    res.json({
        service: 'AquaPulse API',
        status: 'ok',
        tagline: 'Every Drop Matters. Every Voice Counts.',
        geminiConfigured: Boolean(config.geminiApiKey),
        timestamp: new Date().toISOString(),
    });
});
app.get('/api/meta/localities', (_req, res) => {
    res.json({ localities: LOCALITIES });
});
// Real-time Server-Sent Events (SSE) stream
app.get('/api/events/stream', optionalAuth, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const cleanup = addSseClient({
        id: crypto.randomUUID(),
        userId: req.user?.id,
        role: req.user?.role,
        locality: req.user?.locality,
        res,
    });
    req.on('close', cleanup);
});
// Feature routers
app.use('/api/auth', authLimiter, authRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/ai', aiLimiter, aiRouter);
app.use('/api/community', communityRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/admin', adminRouter);
// Unknown API routes return clean JSON 404
app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
});
// Serve built React frontend in production/single-server mode
if (fs.existsSync(config.clientDistDir)) {
    app.use(express.static(config.clientDistDir));
    app.get('*', (_req, res) => {
        res.sendFile(path.join(config.clientDistDir, 'index.html'));
    });
}
// Global error handler (never leaks stack traces to clients)
app.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Image upload exceeds the 5 MB limit.' });
        return;
    }
    console.error('[AquaPulse Server Error]', err?.message || err);
    res.status(err?.status || 500).json({
        error: config.nodeEnv === 'production' ? 'An unexpected server error occurred.' : err?.message || 'Server error',
    });
});
app.listen(config.port, () => {
    console.log(`AquaPulse server running at http://localhost:${config.port}`);
    console.log(`Gemini AI: ${config.geminiApiKey ? 'CONNECTED (' + config.geminiModel + ')' : 'LOCAL FALLBACK (set GEMINI_API_KEY in server/.env)'}`);
    console.log(`Database: ${config.dbPath}`);
});
