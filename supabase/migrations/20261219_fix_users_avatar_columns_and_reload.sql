-- ============================================================================
-- KRYPTON FF — SAFE & IDEMPOTENT USERS AVATAR SCHEMA & CACHE RELOAD MIGRATION
-- Fixes: "Could not find the 'avatar_url' column of 'users' in the schema cache"
-- Safe to run multiple times in Supabase SQL Editor.
-- Preserves all existing users, existing RLS policies, and historical data.
-- ============================================================================

-- 1. Ensure nullable profile, avatar, and preference columns exist on public.users
alter table public.users add column if not exists full_name text;
alter table public.users add column if not exists favorite_uid text;
alter table public.users add column if not exists avatar_url text;
alter table public.users add column if not exists previous_avatar_url text;
alter table public.users add column if not exists preferred_language text default 'ar';
alter table public.users add column if not exists preferred_theme text default 'dark';
alter table public.users add column if not exists token_version integer not null default 1;
alter table public.users add column if not exists password_changed_at timestamptz;

-- 2. Keep least-privilege RLS policies intact on public.users
alter table public.users enable row level security;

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

-- 3. Ensure private 'user-avatars' storage bucket exists with strict MIME & size limits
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

-- 4. Force PostgREST to reload its schema cache immediately
notify pgrst, 'reload schema';
