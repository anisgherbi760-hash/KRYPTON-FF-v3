-- ==================================================
-- KRYPTON FF — Persistent VPN Strike & Auto-Ban System
-- Note: Runtime works immediately with existing public.app_settings
-- (keys: 'vpn_protection_state', 'vpn_account_bans'), public.users.status,
-- and public.security_events. These optional columns enrich public.users
-- when executed in Supabase SQL Editor.
-- ==================================================

alter table public.users
  add column if not exists vpn_strikes integer not null default 0;

alter table public.users
  add column if not exists vpn_banned_at timestamptz;

alter table public.users
  add column if not exists vpn_ban_reason text;

create index if not exists idx_users_status_vpn_strikes
  on public.users (status, vpn_strikes desc)
  where status = 'suspended' or vpn_strikes > 0;

notify pgrst, 'reload schema';
