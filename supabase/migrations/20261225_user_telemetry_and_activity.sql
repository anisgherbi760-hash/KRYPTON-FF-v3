-- ============================================================================
-- KRYPTON FF — NON-DESTRUCTIVE TELEMETRY, RATE LIMIT & ACTIVITY MIGRATION
-- Safe to run multiple times. Preserves all existing users, tables, and data.
-- Privacy: Raw IP addresses & geo/device metadata are locked to service_role
--          (admin backend only). Zero public/anon/authenticated client reads.
-- ============================================================================

create extension if not exists "pgcrypto";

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

-- 2. Extend login_attempts only when the existing table is present.
do $$
begin
  if to_regclass('public.login_attempts') is not null then
    alter table public.login_attempts
      add column if not exists user_id uuid references public.users (id) on delete set null,
      add column if not exists ip_source text,
      add column if not exists browser text,
      add column if not exists os text,
      add column if not exists device_category text,
      add column if not exists screen_dimensions text,
      add column if not exists country text,
      add column if not exists region text,
      add column if not exists city text,
      add column if not exists timezone text,
      add column if not exists geo_source text;
  else
    raise notice 'login_attempts does not exist; skipping optional extension.';
  end if;
end $$;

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

-- 4. Rate Limits table & Distributed Atomic check_rate_limit RPC function
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  reset_at timestamptz not null
);

create or replace function public.check_rate_limit(
  p_key text,
  p_max_requests integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_reset_at timestamptz;
  v_count integer;
  v_limit integer := greatest(p_max_requests, 1);
  v_window interval := make_secs(p_window_seconds);
  v_remaining integer;
  v_reset_in integer;
begin
  delete from public.rate_limits where reset_at <= v_now;

  select count, reset_at into v_count, v_reset_at
  from public.rate_limits
  where key = p_key
  for update;

  if not found or v_reset_at <= v_now then
    v_reset_at := v_now + v_window;
    v_count := 1;
    insert into public.rate_limits (key, count, reset_at)
    values (p_key, v_count, v_reset_at)
    on conflict (key) do update
    set count = excluded.count, reset_at = excluded.reset_at;

    v_remaining := greatest(0, v_limit - v_count);
    v_reset_in := greatest(1, extract(epoch from (v_reset_at - v_now))::integer);
    return jsonb_build_object('allowed', true, 'remaining', v_remaining, 'reset_in_seconds', v_reset_in);
  end if;

  if v_count >= v_limit then
    v_reset_in := greatest(1, extract(epoch from (v_reset_at - v_now))::integer);
    return jsonb_build_object('allowed', false, 'remaining', 0, 'reset_in_seconds', v_reset_in);
  end if;

  v_count := v_count + 1;
  update public.rate_limits
  set count = v_count
  where key = p_key;

  v_remaining := greatest(0, v_limit - v_count);
  v_reset_in := greatest(1, extract(epoch from (v_reset_at - v_now))::integer);
  return jsonb_build_object('allowed', true, 'remaining', v_remaining, 'reset_in_seconds', v_reset_in);
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- 5. Strict Row Level Security: ONLY service_role can read/write telemetry & IPs
alter table public.user_activity_logs enable row level security;
revoke all on table public.user_activity_logs from public, anon, authenticated;

drop policy if exists "user_activity_logs_service_role_all" on public.user_activity_logs;
create policy "user_activity_logs_service_role_all"
  on public.user_activity_logs
  for all
  to service_role
  using (true)
  with check (true);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;

drop policy if exists "rate_limits_service_role_all" on public.rate_limits;
create policy "rate_limits_service_role_all"
  on public.rate_limits
  for all
  to service_role
  using (true)
  with check (true);

notify pgrst, 'reload schema';
