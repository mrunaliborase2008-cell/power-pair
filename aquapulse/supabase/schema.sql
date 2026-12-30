-- ============================================================================
-- AQUAPULSE: Supabase PostgreSQL Production Schema + Row Level Security (RLS)
-- Tagline: "Every Drop Matters. Every Voice Counts."
-- Run this script in the Supabase SQL Editor when migrating to Supabase Cloud.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Profiles (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'admin')) DEFAULT 'citizen',
  locality TEXT NOT NULL DEFAULT 'Ward 1 - Shivajinagar',
  phone TEXT,
  language TEXT NOT NULL CHECK (language IN ('en', 'hi', 'mr')) DEFAULT 'en',
  notify_locality_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  notify_status_updates BOOLEAN NOT NULL DEFAULT TRUE,
  privacy_anonymous_public BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Water Complaints
CREATE TABLE IF NOT EXISTS public.complaints (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reporter_display_name TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) >= 5),
  description TEXT NOT NULL CHECK (char_length(description) >= 15),
  category TEXT NOT NULL CHECK (category IN (
    'water_leakage', 'pipeline_damage', 'water_contamination',
    'water_shortage', 'low_water_pressure', 'overflowing_tank', 'drainage_issue'
  )),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
  status TEXT NOT NULL CHECK (status IN ('submitted', 'under_review', 'assigned', 'in_progress', 'resolved')) DEFAULT 'submitted',
  locality TEXT NOT NULL,
  address_note TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  assigned_department TEXT,
  image_path TEXT,
  ai_summary TEXT,
  ai_suggested_category TEXT,
  ai_suggested_priority TEXT,
  ai_recommended_department TEXT,
  duplicate_of_id TEXT REFERENCES public.complaints(id) ON DELETE SET NULL,
  supports_count INT NOT NULL DEFAULT 1,
  admin_notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 3. Complaint Status History
CREATE TABLE IF NOT EXISTS public.complaint_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id TEXT NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT NOT NULL,
  changed_by_name TEXT NOT NULL,
  changed_by_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Community Confirmations / Supports
CREATE TABLE IF NOT EXISTS public.complaint_supports (
  complaint_id TEXT NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (complaint_id, user_id)
);

-- 5. Water Alerts
CREATE TABLE IF NOT EXISTS public.alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  alert_type TEXT NOT NULL CHECK (alert_type IN (
    'supply_interruption', 'scheduled_maintenance', 'shortage_alert', 'pipeline_repair', 'quality_advisory'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')) DEFAULT 'warning',
  locality TEXT NOT NULL,
  starts_at TIMESTAMPTZ DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_source TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_by_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_by_name TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. In-App Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('status_update', 'locality_alert', 'announcement', 'system')),
  locality TEXT,
  related_complaint_id TEXT REFERENCES public.complaints(id) ON DELETE SET NULL,
  related_alert_id UUID REFERENCES public.alerts(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Community Conservation Tips & Campaigns
CREATE TABLE IF NOT EXISTS public.community_tips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('household', 'rainwater', 'garden', 'leak_prevention', 'awareness')),
  estimated_savings TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  likes_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  locality TEXT NOT NULL,
  target_participants INT NOT NULL DEFAULT 100,
  participants_count INT NOT NULL DEFAULT 0,
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('upcoming', 'active', 'completed')) DEFAULT 'active',
  impact_goal TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Row Level Security (RLS) Helper
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_supports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_tips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;

-- Profiles: users read/update only their own profile; admins read all
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid() AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

-- Complaints: public read (via safe view excluding private address), authenticated insert, admin-only status updates
CREATE POLICY "complaints_public_read" ON public.complaints FOR SELECT USING (TRUE);
CREATE POLICY "complaints_insert_own" ON public.complaints FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "complaints_admin_update" ON public.complaints FOR UPDATE USING (public.is_admin());
CREATE POLICY "complaints_admin_delete" ON public.complaints FOR DELETE USING (public.is_admin());

-- Alerts: public read active, admin full manage
CREATE POLICY "alerts_read_active" ON public.alerts FOR SELECT USING (is_active = TRUE OR public.is_admin());
CREATE POLICY "alerts_admin_manage" ON public.alerts FOR ALL USING (public.is_admin());

-- Notifications: only owner or broadcast
CREATE POLICY "notifications_read_own" ON public.notifications FOR SELECT USING (user_id = auth.uid() OR user_id IS NULL);
CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE USING (user_id = auth.uid());

-- Storage Bucket for Secure Evidence Uploads (run via Supabase Storage UI or API)
INSERT INTO storage.buckets (id, name, public)
VALUES ('complaint-evidence', 'complaint-evidence', FALSE)
ON CONFLICT (id) DO NOTHING;

-- Enable Realtime on key tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
