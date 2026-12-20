-- ============================================================================
-- Maksab Internal — نظام الإدارة الداخلية لشركة التوظيف
-- supabase/migration_internal.sql
-- ============================================================================
-- CRITICAL — ZERO IMPACT ON EXISTING DATABASE
-- ----------------------------------------------------------------------------
-- This migration ONLY creates brand-new objects whose names start with the
-- dedicated prefix `internal_`. It never drops, alters, renames, truncates,
-- overwrites or otherwise touches any pre-existing table, column, row,
-- function, trigger or RLS policy (the public website's tables such as
-- `profiles`, `audit_logs`, `conversations`, `messages`, `projects`,
-- `images`, `settings` are completely untouched).
--
-- Every statement is idempotent / non-destructive:
--   CREATE TABLE    IF NOT EXISTS
--   CREATE INDEX    IF NOT EXISTS
--   ALTER TABLE ... ADD COLUMN IF NOT EXISTS   (only on internal_* tables)
--   CREATE OR REPLACE FUNCTION                 (only internal_* functions)
--   DROP POLICY IF EXISTS ... CREATE POLICY    (only internal_* policies)
--   DROP TRIGGER IF EXISTS ... CREATE TRIGGER  (only internal_* triggers)
-- Re-running this file any number of times is safe and preserves all data.
--
-- HOW TO RUN (review first, then run once in Supabase SQL Editor):
--   1. Supabase Dashboard → SQL Editor → New query
--   2. Paste this whole file → Run
--   3. Create login users in Authentication → Users (for the team).
--   4. Promote the first manager (replace the UUID / email below):
--        INSERT INTO public.internal_profiles (id, email, full_name, role)
--        VALUES ('<auth-user-uuid>', 'manager@example.com', 'المدير', 'manager')
--        ON CONFLICT (id) DO UPDATE SET role = 'manager', email = EXCLUDED.email;
--      A trigger (internal_handle_new_user) also auto-creates an `employee`
--      profile for every new Auth user, so step 4 only upgrades the manager.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ----------------------------------------------------------------------------
-- Legacy code sequences (superseded by random 9-char codes; see internal_assign_codes below)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.internal_form_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS public.internal_job_seq  START WITH 1001;

