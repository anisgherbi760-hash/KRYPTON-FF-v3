-- ============================================================================
-- KRYPTON FF - Production-Ready Idempotent SQL Migration: public.admin_allowlist
-- Target Environment: Supabase PostgreSQL Database (Zero Data Loss)
-- Author: KRYPTON FF Engineering
-- ============================================================================
-- AUDIT REPORT & EXECUTION PRE-CHECKS:
-- 1. Primary Key & ID Column Analysis:
--    - If 'id' exists as a primary key or unique column (UUID or other type), it is preserved.
--    - If 'id' is missing entirely, it is safely added as a UUID primary key.
-- 2. Mandatory Column "email":
--    - If 'email' is missing, migration aborts immediately with an explicit error to prevent data loss.
-- 3. Pre-flight Data Integrity Checks (Abort instead of silent deletion):
--    - Checks for invalid/unrecognized enum values in admin_role, invite_status, and account_status.
--    - Checks for duplicate or blank/null normalized emails (lower(trim(email))).
--    - Aborts transaction (RAISE EXCEPTION) if any violations are found, requiring manual review.
-- 4. Explicit GRANT/REVOKE & RLS:
--    - Revokes privileges from public, anon, and authenticated.
--    - Grants explicit SELECT, INSERT, UPDATE, DELETE to service_role.
--    - Drops only known managed policies safely and sets strict RLS.
-- ============================================================================

BEGIN;

-- 1. Create table public.admin_allowlist if it does not exist at all
CREATE TABLE IF NOT EXISTS public.admin_allowlist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    admin_role TEXT NOT NULL DEFAULT 'admin',
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    invite_status TEXT NOT NULL DEFAULT 'pending_invite',
    account_status TEXT NOT NULL DEFAULT 'active',
    invite_token_hash TEXT,
    invite_expires_at TIMESTAMPTZ,
    invited_by_email TEXT,
    added_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    accepted_at TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ
);

-- 2. Strict Pre-flight Column Validation
DO $$
BEGIN
    -- Ensure mandatory column 'email' exists. Abort if missing.
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'admin_allowlist' AND column_name = 'email'
    ) THEN
        RAISE EXCEPTION 'MIGRATION ABORTED: Table public.admin_allowlist exists but is missing mandatory column "email". No data was modified.';
    END IF;

    -- If 'id' column is missing, safely add it as UUID primary key
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'admin_allowlist' AND column_name = 'id'
    ) THEN
        ALTER TABLE public.admin_allowlist ADD COLUMN id UUID;
        UPDATE public.admin_allowlist SET id = gen_random_uuid() WHERE id IS NULL;
        ALTER TABLE public.admin_allowlist ALTER COLUMN id SET NOT NULL;
        ALTER TABLE public.admin_allowlist ALTER COLUMN id SET DEFAULT gen_random_uuid();
        
        -- Add primary key if no primary key constraint exists on the table
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
            WHERE tc.table_schema = 'public' AND tc.table_name = 'admin_allowlist' AND tc.constraint_type = 'PRIMARY KEY'
        ) THEN
            ALTER TABLE public.admin_allowlist ADD PRIMARY KEY (id);
        END IF;
    END IF;
END $$;

-- 3. Add any other missing optional/state columns safely without altering existing data
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS admin_role TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS invite_status TEXT NOT NULL DEFAULT 'pending_invite';
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS invite_token_hash TEXT;
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS invite_expires_at TIMESTAMPTZ;
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS invited_by_email TEXT;
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS added_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now());
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
ALTER TABLE public.admin_allowlist ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

-- 4. PRE-FLIGHT DATA INTEGRITY VALIDATION (Abort on bad data to prevent constraint failures)
DO $$
DECLARE
    bad_role_count INT;
    bad_invite_count INT;
    bad_account_count INT;
    dup_email_count INT;
    null_email_count INT;
