-- ============================================================================
-- KRYPTON FF — Standalone Idempotent Migration for public.users
-- Purpose: Safely create or upgrade public.users without dropping or altering
--          any existing data. Intended to run in Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Create public.users if it does not exist yet
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  email text not null unique,
  phone text not null default '0550000000',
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
  auth_provider text not null default 'local'
    check (auth_provider in ('local', 'supabase', 'google', 'tiktok', 'firebase')),
  terms_accepted_at timestamptz,
  last_login_at timestamptz,
  token_version integer not null default 1,
  password_changed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. Safely add any missing columns if an older partial public.users table existed
alter table public.users add column if not exists full_name text;
alter table public.users add column if not exists favorite_uid text;
alter table public.users add column if not exists role text not null default 'user';
alter table public.users add column if not exists status text not null default 'active';
alter table public.users add column if not exists email_verified boolean not null default false;
alter table public.users add column if not exists verification_token_hash text;
alter table public.users add column if not exists verification_expires_at timestamptz;
alter table public.users add column if not exists reset_token_hash text;
alter table public.users add column if not exists reset_expires_at timestamptz;
alter table public.users add column if not exists auth_provider text not null default 'local';
alter table public.users add column if not exists terms_accepted_at timestamptz;
alter table public.users add column if not exists last_login_at timestamptz;
alter table public.users add column if not exists token_version integer not null default 1;
alter table public.users add column if not exists password_changed_at timestamptz;
alter table public.users add column if not exists created_at timestamptz not null default now();

do $$
begin
  alter table public.users drop constraint if exists users_role_check;
  alter table public.users add constraint users_role_check
    check (role in ('user', 'admin'));
exception when others then
  null;
end $$;

-- 3. Ensure constraints safely support Firebase Auth and valid statuses/roles
do $$
begin
  alter table public.users drop constraint if exists users_auth_provider_check;
  alter table public.users add constraint users_auth_provider_check
    check (auth_provider in ('local', 'supabase', 'google', 'tiktok', 'firebase'));
exception when others then
  null;
end $$;

do $$
begin
  alter table public.users drop constraint if exists users_status_check;
  alter table public.users add constraint users_status_check
    check (status in ('active', 'suspended'));
exception when others then
  null;
end $$;

-- 4. Indexes & uniqueness guarantees (idempotent, non-destructive)
create index if not exists idx_users_email on public.users (email);
create index if not exists idx_users_created_at on public.users (created_at desc);

do $$
begin
  create unique index if not exists idx_users_email_lower_unique
    on public.users (lower(btrim(email)));
exception when unique_violation then
  null;
end $$;

-- 5. Strict Row Level Security (RLS)
-- public.users stores sensitive fields (password_hash, token hashes).
-- Keeping RLS enabled with NO permissive anon/authenticated policies blocks
-- direct browser client access while allowing server-side SUPABASE_SERVICE_ROLE_KEY
-- full access (service_role bypasses RLS by design).
alter table public.users enable row level security;

-- 6. Force PostgREST to reload its schema cache immediately
notify pgrst, 'reload schema';
