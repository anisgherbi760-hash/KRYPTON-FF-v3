-- ============================================================================
-- KRYPTON — SAFE & IDEMPOTENT SUPABASE SCHEMA, RLS & STORAGE REPAIR MIGRATION
-- Target Project: myxmjbflurvcqptizjgd.supabase.co
-- Safe to run multiple times in Supabase SQL Editor.
-- Preserves all existing users, existing tables, and historical data.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. ENSURE PROFILE, WALLET & REFERRAL COLUMNS ON public.users (NON-DESTRUCTIVE)
-- ============================================================================
alter table public.users add column if not exists full_name text;
alter table public.users add column if not exists favorite_uid text;
alter table public.users add column if not exists avatar_url text;
alter table public.users add column if not exists previous_avatar_url text;
alter table public.users add column if not exists preferred_language text default 'ar';
alter table public.users add column if not exists preferred_theme text default 'dark';
alter table public.users add column if not exists token_version integer not null default 1;
alter table public.users add column if not exists password_changed_at timestamptz;
alter table public.users add column if not exists ff_points integer not null default 0;
alter table public.users add column if not exists pubg_points integer not null default 0;
alter table public.users add column if not exists referral_code text;
alter table public.users add column if not exists referred_by_user_id uuid references public.users (id) on delete set null;
alter table public.users add column if not exists referral_context text;
alter table public.users add column if not exists referral_redeemed_at timestamptz;

do $$
begin
  alter table public.users drop constraint if exists users_ff_points_non_negative;
  alter table public.users add constraint users_ff_points_non_negative check (ff_points >= 0);

  alter table public.users drop constraint if exists users_pubg_points_non_negative;
  alter table public.users add constraint users_pubg_points_non_negative check (pubg_points >= 0);

  alter table public.users drop constraint if exists users_referral_context_check;
  alter table public.users add constraint users_referral_context_check
    check (referral_context is null or referral_context in ('freefire', 'pubg'));
exception when others then
  null;
end $$;

create unique index if not exists idx_users_referral_code_unique
  on public.users (upper(btrim(referral_code)))
  where referral_code is not null;

-- Backfill deterministic referral codes only for existing rows missing one
update public.users
set referral_code = 'KRP-' || upper(substr(replace(id::text, '-', ''), 1, 6))
where referral_code is null or btrim(referral_code) = '';

-- ============================================================================
-- 2. CREATE MISSING TABLE 1: public.pubg_check_logs
-- ============================================================================
create table if not exists public.pubg_check_logs (
  id uuid primary key default gen_random_uuid(),
  game text not null default 'pubg' check (game = 'pubg'),
  provider_id text,
  provider_name text,
  user_id uuid references public.users (id) on delete set null,
  uid text not null,
  region text not null default 'AUTO',
  nickname text not null default 'Unknown',
  level integer not null default 0 check (level >= 0),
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

create index if not exists idx_pubg_check_logs_user_id
  on public.pubg_check_logs (user_id);

-- ============================================================================
-- 3. CREATE MISSING TABLE 2: public.point_transactions
-- ============================================================================
create table if not exists public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  game text not null check (game in ('freefire', 'pubg')),
  amount integer not null check (amount <> 0),
  balance_after integer not null check (balance_after >= 0),
  tx_type text not null check (tx_type in ('referral_bonus', 'dna_generation', 'admin_credit', 'admin_debit', 'signup_bonus')),
  description text not null,
  reference_id text,
  idempotency_key text not null unique,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_point_transactions_user_id
  on public.point_transactions (user_id, created_at desc);

create index if not exists idx_point_transactions_game
  on public.point_transactions (game, created_at desc);

-- ============================================================================
-- 4. CREATE MISSING TABLE 3: public.referrals
-- ============================================================================
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references public.users (id) on delete cascade,
  referred_user_id uuid not null unique references public.users (id) on delete cascade,
  referral_code text not null,
  game_context text not null default 'freefire' check (game_context in ('freefire', 'pubg')),
  bonus_points integer not null default 10 check (bonus_points > 0),
  created_at timestamptz not null default now(),
  constraint referrals_no_self_referral check (referrer_user_id <> referred_user_id)
);

create index if not exists idx_referrals_referrer
  on public.referrals (referrer_user_id, created_at desc);

