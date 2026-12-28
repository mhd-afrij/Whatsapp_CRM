-- Complete Team Management Architecture (Additive Migration)
-- Safe to run repeatedly; preserves all existing CRM, Auth, and WhatsApp data.

begin;

-- 1. Departments
create table if not exists public.crm_departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);

create index if not exists idx_crm_departments_org_id
  on public.crm_departments(organization_id);

-- 2. Teams
create table if not exists public.crm_teams (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.crm_departments(id) on delete set null,
  name text not null,
  description text not null default '',
  leader_user_id uuid references public.crm_users(id) on delete set null,
  routing_mode text not null default 'manual' check (routing_mode in ('manual', 'round_robin', 'least_loaded')),
  max_chats_per_agent int not null default 10 check (max_chats_per_agent between 1 and 200),
  round_robin_cursor int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);

create index if not exists idx_crm_teams_org_id
  on public.crm_teams(organization_id);

create index if not exists idx_crm_teams_department_id
  on public.crm_teams(department_id);

-- 3. Team Memberships
create table if not exists public.crm_team_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  team_id uuid not null references public.crm_teams(id) on delete cascade,
  user_id uuid not null references public.crm_users(id) on delete cascade,
  is_leader boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create index if not exists idx_crm_team_members_user_id
  on public.crm_team_members(user_id);

create index if not exists idx_crm_team_members_team_id
  on public.crm_team_members(team_id);

-- 4. Employee Operational Profiles (availability, capacity, shifts, holidays)
create table if not exists public.crm_employee_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.crm_users(id) on delete cascade,
  employee_code text not null default '',
  department_id uuid references public.crm_departments(id) on delete set null,
  availability_status text not null default 'offline' check (availability_status in ('online', 'offline', 'away', 'busy', 'on_break')),
  max_active_chats int not null default 10 check (max_active_chats between 1 and 200),
  working_schedule jsonb not null default '{
    "timezone": "UTC",
    "weekly": {
      "monday": {"enabled": true, "start": "09:00", "end": "18:00", "breakStart": "13:00", "breakEnd": "14:00"},
      "tuesday": {"enabled": true, "start": "09:00", "end": "18:00", "breakStart": "13:00", "breakEnd": "14:00"},
      "wednesday": {"enabled": true, "start": "09:00", "end": "18:00", "breakStart": "13:00", "breakEnd": "14:00"},
      "thursday": {"enabled": true, "start": "09:00", "end": "18:00", "breakStart": "13:00", "breakEnd": "14:00"},
      "friday": {"enabled": true, "start": "09:00", "end": "18:00", "breakStart": "13:00", "breakEnd": "14:00"},
      "saturday": {"enabled": false, "start": "10:00", "end": "14:00", "breakStart": "", "breakEnd": ""},
      "sunday": {"enabled": false, "start": "10:00", "end": "14:00", "breakStart": "", "breakEnd": ""}
    }
  }'::jsonb,
  holidays jsonb not null default '[]'::jsonb,
  last_active_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists idx_crm_employee_profiles_org_status
  on public.crm_employee_profiles(organization_id, availability_status);

-- 5. WhatsApp Account Access per Agent
create table if not exists public.whatsapp_account_access (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_id uuid not null references public.whatsapp_accounts(id) on delete cascade,
  user_id uuid not null references public.crm_users(id) on delete cascade,
  can_send boolean not null default true,
  can_manage boolean not null default false,
  created_at timestamptz not null default now(),
  unique (account_id, user_id)
);

create index if not exists idx_whatsapp_account_access_user
  on public.whatsapp_account_access(user_id);

-- 6. Conversation Assignment History & Team Routing
alter table public.crm_conversations
  add column if not exists assigned_user_id uuid references public.crm_users(id) on delete set null,
  add column if not exists assigned_team_id uuid references public.crm_teams(id) on delete set null;

create index if not exists idx_crm_conversations_assigned_user
  on public.crm_conversations(assigned_user_id);

create index if not exists idx_crm_conversations_assigned_team
  on public.crm_conversations(assigned_team_id);

create table if not exists public.crm_conversation_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.crm_conversations(id) on delete cascade,
  from_user_id uuid references public.crm_users(id) on delete set null,
  to_user_id uuid references public.crm_users(id) on delete set null,
  to_team_id uuid references public.crm_teams(id) on delete set null,
  assigned_by uuid references public.crm_users(id) on delete set null,
  mode text not null default 'manual' check (mode in ('manual', 'auto', 'round_robin', 'transfer')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_crm_conv_assignments_conv_id
  on public.crm_conversation_assignments(conversation_id, created_at desc);

-- 7. Enable RLS on all new tables
alter table public.crm_departments enable row level security;
alter table public.crm_teams enable row level security;
alter table public.crm_team_members enable row level security;
alter table public.crm_employee_profiles enable row level security;
alter table public.whatsapp_account_access enable row level security;
alter table public.crm_conversation_assignments enable row level security;

-- 8. Seed default department & teams for default organization
insert into public.crm_departments (id, organization_id, name, description)
values (
  '00000000-0000-4000-8000-000000000300'::uuid,
  '00000000-0000-4000-8000-000000000100'::uuid,
  'Customer Operations',
  'Sales, support, and onboarding WhatsApp teams'
)
on conflict (organization_id, name) do nothing;

insert into public.crm_teams (id, organization_id, department_id, name, description, routing_mode)
values
  (
    '00000000-0000-4000-8000-000000000301'::uuid,
    '00000000-0000-4000-8000-000000000100'::uuid,
    '00000000-0000-4000-8000-000000000300'::uuid,
    'Sales',
    'Inbound WhatsApp lead qualification and deal closing',
    'round_robin'
  ),
  (
    '00000000-0000-4000-8000-000000000302'::uuid,
    '00000000-0000-4000-8000-000000000100'::uuid,
    '00000000-0000-4000-8000-000000000300'::uuid,
    'Support',
    'Customer issue resolution and SLA follow-ups',
    'least_loaded'
  )
on conflict (organization_id, name) do nothing;

commit;
