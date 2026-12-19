-- ===== قسم الحسابات (إضافي فقط — مشروع مكسب إنسايد) =====
-- Safe to re-run (idempotent). Does not touch existing columns/data.

CREATE SEQUENCE IF NOT EXISTS public.internal_receipt_seq START WITH 1001;

-- سعر الاستمارة يُحفظ نسخة على كل استمارة وقت إنشائها (snapshot)
ALTER TABLE public.internal_forms ADD COLUMN IF NOT EXISTS form_price numeric NOT NULL DEFAULT 0;

-- إعدادات عامة (مفتاح/قيمة) — سعر الاستمارة الافتراضي وغيره
CREATE TABLE IF NOT EXISTS public.internal_app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.internal_cashboxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'cash',
  opening_balance numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.internal_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no bigint NOT NULL DEFAULT nextval('public.internal_receipt_seq'),
  kind text NOT NULL DEFAULT 'form',
  form_id uuid REFERENCES public.internal_forms(id) ON DELETE SET NULL,
  employer_id uuid REFERENCES public.internal_employers(id) ON DELETE SET NULL,
  job_id uuid REFERENCES public.internal_jobs(id) ON DELETE SET NULL,
  amount numeric NOT NULL CHECK (amount > 0),
  method text NOT NULL DEFAULT 'نقد',
  cashbox_id uuid REFERENCES public.internal_cashboxes(id) ON DELETE SET NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  received_by uuid,
  received_by_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.internal_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employer_id uuid NOT NULL REFERENCES public.internal_employers(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.internal_jobs(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT 'رسم',
  amount numeric NOT NULL CHECK (amount > 0),
  charged_at timestamptz NOT NULL DEFAULT now(),
  charged_by_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.internal_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'أخرى',
  amount numeric NOT NULL CHECK (amount > 0),
  cashbox_id uuid REFERENCES public.internal_cashboxes(id) ON DELETE SET NULL,
  spent_at timestamptz NOT NULL DEFAULT now(),
  spent_by_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.internal_box_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_box_id uuid NOT NULL REFERENCES public.internal_cashboxes(id) ON DELETE CASCADE,
  to_box_id uuid NOT NULL REFERENCES public.internal_cashboxes(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  transferred_at timestamptz NOT NULL DEFAULT now(),
  transferred_by_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- row-level security (same pattern as the other internal_* tables)
ALTER TABLE public.internal_app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_cashboxes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_box_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS internal_settings_select ON public.internal_app_settings;
CREATE POLICY internal_settings_select ON public.internal_app_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_settings_write ON public.internal_app_settings;
CREATE POLICY internal_settings_write ON public.internal_app_settings FOR INSERT TO authenticated WITH CHECK (public.internal_is_manager());
DROP POLICY IF EXISTS internal_settings_update ON public.internal_app_settings;
CREATE POLICY internal_settings_update ON public.internal_app_settings FOR UPDATE TO authenticated USING (public.internal_is_manager()) WITH CHECK (public.internal_is_manager());
DROP POLICY IF EXISTS internal_settings_delete ON public.internal_app_settings;
CREATE POLICY internal_settings_delete ON public.internal_app_settings FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_boxes_select ON public.internal_cashboxes;
CREATE POLICY internal_boxes_select ON public.internal_cashboxes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_boxes_write ON public.internal_cashboxes;
CREATE POLICY internal_boxes_write ON public.internal_cashboxes FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_boxes_update ON public.internal_cashboxes;
CREATE POLICY internal_boxes_update ON public.internal_cashboxes FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_boxes_delete ON public.internal_cashboxes;
CREATE POLICY internal_boxes_delete ON public.internal_cashboxes FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_payments_select ON public.internal_payments;
CREATE POLICY internal_payments_select ON public.internal_payments FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_payments_write ON public.internal_payments;
CREATE POLICY internal_payments_write ON public.internal_payments FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_payments_update ON public.internal_payments;
CREATE POLICY internal_payments_update ON public.internal_payments FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_payments_delete ON public.internal_payments;
CREATE POLICY internal_payments_delete ON public.internal_payments FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_charges_select ON public.internal_charges;
CREATE POLICY internal_charges_select ON public.internal_charges FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_charges_write ON public.internal_charges;
CREATE POLICY internal_charges_write ON public.internal_charges FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_charges_update ON public.internal_charges;
CREATE POLICY internal_charges_update ON public.internal_charges FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_charges_delete ON public.internal_charges;
CREATE POLICY internal_charges_delete ON public.internal_charges FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_expenses_select ON public.internal_expenses;
CREATE POLICY internal_expenses_select ON public.internal_expenses FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_expenses_write ON public.internal_expenses;
CREATE POLICY internal_expenses_write ON public.internal_expenses FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_expenses_update ON public.internal_expenses;
CREATE POLICY internal_expenses_update ON public.internal_expenses FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_expenses_delete ON public.internal_expenses;
CREATE POLICY internal_expenses_delete ON public.internal_expenses FOR DELETE TO authenticated USING (public.internal_is_manager());

DROP POLICY IF EXISTS internal_transfers_select ON public.internal_box_transfers;
CREATE POLICY internal_transfers_select ON public.internal_box_transfers FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS internal_transfers_write ON public.internal_box_transfers;
CREATE POLICY internal_transfers_write ON public.internal_box_transfers FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS internal_transfers_update ON public.internal_box_transfers;
CREATE POLICY internal_transfers_update ON public.internal_box_transfers FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS internal_transfers_delete ON public.internal_box_transfers;
CREATE POLICY internal_transfers_delete ON public.internal_box_transfers FOR DELETE TO authenticated USING (public.internal_is_manager());

-- updated_at triggers
DROP TRIGGER IF EXISTS internal_settings_updated_at ON public.internal_app_settings;
CREATE TRIGGER internal_settings_updated_at BEFORE UPDATE ON public.internal_app_settings FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();
DROP TRIGGER IF EXISTS internal_boxes_updated_at ON public.internal_cashboxes;
CREATE TRIGGER internal_boxes_updated_at BEFORE UPDATE ON public.internal_cashboxes FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();
DROP TRIGGER IF EXISTS internal_payments_updated_at ON public.internal_payments;
CREATE TRIGGER internal_payments_updated_at BEFORE UPDATE ON public.internal_payments FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();
DROP TRIGGER IF EXISTS internal_charges_updated_at ON public.internal_charges;
CREATE TRIGGER internal_charges_updated_at BEFORE UPDATE ON public.internal_charges FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();
DROP TRIGGER IF EXISTS internal_expenses_updated_at ON public.internal_expenses;
CREATE TRIGGER internal_expenses_updated_at BEFORE UPDATE ON public.internal_expenses FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();
DROP TRIGGER IF EXISTS internal_transfers_updated_at ON public.internal_box_transfers;
CREATE TRIGGER internal_transfers_updated_at BEFORE UPDATE ON public.internal_box_transfers FOR EACH ROW EXECUTE FUNCTION public.internal_set_updated_at();

-- seeds (idempotent)
INSERT INTO public.internal_app_settings(key, value) VALUES ('default_form_price', '10000'::jsonb)
  ON CONFLICT (key) DO NOTHING;

INSERT INTO public.internal_cashboxes(name, kind) SELECT 'الصندوق النقدي', 'cash'
  WHERE NOT EXISTS (SELECT 1 FROM public.internal_cashboxes WHERE name = 'الصندوق النقدي');
INSERT INTO public.internal_cashboxes(name, kind) SELECT 'زين كاش', 'zaincash'
  WHERE NOT EXISTS (SELECT 1 FROM public.internal_cashboxes WHERE name = 'زين كاش');
INSERT INTO public.internal_cashboxes(name, kind) SELECT 'حساب مصرفي', 'bank'
  WHERE NOT EXISTS (SELECT 1 FROM public.internal_cashboxes WHERE name = 'حساب مصرفي');
