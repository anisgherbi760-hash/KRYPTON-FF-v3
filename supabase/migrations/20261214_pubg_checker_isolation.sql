-- ==================================================
-- NON-DESTRUCTIVE MIGRATION: PUBG MOBILE CHECKER ISOLATION
-- Keeps Free Fire tables (account_check_logs, api_providers_registry) 100% untouched
-- ==================================================

create table if not exists public.pubg_check_logs (
  id uuid primary key default gen_random_uuid(),
  game text not null default 'pubg' check (game = 'pubg'),
  provider_id text,
  provider_name text,
  user_id uuid references public.users (id) on delete set null,
  uid text not null,
  region text not null default 'AUTO',
  nickname text not null default 'Unknown',
  level integer not null default 0,
  rank text,
  success boolean not null default true,
  error_message text,
  checked_at timestamptz not null default now()
);

create index if not exists idx_pubg_check_logs_checked_at
  on public.pubg_check_logs (checked_at desc);

create index if not exists idx_pubg_check_logs_uid
  on public.pubg_check_logs (uid);

create index if not exists idx_pubg_check_logs_provider_id
  on public.pubg_check_logs (provider_id);

alter table public.pubg_check_logs enable row level security;

notify pgrst, 'reload schema';
