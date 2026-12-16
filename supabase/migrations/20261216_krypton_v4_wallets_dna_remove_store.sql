-- ==================================================
-- KRYPTON v4 MIGRATION:
--   1. Archive store tables cleanly before dropping (reversible)
--   2. Migrate legacy complaints/notifications enums safely
--   3. Add Independent Free Fire & PUBG Point Wallets + Referrals + DNA Cards
--   4. Atomic PL/pgSQL RPCs with row locks & idempotency
-- ==================================================

-- 1. Archive Store Data Before Removing Store Tables (zero data loss)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'diamond_packages') then
    execute 'create table if not exists public._archived_diamond_packages as select * from public.diamond_packages';
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'topup_orders') then
    execute 'create table if not exists public._archived_topup_orders as select * from public.topup_orders';
  end if;
end $$;

drop table if exists public.topup_orders cascade;
drop table if exists public.diamond_packages cascade;

-- 2. Extend public.users with Independent Wallets & Referral Tracking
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
exception when others then null;
end $$;

create unique index if not exists idx_users_referral_code_unique
  on public.users (upper(btrim(referral_code)))
  where referral_code is not null;

-- Backfill missing referral codes deterministically for existing users
update public.users
set referral_code = 'KRP-' || upper(substr(replace(id::text, '-', ''), 1, 6))
where referral_code is null or btrim(referral_code) = '';

-- 3. Safely Migrate Complaints & Notifications Constraints
update public.complaints
set category = 'other'
where category in ('payment_verification', 'diamond_delivery');

do $$
begin
  alter table public.complaints drop constraint if exists complaints_category_check;
  alter table public.complaints add constraint complaints_category_check
    check (category in ('account_checker', 'pubg_checker', 'dna_card', 'points_referral', 'account_access', 'other'));
exception when others then null;
end $$;

update public.user_notifications
set type = 'system_notice'
where type = 'order_update';

do $$
begin
  alter table public.user_notifications drop constraint if exists user_notifications_type_check;
  alter table public.user_notifications add constraint user_notifications_type_check
    check (type in ('complaint_reply', 'points_update', 'referral_bonus', 'system_notice'));
exception when others then null;
end $$;

-- 4. Independent Point Transactions Ledger (Strictly Isolated Per Game)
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

create index if not exists idx_point_transactions_user_id on public.point_transactions(user_id, created_at desc);
create index if not exists idx_point_transactions_game on public.point_transactions(game, created_at desc);

-- 5. Referrals Table (One Referral Per Registered Account, Anti-Self-Referral)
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

create index if not exists idx_referrals_referrer on public.referrals(referrer_user_id, created_at desc);

-- 6. KRYPTON DNA Cards Table (Idempotent Generation Certificates)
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

create index if not exists idx_dna_cards_user_id on public.dna_cards(user_id, created_at desc);
create index if not exists idx_dna_cards_game on public.dna_cards(game, created_at desc);

-- Enable RLS (Server accesses via service_role)
alter table public.point_transactions enable row level security;
alter table public.referrals enable row level security;
alter table public.dna_cards enable row level security;

-- 7. Atomic Wallet Transaction RPC (Prevents negative balances & duplicate charges)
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

-- 8. Atomic Referral Redemption RPC
create or replace function public.krypton_redeem_referral(
  p_referred_user_id uuid,
  p_referral_code text,
  p_game_context text default 'freefire',
  p_bonus_points integer default 10
)
returns jsonb
language plpgsql
security definer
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

notify pgrst, 'reload schema';
