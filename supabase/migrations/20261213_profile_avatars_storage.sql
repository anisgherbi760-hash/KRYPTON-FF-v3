-- KRYPTON FF — Permanent Profile Avatars & Storage Bucket Migration
-- Safe and idempotent to execute in Supabase SQL Editor.

alter table public.users add column if not exists avatar_url text;
alter table public.users add column if not exists previous_avatar_url text;
alter table public.users add column if not exists preferred_language text not null default 'ar';
alter table public.users add column if not exists preferred_theme text not null default 'dark';

insert into storage.buckets (id, name, public)
values ('profile-avatars', 'profile-avatars', false)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
