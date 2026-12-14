-- ==================================================
-- KRYPTON FF — COMPLETE POSTGRESQL + SUPABASE SCHEMA
-- Target Market: Algeria (DZD) — Flexy Ooredoo Manual Verification
-- ==================================================

create extension if not exists "pgcrypto";

-- 1. Users Table (Single Source of Truth for Auth)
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
  created_at timestamptz not null default now()
);

alter table public.users add column if not exists full_name text;
alter table public.users add column if not exists status text not null default 'active';
alter table public.users add column if not exists terms_accepted_at timestamptz;
alter table public.users add column if not exists last_login_at timestamptz;
alter table public.users add column if not exists token_version integer not null default 1;
alter table public.users add column if not exists password_changed_at timestamptz;
alter table public.users add column if not exists avatar_url text;
alter table public.users add column if not exists previous_avatar_url text;
alter table public.users add column if not exists preferred_language text not null default 'ar';
alter table public.users add column if not exists preferred_theme text not null default 'dark';

do $$
begin
  alter table public.users drop constraint if exists users_role_check;
  alter table public.users add constraint users_role_check
    check (role in ('user', 'admin'));
exception when others then
  null;
end $$;

do $$
begin
  alter table public.users drop constraint if exists users_auth_provider_check;
  alter table public.users add constraint users_auth_provider_check
    check (auth_provider in ('local', 'supabase', 'google', 'tiktok', 'firebase'));
exception when others then
  null;
end $$;

create index if not exists idx_users_email on public.users(email);
create index if not exists idx_users_created_at on public.users(created_at desc);

-- Legacy Profiles Table (kept for backward compatibility if Supabase Auth is also used)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  phone text not null,
  favorite_uid text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_created_at on public.profiles(created_at desc);

-- 2. Diamond Packages Table
create table if not exists public.diamond_packages (
  id text primary key,
  name text not null,
  category text not null check (category in ('diamonds', 'membership', 'pass')),
  diamonds integer not null,
  bonus_diamonds integer not null default 0,
  price_dzd integer not null,
  delivery_eta text not null,
  popular boolean not null default false,
  active boolean not null default true
);

-- Seed Official DZD Diamond Packages (100 Diamonds = 270 DZD)
insert into public.diamond_packages (id, name, category, diamonds, bonus_diamonds, price_dzd, delivery_eta, popular, active)
values
  ('ff-100', '100 Diamonds', 'diamonds', 100, 0, 270, 'Manual Verification (5–15 min)', true, true),
  ('ff-310', '310 + 31 Diamonds', 'diamonds', 310, 31, 790, 'Manual Verification (5–15 min)', false, true),
  ('ff-520', '520 + 52 Diamonds', 'diamonds', 520, 52, 1290, 'Manual Verification (5–15 min)', true, true),
  ('ff-1060', '1,060 + 106 Diamonds', 'diamonds', 1060, 106, 2490, 'Manual Verification (5–20 min)', false, true),
  ('ff-2180', '2,180 + 218 Diamonds', 'diamonds', 2180, 218, 4890, 'Manual Verification (5–20 min)', false, true),
  ('ff-5600', '5,600 + 560 Diamonds', 'diamonds', 5600, 560, 11900, 'Manual Verification (10–30 min)', false, true),
  ('ff-weekly', 'Weekly Membership', 'membership', 450, 0, 430, 'Manual Verification (5–15 min)', false, true),
  ('ff-monthly', 'Monthly Membership', 'membership', 2600, 0, 2050, 'Manual Verification (5–20 min)', false, true),
  ('ff-booyah', 'Booyah Pass Card', 'pass', 500, 0, 1090, 'Manual Verification (5–15 min)', false, true)
on conflict (id) do nothing;

