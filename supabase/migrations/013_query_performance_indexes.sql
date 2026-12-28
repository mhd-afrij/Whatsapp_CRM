-- Additive migration: query performance indexes for filtered, searched, and sorted CRM & WhatsApp columns

create index if not exists idx_crm_contacts_org_created
  on public.crm_contacts(organization_id, created_at desc);

create index if not exists idx_crm_contacts_org_email
  on public.crm_contacts(organization_id, email);

create index if not exists idx_crm_leads_org_created
  on public.crm_leads(organization_id, created_at desc);

create index if not exists idx_crm_leads_org_owner
  on public.crm_leads(organization_id, owner);

create index if not exists idx_crm_tasks_org_created
  on public.crm_tasks(organization_id, created_at desc);

create index if not exists idx_crm_tags_org_name
  on public.crm_tags(organization_id, name);

create index if not exists idx_crm_segments_org_name
  on public.crm_segments(organization_id, name);

create index if not exists idx_crm_users_email
  on public.crm_users(email);

create index if not exists idx_crm_users_status_created
  on public.crm_users(status, created_at);

create index if not exists idx_whatsapp_accounts_org_default_created
  on public.whatsapp_accounts(organization_id, is_default, created_at);

create index if not exists idx_whatsapp_chats_account_last_msg
  on public.whatsapp_chats(account_id, last_message_at desc);

create index if not exists idx_whatsapp_messages_account_contact_ts
  on public.whatsapp_messages(account_id, contact_id, timestamp desc);

create index if not exists idx_crm_custom_fields_org_archived_pos
  on public.crm_custom_fields(organization_id, archived_at, position);

create index if not exists idx_crm_pipeline_stages_pipeline_pos
  on public.crm_pipeline_stages(pipeline_id, position);
