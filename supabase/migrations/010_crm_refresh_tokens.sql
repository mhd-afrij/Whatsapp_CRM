-- Persistent Refresh Token & Session Families (Additive Migration)
-- Ensures user sessions survive backend restarts while preserving rotation & reuse detection.

begin;

create table if not exists public.crm_refresh_tokens (
  id uuid primary key,
  user_id uuid not null references public.crm_users(id) on delete cascade,
  family_id uuid not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  replaced_by_id uuid
);

create index if not exists idx_crm_refresh_tokens_family
  on public.crm_refresh_tokens(family_id);

create index if not exists idx_crm_refresh_tokens_user
  on public.crm_refresh_tokens(user_id);

alter table public.crm_refresh_tokens enable row level security;

drop policy if exists crm_refresh_tokens_service_role on public.crm_refresh_tokens;
create policy crm_refresh_tokens_service_role on public.crm_refresh_tokens
  for all to service_role
  using (true)
  with check (true);

grant select, insert, update, delete on public.crm_refresh_tokens to service_role;

commit;
