-- WhatsApp CRM & Team Collaboration Schema for Supabase (PostgreSQL)

create extension if not exists "pgcrypto";

create table if not exists public.crm_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  full_name text not null,
  role text not null default 'Senior Agent',
  initials text not null,
  status text not null default 'Active',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  initials text not null,
  role text not null default '',
  company text not null default '',
  phone text not null,
  whatsapp_id text not null default '',
  email text not null default '',
  location text not null default '',
  tags text[] not null default '{}',
  agent_name text not null default 'Unassigned',
  agent_initials text not null default '--',
  lead_status text not null default 'New Lead',
  company_size text not null default '',
  contract_value text not null default '',
  last_interaction text not null default 'Just now',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_conversations (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid references public.crm_contacts(id) on delete cascade,
  status text not null default 'Open',
  unread_count int not null default 0,
  assigned_to text not null default 'Unassigned',
  last_message text not null default '',
  last_message_time text not null default 'Just now',
  deal_size text not null default '$0 / yr',
  probability text not null default '0%',
  stage text not null default 'New',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.crm_conversations(id) on delete cascade,
  kind text not null check (kind in ('incoming', 'outgoing', 'voice', 'note')),
  text text,
  duration text,
  author text,
  time_label text not null default 'Just now',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company text not null,
  stage text not null check (stage in ('New', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost')),
  value text not null default '$0 / yr',
  priority text not null default 'Normal',
  tag text not null default 'SMB',
  owner text not null default 'Alex Rivera',
  owner_initials text not null default 'AR',
  expected_close text not null default 'TBD',
  age_label text not null default 'Just now',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  customer text not null,
  customer_initials text not null,
  related_lead text not null default '',
  agent text not null default 'Alex Rivera',
  agent_initials text not null default 'AR',
  due_date text not null default 'Tomorrow, 10:00 AM',
  due_tone text not null default 'normal',
  priority text not null default 'Medium',
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.crm_tags (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  color text not null default '#16A34A',
  pill_class text not null default 'bg-emerald-50 text-emerald-700 border-emerald-200',
  contacts_count int not null default 0,
  conversations_count int not null default 0,
  created_label text not null default 'Today',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_segments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rule text not null,
  matches_label text not null default '0 Matches',
  updated_label text not null default 'Updated just now',
  created_at timestamptz not null default now()
);

create table if not exists public.crm_audit_logs (
  id uuid primary key default gen_random_uuid(),
  initials text not null,
  accent_class text not null default 'text-primary',
  title text not null,
  meta text not null,
  badge text not null,
  created_at timestamptz not null default now()
);

-- Media files table
create table if not exists public.media_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.crm_users(id) on delete cascade,
  sha256 text not null,
  storage_path text not null,
  mime text not null,
  size int not null,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Link media to messages
alter table public.crm_messages add column if not exists media_id uuid references public.media_files(id) on delete set null;

-- The API talks to these tables with the secret key, which bypasses RLS.
-- Enable RLS so the publishable key cannot read or write CRM data directly.
alter table public.crm_users enable row level security;
alter table public.crm_contacts enable row level security;
alter table public.crm_conversations enable row level security;
alter table public.crm_messages enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_tasks enable row level security;
alter table public.crm_tags enable row level security;
alter table public.crm_segments enable row level security;
alter table public.crm_audit_logs enable row level security;
alter table public.media_files enable row level security;

-- Tables created through a direct Postgres connection do not inherit Supabase's
-- default grants, so the API's service role must be granted explicitly.
grant select, insert, update, delete on
  public.crm_users,
  public.crm_contacts,
  public.crm_conversations,
  public.crm_messages,
  public.crm_leads,
  public.crm_tasks,
  public.crm_tags,
  public.crm_segments,
  public.crm_audit_logs,
  public.media_files
to service_role;