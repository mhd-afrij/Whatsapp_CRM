-- Additive WhatsApp CRM Features Migration
-- Adds chat assignment, status, labels, private internal notes, and saved replies.
-- Depends on 002_whatsapp_baileys.sql and 003_multi_tenant_organizations.sql.

begin;

-- 1. Extend whatsapp_chats with assignment, status, and labels
alter table public.whatsapp_chats
  add column if not exists assigned_user_id uuid references public.crm_users(id) on delete set null;

alter table public.whatsapp_chats
  add column if not exists status text not null default 'Open' check (status in ('Open', 'Closed', 'Archived'));

alter table public.whatsapp_chats
  add column if not exists labels text[] not null default '{}';

create index if not exists idx_whatsapp_chats_assigned_user
  on public.whatsapp_chats(assigned_user_id);

create index if not exists idx_whatsapp_chats_status
  on public.whatsapp_chats(account_id, status);

-- 2. Private internal notes (strictly separated from whatsapp_messages)
create table if not exists public.whatsapp_chat_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  chat_id uuid not null references public.whatsapp_chats(id) on delete cascade,
  author_id uuid references public.crm_users(id) on delete set null,
  author_name text not null default 'Agent',
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_chat_notes_chat_id
  on public.whatsapp_chat_notes(chat_id, created_at asc);

-- 3. Saved replies / canned templates per organization
create table if not exists public.whatsapp_saved_replies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null,
  shortcut text not null default '',
  content text not null,
  created_by uuid references public.crm_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_saved_replies_org_id
  on public.whatsapp_saved_replies(organization_id);

alter table public.whatsapp_chat_notes enable row level security;
alter table public.whatsapp_saved_replies enable row level security;

drop policy if exists whatsapp_chat_notes_org_isolation on public.whatsapp_chat_notes;
create policy whatsapp_chat_notes_org_isolation on public.whatsapp_chat_notes
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_saved_replies_org_isolation on public.whatsapp_saved_replies;
create policy whatsapp_saved_replies_org_isolation on public.whatsapp_saved_replies
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

grant select, insert, update, delete on
  public.whatsapp_chat_notes,
  public.whatsapp_saved_replies
to service_role;

commit;