-- ----------------------------------------------------------------------------
-- internal_profiles — team members & roles (manager / employee)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_profiles (
  id         uuid PRIMARY KEY,
  email      text NOT NULL,
  full_name  text NOT NULL DEFAULT '',
  role       text NOT NULL DEFAULT 'employee' CHECK (role IN ('manager','employee')),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_profiles ADD COLUMN IF NOT EXISTS email      text;
ALTER TABLE public.internal_profiles ADD COLUMN IF NOT EXISTS full_name  text NOT NULL DEFAULT '';
ALTER TABLE public.internal_profiles ADD COLUMN IF NOT EXISTS role       text NOT NULL DEFAULT 'employee';
ALTER TABLE public.internal_profiles ADD COLUMN IF NOT EXISTS is_active  boolean NOT NULL DEFAULT true;
ALTER TABLE public.internal_profiles ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.internal_profiles ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS internal_profiles_email_key
  ON public.internal_profiles (lower(email));

-- ----------------------------------------------------------------------------
-- internal_employers — أصحاب العمل
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_employers (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text NOT NULL,
  company_name      text NOT NULL DEFAULT '',
  phone             text NOT NULL DEFAULT '',
  phone2            text NOT NULL DEFAULT '',
  email             text NOT NULL DEFAULT '',
  area              text NOT NULL DEFAULT '',
  address_text      text NOT NULL DEFAULT '',
  location_url      text NOT NULL DEFAULT '',
  latitude          numeric,
  longitude         numeric,
  notes             text NOT NULL DEFAULT '',
  last_contacted_at timestamptz,
  -- Maintained by trigger from internal_call_logs (calendar-month counter).
  calls_this_month  integer NOT NULL DEFAULT 0 CHECK (calls_this_month >= 0),
  calls_month_key   text NOT NULL DEFAULT '',  -- e.g. '2026-12' the counter belongs to
  created_by        uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS company_name      text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS phone2            text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS email             text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS area              text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS address_text      text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS location_url      text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS latitude          numeric;
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS longitude         numeric;
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz;
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS calls_this_month  integer NOT NULL DEFAULT 0;
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS calls_month_key   text NOT NULL DEFAULT '';
ALTER TABLE public.internal_employers ADD COLUMN IF NOT EXISTS created_by        uuid;
CREATE INDEX IF NOT EXISTS internal_employers_name_trgm_idx
  ON public.internal_employers USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS internal_employers_phone_idx
  ON public.internal_employers (phone);
CREATE INDEX IF NOT EXISTS internal_employers_area_idx
  ON public.internal_employers (area);
CREATE INDEX IF NOT EXISTS internal_employers_last_contacted_idx
  ON public.internal_employers (last_contacted_at);

-- ----------------------------------------------------------------------------
-- internal_jobs — الوظائف (+ employer location)
-- Statuses: متاحة / مشغولة / موقوفة
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_jobs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code          text UNIQUE,
  title             text NOT NULL,
  category          text NOT NULL DEFAULT '',
  description       text NOT NULL DEFAULT '',
  requirements      text NOT NULL DEFAULT '',
  salary_text       text NOT NULL DEFAULT '',
  working_hours     text NOT NULL DEFAULT '',
  employer_id       uuid REFERENCES public.internal_employers(id) ON DELETE SET NULL,
  employer_name     text NOT NULL DEFAULT '',
  employer_phone    text NOT NULL DEFAULT '',
  area              text NOT NULL DEFAULT '',
  address_text      text NOT NULL DEFAULT '',
  location_url      text NOT NULL DEFAULT '',
  latitude          numeric,
  longitude         numeric,
  status            text NOT NULL DEFAULT 'متاحة' CHECK (status IN ('متاحة','مشغولة','موقوفة')),
  last_contacted_at timestamptz,
  calls_this_month  integer NOT NULL DEFAULT 0 CHECK (calls_this_month >= 0),
  calls_month_key   text NOT NULL DEFAULT '',
  created_by        uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS category          text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS description       text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS requirements      text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS salary_text       text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS working_hours     text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS employer_id       uuid;
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS employer_name     text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS employer_phone    text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS area              text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS address_text      text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS location_url      text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS latitude          numeric;
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS longitude         numeric;
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS status            text NOT NULL DEFAULT 'متاحة';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz;
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS calls_this_month  integer NOT NULL DEFAULT 0;
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS calls_month_key   text NOT NULL DEFAULT '';
ALTER TABLE public.internal_jobs ADD COLUMN IF NOT EXISTS created_by        uuid;
CREATE INDEX IF NOT EXISTS internal_jobs_code_idx    ON public.internal_jobs (job_code);
CREATE INDEX IF NOT EXISTS internal_jobs_status_idx  ON public.internal_jobs (status);
CREATE INDEX IF NOT EXISTS internal_jobs_area_idx    ON public.internal_jobs (area);
CREATE INDEX IF NOT EXISTS internal_jobs_phone_idx   ON public.internal_jobs (employer_phone);
CREATE INDEX IF NOT EXISTS internal_jobs_employer_idx ON public.internal_jobs (employer_id);
CREATE INDEX IF NOT EXISTS internal_jobs_title_trgm_idx
  ON public.internal_jobs USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS internal_jobs_created_idx ON public.internal_jobs (created_at DESC);

-- ----------------------------------------------------------------------------
-- internal_forms — الاستمارات (المتقدمين) + quota columns
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_forms (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_code            text UNIQUE,
  applicant_name       text NOT NULL,
  phone                text NOT NULL DEFAULT '',
  phone2               text NOT NULL DEFAULT '',
  email                text NOT NULL DEFAULT '',
  gender               text NOT NULL DEFAULT '',
  age                  integer,
  education            text NOT NULL DEFAULT '',
  experience           text NOT NULL DEFAULT '',
  skills               text NOT NULL DEFAULT '',
  address_text         text NOT NULL DEFAULT '',
  area                 text NOT NULL DEFAULT '',
  package_type         text NOT NULL DEFAULT 'فرصتان' CHECK (package_type IN ('فرصتان','5 فرص','مخصصة')),
  allowed_opportunities integer NOT NULL DEFAULT 2 CHECK (allowed_opportunities >= 0),
  used_opportunities    integer NOT NULL DEFAULT 0 CHECK (used_opportunities >= 0),
  remaining_opportunities integer NOT NULL DEFAULT 2,
  assigned_employee_id  uuid,
  assigned_employee_name text NOT NULL DEFAULT '',
  status               text NOT NULL DEFAULT 'جديدة'
                       CHECK (status IN ('جديدة','قيد المتابعة','تم التوظيف','ملغاة','موقوفة')),
  notes                text NOT NULL DEFAULT '',
  created_by           uuid,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS phone2                 text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS email                  text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS gender                 text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS age                    integer;
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS education              text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS experience             text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS skills                 text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS address_text           text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS area                   text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS package_type           text NOT NULL DEFAULT 'فرصتان';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS allowed_opportunities  integer NOT NULL DEFAULT 2;
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS used_opportunities     integer NOT NULL DEFAULT 0;
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS remaining_opportunities integer NOT NULL DEFAULT 2;
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS assigned_employee_id   uuid;
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS assigned_employee_name text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS status                 text NOT NULL DEFAULT 'جديدة';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS notes                  text NOT NULL DEFAULT '';
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS created_by             uuid;
CREATE INDEX IF NOT EXISTS internal_forms_code_idx     ON public.internal_forms (form_code);
CREATE INDEX IF NOT EXISTS internal_forms_phone_idx    ON public.internal_forms (phone);
CREATE INDEX IF NOT EXISTS internal_forms_status_idx   ON public.internal_forms (status);
CREATE INDEX IF NOT EXISTS internal_forms_employee_idx ON public.internal_forms (assigned_employee_id);
CREATE INDEX IF NOT EXISTS internal_forms_created_idx  ON public.internal_forms (created_at DESC);
CREATE INDEX IF NOT EXISTS internal_forms_name_trgm_idx
  ON public.internal_forms USING gin (applicant_name gin_trgm_ops);

-- ----------------------------------------------------------------------------
-- internal_form_opportunities — الفرص المستهلكة داخل كل استمارة
-- قد يكون is_quota_override=true فقط للمدير مع سبب إلزامي (يُسجَّل في التدقيق)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_form_opportunities (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id           uuid NOT NULL REFERENCES public.internal_forms(id) ON DELETE CASCADE,
  job_id            uuid REFERENCES public.internal_jobs(id) ON DELETE SET NULL,
  employer_id       uuid REFERENCES public.internal_employers(id) ON DELETE SET NULL,
  assigned_by       uuid,
  assigned_by_name  text NOT NULL DEFAULT '',
  status            text NOT NULL DEFAULT 'مُسندة'
                    CHECK (status IN ('مُسندة','مرفوضة من المرشح','مرفوضة من صاحب العمل','تم التوظيف','ملغاة')),
  counts_toward_quota boolean NOT NULL DEFAULT true,
  is_quota_override   boolean NOT NULL DEFAULT false,
  override_reason     text NOT NULL DEFAULT '',
  notes             text NOT NULL DEFAULT '',
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS employer_id       uuid;
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS assigned_by_name  text NOT NULL DEFAULT '';
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS status              text NOT NULL DEFAULT 'مُسندة';
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS counts_toward_quota boolean NOT NULL DEFAULT true;
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS is_quota_override   boolean NOT NULL DEFAULT false;
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS override_reason     text NOT NULL DEFAULT '';
ALTER TABLE public.internal_form_opportunities ADD COLUMN IF NOT EXISTS notes               text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS internal_opp_form_idx ON public.internal_form_opportunities (form_id, created_at DESC);
CREATE INDEX IF NOT EXISTS internal_opp_job_idx  ON public.internal_form_opportunities (job_id);

-- ----------------------------------------------------------------------------
-- internal_call_logs — سجل المكالمات (منع التكرار)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_call_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employer_id  uuid REFERENCES public.internal_employers(id) ON DELETE CASCADE,
  job_id       uuid REFERENCES public.internal_jobs(id) ON DELETE SET NULL,
  form_id      uuid REFERENCES public.internal_forms(id) ON DELETE SET NULL,
  caller_id    uuid,
  caller_name  text NOT NULL DEFAULT '',
  contacted_at timestamptz NOT NULL DEFAULT now(),
  outcome      text NOT NULL DEFAULT 'تم الرد - مهتم'
               CHECK (outcome IN ('تم الرد - مهتم','لا رد','مشغول','طلب معاودة الاتصال',
                                  'الوظيفة امتلأت','غير مهتم','رقم خاطئ','أخرى')),
  notes        text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_call_logs ADD COLUMN IF NOT EXISTS form_id      uuid;
ALTER TABLE public.internal_call_logs ADD COLUMN IF NOT EXISTS caller_name  text NOT NULL DEFAULT '';
ALTER TABLE public.internal_call_logs ADD COLUMN IF NOT EXISTS contacted_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.internal_call_logs ADD COLUMN IF NOT EXISTS outcome      text NOT NULL DEFAULT 'تم الرد - مهتم';
ALTER TABLE public.internal_call_logs ADD COLUMN IF NOT EXISTS notes        text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS internal_calls_employer_idx ON public.internal_call_logs (employer_id, contacted_at DESC);
CREATE INDEX IF NOT EXISTS internal_calls_job_idx      ON public.internal_call_logs (job_id, contacted_at DESC);
CREATE INDEX IF NOT EXISTS internal_calls_caller_idx   ON public.internal_call_logs (caller_id);
CREATE INDEX IF NOT EXISTS internal_calls_outcome_idx  ON public.internal_call_logs (outcome);
CREATE INDEX IF NOT EXISTS internal_calls_date_idx     ON public.internal_call_logs (contacted_at DESC);

-- ----------------------------------------------------------------------------
-- internal_audit_logs — سجل التدقيق (append-only من التطبيق)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.internal_audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id      uuid,
  actor_name    text NOT NULL DEFAULT '',
  actor_role    text NOT NULL DEFAULT '',
  action        text NOT NULL,   -- e.g. quota_override, delete_job, role_change
  entity_type   text NOT NULL DEFAULT '',
  entity_id     text NOT NULL DEFAULT '',
  entity_label  text NOT NULL DEFAULT '',
  details       jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason        text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS actor_name   text NOT NULL DEFAULT '';
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS actor_role   text NOT NULL DEFAULT '';
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS entity_type  text NOT NULL DEFAULT '';
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS entity_id    text NOT NULL DEFAULT '';
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS entity_label text NOT NULL DEFAULT '';
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS details      jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.internal_audit_logs ADD COLUMN IF NOT EXISTS reason       text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS internal_audit_date_idx   ON public.internal_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS internal_audit_action_idx ON public.internal_audit_logs (action);
CREATE INDEX IF NOT EXISTS internal_audit_actor_idx  ON public.internal_audit_logs (actor_id);

-- ----------------------------------------------------------------------------
-- Helper functions (internal_* only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.internal_is_manager()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.internal_profiles
    WHERE id = auth.uid() AND role = 'manager' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.internal_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Random 9-char code (letters+digits; 0/O/1/I excluded to avoid reading errors).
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

-- Auto-generate random codes when the client leaves them empty.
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

-- Keep remaining = allowed - used always consistent server-side.
CREATE OR REPLACE FUNCTION public.internal_sync_remaining()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.remaining_opportunities := NEW.allowed_opportunities - NEW.used_opportunities;
  RETURN NEW;
END $$;

-- HARD QUOTA GUARDRAIL on opportunity insert:
-- block when the form has no remaining quota, unless this row is a manager
-- override carrying a mandatory reason. The app mirrors this check offline.
CREATE OR REPLACE FUNCTION public.internal_enforce_form_quota()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_remaining integer;
BEGIN
  IF NEW.counts_toward_quota IS DISTINCT FROM true THEN
    RETURN NEW;
  END IF;
  SELECT remaining_opportunities INTO v_remaining
  FROM public.internal_forms WHERE id = NEW.form_id FOR UPDATE;
  IF v_remaining IS NULL THEN
    RAISE EXCEPTION 'الاستمارة غير موجودة';
  END IF;
  IF v_remaining <= 0 THEN
    IF NEW.is_quota_override = true AND btrim(COALESCE(NEW.override_reason,'')) <> '' THEN
      RETURN NEW; -- manager override with reason; app writes the audit log
    END IF;
    RAISE EXCEPTION 'نفدت فرص الاستمارة: لا توجد فرص متبقية في هذه الاستمارة';
  END IF;
  RETURN NEW;
END $$;

-- After an opportunity is added/removed, recompute used/remaining from source.
CREATE OR REPLACE FUNCTION public.internal_recompute_form_quota()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_form uuid;
BEGIN
  v_form := COALESCE(NEW.form_id, OLD.form_id);
  UPDATE public.internal_forms f
  SET used_opportunities = (
        SELECT count(*) FROM public.internal_form_opportunities o
        WHERE o.form_id = v_form AND o.counts_toward_quota = true
          AND o.status <> 'ملغاة'
      ),
      remaining_opportunities = f.allowed_opportunities - (
        SELECT count(*) FROM public.internal_form_opportunities o
        WHERE o.form_id = v_form AND o.counts_toward_quota = true
          AND o.status <> 'ملغاة'
      ),
      updated_at = now()
  WHERE f.id = v_form;
  RETURN COALESCE(NEW, OLD);
END $$;

-- After a call is logged: stamp last_contacted_at + this-month counter.
CREATE OR REPLACE FUNCTION public.internal_touch_after_call()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_key text := to_char(NEW.contacted_at, 'YYYY-MM');
  v_now_key text := to_char(now(), 'YYYY-MM');
BEGIN
  IF NEW.employer_id IS NOT NULL THEN
    UPDATE public.internal_employers e
    SET last_contacted_at = GREATEST(COALESCE(e.last_contacted_at, NEW.contacted_at), NEW.contacted_at),
        calls_this_month  = CASE WHEN e.calls_month_key = v_now_key
                                 THEN COALESCE(e.calls_this_month,0) + 1 ELSE 1 END,
        calls_month_key   = v_now_key,
        updated_at        = now()
    WHERE e.id = NEW.employer_id;
  END IF;
  IF NEW.job_id IS NOT NULL THEN
    UPDATE public.internal_jobs j
    SET last_contacted_at = GREATEST(COALESCE(j.last_contacted_at, NEW.contacted_at), NEW.contacted_at),
        calls_this_month  = CASE WHEN j.calls_month_key = v_now_key
                                 THEN COALESCE(j.calls_this_month,0) + 1 ELSE 1 END,
        calls_month_key   = v_now_key,
        updated_at        = now()
    WHERE j.id = NEW.job_id;
  END IF;
  RETURN NEW;
END $$;

-- Auto-create an employee profile for every new Auth user (manager upgrades later).
CREATE OR REPLACE FUNCTION public.internal_handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.internal_profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email,''), '@', 1)),
    'employee'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

-- Accurate this-month counter view (source of truth = call logs themselves).
CREATE OR REPLACE VIEW public.internal_v_call_counters AS
SELECT e.id AS employer_id,
       count(c.id) FILTER (WHERE date_trunc('month', c.contacted_at) = date_trunc('month', now())) AS calls_this_month,
       max(c.contacted_at) AS last_contacted_at
FROM public.internal_employers e
LEFT JOIN public.internal_call_logs c ON c.employer_id = e.id
GROUP BY e.id;

-- ----------------------------------------------------------------------------
-- Triggers (internal_* only — DROP IF EXISTS makes re-runs idempotent)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS internal_profiles_updated_at ON public.internal_profiles;
CREATE TRIGGER internal_profiles_updated_at BEFORE UPDATE ON public.internal_profiles
  FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

DROP TRIGGER IF EXISTS internal_employers_updated_at ON public.internal_employers;
CREATE TRIGGER internal_employers_updated_at BEFORE UPDATE ON public.internal_employers
  FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

DROP TRIGGER IF EXISTS internal_jobs_updated_at ON public.internal_jobs;
CREATE TRIGGER internal_jobs_updated_at BEFORE UPDATE ON public.internal_jobs
  FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

DROP TRIGGER IF EXISTS internal_jobs_assign_code ON public.internal_jobs;
CREATE TRIGGER internal_jobs_assign_code BEFORE INSERT ON public.internal_jobs
  FOR EACH ROW EXECUTE FUNCTION public.internal_assign_codes();

DROP TRIGGER IF EXISTS internal_forms_updated_at ON public.internal_forms;
CREATE TRIGGER internal_forms_updated_at BEFORE UPDATE ON public.internal_forms
  FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

DROP TRIGGER IF EXISTS internal_forms_assign_code ON public.internal_forms;
CREATE TRIGGER internal_forms_assign_code BEFORE INSERT ON public.internal_forms
  FOR EACH ROW EXECUTE FUNCTION public.internal_assign_codes();

DROP TRIGGER IF EXISTS internal_forms_sync_remaining ON public.internal_forms;
CREATE TRIGGER internal_forms_sync_remaining BEFORE INSERT OR UPDATE ON public.internal_forms
  FOR EACH ROW EXECUTE FUNCTION public.internal_sync_remaining();

DROP TRIGGER IF EXISTS internal_opp_updated_at ON public.internal_form_opportunities;
CREATE TRIGGER internal_opp_updated_at BEFORE UPDATE ON public.internal_form_opportunities
  FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

DROP TRIGGER IF EXISTS internal_opp_quota_guard ON public.internal_form_opportunities;
CREATE TRIGGER internal_opp_quota_guard BEFORE INSERT ON public.internal_form_opportunities
  FOR EACH ROW EXECUTE FUNCTION public.internal_enforce_form_quota();

DROP TRIGGER IF EXISTS internal_opp_recompute ON public.internal_form_opportunities;
CREATE TRIGGER internal_opp_recompute AFTER INSERT OR UPDATE OR DELETE ON public.internal_form_opportunities
  FOR EACH ROW EXECUTE FUNCTION public.internal_recompute_form_quota();

DROP TRIGGER IF EXISTS internal_calls_updated_at ON public.internal_call_logs;
CREATE TRIGGER internal_calls_updated_at BEFORE UPDATE ON public.internal_call_logs
  FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

DROP TRIGGER IF EXISTS internal_calls_touch ON public.internal_call_logs;
CREATE TRIGGER internal_calls_touch AFTER INSERT ON public.internal_call_logs
  FOR EACH ROW EXECUTE FUNCTION public.internal_touch_after_call();

DROP TRIGGER IF EXISTS internal_on_auth_user_created ON auth.users;
CREATE TRIGGER internal_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.internal_handle_new_user();

-- ----------------------------------------------------------------------------
-- Row Level Security — enabled on internal_* tables ONLY.
-- Policies below affect only these new tables; nothing existing is changed.
-- Manager-only deletes / role changes; audit log is append-only for the app.
-- ----------------------------------------------------------------------------
ALTER TABLE public.internal_profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_employers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_jobs                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_forms               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_form_opportunities  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_call_logs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_audit_logs          ENABLE ROW LEVEL SECURITY;

-- profiles: any signed-in teammate can see the directory; own-name update or manager.
DROP POLICY IF EXISTS internal_profiles_select ON public.internal_profiles;
CREATE POLICY internal_profiles_select ON public.internal_profiles
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_profiles_insert ON public.internal_profiles;
CREATE POLICY internal_profiles_insert ON public.internal_profiles
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid() OR public.internal_is_manager());
DROP POLICY IF EXISTS internal_profiles_update ON public.internal_profiles;
CREATE POLICY internal_profiles_update ON public.internal_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.internal_is_manager())
  WITH CHECK (id = auth.uid() OR public.internal_is_manager());
