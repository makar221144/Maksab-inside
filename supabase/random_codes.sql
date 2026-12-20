-- ============================================================
-- Random 9-character codes (letters+digits, no 0/O/1/I)
-- Replaces the sequential FRM-#### / JOB-#### generation with
-- unpredictable codes and migrates every existing code in
-- internal_forms / internal_jobs / internal_promoters.
-- Safe to run once in the SQL Editor (idempotent: rows already
-- in the new format are skipped).
-- NOTE: after running, any old code printed on paper or sent
-- over WhatsApp no longer matches inside the app.
-- ============================================================

-- 1) Random code generator -------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_random_code()
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text := '';
  i integer;
BEGIN
  FOR i IN 1..9 LOOP
    code := code || substr(alpha, floor(random() * length(alpha))::int + 1, 1);
  END LOOP;
  RETURN code;
END $$;

-- 2) Trigger: auto-assign a random code when the client leaves it empty --
CREATE OR REPLACE FUNCTION public.internal_assign_codes()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'internal_forms' THEN
    IF NEW.form_code IS NULL OR btrim(NEW.form_code) = '' THEN
      LOOP
        NEW.form_code := public.internal_random_code();
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.internal_forms WHERE form_code = NEW.form_code)
              AND NOT EXISTS (SELECT 1 FROM public.internal_jobs WHERE job_code = NEW.form_code);
      END LOOP;
    END IF;
    NEW.remaining_opportunities := NEW.allowed_opportunities - NEW.used_opportunities;
  ELSIF TG_TABLE_NAME = 'internal_jobs' THEN
    IF NEW.job_code IS NULL OR btrim(NEW.job_code) = '' THEN
      LOOP
        NEW.job_code := public.internal_random_code();
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.internal_jobs WHERE job_code = NEW.job_code)
              AND NOT EXISTS (SELECT 1 FROM public.internal_forms WHERE form_code = NEW.job_code);
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- 3) Migrate existing codes (cross-table unique, new format only) --------
DO $$
DECLARE
  r record;
  nc text;
  fmt text := '^[A-HJ-NP-Z2-9]{9}$';
BEGIN
  FOR r IN SELECT id FROM public.internal_forms WHERE form_code !~ fmt ORDER BY created_at LOOP
    LOOP
      nc := public.internal_random_code();
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.internal_forms WHERE form_code = nc)
            AND NOT EXISTS (SELECT 1 FROM public.internal_jobs WHERE job_code = nc)
            AND NOT EXISTS (SELECT 1 FROM public.internal_promoters WHERE code = nc);
    END LOOP;
    UPDATE public.internal_forms SET form_code = nc WHERE id = r.id;
  END LOOP;

  FOR r IN SELECT id FROM public.internal_jobs WHERE job_code !~ fmt ORDER BY created_at LOOP
    LOOP
      nc := public.internal_random_code();
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.internal_forms WHERE form_code = nc)
            AND NOT EXISTS (SELECT 1 FROM public.internal_jobs WHERE job_code = nc)
            AND NOT EXISTS (SELECT 1 FROM public.internal_promoters WHERE code = nc);
    END LOOP;
    UPDATE public.internal_jobs SET job_code = nc WHERE id = r.id;
  END LOOP;

  FOR r IN SELECT id FROM public.internal_promoters WHERE code !~ fmt ORDER BY created_at LOOP
    LOOP
      nc := public.internal_random_code();
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.internal_forms WHERE form_code = nc)
            AND NOT EXISTS (SELECT 1 FROM public.internal_jobs WHERE job_code = nc)
            AND NOT EXISTS (SELECT 1 FROM public.internal_promoters WHERE code = nc);
    END LOOP;
    UPDATE public.internal_promoters SET code = nc WHERE id = r.id;
  END LOOP;
END $$;
