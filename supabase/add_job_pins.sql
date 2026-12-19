-- Pin support for job cards (additive only, Maksab inside). Safe to re-run.
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS pinned_at timestamptz;