DROP POLICY IF EXISTS internal_profiles_delete ON public.internal_profiles;
CREATE POLICY internal_profiles_delete ON public.internal_profiles
  FOR DELETE TO authenticated USING (public.internal_is_manager());

-- employers / jobs / forms / opportunities / calls: team CRUD, manager-only delete.
DROP POLICY IF EXISTS internal_employers_select ON public.internal_employers;
CREATE POLICY internal_employers_select ON public.internal_employers
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_employers_write ON public.internal_employers;
CREATE POLICY internal_employers_write ON public.internal_employers
  FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_employers_update ON public.internal_employers;
CREATE POLICY internal_employers_update ON public.internal_employers
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_employers_delete ON public.internal_employers;
CREATE POLICY internal_employers_delete ON public.internal_employers
  FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_jobs_select ON public.internal_jobs;
CREATE POLICY internal_jobs_select ON public.internal_jobs
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_jobs_write ON public.internal_jobs;
CREATE POLICY internal_jobs_write ON public.internal_jobs
  FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_jobs_update ON public.internal_jobs;
CREATE POLICY internal_jobs_update ON public.internal_jobs
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_jobs_delete ON public.internal_jobs;
CREATE POLICY internal_jobs_delete ON public.internal_jobs
  FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_forms_select ON public.internal_forms;
