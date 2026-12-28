-- Multi-Tenant Organization Architecture & RLS Policies (Additive Migration)
-- Safe to run repeatedly; preserves all existing CRM and WhatsApp data.

begin;

-- 1. Organizations & Memberships
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.crm_users(id) on delete cascade,
  role_slug text not null default 'agent' check (role_slug in ('owner', 'administrator', 'team_lead', 'agent')),
  is_default boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended', 'invited')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists idx_org_memberships_user_id
  on public.organization_memberships(user_id);

create index if not exists idx_org_memberships_org_id
  on public.organization_memberships(organization_id);

-- 2. Default organization for safe backfill of existing single-tenant records
insert into public.organizations (id, name, slug, status)
values (
  '00000000-0000-4000-8000-000000000100'::uuid,
  'Default Organization',
  'default',
  'active'
)
on conflict (id) do nothing;

-- Preserve single-org login compatibility on crm_users
alter table public.crm_users
  add column if not exists default_organization_id uuid references public.organizations(id) on delete set null;

update public.crm_users
set default_organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where default_organization_id is null;

-- Backfill memberships for all existing crm_users
insert into public.organization_memberships (organization_id, user_id, role_slug, is_default, status)
select
  coalesce(u.default_organization_id, '00000000-0000-4000-8000-000000000100'::uuid),
  u.id,
  case
    when lower(u.role) like '%owner%' then 'owner'
    when lower(u.role) like '%admin%' then 'administrator'
    when lower(u.role) like '%lead%' then 'team_lead'
    else 'agent'
  end,
  true,
  case
    when lower(u.status) = 'active' then 'active'
    else 'suspended'
  end
from public.crm_users u
on conflict (organization_id, user_id) do nothing;

-- 3. Add nullable organization_id columns to CRM & WhatsApp tables
alter table public.crm_contacts
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_conversations
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_messages
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_leads
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_tasks
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_tags
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_segments
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.crm_audit_logs
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.media_files
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.whatsapp_accounts
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.whatsapp_chats
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.whatsapp_messages
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.whatsapp_events
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.whatsapp_outbox
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

-- 4. Backfill organization_id from parent relationships first, then default org
update public.crm_contacts
set organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where organization_id is null;

