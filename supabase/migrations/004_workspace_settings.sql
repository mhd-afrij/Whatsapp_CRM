-- Persistent Organization Workspace Settings (Additive Migration)
-- Depends on 003_multi_tenant_organizations.sql (organizations, crm_users, user_has_org_access).
-- Safe to run repeatedly; preserves all existing CRM and WhatsApp data.

begin;

create table if not exists public.workspace_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  workspace_name text not null default 'Synthetix Live',
  workspace_slug text not null default 'synthetix-live',
  timezone text not null default 'Asia/Colombo',
  language text not null default 'English',
  auto_assign boolean not null default true,
  default_round_robin boolean not null default true,
  sla_minutes integer not null default 15 check (sla_minutes between 1 and 1440),
  show_typing_indicator boolean not null default true,
  auto_create_contact boolean not null default true,
  dedupe_by_phone boolean not null default true,
  email_alerts boolean not null default true,
  desktop_alerts boolean not null default true,
  sound_alerts boolean not null default false,
  two_factor_required boolean not null default false,
  session_timeout_minutes integer not null default 60 check (session_timeout_minutes between 5 and 1440),
  webhook_url text not null default 'https://api.synthetix.live/webhooks/whatsapp',
  maintenance_mode boolean not null default false,
  retention_days integer not null default 90 check (retention_days between 7 and 3650),
  updated_by uuid references public.crm_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seed default settings row for the default organization
insert into public.workspace_settings (organization_id)
values ('00000000-0000-4000-8000-000000000100'::uuid)
on conflict (organization_id) do nothing;

alter table public.workspace_settings enable row level security;

drop policy if exists workspace_settings_org_isolation on public.workspace_settings;
create policy workspace_settings_org_isolation on public.workspace_settings
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

grant select, insert, update, delete on
  public.workspace_settings
to service_role;

commit;