-- 3. Top-Up Orders Table (Flexy Ooredoo Manual Verification)
create table if not exists public.topup_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  user_id uuid references public.users (id) on delete set null,
  player_uid text not null,
  player_nickname text not null,
  region text not null,
  package_id text not null references public.diamond_packages (id),
  total_diamonds integer not null,
  amount_dzd integer not null,
  payment_method text not null default 'flexy_ooredoo' check (payment_method in ('flexy_ooredoo')),
  payment_reference text not null,
  proof_url text,
  customer_phone text not null,
  status text not null default 'awaiting_verification' check (status in ('awaiting_verification', 'completed', 'rejected')),
  admin_note text,
  verified_by_admin_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.topup_orders add column if not exists verified_by_admin_at timestamptz;

-- Migrate legacy foreign keys referencing public.profiles to public.users safely
do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'topup_orders' and constraint_name = 'topup_orders_user_id_fkey'
  ) then
    alter table public.topup_orders drop constraint topup_orders_user_id_fkey;
  end if;
  alter table public.topup_orders
    add constraint topup_orders_user_id_fkey foreign key (user_id) references public.users (id) on delete set null;
exception when others then
  null;
end $$;

-- Enforce UNIQUE active payment_reference (case-insensitive, trimmed)
create unique index if not exists idx_topup_orders_payment_reference_unique
  on public.topup_orders (lower(btrim(payment_reference)))
  where (status <> 'rejected');

create index if not exists idx_topup_orders_user_id on public.topup_orders(user_id);
create index if not exists idx_topup_orders_status on public.topup_orders(status);
create index if not exists idx_topup_orders_created_at on public.topup_orders(created_at desc);

-- 4. Account Check Logs Table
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

alter table public.account_check_logs add column if not exists user_id uuid references public.users (id) on delete set null;
alter table public.account_check_logs add column if not exists success boolean not null default true;
alter table public.account_check_logs add column if not exists error_message text;

create index if not exists idx_account_check_logs_checked_at on public.account_check_logs(checked_at desc);
create index if not exists idx_account_check_logs_user_id on public.account_check_logs(user_id);

-- 4b. Isolated PUBG Mobile Check Logs Table (separate from Free Fire)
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

-- 5. Complaints Table
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  complaint_code text not null unique,
  user_id uuid not null references public.users (id) on delete cascade,
  user_email text not null,
  user_name text not null,
  category text not null check (category in ('payment_verification', 'diamond_delivery', 'account_checker', 'account_access', 'other')),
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

do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'complaints' and constraint_name = 'complaints_user_id_fkey'
  ) then
    alter table public.complaints drop constraint complaints_user_id_fkey;
  end if;
  alter table public.complaints
    add constraint complaints_user_id_fkey foreign key (user_id) references public.users (id) on delete cascade;
exception when others then
  null;
end $$;

create index if not exists idx_complaints_user_id on public.complaints(user_id);
create index if not exists idx_complaints_status on public.complaints(status);
create index if not exists idx_complaints_updated_at on public.complaints(updated_at desc);

-- 6. User Notifications Table
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null check (type in ('complaint_reply', 'order_update', 'system_notice')),
  title text not null,
  body text not null,
  complaint_code text,
  order_code text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'user_notifications' and constraint_name = 'user_notifications_user_id_fkey'
  ) then
    alter table public.user_notifications drop constraint user_notifications_user_id_fkey;
  end if;
  alter table public.user_notifications
    add constraint user_notifications_user_id_fkey foreign key (user_id) references public.users (id) on delete cascade;
exception when others then
  null;
end $$;

create index if not exists idx_user_notifications_user_id on public.user_notifications(user_id);
create index if not exists idx_user_notifications_created_at on public.user_notifications(created_at desc);

-- 7. AI Conversations Table
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  session_id text not null unique,
  user_id uuid references public.users (id) on delete set null,
  user_email text,
  turns jsonb not null default '[]'::jsonb,
  escalated_to_admin boolean not null default false,
  updated_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public' and table_name = 'ai_conversations' and constraint_name = 'ai_conversations_user_id_fkey'
  ) then
    alter table public.ai_conversations drop constraint ai_conversations_user_id_fkey;
  end if;
  alter table public.ai_conversations
    add constraint ai_conversations_user_id_fkey foreign key (user_id) references public.users (id) on delete set null;
