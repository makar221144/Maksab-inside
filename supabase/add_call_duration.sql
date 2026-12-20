-- Call duration (minutes) for the internal call log.
ALTER TABLE public.internal_call_logs ADD COLUMN IF NOT EXISTS duration_min integer;