-- ============================================================================
-- 5. CREATE MISSING TABLE 4: public.dna_cards
-- ============================================================================
create table if not exists public.dna_cards (
  id uuid primary key default gen_random_uuid(),
  certificate_code text not null unique,
  user_id uuid not null references public.users (id) on delete cascade,
  game text not null check (game in ('freefire', 'pubg')),
  uid text not null,
  nickname text not null,
  region text not null default 'AUTO',
  level integer,
  rank text,
  guild_or_clan text,
  points_cost integer not null default 5 check (points_cost >= 0),
  idempotency_key text not null unique,
  profile_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_dna_cards_user_id
  on public.dna_cards (user_id, created_at desc);

create index if not exists idx_dna_cards_game
  on public.dna_cards (game, created_at desc);

-- ============================================================================
-- 6. SAFELY UPDATE COMPLAINTS & NOTIFICATIONS CHECK CONSTRAINTS (NO DROPS)
-- ============================================================================
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'complaints') then
    update public.complaints
    set category = 'other'
    where category not in ('account_checker', 'pubg_checker', 'dna_card', 'points_referral', 'account_access', 'other');

    alter table public.complaints drop constraint if exists complaints_category_check;
    alter table public.complaints add constraint complaints_category_check
      check (category in ('account_checker', 'pubg_checker', 'dna_card', 'points_referral', 'account_access', 'other'));
  end if;

  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'user_notifications') then
    update public.user_notifications
    set type = 'system_notice'
    where type not in ('complaint_reply', 'points_update', 'referral_bonus', 'system_notice');

    alter table public.user_notifications drop constraint if exists user_notifications_type_check;
    alter table public.user_notifications add constraint user_notifications_type_check
      check (type in ('complaint_reply', 'points_update', 'referral_bonus', 'system_notice'));
  end if;
exception when others then
  null;
end $$;

-- ============================================================================
-- 7. ATOMIC WALLET & REFERRAL RPC FUNCTIONS (LOCKED DOWN TO service_role)
-- ============================================================================
create or replace function public.krypton_apply_point_tx(
  p_user_id uuid,
  p_game text,
  p_amount integer,
  p_tx_type text,
  p_description text,
  p_reference_id text default null,
  p_idempotency_key text default null,
  p_created_by text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing public.point_transactions%rowtype;
  v_user public.users%rowtype;
  v_current_balance integer;
  v_next_balance integer;
  v_tx public.point_transactions%rowtype;
  v_key text;
begin
  if p_game not in ('freefire', 'pubg') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_GAME');
  end if;
  if p_amount = 0 then
    return jsonb_build_object('ok', false, 'error', 'ZERO_AMOUNT');
  end if;

  v_key := coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text);

  select * into v_existing
  from public.point_transactions
  where idempotency_key = v_key
  limit 1;

  if found then
    select * into v_user from public.users where id = p_user_id;
    return jsonb_build_object(
      'ok', true,
      'idempotent_replay', true,
      'transaction_id', v_existing.id,
      'balance_after', v_existing.balance_after,
      'ff_points', coalesce(v_user.ff_points, 0),
      'pubg_points', coalesce(v_user.pubg_points, 0)
    );
  end if;

  select * into v_user
  from public.users
  where id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'USER_NOT_FOUND');
  end if;

  if p_game = 'freefire' then
    v_current_balance := coalesce(v_user.ff_points, 0);
  else
    v_current_balance := coalesce(v_user.pubg_points, 0);
  end if;

  v_next_balance := v_current_balance + p_amount;
  if v_next_balance < 0 then
    return jsonb_build_object(
      'ok', false,
      'error', 'INSUFFICIENT_POINTS',
      'current_balance', v_current_balance,
      'ff_points', coalesce(v_user.ff_points, 0),
      'pubg_points', coalesce(v_user.pubg_points, 0)
    );
  end if;

  if p_game = 'freefire' then
    update public.users set ff_points = v_next_balance where id = p_user_id;
  else
    update public.users set pubg_points = v_next_balance where id = p_user_id;
  end if;

  insert into public.point_transactions (
    user_id, game, amount, balance_after, tx_type, description, reference_id, idempotency_key, created_by
  )
  values (
    p_user_id, p_game, p_amount, v_next_balance, p_tx_type, p_description, p_reference_id, v_key, p_created_by
  )
  returning * into v_tx;

  select * into v_user from public.users where id = p_user_id;

  return jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'transaction_id', v_tx.id,
    'balance_after', v_next_balance,
    'ff_points', coalesce(v_user.ff_points, 0),
    'pubg_points', coalesce(v_user.pubg_points, 0)
  );
end;
$$;

