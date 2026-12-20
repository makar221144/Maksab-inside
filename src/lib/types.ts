export type Role = 'manager' | 'employee';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Employer {
  id: string;
  name: string;
  company_name: string;
  phone: string;
  phone2: string;
  email: string;
  area: string;
  address_text: string;
  location_url: string;
  latitude: number | null;
  longitude: number | null;
  notes: string;
  last_contacted_at: string | null;
  calls_this_month: number;
  calls_month_key: string;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type JobStatus = 'متاحة' | 'مشغولة' | 'موقوفة';

export interface Job {
  id: string;
  job_code: string;
  title: string;
  category: string;
  description: string;
  requirements: string;
  salary_text: string;
  working_hours: string;
  employer_id: string | null;
  employer_name: string;
  employer_phone: string;
  area: string;
  address_text: string;
  location_url: string;
  latitude: number | null;
  longitude: number | null;
  status: JobStatus;
  archived_at?: string | null;
  pinned_at?: string | null;
  image_url: string;
  gender_required: string;
  vacancies: number;
  interview_place: string;
  last_contacted_at: string | null;
  calls_this_month: number;
  calls_month_key: string;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type FormStatus = 'جديدة' | 'قيد المتابعة' | 'تم التوظيف' | 'ملغاة' | 'موقوفة';

export interface FormAttachment {
  name: string;
  url: string;
  kind: 'image' | 'pdf' | 'file';
  size?: number;
}

export interface FormRecord {
  id: string;
  form_code: string;
  applicant_name: string;
  phone: string;
  phone2: string;
  email: string;
  gender: string;
  age: number | null;
  education: string;
  experience: string;
  skills: string;
  address_text: string;
  area: string;
  package_type: string;
  allowed_opportunities: number;
  used_opportunities: number;
  remaining_opportunities: number;
  assigned_employee_id: string | null;
  assigned_employee_name: string;
  status: FormStatus;
  notes: string;
  promoter_name: string;
  promoter_id?: string | null;
  created_by_name: string;
  photo_url: string;
  attachments?: FormAttachment[];
  archived_at?: string | null;
  form_price?: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type OpportunityStatus =
  | 'مُسندة'
  | 'مرفوضة من المرشح'
  | 'مرفوضة من صاحب العمل'
  | 'تم التوظيف'
  | 'ملغاة';

export interface FormOpportunity {
  id: string;
  form_id: string;
  job_id: string | null;
  employer_id: string | null;
  assigned_by: string | null;
  assigned_by_name: string;
  status: OpportunityStatus;
  counts_toward_quota: boolean;
  is_quota_override: boolean;
  override_reason: string;
  notes: string;
  next_follow_up_at?: string | null;
  created_at: string;
  updated_at: string;
}

export const CALL_OUTCOMES = [
  'تم الرد - مهتم',
  'لا رد',
  'مشغول',
  'طلب معاودة الاتصال',
  'تواصل واتساب',
  'الوظيفة امتلأت',
  'غير مهتم',
  'رقم خاطئ',
  'أخرى',
] as const;

export interface CallLog {
  id: string;
  employer_id: string | null;
  job_id: string | null;
  form_id: string | null;
  caller_id: string | null;
  caller_name: string;
  contacted_at: string;
  outcome: string;
  duration_min?: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  details: Record<string, unknown>;
  reason: string;
  created_at: string;
}

export const PAYMENT_METHODS = ['نقد', 'زين كاش', 'حوالة مصرفية', 'شيك', 'أخرى'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const EXPENSE_CATEGORIES = ['إيجار', 'رواتب', 'إعلانات وتسويق', 'نقل ومواصلات', 'قرطاسية ومستلزمات', 'صيانة', 'خدمات واشتراكات', 'أخرى'] as const;

export const CHARGE_PRESETS = ['رسم نشر وظيفة', 'رسم توظيف ناجح', 'اشتراك شهري', 'عمولة توظيف', 'رسم آخر'] as const;

export const BOX_KINDS = ['cash', 'zaincash', 'bank', 'other'] as const;
export type BoxKind = (typeof BOX_KINDS)[number];

export interface PaymentRecord {
  id: string;
  receipt_no: number;
  kind: 'form' | 'employer';
  form_id: string | null;
  employer_id: string | null;
  job_id: string | null;
  amount: number;
  method: string;
  cashbox_id: string | null;
  paid_at: string;
  received_by?: string | null;
  received_by_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface EmployerCharge {
  id: string;
  employer_id: string;
  job_id: string | null;
  title: string;
  amount: number;
  charged_at: string;
  charged_by_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  cashbox_id: string | null;
  spent_at: string;
  spent_by_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Cashbox {
  id: string;
  name: string;
  kind: string;
  opening_balance: number;
  is_active: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface BoxTransfer {
  id: string;
  from_box_id: string;
  to_box_id: string;
  amount: number;
  transferred_at: string;
  transferred_by_name: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export type SettingsMap = Record<string, unknown>;

export type PromoterCommissionType = 'fixed' | 'percent';

export interface Promoter {
  id: string;
  code: string;
  name: string;
  phone: string;
  phone2: string;
  notes: string;
  commission_type: PromoterCommissionType;
  commission_value: number;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type PromoterLedgerKind = 'commission' | 'payout' | 'adjustment';

export interface PromoterLedgerEntry {
  id: string;
  promoter_id: string;
  kind: PromoterLedgerKind;
  /** Signed: positive = credit (commission), negative = payout/debit. */
  amount: number;
  form_id?: string | null;
  cashbox_id?: string | null;
  method: string;
  notes: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface InternalData {
  profiles: Profile[];
  employers: Employer[];
  jobs: Job[];
  forms: FormRecord[];
  opportunities: FormOpportunity[];
  callLogs: CallLog[];
  auditLogs: AuditLog[];
  payments: PaymentRecord[];
  charges: EmployerCharge[];
  expenses: ExpenseRecord[];
  cashboxes: Cashbox[];
  transfers: BoxTransfer[];
  promoters: Promoter[];
  promoterLedger: PromoterLedgerEntry[];
  settings: SettingsMap;
}

export const emptyData = (): InternalData => ({
  profiles: [],
  employers: [],
  jobs: [],
  forms: [],
  opportunities: [],
  callLogs: [],
  auditLogs: [],
  payments: [],
  charges: [],
  expenses: [],
  cashboxes: [],
  transfers: [],
  promoters: [],
  promoterLedger: [],
  settings: {},
});

/** One queued offline mutation, persisted in IndexedDB (see lib/offline.ts). */
export interface SyncOp {
  opId: string;
  table:
    | 'internal_employers'
    | 'internal_jobs'
    | 'internal_forms'
    | 'internal_form_opportunities'
    | 'internal_call_logs'
    | 'internal_audit_logs'
    | 'internal_profiles'
    | 'internal_payments'
    | 'internal_charges'
    | 'internal_expenses'
    | 'internal_cashboxes'
    | 'internal_box_transfers'
    | 'internal_promoters'
    | 'internal_promoter_ledger'
    | 'internal_app_settings';
  kind: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  queuedAt: string;
  attempts: number;
  lastError?: string;
  dead?: boolean;
  deadReason?: string;
}