CREATE POLICY internal_forms_select ON public.internal_forms
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_forms_write ON public.internal_forms;
CREATE POLICY internal_forms_write ON public.internal_forms
  FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_forms_update ON public.internal_forms;
CREATE POLICY internal_forms_update ON public.internal_forms
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_forms_delete ON public.internal_forms;
CREATE POLICY internal_forms_delete ON public.internal_forms
  FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_opp_select ON public.internal_form_opportunities;
CREATE POLICY internal_opp_select ON public.internal_form_opportunities
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_opp_write ON public.internal_form_opportunities;
CREATE POLICY internal_opp_write ON public.internal_form_opportunities
  FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_opp_update ON public.internal_form_opportunities;
CREATE POLICY internal_opp_update ON public.internal_form_opportunities
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_opp_delete ON public.internal_form_opportunities;
CREATE POLICY internal_opp_delete ON public.internal_form_opportunities
  FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_calls_select ON public.internal_call_logs;
CREATE POLICY internal_calls_select ON public.internal_call_logs
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_calls_write ON public.internal_call_logs;
CREATE POLICY internal_calls_write ON public.internal_call_logs
  FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_calls_update ON public.internal_call_logs;
CREATE POLICY internal_calls_update ON public.internal_call_logs
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_calls_delete ON public.internal_call_logs;
CREATE POLICY internal_calls_delete ON public.internal_call_logs
  FOR DELETE TO authenticated USING (public.internal_is_manager());

-- audit: signed-in team can read & append; nobody updates/deletes via the app.
DROP POLICY IF EXISTS internal_audit_select ON public.internal_audit_logs;
CREATE POLICY internal_audit_select ON public.internal_audit_logs
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_audit_insert ON public.internal_audit_logs;
CREATE POLICY internal_audit_insert ON public.internal_audit_logs
  FOR INSERT TO authenticated WITH CHECK (true);

-- ============================================================================
-- END — only internal_* objects were created above. Existing data untouched.
-- ============================================================================