revoke all on function public.krypton_apply_point_tx(uuid, text, integer, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.krypton_apply_point_tx(uuid, text, integer, text, text, text, text, text) to service_role;

create or replace function public.krypton_redeem_referral(
  p_referred_user_id uuid,
  p_referral_code text,
  p_game_context text default 'freefire',
  p_bonus_points integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_referral_code, '')));
  v_referred public.users%rowtype;
  v_referrer public.users%rowtype;
  v_game text := case when p_game_context = 'pubg' then 'pubg' else 'freefire' end;
  v_bonus integer := greatest(coalesce(p_bonus_points, 10), 1);
  v_next_balance integer;
  v_ref_id uuid;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REFERRAL_CODE');
  end if;

  select * into v_referred
  from public.users
  where id = p_referred_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'USER_NOT_FOUND');
  end if;

  if v_referred.referred_by_user_id is not null or exists (
    select 1 from public.referrals where referred_user_id = p_referred_user_id
  ) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_REFERRED');
  end if;

  select * into v_referrer
  from public.users
  where upper(btrim(referral_code)) = v_code
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'REFERRAL_CODE_NOT_FOUND');
  end if;

  if v_referrer.id = v_referred.id then
    return jsonb_build_object('ok', false, 'error', 'SELF_REFERRAL_BLOCKED');
  end if;

  if v_game = 'freefire' then
    v_next_balance := coalesce(v_referred.ff_points, 0) + v_bonus;
    update public.users
    set
      ff_points = v_next_balance,
      referred_by_user_id = v_referrer.id,
      referral_context = v_game,
      referral_redeemed_at = now()
    where id = v_referred.id;
  else
    v_next_balance := coalesce(v_referred.pubg_points, 0) + v_bonus;
    update public.users
    set
      pubg_points = v_next_balance,
      referred_by_user_id = v_referrer.id,
      referral_context = v_game,
      referral_redeemed_at = now()
    where id = v_referred.id;
  end if;

  insert into public.referrals (
    referrer_user_id, referred_user_id, referral_code, game_context, bonus_points
  )
  values (
    v_referrer.id, v_referred.id, v_referrer.referral_code, v_game, v_bonus
  )
  returning id into v_ref_id;

  insert into public.point_transactions (
    user_id, game, amount, balance_after, tx_type, description, reference_id, idempotency_key, created_by
  )
  values (
    v_referred.id,
    v_game,
    v_bonus,
    v_next_balance,
    'referral_bonus',
    'Welcome referral bonus (' || v_referrer.referral_code || ')',
    v_ref_id::text,
    'referral:' || v_referred.id::text,
    v_referrer.email
  );

  select * into v_referred from public.users where id = v_referred.id;

  return jsonb_build_object(
    'ok', true,
    'referral_id', v_ref_id,
    'referrer_user_id', v_referrer.id,
    'game', v_game,
    'bonus_points', v_bonus,
    'ff_points', coalesce(v_referred.ff_points, 0),
    'pubg_points', coalesce(v_referred.pubg_points, 0)
  );
end;
$$;

revoke all on function public.krypton_redeem_referral(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.krypton_redeem_referral(uuid, text, text, integer) to service_role;

-- ============================================================================
-- 8. ROW LEVEL SECURITY (RLS) & LEAST-PRIVILEGE POLICIES
-- ============================================================================
alter table public.users enable row level security;
alter table public.pubg_check_logs enable row level security;
alter table public.point_transactions enable row level security;
alter table public.referrals enable row level security;
alter table public.dna_cards enable row level security;

-- public.users policies
drop policy if exists "users_service_role_all" on public.users;
create policy "users_service_role_all"
  on public.users
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "users_select_own" on public.users;
create policy "users_select_own"
  on public.users
  for select
  to authenticated
  using (auth.uid() = id);

-- public.pubg_check_logs policies
drop policy if exists "pubg_check_logs_service_role_all" on public.pubg_check_logs;
create policy "pubg_check_logs_service_role_all"
  on public.pubg_check_logs
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "pubg_check_logs_select_own" on public.pubg_check_logs;
create policy "pubg_check_logs_select_own"
  on public.pubg_check_logs
  for select
  to authenticated
  using (auth.uid() = user_id);

-- public.point_transactions policies
drop policy if exists "point_transactions_service_role_all" on public.point_transactions;
create policy "point_transactions_service_role_all"
  on public.point_transactions
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "point_transactions_select_own" on public.point_transactions;
create policy "point_transactions_select_own"
  on public.point_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- public.referrals policies
drop policy if exists "referrals_service_role_all" on public.referrals;
create policy "referrals_service_role_all"
  on public.referrals
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "referrals_select_participant" on public.referrals;
create policy "referrals_select_participant"
  on public.referrals
  for select
  to authenticated
  using (auth.uid() = referrer_user_id or auth.uid() = referred_user_id);

-- public.dna_cards policies
drop policy if exists "dna_cards_service_role_all" on public.dna_cards;
create policy "dna_cards_service_role_all"
  on public.dna_cards
  for all
  to service_role
  using (true)
  with check (true);

drop policy if exists "dna_cards_select_own" on public.dna_cards;
create policy "dna_cards_select_own"
  on public.dna_cards
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================================
-- 9. STORAGE BUCKET ('user-avatars') & STORAGE OBJECT POLICIES
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'user-avatars',
  'user-avatars',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  drop policy if exists "user_avatars_service_role_all" on storage.objects;
  create policy "user_avatars_service_role_all"
    on storage.objects
    for all
    to service_role
    using (bucket_id = 'user-avatars')
    with check (bucket_id = 'user-avatars');
exception when others then
  raise notice 'Skipped storage.objects policy setup (%): service_role already bypasses storage RLS.', sqlerrm;
end $$;

-- ============================================================================
-- 10. RELOAD POSTGREST SCHEMA CACHE
-- ============================================================================
notify pgrst, 'reload schema';
