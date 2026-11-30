-- Tracks each WhatsApp number visible in a workspace. The existing
-- whatsapp_config table remains the active Meta API credential source.
CREATE TABLE IF NOT EXISTS whatsapp_number_registry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_number_id TEXT NOT NULL CHECK (char_length(phone_number_id) <= 160),
  display_phone_number TEXT NOT NULL CHECK (char_length(display_phone_number) <= 80),
  display_name TEXT,
  waba_id TEXT,
  quality_rating TEXT NOT NULL DEFAULT 'unknown'
    CHECK (quality_rating IN ('high', 'medium', 'low', 'unknown')),
  messaging_limit INTEGER NOT NULL DEFAULT 1000 CHECK (messaging_limit > 0),
  credits_allotted INTEGER NOT NULL DEFAULT 10000 CHECK (credits_allotted >= 0),
  credits_consumed INTEGER NOT NULL DEFAULT 0 CHECK (credits_consumed >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, phone_number_id)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_number_registry_user
  ON whatsapp_number_registry(user_id, is_active);

ALTER TABLE whatsapp_number_registry ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own WhatsApp number registry" ON whatsapp_number_registry;
CREATE POLICY "Users manage own WhatsApp number registry" ON whatsapp_number_registry
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS set_updated_at ON whatsapp_number_registry;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON whatsapp_number_registry
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
