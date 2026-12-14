-- ============================================================================
-- Maksab Inside — job form fields (matched to maksab-iq.com add-job form)
-- supabase/add_job_form_fields.sql
-- ============================================================================
-- Additive, idempotent columns on OUR OWN internal_jobs table (dedicated
-- Maksab inside project only). No existing column/table/policy is altered
-- or removed; the public feed view (internal_public_jobs) is unchanged and
-- does NOT expose these internal fields.
--   image_url       — compressed job photo (data URL, cropped 10:7)
--   gender_required — الجنس المطلوب (لا فرق / ذكر / أنثى)
--   vacancies       — عدد الشواغر
--   interview_place — مكان المقابلة
-- Applied live on Maksab inside (bojtattdueuoysfwmwfv) 2026-12-13.
-- ============================================================================

ALTER TABLE public.internal_jobs
  ADD COLUMN IF NOT EXISTS image_url       text    NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS gender_required text    NOT NULL DEFAULT 'لا فرق',
  ADD COLUMN IF NOT EXISTS vacancies       integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS interview_place text    NOT NULL DEFAULT '';
