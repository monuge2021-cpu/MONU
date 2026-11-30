ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS service_status TEXT NOT NULL DEFAULT 'active' CHECK (service_status IN ('active', 'disabled')),
  ADD COLUMN IF NOT EXISTS service_disabled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS owner_notes TEXT;
CREATE INDEX IF NOT EXISTS idx_profiles_service_status ON profiles(service_status);

CREATE TABLE IF NOT EXISTS platform_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  service_name TEXT NOT NULL DEFAULT 'WhatsApp CRM',
  support_email TEXT,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
