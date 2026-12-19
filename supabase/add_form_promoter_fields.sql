-- ============================================================================
-- Maksab Inside — form promoter + creator fields
-- supabase/add_form_promoter_fields.sql
-- ============================================================================
-- Additive, idempotent columns on OUR OWN internal_forms table (dedicated
-- Maksab inside project only). No existing column/table/policy is altered.
--   promoter_name    — اسم المروّج (free text entered by staff)
--   created_by_name  — اسم المجهّز: snapshot of the creating employee's name
--                      (from their account at creation time); backfilled
--                      from internal_profiles via created_by where possible.
-- Applied live on Maksab inside (bojtattdueuoysfwmwfv) 2026-12-20.
-- ============================================================================

ALTER TABLE public.internal_forms
  ADD COLUMN IF NOT EXISTS promoter_name   text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS created_by_name text NOT NULL DEFAULT '';

UPDATE public.internal_forms f
SET created_by_name = coalesce(NULLIF(p.full_name, ''), p.email, '')
FROM public.internal_profiles p
WHERE f.created_by = p.id AND coalesce(f.created_by_name, '') = '';
