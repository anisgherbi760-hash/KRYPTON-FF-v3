-- ==================================================
-- KRYPTON — COMPLETE POSTGRESQL + SUPABASE SCHEMA
-- Dual-Game Gaming Account Checker & Digital Identity (Free Fire & PUBG Mobile)
-- ==================================================

create extension if not exists "pgcrypto";

-- 1. Users Table (Single Source of Truth for Auth, Dual Wallets & Referrals)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  email text not null unique,
  phone text not null,
  favorite_uid text,
  role text not null default 'user' check (role in ('user', 'admin')),
  password_hash text not null,
  full_name text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  email_verified boolean not null default false,
  verification_token_hash text,
  verification_expires_at timestamptz,
  reset_token_hash text,
  reset_expires_at timestamptz,
  auth_provider text not null default 'local' check (auth_provider in ('local', 'supabase', 'google', 'tiktok', 'firebase')),
  terms_accepted_at timestamptz,
  last_login_at timestamptz,
  token_version integer not null default 1,
  password_changed_at timestamptz,
  avatar_url text,
  previous_avatar_url text,
  preferred_language text not null default 'ar' check (preferred_language in ('ar', 'en', 'fr')),
  preferred_theme text not null default 'dark' check (preferred_theme in ('dark', 'light')),
  ff_points integer not null default 0 check (ff_points >= 0),
  pubg_points integer not null default 0 check (pubg_points >= 0),
  referral_code text unique,
  referred_by_user_id uuid references public.users (id) on delete set null,
  referral_context text check (referral_context is null or referral_context in ('freefire', 'pubg')),
  referral_redeemed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.users add column if not exists ff_points integer not null default 0;
alter table public.users add column if not exists pubg_points integer not null default 0;
alter table public.users add column if not exists referral_code text;
alter table public.users add column if not exists referred_by_user_id uuid references public.users (id) on delete set null;
alter table public.users add column if not exists referral_context text;
alter table public.users add column if not exists referral_redeemed_at timestamptz;

create unique index if not exists idx_users_referral_code_unique
  on public.users (upper(btrim(referral_code)))
  where referral_code is not null;

create index if not exists idx_users_email on public.users(email);
create index if not exists idx_users_created_at on public.users(created_at desc);

-- 2. Account Check Logs Table (Free Fire)
create table if not exists public.account_check_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete set null,
  uid text not null,
  region text not null,
  nickname text not null,
  level integer not null,
  success boolean not null default true,
  error_message text,
  checked_at timestamptz not null default now()
);

create index if not exists idx_account_check_logs_checked_at on public.account_check_logs(checked_at desc);
create index if not exists idx_account_check_logs_user_id on public.account_check_logs(user_id);

-- 3. Isolated PUBG Mobile Check Logs Table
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

create index if not exists idx_pubg_check_logs_checked_at on public.pubg_check_logs(checked_at desc);
create index if not exists idx_pubg_check_logs_uid on public.pubg_check_logs(uid);
create index if not exists idx_pubg_check_logs_provider_id on public.pubg_check_logs(provider_id);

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

-- 5. Referrals Table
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

-- 6. KRYPTON DNA Cards Table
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

-- 7. Complaints Table
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_code text not null unique,
  user_id uuid not null references public.users (id) on delete cascade,
  user_email text not null,
  user_name text not null,
  category text not null check (category in ('account_checker', 'pubg_checker', 'dna_card', 'points_referral', 'account_access', 'other')),
  title text not null,
  details text not null,
  order_code text,
  status text not null default 'new' check (status in ('new', 'in_progress', 'replied', 'closed')),
  ai_auto_replied boolean not null default false,
  escalated_to_admin boolean not null default true,
  unread_by_user boolean not null default false,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_complaints_user_id on public.complaints(user_id);
create index if not exists idx_complaints_status on public.complaints(status);
create index if not exists idx_complaints_updated_at on public.complaints(updated_at desc);

-- 8. User Notifications Table
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null check (type in ('complaint_reply', 'points_update', 'referral_bonus', 'system_notice')),
  title text not null,
  body text not null,
  complaint_code text,
  order_code text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_notifications_user_id on public.user_notifications(user_id);
create index if not exists idx_user_notifications_created_at on public.user_notifications(created_at desc);

-- 9. AI Conversations Table
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  session_id text not null unique,
  user_id uuid references public.users (id) on delete set null,
  user_email text,
  turns jsonb not null default '[]'::jsonb,
  escalated_to_admin boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_conversations_updated_at on public.ai_conversations(updated_at desc);

-- 10. Server App Settings Table
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 11. Human Verification & Rate Limits
create table if not exists public.used_challenges (
  nonce text primary key,
  expires_at timestamptz not null default (now() + interval '10 minutes')
);

create table if not exists public.human_challenges (
  id text primary key,
  session_id text not null,
  challenge_type text not null,
  challenge_key_hash text,
  correct_answer_json text not null,
  status text not null default 'active' check (status in ('active', 'verified', 'locked', 'expired', 'revoked', 'used')),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  proof_token_hash text,
  expires_at timestamptz not null,
  verified_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_human_challenges_session_status on public.human_challenges(session_id, status);
create index if not exists idx_human_challenges_expires_at on public.human_challenges(expires_at);

create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  reset_at timestamptz not null
);