BEGIN
    -- Check for NULL or blank emails
    SELECT count(*) INTO null_email_count
    FROM public.admin_allowlist
    WHERE email IS NULL OR trim(email) = '';

    IF null_email_count > 0 THEN
        RAISE EXCEPTION 'MIGRATION ABORTED: Found % rows with NULL or blank email addresses in public.admin_allowlist. Please inspect and fix manually.', null_email_count;
    END IF;

    -- Check for duplicate normalized emails (lower(trim(email)))
    SELECT count(*) INTO dup_email_count
    FROM (
        SELECT lower(trim(email))
        FROM public.admin_allowlist
        GROUP BY lower(trim(email))
        HAVING count(*) > 1
    ) t;

    IF dup_email_count > 0 THEN
        RAISE EXCEPTION 'MIGRATION ABORTED: Found % duplicate normalized email groups (case-insensitive/trimmed) in public.admin_allowlist. Please resolve duplicates before running migration.', dup_email_count;
    END IF;

    -- Check for unrecognized admin_role values
    SELECT count(*) INTO bad_role_count
    FROM public.admin_allowlist
    WHERE admin_role NOT IN ('super_admin', 'admin', 'moderator');

    IF bad_role_count > 0 THEN
        RAISE EXCEPTION 'MIGRATION ABORTED: Found % rows with invalid admin_role values. Allowed: super_admin, admin, moderator.', bad_role_count;
    END IF;

    -- Check for unrecognized invite_status values
    SELECT count(*) INTO bad_invite_count
    FROM public.admin_allowlist
    WHERE invite_status NOT IN ('pending_invite', 'active', 'revoked');

    IF bad_invite_count > 0 THEN
        RAISE EXCEPTION 'MIGRATION ABORTED: Found % rows with invalid invite_status values. Allowed: pending_invite, active, revoked.', bad_invite_count;
    END IF;

    -- Check for unrecognized account_status values
    SELECT count(*) INTO bad_account_count
    FROM public.admin_allowlist
    WHERE account_status NOT IN ('active', 'suspended');

    IF bad_account_count > 0 THEN
        RAISE EXCEPTION 'MIGRATION ABORTED: Found % rows with invalid account_status values. Allowed: active, suspended.', bad_account_count;
    END IF;
END $$;

-- 5. Safely add CHECK constraints using pg_constraint inspection
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public' AND t.relname = 'admin_allowlist' AND c.conname = 'admin_allowlist_admin_role_check'
    ) THEN
        ALTER TABLE public.admin_allowlist 
        ADD CONSTRAINT admin_allowlist_admin_role_check 
        CHECK (admin_role IN ('super_admin', 'admin', 'moderator'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public' AND t.relname = 'admin_allowlist' AND c.conname = 'admin_allowlist_invite_status_check'
    ) THEN
        ALTER TABLE public.admin_allowlist 
        ADD CONSTRAINT admin_allowlist_invite_status_check 
        CHECK (invite_status IN ('pending_invite', 'active', 'revoked'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public' AND t.relname = 'admin_allowlist' AND c.conname = 'admin_allowlist_account_status_check'
    ) THEN
        ALTER TABLE public.admin_allowlist 
        ADD CONSTRAINT admin_allowlist_account_status_check 
        CHECK (account_status IN ('active', 'suspended'));
    END IF;
END $$;

-- 6. Create case-insensitive unique index on lower(trim(email))
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_allowlist_email_unique_lower 
    ON public.admin_allowlist (lower(trim(email)));

-- 7. Explicit SQL GRANT / REVOKE Permissions at the table/schema level
REVOKE ALL ON public.admin_allowlist FROM PUBLIC;
REVOKE ALL ON public.admin_allowlist FROM anon;
REVOKE ALL ON public.admin_allowlist FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_allowlist TO service_role;

-- 8. Enable Row Level Security (RLS)
ALTER TABLE public.admin_allowlist ENABLE ROW LEVEL SECURITY;

-- 9. Clean up managed RLS policies safely without affecting unrecognized custom policies
DROP POLICY IF EXISTS "Deny public read on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Deny public insert on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Deny public update on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Deny public delete on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Allow service role select on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Allow service role insert on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Allow service role update on admin_allowlist" ON public.admin_allowlist;
DROP POLICY IF EXISTS "Allow service role delete on admin_allowlist" ON public.admin_allowlist;

-- 10. Apply strict RLS policies (Block anon/authenticated, allow service_role)
CREATE POLICY "Deny public read on admin_allowlist"
    ON public.admin_allowlist
    FOR SELECT
    TO public
    USING (false);

CREATE POLICY "Deny public insert on admin_allowlist"
    ON public.admin_allowlist
    FOR INSERT
    TO public
    WITH CHECK (false);

CREATE POLICY "Deny public update on admin_allowlist"
    ON public.admin_allowlist
    FOR UPDATE
    TO public
    USING (false)
    WITH CHECK (false);

CREATE POLICY "Deny public delete on admin_allowlist"
    ON public.admin_allowlist
    FOR DELETE
    TO public
    USING (false);

CREATE POLICY "Allow service role select on admin_allowlist"
    ON public.admin_allowlist
    FOR SELECT
    TO service_role
    USING (true);

CREATE POLICY "Allow service role insert on admin_allowlist"
    ON public.admin_allowlist
    FOR INSERT
    TO service_role
    WITH CHECK (true);

CREATE POLICY "Allow service role update on admin_allowlist"
    ON public.admin_allowlist
    FOR UPDATE
    TO service_role
    USING (true);

CREATE POLICY "Allow service role delete on admin_allowlist"
    ON public.admin_allowlist
    FOR DELETE
    TO service_role
    USING (true);

-- 11. Immediately reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

COMMIT;
