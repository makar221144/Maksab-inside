import type { InternalData } from './types';
import { monthKey } from './utils';

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(10, 30, 0, 0);
  return d.toISOString();
};
const daysAgoMonth = (n: number) => daysAgo(n);

const MANAGER_ID = 'demo-manager-0000-0000-0000-000000000001';
const EMPLOYEE_ID = 'demo-employee-0000-0000-0000-000000000002';
const EMPLOYER_1 = 'demo-emp-00000000-0000-0000-0000-000000000001';
const EMPLOYER_2 = 'demo-emp-00000000-0000-0000-0000-000000000002';
const EMPLOYER_3 = 'demo-emp-00000000-0000-0000-0000-000000000003';
const JOB_1 = 'demo-job-00000000-0000-0000-0000-000000000001';
const JOB_2 = 'demo-job-00000000-0000-0000-0000-000000000002';
const JOB_3 = 'demo-job-00000000-0000-0000-0000-000000000003';
const FORM_1 = 'demo-form-00000000-0000-0000-0000-000000000001';
const FORM_2 = 'demo-form-00000000-0000-0000-0000-000000000002';
const FORM_3 = 'demo-form-00000000-0000-0000-0000-000000000003';

/** Local demo dataset (only used when Supabase env vars are absent). */
export function seedDemoData(): InternalData {
  const year = new Date().getFullYear();
  const mk = monthKey(new Date());
  return {
    profiles: [
      { id: MANAGER_ID, email: 'manager@maksab.demo', full_name: 'مدير النظام', role: 'manager', is_active: true, created_at: daysAgo(60), updated_at: daysAgo(60) },
      { id: EMPLOYEE_ID, email: 'employee@maksab.demo', full_name: 'أحمد الموظف', role: 'employee', is_active: true, created_at: daysAgo(45), updated_at: daysAgo(45) },
    ],
    employers: [
      {
        id: EMPLOYER_1, name: 'محل الأمانة للملابس', company_name: 'الأمانة', phone: '07701234567', phone2: '',
        email: '', area: 'بغداد - المنصور', address_text: 'تقاطع الرواد، مجاور صيدلية المنصور',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Al+Rawad+Mansour+Baghdad',
        latitude: 33.3152, longitude: 44.3486, notes: 'يطلب بائعين شباب بخبرة سنة على الأقل.',
        last_contacted_at: daysAgo(3), calls_this_month: 2, calls_month_key: mk,
        created_by: MANAGER_ID, created_at: daysAgo(40), updated_at: daysAgo(3),
      },
      {
        id: EMPLOYER_2, name: 'مطعم الشام العراقي', company_name: 'الشام', phone: '07809876543', phone2: '07701112233',
        email: '', area: 'بغداد - الكرادة', address_text: 'شارع 62، قرب ساحة الواثق',
        location_url: '', latitude: null, longitude: null, notes: 'يحتاج كاشير وكابتن صالة.',
        last_contacted_at: null, calls_this_month: 0, calls_month_key: '',
        created_by: MANAGER_ID, created_at: daysAgo(35), updated_at: daysAgo(35),
      },
      {
        id: EMPLOYER_3, name: 'شركة النور للتقنية', company_name: 'النور', phone: '07501239876', phone2: '',
        email: '', area: 'أربيل - عينكاوا', address_text: 'شارع 100، بناية النور ط2',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Erbil+Ainkawa',
        latitude: 36.159, longitude: 44.009, notes: '',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk,
        created_by: EMPLOYEE_ID, created_at: daysAgo(20), updated_at: daysAgo(1),
      },
    ],
    jobs: [
      {
        id: JOB_1, job_code: 'JOB-1001', title: 'بائع ملابس رجالي', category: 'مبيعات',
        description: 'بيع وترتيب البضاعة داخل المحل.', requirements: 'خبرة سنة، مظهر لائق، سكن قريب من المنصور',
        salary_text: '550,000 دينار', working_hours: '9ص - 9م',
        employer_id: EMPLOYER_1, employer_name: 'محل الأمانة للملابس', employer_phone: '07701234567',
        area: 'بغداد - المنصور', address_text: 'تقاطع الرواد، مجاور صيدلية المنصور',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Al+Rawad+Mansour+Baghdad',
        latitude: 33.3152, longitude: 44.3486, status: 'متاحة',
        image_url: '', gender_required: 'لا فرق', vacancies: 1, interview_place: '',
        last_contacted_at: daysAgo(3), calls_this_month: 2, calls_month_key: mk,
        created_by: MANAGER_ID, created_at: daysAgo(30), updated_at: daysAgo(3),
      },
      {
        id: JOB_2, job_code: 'JOB-1002', title: 'كابتن صالة مطعم', category: 'ضيافة',
        description: 'استقبال الزبائن ومتابعة الطلبات.', requirements: 'خبرة بمطاعم، لغة إنجليزية أساسية',
        salary_text: '600,000 دينار + عمولة', working_hours: '11ص - 11م',
        employer_id: EMPLOYER_2, employer_name: 'مطعم الشام العراقي', employer_phone: '07809876543',
        area: 'بغداد - الكرادة', address_text: 'شارع 62، قرب ساحة الواثق',
        location_url: '', latitude: null, longitude: null, status: 'متاحة',
        image_url: '', gender_required: 'لا فرق', vacancies: 2, interview_place: '',
        last_contacted_at: null, calls_this_month: 0, calls_month_key: '',
        created_by: MANAGER_ID, created_at: daysAgo(12), updated_at: daysAgo(12),
      },
      {
        id: JOB_3, job_code: 'JOB-1003', title: 'فني صيانة هواتف', category: 'تقنية',
        description: 'صيانة وبرمجة الهواتف داخل المركز.', requirements: 'خبرة سنة على الأقل بأجهزة سامسونج وآيفون',
        salary_text: '700,000 دينار', working_hours: '10ص - 8م',
        employer_id: EMPLOYER_3, employer_name: 'شركة النور للتقنية', employer_phone: '07501239876',
        area: 'أربيل - عينكاوا', address_text: 'شارع 100، بناية النور ط2',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Erbil+Ainkawa',
        latitude: 36.159, longitude: 44.009, status: 'مشغولة',
        image_url: '', gender_required: 'لا فرق', vacancies: 1, interview_place: '',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk,
        created_by: EMPLOYEE_ID, created_at: daysAgo(18), updated_at: daysAgo(1),
      },
    ],
    forms: [
      {
        id: FORM_1, form_code: `FRM-${year}-0001`, applicant_name: 'محمد علي حسن', phone: '07704445566', phone2: '',
        email: 'mohammed@example.com', gender: 'ذكر', age: 24, education: 'سادس إعدادي',
        experience: 'سنتين مبيعات', skills: 'تعامل مع الزبائن، POS', address_text: 'المنصور - حي الجامعة', area: 'بغداد - المنصور',
        package_type: '5 فرص', allowed_opportunities: 5, used_opportunities: 2, remaining_opportunities: 3,
        assigned_employee_id: EMPLOYEE_ID, assigned_employee_name: 'أحمد الموظف', promoter_name: 'حيدر المياحي', created_by_name: 'أحمد الموظف', created_by: EMPLOYEE_ID, photo_url: '', status: 'قيد المتابعة',
        notes: 'يفضل وظائف المبيعات القريبة من سكنه.',
        created_at: daysAgoMonth(9), updated_at: daysAgo(3),
      },
      {
        id: FORM_2, form_code: `FRM-${year}-0002`, applicant_name: 'زينب كريم محمد', phone: '07807778899', phone2: '',
        email: '', gender: 'أنثى', age: 22, education: 'معهد فني', experience: 'سنة كاشير',
        skills: 'حاسوب، محاسبة أساسية', address_text: 'الكرادة - شارع فلسطين', area: 'بغداد - الكرادة',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 2, remaining_opportunities: 0,
        assigned_employee_id: EMPLOYEE_ID, assigned_employee_name: 'أحمد الموظف', promoter_name: 'حيدر المياحي', created_by_name: 'أحمد الموظف', created_by: EMPLOYEE_ID, photo_url: '', status: 'قيد المتابعة',
        notes: 'استنفدت الفرصتين — أي إسناد جديد يحتاج تجاوز المدير مع سبب.',
        created_at: daysAgoMonth(32), updated_at: daysAgo(5),
      },
      {
        id: FORM_3, form_code: `FRM-${year}-0003`, applicant_name: 'يوسف عمر خالد', phone: '07503332211', phone2: '',
        email: '', gender: 'ذكر', age: 27, education: 'بكالوريوس حاسبات', experience: '3 سنوات صيانة',
        skills: 'صيانة هواتف، سوفت وير', address_text: 'عينكاوا', area: 'أربيل - عينكاوا',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
        assigned_employee_id: MANAGER_ID, assigned_employee_name: 'مدير النظام', promoter_name: '', created_by_name: 'مدير النظام', created_by: MANAGER_ID, photo_url: '', status: 'جديدة',
        notes: '', created_at: daysAgo(2), updated_at: daysAgo(2),
      },
    ],
    opportunities: [
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000001', form_id: FORM_1, job_id: JOB_1, employer_id: EMPLOYER_1,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'أول فرصة: مقابلة يوم الأحد.',
        created_at: daysAgo(4), updated_at: daysAgo(4),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000002', form_id: FORM_1, job_id: JOB_2, employer_id: EMPLOYER_2,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'مرفوضة من المرشح', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'رفضها المرشح بسبب بعد المسافة.',
        created_at: daysAgo(6), updated_at: daysAgo(5),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000003', form_id: FORM_2, job_id: JOB_2, employer_id: EMPLOYER_2,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: '',
        created_at: daysAgo(20), updated_at: daysAgo(20),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000004', form_id: FORM_2, job_id: JOB_1, employer_id: EMPLOYER_1,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'ملغاة', counts_toward_quota: false,
        is_quota_override: false, override_reason: '', notes: 'أُلغيت قبل الإسناد النهائي — لا تُحسب.',
        created_at: daysAgo(10), updated_at: daysAgo(10),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000005', form_id: FORM_2, job_id: JOB_3, employer_id: EMPLOYER_3,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'فرصة ثانية بعد رفض الأولى.',
        created_at: daysAgo(5), updated_at: daysAgo(5),
      },
    ],
    callLogs: [
      {
        id: 'demo-call-00000000-0000-0000-0000-000000000001', employer_id: EMPLOYER_1, job_id: JOB_1, form_id: null,
        caller_id: EMPLOYEE_ID, caller_name: 'أحمد الموظف', contacted_at: daysAgo(3), outcome: 'تم الرد - مهتم',
        notes: 'أكد بقاء الوظيفة متاحة وطلب إرسال مرشحين هذا الأسبوع.', created_at: daysAgo(3), updated_at: daysAgo(3),
      },
      {
        id: 'demo-call-00000000-0000-0000-0000-000000000002', employer_id: EMPLOYER_1, job_id: JOB_1, form_id: null,
        caller_id: EMPLOYEE_ID, caller_name: 'أحمد الموظف', contacted_at: daysAgo(10), outcome: 'مشغول',
        notes: 'طلب معاودة بعد الظهر.', created_at: daysAgo(10), updated_at: daysAgo(10),
      },
      {
        id: 'demo-call-00000000-0000-0000-0000-000000000003', employer_id: EMPLOYER_3, job_id: JOB_3, form_id: null,
        caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: daysAgo(1), outcome: 'الوظيفة امتلأت',
        notes: 'امتلأت الوظيفة، طلبوا الاحتفاظ بأرقام فنيين احتياط.', created_at: daysAgo(1), updated_at: daysAgo(1),
      },
    ],
    auditLogs: [
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000001', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'create_job', entity_type: 'internal_jobs', entity_id: JOB_1,
        entity_label: 'JOB-1001 — بائع ملابس رجالي', details: {}, reason: '', created_at: daysAgo(30),
      },
    ],
    cashboxes: [
      { id: 'demo-box-00000000-0000-0000-0000-000000000001', name: 'الصندوق النقدي', kind: 'cash', opening_balance: 50000, is_active: true, notes: '', created_at: daysAgo(60), updated_at: daysAgo(60) },
      { id: 'demo-box-00000000-0000-0000-0000-000000000002', name: 'زين كاش', kind: 'zaincash', opening_balance: 0, is_active: true, notes: '', created_at: daysAgo(60), updated_at: daysAgo(60) },
      { id: 'demo-box-00000000-0000-0000-0000-000000000003', name: 'حساب مصرفي', kind: 'bank', opening_balance: 250000, is_active: true, notes: '', created_at: daysAgo(60), updated_at: daysAgo(60) },
    ],
    payments: [
      { id: 'demo-pay-00000000-0000-0000-0000-000000000001', receipt_no: 1001, kind: 'employer', form_id: null, employer_id: EMPLOYER_1, job_id: JOB_1, amount: 15000, method: 'نقد', cashbox_id: 'demo-box-00000000-0000-0000-0000-000000000001', paid_at: daysAgo(2), received_by: EMPLOYEE_ID, received_by_name: 'أحمد الموظف', notes: 'دفعة أولى من رسم التوظيف.', created_at: daysAgo(2), updated_at: daysAgo(2) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000002', receipt_no: 1002, kind: 'employer', form_id: null, employer_id: EMPLOYER_3, job_id: JOB_3, amount: 10000, method: 'زين كاش', cashbox_id: 'demo-box-00000000-0000-0000-0000-000000000002', paid_at: daysAgo(6), received_by: MANAGER_ID, received_by_name: 'مدير النظام', notes: '', created_at: daysAgo(6), updated_at: daysAgo(6) },
    ],
    charges: [
      { id: 'demo-charge-00000000-0000-0000-0000-000000000001', employer_id: EMPLOYER_1, job_id: JOB_1, title: 'رسم توظيف ناجح', amount: 30000, charged_at: daysAgo(9), charged_by_name: 'مدير النظام', notes: 'يُستكمل عند بدء المرشح العمل.', created_at: daysAgo(9), updated_at: daysAgo(9) },
    ],
    expenses: [
      { id: 'demo-exp-00000000-0000-0000-0000-000000000001', title: 'حملة إعلان فيسبوك', category: 'إعلانات وتسويق', amount: 20000, cashbox_id: 'demo-box-00000000-0000-0000-0000-000000000003', spent_at: daysAgo(4), spent_by_name: 'مدير النظام', notes: '', created_at: daysAgo(4), updated_at: daysAgo(4) },
    ],
    transfers: [],
    settings: { default_form_price: 10000 },
  };
}
