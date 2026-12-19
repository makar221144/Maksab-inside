-- ============================================================================
-- Maksab Inside — customer photo (camera capture) on forms
-- supabase/add_form_photo_field.sql
-- ============================================================================
-- Additive, idempotent column on OUR OWN internal_forms table (dedicated
-- Maksab inside project only). Stores a compressed JPEG data URL captured
-- in-app via getUserMedia (camera modal in the form editor). No existing
-- column/table/policy is altered.
-- Applied live on Maksab inside (bojtattdueuoysfwmwfv) 2026-12-20.
-- ============================================================================

ALTER TABLE public.internal_forms
  ADD COLUMN IF NOT EXISTS photo_url text NOT NULL DEFAULT '';
