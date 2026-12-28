BEGIN;

-- Phase 1 & 3/4: Additive WhatsApp inbox & message enhancements
ALTER TABLE public.whatsapp_chats
  ADD COLUMN IF NOT EXISTS chat_name text,
  ADD COLUMN IF NOT EXISTS is_group boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resolved_phone text,
  ADD COLUMN IF NOT EXISTS lid_jid text,
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'Normal';

ALTER TABLE public.whatsapp_messages
  ADD COLUMN IF NOT EXISTS sender_jid text,
  ADD COLUMN IF NOT EXISTS sender_name text,
  ADD COLUMN IF NOT EXISTS quoted_message_id text,
  ADD COLUMN IF NOT EXISTS quoted_content text,
  ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_edited boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.whatsapp_lid_map (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.whatsapp_accounts(id) ON DELETE CASCADE,
  lid_jid text NOT NULL,
  phone_jid text NOT NULL,
  phone_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, lid_jid)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_lid_map_org_lid
  ON public.whatsapp_lid_map (organization_id, lid_jid);

ALTER TABLE public.whatsapp_lid_map ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS whatsapp_lid_map_org_isolation ON public.whatsapp_lid_map;
CREATE POLICY whatsapp_lid_map_org_isolation
  ON public.whatsapp_lid_map
  FOR ALL
  USING (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_memberships om
      WHERE om.user_id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_memberships om
      WHERE om.user_id = auth.uid()
    )
  );

COMMIT;
