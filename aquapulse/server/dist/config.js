import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');
// Load server/.env first, fallback to repo root .env
dotenv.config({ path: path.join(SERVER_ROOT, '.env') });
dotenv.config({ path: path.resolve(SERVER_ROOT, '..', '.env') });
const dataDir = path.join(SERVER_ROOT, 'data');
const defaultUploadDir = path.join(SERVER_ROOT, 'uploads');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}
const resolvedUploadDir = process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : defaultUploadDir;
if (!fs.existsSync(resolvedUploadDir)) {
    fs.mkdirSync(resolvedUploadDir, { recursive: true });
}
// Persist an auto-generated secret locally for dev convenience if JWT_SECRET isn't set,
// so server restarts in local dev don't unexpectedly invalidate sessions.
function loadOrCreateDevSecret() {
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 32) {
        return process.env.JWT_SECRET.trim();
    }
    const secretFile = path.join(dataDir, '.dev_jwt_secret');
    if (fs.existsSync(secretFile)) {
        const existing = fs.readFileSync(secretFile, 'utf8').trim();
        if (existing.length >= 32)
            return existing;
    }
    const generated = crypto.randomBytes(48).toString('hex');
    try {
        fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    }
    catch {
        // Fallback to in-memory if filesystem restricts writes
    }
    return generated;
}
export const config = {
    port: Number(process.env.PORT || 5000),
    nodeEnv: process.env.NODE_ENV || 'development',
    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    jwtSecret: loadOrCreateDevSecret(),
    jwtExpiresInSeconds: 60 * 60 * 24 * 7, // 7 days
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
    dbPath: process.env.DB_PATH
        ? path.resolve(process.env.DB_PATH)
        : path.join(dataDir, 'aquapulse.db'),
    uploadDir: resolvedUploadDir,
    seedDemoData: (process.env.SEED_DEMO_DATA || 'true').toLowerCase() !== 'false',
    clientDistDir: path.resolve(SERVER_ROOT, '..', 'client', 'dist'),
};