exception when others then
  null;
end $$;

create index if not exists idx_ai_conversations_updated_at on public.ai_conversations(updated_at desc);

-- 8. Server App Settings Table (Admin Provider & AI Settings, service_role only)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 9. Used Human Verification Challenge Nonces (Legacy Replay Protection)
create table if not exists public.used_challenges (
  nonce text primary key,
  expires_at timestamptz not null default (now() + interval '10 minutes')
);

create index if not exists idx_used_challenges_expires_at on public.used_challenges(expires_at);

-- 9b. Server-Persisted KRYPTON HUMAN CHECK Challenges (service_role only)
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

alter table public.human_challenges add column if not exists challenge_key_hash text;

create index if not exists idx_human_challenges_session_status on public.human_challenges(session_id, status);
create index if not exists idx_human_challenges_expires_at on public.human_challenges(expires_at);

-- 10. Distributed Rate Limits Table & Atomic RPC
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 1,
  reset_at timestamptz not null
);

-- 11. Protected Admin Allowlist (Server-side RBAC, Email-Verified Admins Only)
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

-- 12. Immutable Admin Audit Logs (Append-only)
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

-- 13. Security Events & Login Audit History (service_role only via RLS)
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

create or replace function public.check_rate_limit(
  p_key text,
  p_max_requests integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_now timestamptz := now();
  v_reset_at timestamptz := v_now + make_interval(secs => greatest(p_window_seconds, 1));
  v_count integer;
  v_current_reset timestamptz;
begin
  insert into public.rate_limits (key, count, reset_at)
  values (p_key, 1, v_reset_at)
  on conflict (key) do update
    set
      count = case
        when public.rate_limits.reset_at <= v_now then 1
        else public.rate_limits.count + 1
      end,
      reset_at = case
        when public.rate_limits.reset_at <= v_now then v_reset_at
        else public.rate_limits.reset_at
      end
  returning count, reset_at into v_count, v_current_reset;

  return jsonb_build_object(
    'allowed', v_count <= p_max_requests,
    'remaining', greatest(p_max_requests - v_count, 0),
    'reset_in_seconds', greatest(ceil(extract(epoch from (v_current_reset - v_now)))::integer, 1)
  );
end;
$$;

-- ==================================================
-- STORAGE CONFIGURATION
-- ==================================================

insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('user-avatars', 'user-avatars', false)
on conflict (id) do nothing;

-- ==================================================
-- ROW LEVEL SECURITY (RLS)
-- ==================================================

alter table public.users enable row level security;
alter table public.profiles enable row level security;
alter table public.diamond_packages enable row level security;
alter table public.topup_orders enable row level security;
alter table public.account_check_logs enable row level security;
alter table public.pubg_check_logs enable row level security;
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

-- Policies (idempotent: safe to re-run)
drop policy if exists "Public read active packages" on public.diamond_packages;
create policy "Public read active packages"
  on public.diamond_packages for select
  using (active = true);

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id and role = 'user');

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "Users read own orders" on public.topup_orders;
create policy "Users read own orders"
  on public.topup_orders for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own orders" on public.topup_orders;
create policy "Users insert own orders"
  on public.topup_orders for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own complaints" on public.complaints;
create policy "Users manage own complaints"
  on public.complaints for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own complaints" on public.complaints;
create policy "Users insert own complaints"
  on public.complaints for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users read own notifications" on public.user_notifications;
create policy "Users read own notifications"
  on public.user_notifications for select
  using (auth.uid() = user_id);

drop policy if exists "Users update own notifications" on public.user_notifications;
create policy "Users update own notifications"
  on public.user_notifications for update
  using (auth.uid() = user_id);

-- Storage bucket policies for payment-proofs (private: server service_role access only)
drop policy if exists "Authenticated users upload payment proofs" on storage.objects;
drop policy if exists "Authenticated users read own payment proofs" on storage.objects;

-- Refresh PostgREST schema cache after DDL execution
notify pgrst, 'reload schema';
