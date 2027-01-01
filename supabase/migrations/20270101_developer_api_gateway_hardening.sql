-- ============================================================================
-- KRYPTON FF — API GATEWAY HARDENING & ATOMIC WINDOW QUOTA MIGRATION
-- Safe, idempotent, non-destructive migration.
-- Run in Supabase SQL Editor for project: myxmjbflurvcqptizjgd
-- ============================================================================

-- 1. Ensure rate_limit_per_minute allows 0 (unlimited) and rejects negatives
alter table public.developer_api_keys
  drop constraint if exists developer_api_keys_rate_limit_per_minute_check;

alter table public.developer_api_keys
  add constraint developer_api_keys_rate_limit_per_minute_check
  check (rate_limit_per_minute >= 0);

-- 2. Ensure rate_limit_window column & constraint exist
alter table public.developer_api_keys
  add column if not exists rate_limit_window text not null default 'minute';

alter table public.developer_api_keys
  drop constraint if exists developer_api_keys_rate_limit_window_check;

alter table public.developer_api_keys
  add constraint developer_api_keys_rate_limit_window_check
  check (rate_limit_window in ('minute', 'hour', 'day'));

-- 3. Helpful composite index for active owner key lookups (IDOR-scoped queries)
create index if not exists idx_dev_api_keys_user_active
  on public.developer_api_keys (user_id, revoked_at);

-- 4. Atomic quota RPC supporting minute / hour / day windows and 0 = unlimited.
-- Replace older 3-arg overload to avoid PostgREST overload resolution ambiguity;
-- calling with 3 args still works because p_window defaults to 'minute'.
drop function if exists public.krypton_consume_developer_api_quota(uuid, uuid, integer);

create or replace function public.krypton_consume_developer_api_quota(
  p_key_id uuid,
  p_user_id uuid default null,
  p_limit integer default 30,
  p_window text default 'minute'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day text := to_char(v_now at time zone 'UTC', 'YYYY-MM-DD');
  v_window text := case
    when lower(coalesce(p_window, 'minute')) in ('minute', 'hour', 'day')
      then lower(coalesce(p_window, 'minute'))
    else 'minute'
  end;
  v_interval interval := case
    when v_window = 'day' then interval '24 hours'
    when v_window = 'hour' then interval '1 hour'
    else interval '60 seconds'
  end;
  v_unlimited boolean := (p_limit is not null and p_limit <= 0);
  v_limit integer := case when v_unlimited then 0 else greatest(coalesce(p_limit, 30), 1) end;
  v_row public.developer_api_usage%rowtype;
  v_win_start timestamptz;
  v_win_count integer;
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

  if v_row.minute_window_start <= (v_now - v_interval) then
    v_win_start := v_now;
    v_win_count := 0;
  else
    v_win_start := v_row.minute_window_start;
    v_win_count := coalesce(v_row.minute_count, 0);
  end if;

  v_reset_at := v_win_start + v_interval;

  if not v_unlimited and v_win_count >= v_limit then
    v_retry_after := greatest(1, ceil(extract(epoch from (v_reset_at - v_now)))::integer);
    update public.developer_api_usage
    set
      minute_window_start = v_win_start,
      minute_count = v_win_count,
      day_key = v_day,
      day_count = v_day_count,
      updated_at = v_now
    where key_id = p_key_id;

    return jsonb_build_object(
      'allowed', false,
      'limit', v_limit,
      'window', v_window,
      'used', v_win_count,
      'remaining', 0,
      'reset_at', v_reset_at,
      'retry_after_seconds', v_retry_after,
      'day_key', v_day,
      'day_count', v_day_count
    );
  end if;

  v_win_count := v_win_count + 1;
  v_day_count := v_day_count + 1;

  update public.developer_api_usage
  set
    user_id = coalesce(p_user_id, user_id),
    minute_window_start = v_win_start,
    minute_count = v_win_count,
    day_key = v_day,
    day_count = v_day_count,
    updated_at = v_now
  where key_id = p_key_id;

  return jsonb_build_object(
    'allowed', true,
    'limit', v_limit,
    'window', v_window,
    'used', v_win_count,
    'remaining', case when v_unlimited then 999999 else greatest(0, v_limit - v_win_count) end,
    'reset_at', v_reset_at,
    'retry_after_seconds', 0,
    'day_key', v_day,
    'day_count', v_day_count
  );
end;
$$;

revoke all on function public.krypton_consume_developer_api_quota(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.krypton_consume_developer_api_quota(uuid, uuid, integer, text) to service_role;

-- 5. Confirm least-privilege grants for tables
revoke insert, update, delete on table public.developer_api_keys from public, anon, authenticated;
revoke insert, update, delete on table public.developer_api_usage from public, anon, authenticated;
revoke insert, update, delete on table public.developer_api_logs from public, anon, authenticated;

-- 6. Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';
