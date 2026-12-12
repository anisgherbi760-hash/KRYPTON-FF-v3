
-- ============================================================================
-- KRYPTON FF — public.users Migration
-- Creates or upgrades the users table without deleting existing records.
-- Run in Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Create public.users if it does not exist
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  email text not null unique,
  phone text not null default '0550000000',
  favorite_uid text,
  role text not null default 'user'
    check (role in ('user', 'admin')),
  password_hash text not null,
  full_name text,
  status text not null default 'active'
    check (status in ('active', 'suspended')),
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

-- 2. Add missing optional columns safely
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
alter table public.users add column if not exists avatar_url text;
alter table public.users add column if not exists previous_avatar_url text;
alter table public.users add column if not exists preferred_language text not null default 'ar';
alter table public.users add column if not exists preferred_theme text not null default 'dark';
alter table public.users add column if not exists created_at timestamptz not null default now();

-- 3. Ensure role constraint allows user and admin
alter table public.users
  drop constraint if exists users_role_check;

alter table public.users
  add constraint users_role_check
  check (role in ('user', 'admin'));

-- 4. Ensure auth provider constraint
alter table public.users
  drop constraint if exists users_auth_provider_check;

alter table public.users
  add constraint users_auth_provider_check
  check (auth_provider in ('local', 'supabase', 'google', 'tiktok', 'firebase'));

-- 5. Ensure account status constraint
alter table public.users
  drop constraint if exists users_status_check;

alter table public.users
  add constraint users_status_check
  check (status in ('active', 'suspended'));

-- 6. Create indexes
create index if not exists idx_users_email
  on public.users (email);

create index if not exists idx_users_created_at
  on public.users (created_at desc);

create unique index if not exists idx_users_email_lower_unique
  on public.users (lower(btrim(email)));

-- 7. Enable strict Row Level Security
alter table public.users enable row level security;

-- 8. Reload Supabase API schema cache
notify pgrst, 'reload schema';

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
