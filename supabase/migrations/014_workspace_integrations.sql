-- Per-workspace payment and Google Sheets connections.
-- Credential payloads are encrypted by the application before storage and
-- are never returned to browser clients.
CREATE TABLE IF NOT EXISTS workspace_integrations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('payment', 'google_sheets')),
  provider TEXT NOT NULL CHECK (char_length(provider) <= 64),
  encrypted_credentials TEXT,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(settings) = 'object'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'not_connected'
    CHECK (status IN ('not_connected', 'configured', 'error')),
  last_error TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category, provider)
);

CREATE INDEX IF NOT EXISTS idx_workspace_integrations_user_category
  ON workspace_integrations(user_id, category);

ALTER TABLE workspace_integrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own workspace integrations" ON workspace_integrations;
CREATE POLICY "Users manage own workspace integrations" ON workspace_integrations
  FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP TRIGGER IF EXISTS set_updated_at ON workspace_integrations;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON workspace_integrations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
