-- ============================================================================
-- Maksab Inside — DISABLE public job sync (full separation from maksab-iq.com)
-- supabase/disable_public_job_sync.sql
-- ============================================================================
-- Applied live on Maksab inside (bojtattdueuoysfwmwfv) 2026-12-14 at the
-- owner's request ("افصل بين هذا الموقع والموقع الرئيسي — الغي ميزه مزامنه
-- الوظائف تمام"). Idempotent: safe to re-run.
--
-- REMOVED:
--   * VIEW public.internal_public_jobs  -> the public site can no longer
--     read jobs from this project (the feed is the sync feature).
--   * TRIGGER trg_job_fill + FUNCTION internal_job_mirror()
--     (app <-> platform column mirroring, added 2026-12-13).
--   * TRIGGER trg_salary_sync + FUNCTION trg_salary_sync()
--     (salary_text -> salary_min/max parsing for the feed).
--
-- KEPT INERT (deliberately, to break nothing):
--   * platform columns on internal_jobs (salary_min, salary_max, gender,
--     shift, interview_location) — defaults keep them valid; our app does
--     not read or write them.
--   * TRIGGER trg_job_guard / FUNCTION internal_job_guard() — still
--     validates titles, vacancies, location URL shape and the platform
--     columns' value lists; app inserts verified working after separation.
--   * FUNCTION parse_salary() — now unused, harmless.
-- Remove those leftovers only via a separate deliberate migration.
--
-- The internal app has ZERO code references to the view (grep-verified),
-- so separation cannot affect internal work (online or offline). The
-- first/public-website project (hqrprutdylqjjhceprxk) was not touched.
-- To re-enable a feed later: recreate the view + triggers from git
-- history (PR #5 / PR #8 era files).
-- ============================================================================

DROP VIEW IF EXISTS public.internal_public_jobs;

DROP TRIGGER IF EXISTS trg_job_fill ON public.internal_jobs;
DROP FUNCTION IF EXISTS public.internal_job_mirror();

DROP TRIGGER IF EXISTS trg_salary_sync ON public.internal_jobs;
DROP FUNCTION IF EXISTS public.trg_salary_sync();
