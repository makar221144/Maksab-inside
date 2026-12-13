-- ============================================================================
-- Maksab Internal — CLEANUP of internal_* objects from the FIRST database
-- supabase/cleanup_internal_from_first_db.sql
-- ============================================================================
-- PURPOSE
--   The internal management system is migrating to its own dedicated
--   Supabase project. This script removes ONLY the objects that the internal
--   system created in the first (public website) database, i.e. objects whose
--   names start with the prefix `internal_`.
--
-- STRICT NON-DESTRUCTIVE RULES HONOURED HERE
--   * Every DROP targets an object literally named `internal_*` (or drops a
--     table/view whose internal_* policies, indexes and triggers go with it).
--   * NEVER drop / truncate / delete / alter any of the public website's
--     original 7 tables or their data:
--       profiles, audit_logs, conversations, messages, projects, images,
--       settings
--     — and never any of their functions, triggers or RLS policies.
--   * The ONLY statement that mentions a non-internal table is removing OUR
--     OWN prefixed trigger from auth.users:
--       DROP TRIGGER IF EXISTS internal_on_auth_user_created ON auth.users;
--     That trigger was created by migration_internal.sql solely for the
--     internal system; removing it restores auth.users to its original
--     state and is required before internal_handle_new_user() can be dropped.
--     No data in auth.users is touched.
--   * Extensions (pgcrypto / pg_trgm) are deliberately NOT dropped: they are
--     shared names (not `internal_*`) and may be used by the public website.
--   * All statements use IF EXISTS, so running this script when there is
--     nothing to clean (or running it twice) is a safe no-op.
--
-- HOW TO RUN (if ever needed again): Supabase Dashboard (FIRST project)
--   → SQL Editor → paste this file → Run. Then run the verification
--   SELECTs at the bottom of this file.
--
-- NOTE (2026-12-13): verification before running showed the first database
-- contained ZERO internal_* objects (migration_internal.sql had been
-- reviewed but not yet applied there), so this script executed as a
-- confirmed no-op on the first database. It is kept here complete and
-- idempotent for auditability / any future re-run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1) Our trigger on auth.users (must go before its function can be dropped).
--    Drops ONLY the internal_on_auth_user_created trigger — nothing else.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS internal_on_auth_user_created ON auth.users;

-- ----------------------------------------------------------------------------
-- 2) Internal view(s)
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS public.internal_v_call_counters CASCADE;

-- ----------------------------------------------------------------------------
-- 3) Internal tables (children first; CASCADE is scoped to these tables'
--    own internal_* indexes / constraints / policies / triggers only)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.internal_audit_logs CASCADE;
DROP TABLE IF EXISTS public.internal_call_logs CASCADE;
DROP TABLE IF EXISTS public.internal_form_opportunities CASCADE;
DROP TABLE IF EXISTS public.internal_forms CASCADE;
DROP TABLE IF EXISTS public.internal_jobs CASCADE;
DROP TABLE IF EXISTS public.internal_employers CASCADE;
DROP TABLE IF EXISTS public.internal_profiles CASCADE;

-- ----------------------------------------------------------------------------
-- 4) Internal functions (all created by migration_internal.sql)
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.internal_is_manager() CASCADE;
DROP FUNCTION IF EXISTS public.internal_set_updated_at() CASCADE;
DROP FUNCTION IF EXISTS public.internal_assign_codes() CASCADE;
DROP FUNCTION IF EXISTS public.internal_sync_remaining() CASCADE;
DROP FUNCTION IF EXISTS public.internal_enforce_form_quota() CASCADE;
DROP FUNCTION IF EXISTS public.internal_recompute_form_quota() CASCADE;
DROP FUNCTION IF EXISTS public.internal_touch_after_call() CASCADE;
DROP FUNCTION IF EXISTS public.internal_handle_new_user() CASCADE;

-- ----------------------------------------------------------------------------
-- 5) Internal sequences (code generators used by forms/jobs)
-- ----------------------------------------------------------------------------
DROP SEQUENCE IF EXISTS public.internal_form_seq CASCADE;
DROP SEQUENCE IF EXISTS public.internal_job_seq CASCADE;

COMMIT;

-- ============================================================================
-- VERIFICATION (read-only — safe to run any time)
-- Expected: internal_objects = 0, and exactly the 7 original public tables.
-- ============================================================================
SELECT count(*) AS internal_objects_remaining
FROM (
  SELECT table_name FROM information_schema.tables
   WHERE table_schema = 'public' AND table_name LIKE 'internal_%'
  UNION ALL
  SELECT sequence_name FROM information_schema.sequences
   WHERE sequence_schema = 'public' AND sequence_name LIKE 'internal_%'
  UNION ALL
  SELECT routine_name FROM information_schema.routines
   WHERE routine_schema = 'public' AND routine_name LIKE 'internal_%'
  UNION ALL
  SELECT trigger_name FROM information_schema.triggers
   WHERE trigger_name LIKE 'internal_%'
  UNION ALL
  SELECT policyname FROM pg_policies
   WHERE schemaname = 'public' AND policyname LIKE 'internal_%'
) s;

SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' ORDER BY table_name;
-- Expected exactly: audit_logs, conversations, images, messages,
--                   profiles, projects, settings
