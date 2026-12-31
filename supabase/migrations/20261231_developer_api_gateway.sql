-- ============================================================================
-- KRYPTON FF — COMMERCIAL DEVELOPER API GATEWAY SCHEMA & ATOMIC RATE LIMITING
-- Safe, idempotent, and strictly additive (never drops or alters user tables).
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Developer API Keys (peppered key_hash only — never stores plaintext secrets)
create table if not exists public.developer_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default array['freefire:read', 'stats:read']::text[],
  rate_limit_per_minute integer not null default 30 check (rate_limit_per_minute between 1 and 600),
  enabled boolean not null default true,
  expires_at timestamptz null,
  revoked_at timestamptz null,
  created_by text null,
  last_used_at timestamptz null,
  total_requests bigint not null default 0,
  success_count bigint not null default 0,
  failure_count bigint not null default 0,
  total_latency_ms bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dev_api_keys_user_id on public.developer_api_keys(user_id, created_at desc);
create index if not exists idx_dev_api_keys_hash on public.developer_api_keys(key_hash);

-- 2. Atomic Per-Key Quota & Daily Usage Counters
create table if not exists public.developer_api_usage (
  key_id uuid primary key references public.developer_api_keys (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  minute_window_start timestamptz not null default now(),
  minute_count integer not null default 0 check (minute_count >= 0),
  day_key text not null,
  day_count integer not null default 0 check (day_count >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists idx_dev_api_usage_user_day on public.developer_api_usage(user_id, day_key);

-- 3. Scoped Developer API Request Logs
create table if not exists public.developer_api_logs (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.developer_api_keys (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  key_prefix text not null,
  endpoint text not null,
  method text not null default 'GET',
  status integer not null,
  success boolean not null default false,
  latency_ms integer not null default 0 check (latency_ms >= 0),
  error_code text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_dev_api_logs_user_created on public.developer_api_logs(user_id, created_at desc);
create index if not exists idx_dev_api_logs_key_created on public.developer_api_logs(key_id, created_at desc);

-- 4. Enable Row Level Security & Least-Privilege Policies
alter table public.developer_api_keys enable row level security;
alter table public.developer_api_usage enable row level security;
alter table public.developer_api_logs enable row level security;

revoke insert, update, delete on table public.developer_api_keys from public, anon, authenticated;
revoke insert, update, delete on table public.developer_api_usage from public, anon, authenticated;
revoke insert, update, delete on table public.developer_api_logs from public, anon, authenticated;

drop policy if exists "developer_api_keys_service_role_all" on public.developer_api_keys;
create policy "developer_api_keys_service_role_all"
  on public.developer_api_keys for all to service_role using (true) with check (true);
drop policy if exists "developer_api_keys_select_own" on public.developer_api_keys;
create policy "developer_api_keys_select_own"
  on public.developer_api_keys for select to authenticated using (auth.uid() = user_id);

drop policy if exists "developer_api_usage_service_role_all" on public.developer_api_usage;
create policy "developer_api_usage_service_role_all"
  on public.developer_api_usage for all to service_role using (true) with check (true);
drop policy if exists "developer_api_usage_select_own" on public.developer_api_usage;
create policy "developer_api_usage_select_own"
  on public.developer_api_usage for select to authenticated using (auth.uid() = user_id);

drop policy if exists "developer_api_logs_service_role_all" on public.developer_api_logs;
create policy "developer_api_logs_service_role_all"
  on public.developer_api_logs for all to service_role using (true) with check (true);
drop policy if exists "developer_api_logs_select_own" on public.developer_api_logs;
create policy "developer_api_logs_select_own"
  on public.developer_api_logs for select to authenticated using (auth.uid() = user_id);

-- 5. Atomic Per-Key Rate Limit & Daily Counter RPC (Serverless Concurrency Safe)
create or replace function public.krypton_consume_developer_api_quota(
  p_key_id uuid,
  p_user_id uuid default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day text := to_char(v_now at time zone 'UTC', 'YYYY-MM-DD');
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 600);
  v_row public.developer_api_usage%rowtype;
  v_min_start timestamptz;
  v_min_count integer;
  v_day_count integer;
  v_reset_at timestamptz;
  v_retry_after integer;
begin
  insert into public.developer_api_usage (
    key_id, user_id, minute_window_start, minute_count, day_key, day_count, updated_at
  )
  values (p_key_id, p_user_id, v_now, 0, v_day, 0, v_now)
  on conflict (key_id) do nothing;

  select * into v_row
  from public.developer_api_usage
  where key_id = p_key_id
  for update;

  if v_row.day_key <> v_day then
    v_day_count := 0;
  else
    v_day_count := coalesce(v_row.day_count, 0);
  end if;

  if v_row.minute_window_start <= (v_now - interval '60 seconds') then
    v_min_start := v_now;
    v_min_count := 0;
  else
    v_min_start := v_row.minute_window_start;
    v_min_count := coalesce(v_row.minute_count, 0);
  end if;

  v_reset_at := v_min_start + interval '60 seconds';

  if v_min_count >= v_limit then
    v_retry_after := greatest(1, ceil(extract(epoch from (v_reset_at - v_now)))::integer);
    update public.developer_api_usage
    set
      minute_window_start = v_min_start,
      minute_count = v_min_count,
      day_key = v_day,
      day_count = v_day_count,
      updated_at = v_now
    where key_id = p_key_id;

    return jsonb_build_object(
      'allowed', false,
      'limit', v_limit,
      'used', v_min_count,
      'remaining', 0,
      'reset_at', v_reset_at,
      'retry_after_seconds', v_retry_after,
      'day_key', v_day,
      'day_count', v_day_count
    );
  end if;

  v_min_count := v_min_count + 1;
  v_day_count := v_day_count + 1;

  update public.developer_api_usage
  set
    user_id = coalesce(p_user_id, user_id),
    minute_window_start = v_min_start,
    minute_count = v_min_count,
    day_key = v_day,
    day_count = v_day_count,
    updated_at = v_now
  where key_id = p_key_id;

  return jsonb_build_object(
    'allowed', true,
    'limit', v_limit,
    'used', v_min_count,
    'remaining', greatest(0, v_limit - v_min_count),
    'reset_at', v_reset_at,
    'retry_after_seconds', 0,
    'day_key', v_day,
    'day_count', v_day_count
  );
end;
$$;

revoke all on function public.krypton_consume_developer_api_quota(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.krypton_consume_developer_api_quota(uuid, uuid, integer) to service_role;

-- 6. Atomic Request Counter Increment + Log Insertion RPC
create or replace function public.krypton_record_developer_api_request(
  p_key_id uuid,
  p_user_id uuid default null,
  p_key_prefix text default '',
  p_endpoint text default '/api/v1/health',
  p_method text default 'GET',
  p_status integer default 200,
  p_success boolean default true,
  p_latency_ms integer default 0,
  p_error_code text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_latency integer := greatest(coalesce(p_latency_ms, 0), 0);
begin
  update public.developer_api_keys
  set
    last_used_at = v_now,
    total_requests = total_requests + 1,
    success_count = success_count + case when p_success then 1 else 0 end,
    failure_count = failure_count + case when p_success then 0 else 1 end,
    total_latency_ms = total_latency_ms + v_latency,
    updated_at = v_now
  where id = p_key_id;

  insert into public.developer_api_logs (
    key_id, user_id, key_prefix, endpoint, method, status, success, latency_ms, error_code, created_at
  )
  values (
    p_key_id, p_user_id, coalesce(p_key_prefix, ''), coalesce(p_endpoint, '/'), coalesce(p_method, 'GET'),
    coalesce(p_status, 200), coalesce(p_success, false), v_latency, p_error_code, v_now
  );
end;
$$;

revoke all on function public.krypton_record_developer_api_request(uuid, uuid, text, text, text, integer, boolean, integer, text) from public, anon, authenticated;
grant execute on function public.krypton_record_developer_api_request(uuid, uuid, text, text, text, integer, boolean, integer, text) to service_role;

notify pgrst, 'reload schema';
