-- WhatsApp policy safeguards. A contact must have a recorded opt-in before
-- receiving a business-initiated template broadcast. Opt-outs take priority.
ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_out_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_contacts_whatsapp_consent
  ON contacts(user_id, whatsapp_opt_in_at)
  WHERE whatsapp_opt_in_at IS NOT NULL AND whatsapp_opt_out_at IS NULL;
