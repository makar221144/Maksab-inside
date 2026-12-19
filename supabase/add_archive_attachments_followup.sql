-- Additive only (Maksab inside project). Idempotent: safe to re-run.
-- 1) Archive flag for jobs & forms (archived rows hidden from lists by default; restorable)
ALTER TABLE public.internal_jobs  ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS archived_at timestamptz;

-- 2) Customer document attachments on forms: [{name, url(data URL), kind, size}]
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 3) Next follow-up date per assigned opportunity (drives dashboard due list)
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS next_follow_up_at timestamptz;
