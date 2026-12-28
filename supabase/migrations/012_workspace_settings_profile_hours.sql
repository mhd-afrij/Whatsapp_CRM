-- Workspace Settings Organization Profile, Regional Preferences, Holidays & After-Hours Integration
-- Additive migration depending on 004_workspace_settings.sql and 011_settings_complete.sql.

begin;

alter table public.workspace_settings
  add column if not exists description text not null default '',
  add column if not exists website text not null default '',
  add column if not exists contact_email text not null default '',
  add column if not exists contact_phone text not null default '',
  add column if not exists time_format text not null default '12h' check (time_format in ('12h', '24h')),
  add column if not exists week_start_day text not null default 'monday',
  add column if not exists number_format text not null default '1,234.56',
  add column if not exists holidays jsonb not null default '[]'::jsonb,
  add column if not exists after_hours_config jsonb not null default '{
    "autoOutOfOfficeEnabled": true,
    "outOfOfficeMessage": "Thanks for messaging us! Our team is currently offline and will reply as soon as business hours resume.",
    "welcomeMessageEnabled": true,
    "welcomeMessage": "Hello! Welcome to CRM Workspace. How can we help you today?",
    "pauseSlaOutsideHours": true,
    "markAgentsUnavailableAfterHours": true
  }'::jsonb;

commit;
