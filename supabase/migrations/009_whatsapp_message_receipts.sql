-- 009_whatsapp_message_receipts.sql
-- Additive delivery and read receipt timestamp columns for whatsapp_messages.
-- Existing RLS policies on public.whatsapp_messages (003_multi_tenant_organizations.sql)
-- remain active and enforce organization isolation.

ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_at timestamptz,
  ADD COLUMN IF NOT EXISTS status_updated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_account_status
  ON public.whatsapp_messages(account_id, status);
