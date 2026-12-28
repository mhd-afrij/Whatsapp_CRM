-- Complete Settings System Migration (Additive Only)
-- Depends on 003_multi_tenant_organizations.sql and 004_workspace_settings.sql.
-- Safe to run repeatedly; preserves all existing CRM and WhatsApp data.

begin;

-- 1. Extend workspace_settings with full workspace, security, WhatsApp Cloud & billing configuration
alter table public.workspace_settings
  add column if not exists logo_url text not null default '',
  add column if not exists currency text not null default 'USD',
  add column if not exists date_format text not null default 'MMM d, yyyy',
  add column if not exists business_hours jsonb not null default '{
    "monday": {"open": "09:00", "close": "18:00", "closed": false},
    "tuesday": {"open": "09:00", "close": "18:00", "closed": false},
    "wednesday": {"open": "09:00", "close": "18:00", "closed": false},
    "thursday": {"open": "09:00", "close": "18:00", "closed": false},
    "friday": {"open": "09:00", "close": "18:00", "closed": false},
    "saturday": {"open": "10:00", "close": "14:00", "closed": true},
    "sunday": {"open": "10:00", "close": "14:00", "closed": true}
  }'::jsonb,
  add column if not exists ip_allowlist text[] not null default '{}',
  add column if not exists password_policy jsonb not null default '{
    "minLength": 8,
    "requireUppercase": false,
    "requireNumber": false,
    "requireSpecial": false,
    "expiryDays": 0
  }'::jsonb,
  add column if not exists notification_defaults jsonb not null default '{}'::jsonb,
  add column if not exists whatsapp_cloud_config jsonb not null default '{}'::jsonb,
  add column if not exists billing_plan jsonb not null default '{
    "plan": "Growth",
    "status": "active",
    "limits": {"contacts": 10000, "agents": 25, "messagesPerMonth": 50000}
  }'::jsonb,
  add column if not exists deleted_at timestamptz;

-- 2. Extend crm_audit_logs with structured who/what/before/after/when/IP fields
alter table public.crm_audit_logs
  add column if not exists actor_id uuid references public.crm_users(id) on delete set null,
  add column if not exists before_state jsonb,
  add column if not exists after_state jsonb,
  add column if not exists ip_address text;

-- 3. Pipelines & Stages
create table if not exists public.crm_pipelines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_pipelines_org_id
  on public.crm_pipelines(organization_id);

create table if not exists public.crm_pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  pipeline_id uuid not null references public.crm_pipelines(id) on delete cascade,
  name text not null,
  position integer not null default 0,
  probability integer not null default 10 check (probability between 0 and 100),
  color text not null default '#00D6A0',
  is_terminal boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_pipeline_stages_pipeline
  on public.crm_pipeline_stages(pipeline_id, position);

-- 4. Custom Fields (with archive-on-delete preservation)
create table if not exists public.crm_custom_fields (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  field_type text not null default 'text' check (field_type in ('text', 'number', 'date', 'single_select', 'multi_select', 'boolean', 'dropdown')),
  options jsonb not null default '[]'::jsonb,
  required boolean not null default false,
  show_on_contact boolean not null default true,
  show_on_lead boolean not null default false,
  position integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_custom_fields_org_id
  on public.crm_custom_fields(organization_id, position);

-- 5. WhatsApp Message Templates
create table if not exists public.whatsapp_message_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  category text not null default 'UTILITY',
  language text not null default 'en_US',
  status text not null default 'Pending' check (status in ('Approved', 'Pending', 'Rejected')),
  body text not null default '',
  rejection_reason text,
  external_id text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_templates_org_status
  on public.whatsapp_message_templates(organization_id, status);

-- 6. Automation Rules
create table if not exists public.crm_automation_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  trigger_event text not null,
  conditions jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  enabled boolean not null default false,
  last_run_at timestamptz,
  last_run_result text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_automation_rules_org_id
  on public.crm_automation_rules(organization_id);

-- 7. User & Workspace Notification Preferences
create table if not exists public.notification_prefs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default '00000000-0000-4000-8000-000000000100'::uuid references public.organizations(id) on delete cascade,
  user_id uuid not null references public.crm_users(id) on delete cascade,
  type text not null,
  in_app boolean not null default true,
  email boolean not null default false,
  push boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, type)
);

-- 8. Seed default pipeline for default org if empty
insert into public.crm_pipelines (id, organization_id, name, is_default)
values (
  '00000000-0000-4000-8000-000000000200'::uuid,
  '00000000-0000-4000-8000-000000000100'::uuid,
  'WhatsApp Sales Pipeline',
  true
)
on conflict (id) do nothing;

-- 9. Enable RLS & org isolation policies on all new tables
alter table public.crm_pipelines enable row level security;
alter table public.crm_pipeline_stages enable row level security;
alter table public.crm_custom_fields enable row level security;
alter table public.whatsapp_message_templates enable row level security;
alter table public.crm_automation_rules enable row level security;
alter table public.notification_prefs enable row level security;

drop policy if exists crm_pipelines_org_isolation on public.crm_pipelines;
create policy crm_pipelines_org_isolation on public.crm_pipelines
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_pipeline_stages_org_isolation on public.crm_pipeline_stages;
create policy crm_pipeline_stages_org_isolation on public.crm_pipeline_stages
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_custom_fields_org_isolation on public.crm_custom_fields;
create policy crm_custom_fields_org_isolation on public.crm_custom_fields
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists whatsapp_templates_org_isolation on public.whatsapp_message_templates;
create policy whatsapp_templates_org_isolation on public.whatsapp_message_templates
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists crm_automation_rules_org_isolation on public.crm_automation_rules;
create policy crm_automation_rules_org_isolation on public.crm_automation_rules
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

drop policy if exists notification_prefs_org_isolation on public.notification_prefs;
create policy notification_prefs_org_isolation on public.notification_prefs
  for all to authenticated
  using (public.user_has_org_access(organization_id))
  with check (public.user_has_org_access(organization_id));

grant select, insert, update, delete on
  public.crm_pipelines,
  public.crm_pipeline_stages,
  public.crm_custom_fields,
  public.whatsapp_message_templates,
  public.crm_automation_rules,
  public.notification_prefs
to service_role;

commit;
