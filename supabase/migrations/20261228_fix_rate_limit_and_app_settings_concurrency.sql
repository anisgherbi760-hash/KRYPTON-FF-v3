-- ============================================================================
-- KRYPTON FF — PHASE 1 CORRECTIVE MIGRATION (RATE LIMIT & APP_SETTINGS ATOMICITY)
-- Safe, idempotent, and strictly non-destructive.
-- Preserves all existing tables, users, logs, and settings without data loss.
-- Note: Does NOT re-introduce removed points, referrals, or store/topup schemas.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Ensure rate_limits table & strict service_role RLS exist
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;

drop policy if exists "rate_limits_service_role_all" on public.rate_limits;
create policy "rate_limits_service_role_all"
  on public.rate_limits
  for all
  to service_role
  using (true)
  with check (true);

-- 2. Fix check_rate_limit RPC (replace invalid make_secs() with make_interval())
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
  v_limit integer := greatest(coalesce(p_max_requests, 1), 1);
  v_window_secs integer := greatest(coalesce(p_window_seconds, 1), 1);
  v_window interval := make_interval(secs => v_window_secs);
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
    return jsonb_build_object(
      'allowed', true,
      'remaining', v_remaining,
      'reset_in_seconds', v_reset_in
    );
  end if;

  if v_count >= v_limit then
    v_reset_in := greatest(1, extract(epoch from (v_reset_at - v_now))::integer);
    return jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'reset_in_seconds', v_reset_in
    );
  end if;

  v_count := v_count + 1;
  update public.rate_limits
  set count = v_count
  where key = p_key;

  v_remaining := greatest(0, v_limit - v_count);
  v_reset_in := greatest(1, extract(epoch from (v_reset_at - v_now))::integer);
  return jsonb_build_object(
    'allowed', true,
    'remaining', v_remaining,
    'reset_in_seconds', v_reset_in
  );
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- 3. Add optimistic concurrency version column on public.app_settings (non-destructive)
alter table public.app_settings
  add column if not exists version integer not null default 1;

-- 4. Atomic JSONB object subkey merge RPC (prevents lost updates on user_profiles_meta, etc.)
create or replace function public.krypton_merge_app_setting_key(
  p_key text,
  p_subkey text,
  p_subvalue jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current jsonb;
  v_next jsonb;
  v_version integer;
begin
  if coalesce(btrim(p_key), '') = '' or coalesce(btrim(p_subkey), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_KEY');
  end if;

  if p_subkey in ('__proto__', 'constructor', 'prototype') then
    return jsonb_build_object('ok', false, 'error', 'FORBIDDEN_SUBKEY');
  end if;

  insert into public.app_settings (key, value, updated_at, version)
  values (p_key, '{}'::jsonb, now(), 1)
  on conflict (key) do nothing;

  select value, version into v_current, v_version
  from public.app_settings
  where key = p_key
  for update;

  if v_current is null or jsonb_typeof(v_current) <> 'object' then
    v_current := '{}'::jsonb;
  end if;

  v_next := jsonb_set(v_current, array[p_subkey], coalesce(p_subvalue, 'null'::jsonb), true);
  v_version := coalesce(v_version, 1) + 1;

  update public.app_settings
  set value = v_next, updated_at = now(), version = v_version
  where key = p_key;

  return jsonb_build_object('ok', true, 'version', v_version, 'value', v_next);
end;
$$;

revoke all on function public.krypton_merge_app_setting_key(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.krypton_merge_app_setting_key(text, text, jsonb) to service_role;

-- 5. Atomic JSONB array prepend RPC (prevents cold-start wipe & lost log entries)
create or replace function public.krypton_prepend_app_setting_list(
  p_key text,
  p_item jsonb,
  p_max_items integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current jsonb;
  v_next jsonb;
  v_version integer;
  v_limit integer := least(greatest(coalesce(p_max_items, 100), 1), 500);
begin
  if coalesce(btrim(p_key), '') = '' or p_item is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ARGS');
  end if;

  insert into public.app_settings (key, value, updated_at, version)
  values (p_key, '[]'::jsonb, now(), 1)
  on conflict (key) do nothing;

  select value, version into v_current, v_version
  from public.app_settings
  where key = p_key
  for update;

  if v_current is null or jsonb_typeof(v_current) <> 'array' then
    v_current := '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
  into v_next
  from (
    select 0 as ord, p_item as elem
    union all
    select ord::integer as ord, val as elem
    from jsonb_array_elements(v_current) with ordinality as t(val, ord)
    limit greatest(v_limit - 1, 0)
  ) s;

  v_version := coalesce(v_version, 1) + 1;

  update public.app_settings
  set value = v_next, updated_at = now(), version = v_version
  where key = p_key;

  return jsonb_build_object('ok', true, 'version', v_version, 'value', v_next);
end;
$$;

revoke all on function public.krypton_prepend_app_setting_list(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.krypton_prepend_app_setting_list(text, jsonb, integer) to service_role;

-- 6. Atomic Compare-And-Set RPC for full-document settings (providers, VPN state, AI settings)
create or replace function public.krypton_compare_and_set_app_setting(
  p_key text,
  p_expected_version integer,
  p_value jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current_value jsonb;
  v_current_version integer;
  v_next_version integer;
begin
  if coalesce(btrim(p_key), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_KEY');
  end if;

  select value, version into v_current_value, v_current_version
  from public.app_settings
  where key = p_key
  for update;

  if not found then
    if p_expected_version is not null and p_expected_version > 0 then
      return jsonb_build_object('ok', false, 'conflict', true, 'version', 0, 'value', null);
    end if;

    insert into public.app_settings (key, value, updated_at, version)
    values (p_key, coalesce(p_value, '{}'::jsonb), now(), 1)
    on conflict (key) do nothing;

    select value, version into v_current_value, v_current_version
    from public.app_settings
    where key = p_key
    for update;

    if v_current_version is null then
      return jsonb_build_object('ok', false, 'conflict', true, 'version', 0, 'value', null);
    end if;

    if p_expected_version is not null and p_expected_version = 0 then
      return jsonb_build_object('ok', true, 'conflict', false, 'version', v_current_version, 'value', coalesce(p_value, '{}'::jsonb));
    end if;
  end if;

  if p_expected_version is not null and coalesce(v_current_version, 1) <> p_expected_version then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'version', coalesce(v_current_version, 1),
      'value', v_current_value
    );
  end if;

  v_next_version := coalesce(v_current_version, 1) + 1;

  update public.app_settings
  set value = coalesce(p_value, '{}'::jsonb), updated_at = now(), version = v_next_version
  where key = p_key;

  return jsonb_build_object(
    'ok', true,
    'conflict', false,
    'version', v_next_version,
    'value', coalesce(p_value, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.krypton_compare_and_set_app_setting(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.krypton_compare_and_set_app_setting(text, integer, jsonb) to service_role;

notify pgrst, 'reload schema';
