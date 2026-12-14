-- ============================================================================
-- Maksab Inside — public read-only jobs feed for maksab-iq.com (one-way)
-- supabase/internal_public_jobs_view.sql
-- ============================================================================
-- LIVE VIEW on Maksab inside (bojtattdueuoysfwmwfv). This file mirrors the
-- production definition (expanded during the maksab-iq.com platform
-- integration so public job cards can show salary range numbers, gender,
-- shift, interview place, job photo and the company map link). The view is
-- SELECT-only for anon/authenticated; Maksab inside never depends on the
-- public site.
--
-- App<->platform column sync (salary_text -> salary_min/max, working_hours
-- -> shift, gender_required -> gender, interview_place ->
-- interview_location) lives in supabase/job_public_sync.sql.
--
-- NOTE: employer_name/employer_phone/address_text/location_url/latitude/
-- longitude are part of the live view because the public site renders them
-- on job cards. If stricter privacy is ever required, narrow this view and
-- update the public site accordingly — do it as one coordinated change.
-- ============================================================================

CREATE OR REPLACE VIEW public.internal_public_jobs AS
SELECT
  id,
  job_code,
  title,
  TRIM(BOTH FROM category) AS category,
  salary_text AS salary,
  salary_min,
  salary_max,
  TRIM(BOTH FROM working_hours) AS working_hours,
  requirements,
  TRIM(BOTH FROM area) AS area,
  COALESCE(NULLIF(TRIM(BOTH FROM area), ''), 'بابل') AS governorate,
  TRIM(BOTH FROM COALESCE(employer_name, '')) AS employer_name,
  TRIM(BOTH FROM COALESCE(employer_phone, '')) AS employer_phone,
  TRIM(BOTH FROM COALESCE(address_text, '')) AS address_text,
  TRIM(BOTH FROM COALESCE(interview_location, '')) AS interview_location,
  TRIM(BOTH FROM COALESCE(location_url, '')) AS location_url,
  CASE WHEN COALESCE(latitude, 0) <> 0 THEN latitude ELSE NULL END AS latitude,
  CASE WHEN COALESCE(longitude, 0) <> 0 THEN longitude ELSE NULL END AS longitude,
  TRIM(BOTH FROM COALESCE(image_url, '')) AS image_url,
  gender,
  shift,
  vacancies,
  status,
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
  'Public read-only feed for maksab-iq.com: available internal_jobs only, newest first. Synced from the internal app via triggers in job_public_sync.sql.';
