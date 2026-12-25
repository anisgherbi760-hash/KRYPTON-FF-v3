-- ============================================================================
-- KRYPTON FF — NON-DESTRUCTIVE TELEMETRY & ACTIVITY LOGGING MIGRATION
-- Safe to run multiple times. Preserves all existing users, tables, and data.
-- Privacy: Raw IP addresses & geo/device metadata are locked to service_role
--          (admin backend only). Zero public/anon/authenticated client reads.
-- ============================================================================

-- 1. Optional nullable last-known telemetry columns on public.users
alter table public.users add column if not exists last_ip_address text;
alter table public.users add column if not exists last_ip_source text;
alter table public.users add column if not exists last_browser text;
alter table public.users add column if not exists last_os text;
alter table public.users add column if not exists last_device_category text;
alter table public.users add column if not exists last_country text;
alter table public.users add column if not exists last_region text;
alter table public.users add column if not exists last_city text;
alter table public.users add column if not exists last_timezone text;
alter table public.users add column if not exists last_geo_source text;

-- 2. Extend public.login_attempts with normalized device, geo & user link
alter table public.login_attempts add column if not exists user_id uuid references public.users (id) on delete set null;
alter table public.login_attempts add column if not exists ip_source text;
alter table public.login_attempts add column if not exists browser text;
alter table public.login_attempts add column if not exists os text;
alter table public.login_attempts add column if not exists device_category text;
alter table public.login_attempts add column if not exists screen_dimensions text;
alter table public.login_attempts add column if not exists country text;
alter table public.login_attempts add column if not exists region text;
alter table public.login_attempts add column if not exists city text;
alter table public.login_attempts add column if not exists timezone text;
alter table public.login_attempts add column if not exists geo_source text;

-- 3. Dedicated UTC User Activity Logs table (Admin-only via service_role)
create table if not exists public.user_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete set null,
  user_email text,
  action text not null check (action in (
    'login_success',
    'login_failed',
    'logout',
    'logout_all',
    'freefire_check',
    'pubg_check',
    'freefire_likes',
    'api_error',
    'security_event'
  )),
  status text not null check (status in ('success', 'error', 'blocked', 'info')),
  detail text,
  ip_address text,
  ip_masked text not null default 'unknown',
  ip_source text not null default 'unavailable',
  browser text not null default 'Unknown',
  os text not null default 'Unknown',
  device_category text not null default 'unknown',
  device_source text not null default 'browser_reported',
  screen_dimensions text,
  country text,
  region text,
  city text,
  timezone text,
  geo_source text not null default 'unavailable',
  created_at timestamptz not null default now()
);

create index if not exists idx_user_activity_logs_created_at
  on public.user_activity_logs (created_at desc);

create index if not exists idx_user_activity_logs_user_id
  on public.user_activity_logs (user_id, created_at desc);

create index if not exists idx_user_activity_logs_action
  on public.user_activity_logs (action, created_at desc);

-- 4. Strict Row Level Security: ONLY service_role can read/write telemetry & IPs
alter table public.user_activity_logs enable row level security;
revoke all on table public.user_activity_logs from public, anon, authenticated;

drop policy if exists "user_activity_logs_service_role_all" on public.user_activity_logs;
create policy "user_activity_logs_service_role_all"
  on public.user_activity_logs
  for all
  to service_role
  using (true)
  with check (true);

notify pgrst, 'reload schema';
