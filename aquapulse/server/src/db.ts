import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

export const db = new DatabaseSync(config.dbPath);

// Pragmas for integrity & concurrency
db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);
db.exec(`PRAGMA busy_timeout = 5000;`);

export function initializeSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('citizen', 'admin')) DEFAULT 'citizen',
      locality TEXT NOT NULL DEFAULT 'Ward 1 - Shivajinagar',
      phone TEXT,
      language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'mr')),
      notify_locality_alerts INTEGER NOT NULL DEFAULT 1,
      notify_status_updates INTEGER NOT NULL DEFAULT 1,
      privacy_anonymous_public INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      reporter_display_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN (
        'water_leakage',
        'pipeline_damage',
        'water_contamination',
        'water_shortage',
        'low_water_pressure',
        'overflowing_tank',
        'drainage_issue'
      )),
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
      status TEXT NOT NULL CHECK (status IN (
        'submitted',
        'under_review',
        'assigned',
        'in_progress',
        'resolved'
      )) DEFAULT 'submitted',
      locality TEXT NOT NULL,
      address_note TEXT,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      assigned_department TEXT,
      image_filename TEXT,
      image_original_name TEXT,
      image_mime TEXT,
      ai_summary TEXT,
      ai_suggested_category TEXT,
      ai_suggested_priority TEXT,
      ai_recommended_department TEXT,
      ai_mode TEXT DEFAULT 'none',
      duplicate_of_id TEXT,
      supports_count INTEGER NOT NULL DEFAULT 0,
      admin_notes TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS complaint_status_history (
      id TEXT PRIMARY KEY,
      complaint_id TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      changed_by_name TEXT NOT NULL,
      changed_by_role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS complaint_supports (
      complaint_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (complaint_id, user_id),
      FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      alert_type TEXT NOT NULL CHECK (alert_type IN (
        'supply_interruption',
        'scheduled_maintenance',
        'shortage_alert',
        'pipeline_repair',
        'quality_advisory'
      )),
      severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')) DEFAULT 'warning',
      locality TEXT NOT NULL,
      starts_at TEXT,
      ends_at TEXT,
      is_verified INTEGER NOT NULL DEFAULT 0,
      verification_source TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      published_by_id TEXT,
      published_by_name TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('status_update', 'locality_alert', 'announcement', 'system')),
      locality TEXT,
      related_complaint_id TEXT,
      related_alert_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS community_tips (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('household', 'rainwater', 'garden', 'leak_prevention', 'awareness')),
      estimated_savings TEXT,
      is_verified INTEGER NOT NULL DEFAULT 0,
      likes_count INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tip_likes (
      tip_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (tip_id, user_id),
      FOREIGN KEY (tip_id) REFERENCES community_tips(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      locality TEXT NOT NULL,
      target_participants INTEGER NOT NULL DEFAULT 100,
      participants_count INTEGER NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('upcoming', 'active', 'completed')) DEFAULT 'active',
      impact_goal TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS campaign_participants (
      campaign_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (campaign_id, user_id),
      FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS water_facilities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      facility_type TEXT NOT NULL CHECK (facility_type IN ('overhead_tank', 'treatment_plant', 'pumping_station', 'testing_lab', 'rainwater_hub')),
      locality TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'operational',
      capacity_note TEXT,
      is_verified INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
    CREATE INDEX IF NOT EXISTS idx_complaints_locality ON complaints(locality);
    CREATE INDEX IF NOT EXISTS idx_complaints_user ON complaints(user_id);
    CREATE INDEX IF NOT EXISTS idx_complaints_created ON complaints(created_at);
    CREATE INDEX IF NOT EXISTS idx_alerts_locality ON alerts(locality);
    CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts(is_active);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_status_history_complaint ON complaint_status_history(complaint_id);
  `);
}

export function logAudit(params: {
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: string | null;
}): void {
  const id = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.actorId ?? null,
    params.actorName,
    params.actorRole,
    params.action,
    params.targetType,
    params.targetId ?? null,
    params.details ?? null,
    new Date().toISOString()
  );
}
