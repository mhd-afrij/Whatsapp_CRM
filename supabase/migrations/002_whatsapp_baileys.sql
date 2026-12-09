-- Multi-Account WhatsApp (Baileys) Schema for Supabase (PostgreSQL)

create table if not exists public.whatsapp_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  phone_number text,
  status text not null default 'DISCONNECTED',
  is_default boolean not null default false,
  last_connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_accounts_user_id on public.whatsapp_accounts(user_id);

create table if not exists public.whatsapp_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.whatsapp_accounts(id) on delete cascade,
  encrypted_credentials text not null,
  encryption_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.whatsapp_chats (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.whatsapp_accounts(id) on delete cascade,
  remote_jid text not null,
  contact_id uuid references public.crm_contacts(id) on delete set null,
  last_message_id text,
  last_message_at timestamptz,
  unread_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, remote_jid)
);

create index if not exists idx_whatsapp_chats_account_id on public.whatsapp_chats(account_id);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.whatsapp_accounts(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null,
  remote_jid text not null,
  message_id text not null,
  direction text not null check (direction in ('inbound', 'outbound')),
  message_type text not null default 'text',
  content text,
  media_url text,
  status text not null default 'pending',
  timestamp timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, message_id)
);

create index if not exists idx_whatsapp_messages_account_jid on public.whatsapp_messages(account_id, remote_jid, timestamp desc);

create table if not exists public.whatsapp_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.whatsapp_accounts(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.whatsapp_outbox (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.whatsapp_accounts(id) on delete cascade,
  contact_id uuid references public.crm_contacts(id) on delete set null,
  recipient text not null,
  message_type text not null default 'text',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  attempts integer not null default 0,
  next_retry_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.whatsapp_accounts enable row level security;
alter table public.whatsapp_sessions enable row level security;
alter table public.whatsapp_chats enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_events enable row level security;
alter table public.whatsapp_outbox enable row level security;
