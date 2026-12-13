-- ============================================================================
-- Maksab Inside — public-safe read-only job feed for maksab-iq.com
-- supabase/internal_public_jobs_view.sql
-- ============================================================================
-- PURPOSE
--   One-way, read-only exposure of AVAILABLE jobs from this internal system
--   (`Maksab inside` / bojtattdueuoysfwmwfv) to the public website
--   (maksab-iq.com / Abu-Ali-Agent / hqrprutdylqjjhceprxk), so the public
--   site can pull job cards WITHOUT any dependency back into the internal
--   system. Fault isolation: if the public site goes down, this database
--   and the internal app are completely unaffected.
--
-- PRIVACY
--   The view exposes ONLY: id, job_code, title, category, salary (alias of
--   salary_text), working_hours, requirements, area, created_at, updated_at.
--   It NEVER exposes employer_name, employer_phone, address_text,
--   location_url, latitude, longitude, or anything from internal_call_logs,
--   internal_forms, internal_form_opportunities or internal_audit_logs.
--   Only rows with status = 'متاحة' are visible, newest first.
--
-- PERMISSIONS
--   SELECT only, granted to `anon` and `authenticated`. All write
--   privileges are explicitly revoked from those roles (verified live:
--   an INSERT as `anon` fails with SQLSTATE 42501 permission denied).
--   No existing internal_* table, policy or offline-sync logic is modified.
--
-- IDEMPOTENT: safe to re-run. Applied live on Maksab inside 2026-12-13.
-- ============================================================================

CREATE OR REPLACE VIEW public.internal_public_jobs AS
SELECT
  id,
  job_code,
  title,
  category,
  salary_text   AS salary,
  working_hours,
  requirements,
  area,
  created_at,
  updated_at
FROM public.internal_jobs
WHERE status = 'متاحة'
ORDER BY created_at DESC, updated_at DESC;

REVOKE ALL ON public.internal_public_jobs FROM PUBLIC;
GRANT SELECT ON public.internal_public_jobs TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.internal_public_jobs FROM anon, authenticated;

COMMENT ON VIEW public.internal_public_jobs IS
  'Public-safe read-only job feed for maksab-iq.com. Only available jobs, no employer/contact/location data. SELECT-only for anon/authenticated.';
