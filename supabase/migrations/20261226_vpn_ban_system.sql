-- ==================================================
-- KRYPTON FF — Persistent & Atomic VPN Strike & Auto-Ban System
-- Provides row-level locked atomic strike counting across Vercel serverless instances.
-- ==================================================

-- 1. Optional enrichment columns on public.users (safe if already present)
alter table public.users
  add column if not exists vpn_strikes integer not null default 0;

alter table public.users
  add column if not exists vpn_banned_at timestamptz;

alter table public.users
  add column if not exists vpn_ban_reason text;

create index if not exists idx_users_status_vpn_strikes
  on public.users (status, vpn_strikes desc)
  where status = 'suspended' or vpn_strikes > 0;

-- 2. Dedicated per-account VPN security records (1 row per user — eliminates shared JSON blob races)
create table if not exists public.vpn_account_records (
  user_id text primary key,
  email text not null default '',
  username text not null default '',
  strikes integer not null default 0 check (strikes >= 0),
  last_strike_at timestamptz,
  last_strike_ip_masked text,
  last_strike_reason text,
  warning_pending_ack boolean not null default false,
  warning_shown_count integer not null default 0 check (warning_shown_count >= 0),
  banned boolean not null default false,
  ban_reason text,
  banned_at timestamptz,
  banned_by text check (banned_by is null or banned_by in ('auto_vpn', 'admin')),
  unbanned_at timestamptz,
  unbanned_by text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_vpn_account_records_banned_updated
  on public.vpn_account_records (banned, updated_at desc);

create index if not exists idx_vpn_account_records_email
  on public.vpn_account_records (lower(email));

alter table public.vpn_account_records enable row level security;

-- 3. Append-only strike event audit history
create table if not exists public.vpn_strike_events (
  id text primary key,
  user_id text not null references public.vpn_account_records (user_id) on delete cascade,
  strike_number integer not null check (strike_number >= 1),
  reason text not null,
  detail text not null default '',
  ip_masked text not null default 'hidden',
  provider text not null default 'unknown',
  event_source text not null default 'request' check (event_source in ('login', 'request')),
  path text,
  method text,
  created_at timestamptz not null default now()
);

create index if not exists idx_vpn_strike_events_user_created
  on public.vpn_strike_events (user_id, created_at desc);

alter table public.vpn_strike_events enable row level security;

-- 4. Atomic strike increment + auto-ban PostgreSQL transaction (prevents concurrent race conditions)
create or replace function public.record_vpn_strike_atomic(
  p_user_id text,
  p_email text,
  p_username text,
  p_reason text,
  p_detail text,
  p_ip_masked text,
  p_provider text,
  p_event_source text default 'request',
  p_path text default null,
  p_method text default null,
  p_max_strikes integer default 3,
  p_dedup_seconds integer default 900,
  p_event_id text default null,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec public.vpn_account_records%rowtype;
  v_max integer := least(greatest(coalesce(p_max_strikes, 3), 2), 10);
  v_dedup integer := least(greatest(coalesce(p_dedup_seconds, 900), 1), 7200);
  v_now timestamptz := coalesce(p_now, now());
  v_source text := case when p_event_source = 'login' then 'login' else 'request' end;
  v_elapsed double precision;
  v_action text := 'logged';
  v_warning boolean := false;
  v_event_id text := coalesce(nullif(btrim(p_event_id), ''), 'stk_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  v_ban_reason text;
begin
  if coalesce(btrim(p_user_id), '') = '' then
    raise exception 'p_user_id is required';
  end if;

  -- Ensure row exists atomically before acquiring FOR UPDATE lock
  insert into public.vpn_account_records (user_id, email, username, updated_at)
  values (
    btrim(p_user_id),
    left(lower(btrim(coalesce(p_email, ''))), 200),
    left(btrim(coalesce(p_username, '')), 120),
    v_now
  )
  on conflict (user_id) do nothing;

  select *
    into v_rec
    from public.vpn_account_records
   where user_id = btrim(p_user_id)
   for update;

  if coalesce(btrim(p_email), '') <> '' then
    v_rec.email := left(lower(btrim(p_email)), 200);
  end if;
  if coalesce(btrim(p_username), '') <> '' then
    v_rec.username := left(btrim(p_username), 120);
  end if;

  -- Already banned: preserve state without inflating strike count
  if v_rec.banned then
    return jsonb_build_object(
      'action', 'banned',
      'deduplicated', true,
      'warning', false,
      'banned', true,
      'strikes', v_rec.strikes,
      'maxStrikes', v_max,
      'banReason', v_rec.ban_reason,
      'bannedAt', v_rec.banned_at,
      'record', to_jsonb(v_rec)
    );
  end if;

  -- Deduplicate burst / duplicate requests within window
  if v_rec.last_strike_at is not null then
    v_elapsed := extract(epoch from (v_now - v_rec.last_strike_at));
    if v_elapsed >= 0 and v_elapsed < v_dedup then
      return jsonb_build_object(
        'action', 'deduplicated',
        'deduplicated', true,
        'warning', v_rec.warning_pending_ack,
        'banned', false,
        'strikes', v_rec.strikes,
        'maxStrikes', v_max,
        'banReason', null,
        'bannedAt', null,
        'record', to_jsonb(v_rec)
      );
    end if;
  end if;

  v_rec.strikes := v_rec.strikes + 1;
  v_rec.last_strike_at := v_now;
  v_rec.last_strike_ip_masked := left(coalesce(nullif(btrim(p_ip_masked), ''), 'hidden'), 80);
  v_rec.last_strike_reason := left(coalesce(nullif(btrim(p_reason), ''), 'VPN'), 40);
  v_rec.updated_at := v_now;

  if v_rec.strikes >= v_max then
    v_ban_reason := 'حظر تلقائي بسبب تكرار استخدام ' || v_rec.last_strike_reason || ' (' || v_rec.strikes || '/' || v_max || ' محاولات)';
    v_rec.banned := true;
    v_rec.banned_at := v_now;
    v_rec.banned_by := 'auto_vpn';
    v_rec.ban_reason := v_ban_reason;
    v_rec.warning_pending_ack := false;
    v_action := 'banned';
  elsif v_rec.strikes >= greatest(1, v_max - 1) then
    v_rec.warning_pending_ack := true;
    v_rec.warning_shown_count := v_rec.warning_shown_count + 1;
    v_warning := true;
    v_action := 'warning';
  end if;

  update public.vpn_account_records
     set email = v_rec.email,
         username = v_rec.username,
         strikes = v_rec.strikes,
         last_strike_at = v_rec.last_strike_at,
         last_strike_ip_masked = v_rec.last_strike_ip_masked,
         last_strike_reason = v_rec.last_strike_reason,
         warning_pending_ack = v_rec.warning_pending_ack,
         warning_shown_count = v_rec.warning_shown_count,
         banned = v_rec.banned,
         ban_reason = v_rec.ban_reason,
         banned_at = v_rec.banned_at,
         banned_by = v_rec.banned_by,
         updated_at = v_rec.updated_at
   where user_id = v_rec.user_id;

  insert into public.vpn_strike_events (
    id, user_id, strike_number, reason, detail, ip_masked, provider, event_source, path, method, created_at
  )
  values (
    v_event_id,
    v_rec.user_id,
    v_rec.strikes,
    v_rec.last_strike_reason,
    left(coalesce(p_detail, ''), 260),
    v_rec.last_strike_ip_masked,
    left(coalesce(nullif(btrim(p_provider), ''), 'unknown'), 60),
    v_source,
    case when p_path is null then null else left(p_path, 200) end,
    case when p_method is null then null else left(p_method, 16) end,
    v_now
  );

  -- Mirror strike count and auto-ban state onto public.users atomically when matching UUID exists
  if v_rec.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if v_rec.banned then
      update public.users
         set status = 'suspended',
             token_version = coalesce(token_version, 1) + 1,
             vpn_strikes = v_rec.strikes,
             vpn_banned_at = v_rec.banned_at,
             vpn_ban_reason = v_rec.ban_reason
       where id = v_rec.user_id::uuid;
    else
      update public.users
         set vpn_strikes = v_rec.strikes
       where id = v_rec.user_id::uuid;
    end if;
  end if;

  return jsonb_build_object(
    'action', v_action,
    'deduplicated', false,
    'warning', v_warning,
    'banned', v_rec.banned,
    'strikes', v_rec.strikes,
    'maxStrikes', v_max,
    'banReason', v_rec.ban_reason,
    'bannedAt', v_rec.banned_at,
    'record', to_jsonb(v_rec)
  );
end;
$$;

-- Lock down direct table access (RLS enabled + no client policies + explicit revoke)
revoke all on table public.vpn_account_records from anon, authenticated;
revoke all on table public.vpn_strike_events from anon, authenticated;

-- Restrict RPC execution to service_role only (never anon/authenticated clients)
revoke all on function public.record_vpn_strike_atomic(text, text, text, text, text, text, text, text, text, text, integer, integer, text, timestamptz) from public;
revoke all on function public.record_vpn_strike_atomic(text, text, text, text, text, text, text, text, text, text, integer, integer, text, timestamptz) from anon;
revoke all on function public.record_vpn_strike_atomic(text, text, text, text, text, text, text, text, text, text, integer, integer, text, timestamptz) from authenticated;
grant execute on function public.record_vpn_strike_atomic(text, text, text, text, text, text, text, text, text, text, integer, integer, text, timestamptz) to service_role;

notify pgrst, 'reload schema';
