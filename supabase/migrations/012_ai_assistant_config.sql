-- Per-workspace AI assistant connection. Secrets are encrypted in the
-- application layer before reaching this table; the browser never reads them.
CREATE TABLE IF NOT EXISTS ai_assistant_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'openai'
    CHECK (provider IN ('openai', 'gemini', 'anthropic', 'openai_compatible', 'custom')),
  model TEXT NOT NULL DEFAULT 'gpt-4o-mini' CHECK (char_length(model) <= 160),
  endpoint_url TEXT,
  api_key TEXT NOT NULL,
  system_prompt TEXT NOT NULL DEFAULT 'You are a helpful WhatsApp Business assistant. Give clear, concise, accurate answers. If you are unsure, offer to connect the customer with a human team member.'
    CHECK (char_length(system_prompt) <= 4000),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  data_processing_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'configured'
    CHECK (status IN ('configured', 'active', 'error', 'disabled')),
  last_error TEXT,
  last_response_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_ai_assistant_config_enabled
  ON ai_assistant_config(user_id) WHERE enabled = TRUE;

ALTER TABLE ai_assistant_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own AI assistant config" ON ai_assistant_config;
CREATE POLICY "Users can manage own AI assistant config" ON ai_assistant_config
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS set_updated_at ON ai_assistant_config;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON ai_assistant_config
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
