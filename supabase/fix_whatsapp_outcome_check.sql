-- The original outcome CHECK on internal_call_logs predates the WhatsApp
-- feature: it lacks 'تواصل واتساب', so every WhatsApp call-log upsert was
-- rejected by Postgres (23514) and dead-lettered in the offline sync queue
-- (the source of the long-stuck `internal_call_logs` sync error).
-- Re-create the constraint including the WhatsApp outcome.
ALTER TABLE public.internal_call_logs DROP CONSTRAINT IF EXISTS internal_call_logs_outcome_check;
ALTER TABLE public.internal_call_logs ADD CONSTRAINT internal_call_logs_outcome_check
  CHECK (outcome = ANY (ARRAY[
    'تم الرد - مهتم',
    'لا رد',
    'مشغول',
    'طلب معاودة الاتصال',
    'تواصل واتساب',
    'الوظيفة امتلأت',
    'غير مهتم',
    'رقم خاطئ',
    'أخرى'
  ]));
