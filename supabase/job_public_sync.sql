-- ============================================================================
-- Maksab Inside — internal app <-> public site (maksab-iq.com) job sync mirror
-- supabase/job_public_sync.sql
-- ============================================================================
-- WHY: the internal app writes its own columns (salary_text, working_hours,
-- gender_required, interview_place) while the public feed view
-- (internal_public_jobs) exposes the platform column set (salary_min/max,
-- shift, gender, interview_location). Without a mirror, jobs created in the
-- internal app appeared on the public site with empty gender/shift/
-- interview fields.
--
-- WHAT: BEFORE INSERT/UPDATE trigger `trg_job_fill` (function
-- `internal_job_mirror`) mirroring both directions by change detection:
--   gender_required <-> gender
--   working_hours   <-> shift        (only guard-listed shift values)
--   interview_place <-> interview_location
-- Salary mirroring already existed (`trg_salary_sync` parses salary_text
-- into salary_min/max via parse_salary()); the guard trigger
-- (`internal_job_guard`) validates values afterwards. Trigger name sorts
-- before the guard ('trg_job_fill' < 'trg_job_guard') so mirrored values
-- are validated too.
--
-- INSERT specifics (platform columns have defaults gender='لا فرق',
-- shift='صباحي', salary_min/max=0): a specific gender_required always wins
-- on insert; working_hours wins over the default shift 'صباحي'.
--
-- Includes a one-time idempotent backfill for pre-existing rows (specific
-- value beats the generic 'لا فرق'; non-empty interview text fills the
-- empty side; free-text working_hours such as '9am-3am' is preserved).
-- Applied live on Maksab inside (bojtattdueuoysfwmwfv) 2026-12-13 and
-- verified end-to-end: app-style insert (platform columns NULL) read back
-- through internal_public_jobs as role `anon` with salary/shift/gender/
-- interview/vacancies all populated (rolled-back test, no residue).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.internal_job_mirror()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF coalesce(NEW.gender_required, 'لا فرق') <> 'لا فرق' THEN
      NEW.gender := NEW.gender_required;
    ELSIF coalesce(NEW.gender, '') = '' THEN
      NEW.gender := NEW.gender_required;
    END IF;
    IF NEW.working_hours IN ('صباحي', 'مسائي', 'ليلي', 'صباحي + مسائي', 'دوام كامل', 'مناوبات')
       AND coalesce(NEW.shift, 'صباحي') = 'صباحي' THEN
      NEW.shift := NEW.working_hours;
    END IF;
    IF coalesce(NEW.interview_location, '') = '' AND coalesce(NEW.interview_place, '') <> '' THEN
      NEW.interview_location := NEW.interview_place;
    END IF;
    IF coalesce(NEW.interview_place, '') = '' AND coalesce(NEW.interview_location, '') <> '' THEN
      NEW.interview_place := NEW.interview_location;
    END IF;
  ELSE
    IF NEW.gender_required IS DISTINCT FROM OLD.gender_required AND coalesce(NEW.gender_required, '') <> '' THEN
      NEW.gender := NEW.gender_required;
    ELSIF NEW.gender IS DISTINCT FROM OLD.gender AND coalesce(NEW.gender, '') <> '' THEN
      NEW.gender_required := NEW.gender;
    END IF;
    IF NEW.working_hours IS DISTINCT FROM OLD.working_hours
       AND NEW.working_hours IN ('صباحي', 'مسائي', 'ليلي', 'صباحي + مسائي', 'دوام كامل', 'مناوبات') THEN
      NEW.shift := NEW.working_hours;
    ELSIF NEW.shift IS DISTINCT FROM OLD.shift AND coalesce(NEW.shift, '') <> '' THEN
      NEW.working_hours := NEW.shift;
    END IF;
    IF NEW.interview_place IS DISTINCT FROM OLD.interview_place AND coalesce(NEW.interview_place, '') <> '' THEN
      NEW.interview_location := NEW.interview_place;
    ELSIF NEW.interview_location IS DISTINCT FROM OLD.interview_location AND coalesce(NEW.interview_location, '') <> '' THEN
      NEW.interview_place := NEW.interview_location;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_job_fill ON public.internal_jobs;
CREATE TRIGGER trg_job_fill
  BEFORE INSERT OR UPDATE ON public.internal_jobs
  FOR EACH ROW EXECUTE FUNCTION public.internal_job_mirror();

-- one-time backfill (idempotent)
UPDATE public.internal_jobs SET
  gender = CASE WHEN coalesce(gender_required, 'لا فرق') <> 'لا فرق' THEN gender_required ELSE gender END,
  gender_required = CASE
    WHEN coalesce(gender, 'لا فرق') <> 'لا فرق' AND coalesce(gender_required, 'لا فرق') = 'لا فرق'
    THEN gender ELSE gender_required END,
  interview_location = CASE WHEN coalesce(interview_place, '') <> '' THEN interview_place ELSE interview_location END,
  interview_place = CASE WHEN coalesce(interview_place, '') = '' THEN interview_location ELSE interview_place END,
  shift = CASE
    WHEN coalesce(shift, '') = ''
         AND working_hours IN ('صباحي', 'مسائي', 'ليلي', 'صباحي + مسائي', 'دوام كامل', 'مناوبات')
    THEN working_hours ELSE shift END,
  working_hours = CASE WHEN coalesce(working_hours, '') = '' THEN shift ELSE working_hours END
WHERE coalesce(gender, '') <> coalesce(gender_required, '')
   OR coalesce(interview_location, '') <> coalesce(interview_place, '')
   OR (coalesce(shift, '') = '' AND working_hours IN ('صباحي', 'مسائي', 'ليلي', 'صباحي + مسائي', 'دوام كامل', 'مناوبات'))
   OR coalesce(working_hours, '') = '';