-- 12. Admin Allowlist & Audit Logs
create table if not exists public.admin_allowlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  admin_role text not null default 'admin' check (admin_role in ('super_admin', 'admin', 'moderator')),
  permissions jsonb not null default '[]'::jsonb,
  invite_status text not null default 'pending_invite' check (invite_status in ('active', 'pending_invite', 'revoked')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  invite_token_hash text,
  invite_expires_at timestamptz,
  invited_by_email text,
  added_at timestamptz not null default now(),
  accepted_at timestamptz,
  last_login_at timestamptz
);

create index if not exists idx_admin_allowlist_email on public.admin_allowlist(email);

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id text,
  actor_email text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  target_email text,
  details jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at on public.admin_audit_logs(created_at desc);

-- 13. Security Events & Login Audit History
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  message text not null,
  ip_masked text not null,
  raw_ip_hash text,
  method text,
  path text,
  actor_email text,
  user_id uuid references public.users (id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_security_events_created_at on public.security_events(created_at desc);
create index if not exists idx_security_events_category on public.security_events(category);

create table if not exists public.login_attempts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  ip_address text not null,
  success boolean not null default false,
  method text not null check (method in ('password', 'firebase', 'oauth')),
  reason text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_login_attempts_created_at on public.login_attempts(created_at desc);
create index if not exists idx_login_attempts_email on public.login_attempts(email);

-- Storage bucket for user avatars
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

-- Enable RLS
alter table public.users enable row level security;
alter table public.account_check_logs enable row level security;
alter table public.pubg_check_logs enable row level security;
alter table public.point_transactions enable row level security;
alter table public.referrals enable row level security;
alter table public.dna_cards enable row level security;
alter table public.complaints enable row level security;
alter table public.user_notifications enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.app_settings enable row level security;
alter table public.used_challenges enable row level security;
alter table public.human_challenges enable row level security;
alter table public.rate_limits enable row level security;
alter table public.admin_allowlist enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.security_events enable row level security;
alter table public.login_attempts enable row level security;

-- Least-privilege RLS policies (Server accesses via service_role)
drop policy if exists "users_service_role_all" on public.users;
create policy "users_service_role_all" on public.users for all to service_role using (true) with check (true);
drop policy if exists "users_select_own" on public.users;
create policy "users_select_own" on public.users for select to authenticated using (auth.uid() = id);

drop policy if exists "pubg_check_logs_service_role_all" on public.pubg_check_logs;
create policy "pubg_check_logs_service_role_all" on public.pubg_check_logs for all to service_role using (true) with check (true);
drop policy if exists "pubg_check_logs_select_own" on public.pubg_check_logs;
create policy "pubg_check_logs_select_own" on public.pubg_check_logs for select to authenticated using (auth.uid() = user_id);

drop policy if exists "point_transactions_service_role_all" on public.point_transactions;
create policy "point_transactions_service_role_all" on public.point_transactions for all to service_role using (true) with check (true);
drop policy if exists "point_transactions_select_own" on public.point_transactions;
create policy "point_transactions_select_own" on public.point_transactions for select to authenticated using (auth.uid() = user_id);

drop policy if exists "referrals_service_role_all" on public.referrals;
create policy "referrals_service_role_all" on public.referrals for all to service_role using (true) with check (true);
drop policy if exists "referrals_select_participant" on public.referrals;
create policy "referrals_select_participant" on public.referrals for select to authenticated using (auth.uid() = referrer_user_id or auth.uid() = referred_user_id);

drop policy if exists "dna_cards_service_role_all" on public.dna_cards;
create policy "dna_cards_service_role_all" on public.dna_cards for all to service_role using (true) with check (true);
drop policy if exists "dna_cards_select_own" on public.dna_cards;
create policy "dna_cards_select_own" on public.dna_cards for select to authenticated using (auth.uid() = user_id);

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

-- Atomic wallet & referral RPCs (locked down to service_role)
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

-- 14. Web Push Notification Device Subscriptions & Manual Admin Broadcast History
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  fcm_token text not null unique,
  platform text not null default 'web',
  browser text not null default 'unknown',
  is_active boolean not null default true,
  last_failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_id on public.push_subscriptions(user_id);
create index if not exists idx_push_subscriptions_active on public.push_subscriptions(is_active, last_seen_at desc);

create table if not exists public.push_notification_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_key text not null,
  template_id text not null default 'custom_admin',
  title text not null,
  body text not null,
  image_url text,
  click_url text,
  mode text not null default 'broadcast' check (mode in ('broadcast', 'test_device', 'retry')),
  sent_by_email text not null,
  targeted_count integer not null default 0,
  success_count integer not null default 0,
  failure_count integer not null default 0,
  invalidated_count integer not null default 0,
  failed_subscription_ids jsonb not null default '[]'::jsonb,
  status text not null default 'sent' check (status in ('sent', 'partial', 'failed')),
  error_summary text,
  created_at timestamptz not null default now()
);

create index if not exists idx_push_campaigns_created_at on public.push_notification_campaigns(created_at desc);
create index if not exists idx_push_campaigns_key on public.push_notification_campaigns(campaign_key, created_at desc);

alter table public.push_subscriptions enable row level security;
alter table public.push_notification_campaigns enable row level security;

drop policy if exists "push_subscriptions_service_role_all" on public.push_subscriptions;
create policy "push_subscriptions_service_role_all" on public.push_subscriptions for all to service_role using (true) with check (true);
drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions for select to authenticated using (auth.uid() = user_id);
drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "push_notification_campaigns_service_role_all" on public.push_notification_campaigns;
create policy "push_notification_campaigns_service_role_all" on public.push_notification_campaigns for all to service_role using (true) with check (true);

notify pgrst, 'reload schema';