update public.crm_conversations c
set organization_id = coalesce(
  (select ct.organization_id from public.crm_contacts ct where ct.id = c.contact_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where c.organization_id is null;

update public.crm_messages m
set organization_id = coalesce(
  (select cv.organization_id from public.crm_conversations cv where cv.id = m.conversation_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where m.organization_id is null;

update public.crm_leads
set organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where organization_id is null;

update public.crm_tasks
set organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where organization_id is null;

update public.crm_tags
set organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where organization_id is null;

update public.crm_segments
set organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where organization_id is null;

update public.crm_audit_logs
set organization_id = '00000000-0000-4000-8000-000000000100'::uuid
where organization_id is null;

update public.media_files mf
set organization_id = coalesce(
  (select u.default_organization_id from public.crm_users u where u.id = mf.workspace_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where mf.organization_id is null;

update public.whatsapp_accounts wa
set organization_id = coalesce(
  (select u.default_organization_id from public.crm_users u where u.id = wa.user_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where wa.organization_id is null;

update public.whatsapp_chats wc
set organization_id = coalesce(
  (select wa.organization_id from public.whatsapp_accounts wa where wa.id = wc.account_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where wc.organization_id is null;

update public.whatsapp_messages wm
set organization_id = coalesce(
  (select wa.organization_id from public.whatsapp_accounts wa where wa.id = wm.account_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where wm.organization_id is null;

update public.whatsapp_events we
set organization_id = coalesce(
  (select wa.organization_id from public.whatsapp_accounts wa where wa.id = we.account_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where we.organization_id is null;

update public.whatsapp_outbox wo
set organization_id = coalesce(
  (select wa.organization_id from public.whatsapp_accounts wa where wa.id = wo.account_id),
  '00000000-0000-4000-8000-000000000100'::uuid
)
where wo.organization_id is null;

-- 5. Enforce NOT NULL after backfill
alter table public.crm_contacts alter column organization_id set not null;
alter table public.crm_conversations alter column organization_id set not null;
alter table public.crm_messages alter column organization_id set not null;
alter table public.crm_leads alter column organization_id set not null;
alter table public.crm_tasks alter column organization_id set not null;
alter table public.crm_tags alter column organization_id set not null;
alter table public.crm_segments alter column organization_id set not null;
alter table public.crm_audit_logs alter column organization_id set not null;
alter table public.media_files alter column organization_id set not null;
alter table public.whatsapp_accounts alter column organization_id set not null;
alter table public.whatsapp_chats alter column organization_id set not null;
alter table public.whatsapp_messages alter column organization_id set not null;
alter table public.whatsapp_events alter column organization_id set not null;
alter table public.whatsapp_outbox alter column organization_id set not null;

-- 6. Multi-tenant indexes & tag uniqueness per organization
alter table public.crm_tags drop constraint if exists crm_tags_name_key;
create unique index if not exists idx_crm_tags_org_name
  on public.crm_tags(organization_id, name);

create index if not exists idx_crm_contacts_org_phone
  on public.crm_contacts(organization_id, phone);

create index if not exists idx_crm_conversations_org_status
  on public.crm_conversations(organization_id, status);

create index if not exists idx_crm_messages_org_conv
  on public.crm_messages(organization_id, conversation_id, created_at desc);

create index if not exists idx_crm_leads_org_stage
  on public.crm_leads(organization_id, stage);

create index if not exists idx_crm_tasks_org_completed
  on public.crm_tasks(organization_id, completed);

create index if not exists idx_crm_audit_logs_org_created
  on public.crm_audit_logs(organization_id, created_at desc);

create index if not exists idx_media_files_org_id
  on public.media_files(organization_id);

create index if not exists idx_whatsapp_accounts_org_id
  on public.whatsapp_accounts(organization_id);

create index if not exists idx_whatsapp_chats_org_last_msg
  on public.whatsapp_chats(organization_id, last_message_at desc);

create index if not exists idx_whatsapp_messages_org_account_ts
  on public.whatsapp_messages(organization_id, account_id, timestamp desc);

create index if not exists idx_whatsapp_outbox_org_status
  on public.whatsapp_outbox(organization_id, status, next_retry_at);

-- 7. Row-Level Security (RLS) helper & organization-scoped policies
create or replace function public.user_has_org_access(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = target_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;

drop policy if exists org_select_member on public.organizations;
create policy org_select_member on public.organizations
  for select to authenticated
  using (public.user_has_org_access(id));

drop policy if exists org_membership_select_self on public.organization_memberships;
create policy org_membership_select_self on public.organization_memberships
  for select to authenticated
  using (user_id = auth.uid() or public.user_has_org_access(organization_id));

-- Organization-scoped CRM & WhatsApp policies for authenticated clients
drop policy if exists crm_contacts_org_isolation on public.crm_contacts;
create policy crm_contacts_org_isolation on public.crm_contacts
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_conversations_org_isolation on public.crm_conversations;
create policy crm_conversations_org_isolation on public.crm_conversations
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_messages_org_isolation on public.crm_messages;
create policy crm_messages_org_isolation on public.crm_messages
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_leads_org_isolation on public.crm_leads;
create policy crm_leads_org_isolation on public.crm_leads
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_tasks_org_isolation on public.crm_tasks;
create policy crm_tasks_org_isolation on public.crm_tasks
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_tags_org_isolation on public.crm_tags;
create policy crm_tags_org_isolation on public.crm_tags
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_segments_org_isolation on public.crm_segments;
create policy crm_segments_org_isolation on public.crm_segments
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_audit_logs_org_isolation on public.crm_audit_logs;
create policy crm_audit_logs_org_isolation on public.crm_audit_logs
  for select to authenticated
  using (public.user_has_org_access(organization_id));

drop policy if exists media_files_org_isolation on public.media_files;
create policy media_files_org_isolation on public.media_files
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_accounts_org_isolation on public.whatsapp_accounts;
create policy whatsapp_accounts_org_isolation on public.whatsapp_accounts
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_chats_org_isolation on public.whatsapp_chats;
create policy whatsapp_chats_org_isolation on public.whatsapp_chats
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_messages_org_isolation on public.whatsapp_messages;
create policy whatsapp_messages_org_isolation on public.whatsapp_messages
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_events_org_isolation on public.whatsapp_events;
create policy whatsapp_events_org_isolation on public.whatsapp_events
  for select to authenticated
  using (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_outbox_org_isolation on public.whatsapp_outbox;
create policy whatsapp_outbox_org_isolation on public.whatsapp_outbox
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

-- Note: whatsapp_sessions intentionally has NO authenticated policy;
-- encrypted Baileys credentials are only accessible via service_role.

-- 8. Explicit service_role grants for new tables & 002_whatsapp_baileys tables
grant select, insert, update, delete on
  public.organizations,
  public.organization_memberships,
  public.whatsapp_accounts,
  public.whatsapp_sessions,
  public.whatsapp_chats,
  public.whatsapp_messages,
  public.whatsapp_events,
  public.whatsapp_outbox
to service_role;

commit;
