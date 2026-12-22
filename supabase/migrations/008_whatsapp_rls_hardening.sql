-- 008_whatsapp_rls_hardening.sql
-- Additive defense-in-depth hardening for WhatsApp CRM RLS policies and table grants.

-- 1. Align whatsapp_lid_map policy role from {public} to {authenticated}
--    and use public.user_has_org_access(organization_id) consistently.
DROP POLICY IF EXISTS whatsapp_lid_map_org_isolation ON public.whatsapp_lid_map;
CREATE POLICY whatsapp_lid_map_org_isolation
  ON public.whatsapp_lid_map
  FOR ALL
  TO authenticated
  USING (public.user_has_org_access(organization_id))
  WITH CHECK (public.user_has_org_access(organization_id));

GRANT ALL ON public.whatsapp_lid_map TO service_role;

-- 2. Revoke TRUNCATE (not controlled by RLS) from anon and authenticated
--    across all public tables in the WhatsApp CRM schema.
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
