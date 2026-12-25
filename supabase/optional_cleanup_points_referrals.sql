-- ============================================================================
-- KRYPTON FF — OPTIONAL DATABASE CLEANUP MIGRATION (POINTS & REFERRALS)
-- ============================================================================
-- WARNING: DESTRUCTIVE OPERATION!
-- 1. ALWAYS take a full database backup / snapshot before running this script.
-- 2. KRYPTON FF works seamlessly even WITHOUT running this script (the
--    application no longer reads or writes points/referrals, and existing user
--    accounts remain completely intact).
-- 3. Run this script manually in the Supabase SQL Editor ONLY if you want to
--    permanently remove legacy points & referral tables/functions/columns.
-- ============================================================================

-- BEGIN OPTIONAL CLEANUP (Review carefully before executing)

-- 1. Drop legacy RPC functions for points and referrals
drop function if exists public.krypton_apply_point_tx(uuid, text, integer, text, text, text, text, text);
drop function if exists public.krypton_redeem_referral(uuid, text, text, integer);

-- 2. Drop legacy tables (all historical point transaction and referral rows will be lost)
drop table if exists public.point_transactions;
drop table if exists public.referrals;

-- 3. Optionally drop legacy columns from public.users and public.dna_cards
--    (Keep commented unless you are 100% sure no external tool reads them)
-- alter table public.users
--   drop column if exists ff_points,
--   drop column if exists pubg_points,
--   drop column if exists referral_code,
--   drop column if exists referred_by_user_id,
--   drop column if exists referral_context,
--   drop column if exists referral_redeemed_at;

-- alter table public.dna_cards
--   drop column if exists points_cost;

-- 4. Remove obsolete feature flag key from app_settings if stored
-- update public.app_settings
-- set value = value - 'referrals'
-- where key = 'feature_flags' and value ? 'referrals';

notify pgrst, 'reload schema';
