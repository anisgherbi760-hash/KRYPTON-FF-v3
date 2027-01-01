-- ============================================================================
-- KRYPTON FF — UNLIMITED API KEYS (rate_limit = 0) & RATE LIMIT WINDOWS
-- Safe, idempotent migration expanding developer_api_keys for minute/hour/day
-- windows and unlimited keys (0 = open).
-- ============================================================================

alter table public.developer_api_keys
  drop constraint if exists developer_api_keys_rate_limit_per_minute_check;

alter table public.developer_api_keys
  add constraint developer_api_keys_rate_limit_per_minute_check
  check (rate_limit_per_minute >= 0);

alter table public.developer_api_keys
  add column if not exists rate_limit_window text not null default 'minute';

alter table public.developer_api_keys
  drop constraint if exists developer_api_keys_rate_limit_window_check;

alter table public.developer_api_keys
  add constraint developer_api_keys_rate_limit_window_check
  check (rate_limit_window in ('minute', 'hour', 'day'));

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
  v_unlimited boolean := (p_limit is not null and p_limit <= 0);
  v_limit integer := case when v_unlimited then 0 else greatest(coalesce(p_limit, 30), 1) end;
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

  if not v_unlimited and v_min_count >= v_limit then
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
    'remaining', case when v_unlimited then 999999 else greatest(0, v_limit - v_min_count) end,
    'reset_at', v_reset_at,
    'retry_after_seconds', 0,
    'day_key', v_day,
    'day_count', v_day_count
  );
end;
$$;

revoke all on function public.krypton_consume_developer_api_quota(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.krypton_consume_developer_api_quota(uuid, uuid, integer) to service_role;

notify pgrst, 'reload schema';
