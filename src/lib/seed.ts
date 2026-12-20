import type { CallLog, InternalData } from './types';
import { monthKey } from './utils';

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(10, 30, 0, 0);
  return d.toISOString();
};
/** Like daysAgo but with a chosen clock time (for call-log variety). */
const at = (days: number, h = 10, m = 30) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const daysAgoMonth = (n: number) => daysAgo(n);

const MANAGER_ID = 'demo-manager-0000-0000-0000-000000000001';
const EMPLOYEE_ID = 'demo-employee-0000-0000-0000-000000000002';
const SARA_ID = 'demo-employee-0000-0000-0000-000000000003';
const KHALID_ID = 'demo-employee-0000-0000-0000-000000000004';
const EMPLOYER_1 = 'demo-emp-00000000-0000-0000-0000-000000000001';
const EMPLOYER_2 = 'demo-emp-00000000-0000-0000-0000-000000000002';
const EMPLOYER_3 = 'demo-emp-00000000-0000-0000-0000-000000000003';
const EMPLOYER_4 = 'demo-emp-00000000-0000-0000-0000-000000000004';
const EMPLOYER_5 = 'demo-emp-00000000-0000-0000-0000-000000000005';
const EMPLOYER_6 = 'demo-emp-00000000-0000-0000-0000-000000000006';
const EMPLOYER_7 = 'demo-emp-00000000-0000-0000-0000-000000000007';
const EMPLOYER_8 = 'demo-emp-00000000-0000-0000-0000-000000000008';
const JOB_1 = 'demo-job-00000000-0000-0000-0000-000000000001';
const JOB_2 = 'demo-job-00000000-0000-0000-0000-000000000002';
const JOB_3 = 'demo-job-00000000-0000-0000-0000-000000000003';
const JOB_4 = 'demo-job-00000000-0000-0000-0000-000000000004';
const JOB_5 = 'demo-job-00000000-0000-0000-0000-000000000005';
const JOB_6 = 'demo-job-00000000-0000-0000-0000-000000000006';
const JOB_7 = 'demo-job-00000000-0000-0000-0000-000000000007';
const JOB_8 = 'demo-job-00000000-0000-0000-0000-000000000008';
const JOB_9 = 'demo-job-00000000-0000-0000-0000-000000000009';
const JOB_10 = 'demo-job-00000000-0000-0000-0000-000000000010';
const JOB_11 = 'demo-job-00000000-0000-0000-0000-000000000011';
const JOB_12 = 'demo-job-00000000-0000-0000-0000-000000000012';
const FORM_1 = 'demo-form-00000000-0000-0000-0000-000000000001';
const FORM_2 = 'demo-form-00000000-0000-0000-0000-000000000002';
const FORM_3 = 'demo-form-00000000-0000-0000-0000-000000000003';
const FORM_4 = 'demo-form-00000000-0000-0000-0000-000000000004';
const FORM_5 = 'demo-form-00000000-0000-0000-0000-000000000005';
const FORM_6 = 'demo-form-00000000-0000-0000-0000-000000000006';
const FORM_7 = 'demo-form-00000000-0000-0000-0000-000000000007';
const FORM_8 = 'demo-form-00000000-0000-0000-0000-000000000008';
const FORM_9 = 'demo-form-00000000-0000-0000-0000-000000000009';
const FORM_10 = 'demo-form-00000000-0000-0000-0000-000000000010';
const PROMOTER_1 = 'demo-promoter-00000000-0000-0000-0000-000000000001';
const PROMOTER_2 = 'demo-promoter-00000000-0000-0000-0000-000000000002';
const BOX_CASH = 'demo-box-00000000-0000-0000-0000-000000000001';
const BOX_ZAIN = 'demo-box-00000000-0000-0000-0000-000000000002';
const BOX_BANK = 'demo-box-00000000-0000-0000-0000-000000000003';

const PHOTO_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Crect width='100%25' height='100%25' fill='%23E8DFC8'/%3E%3Ccircle cx='200' cy='150' r='70' fill='%23C8A24A'/%3E%3Crect x='110' y='240' width='180' height='110' rx='50' fill='%23C8A24A'/%3E%3C/svg%3E";
const DOC_SVG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300'%3E%3Crect width='100%25' height='100%25' fill='%23F0E9DB'/%3E%3Crect x='30' y='30' width='340' height='240' rx='12' fill='%23FFFFFF' stroke='%23C8A24A' stroke-width='4'/%3E%3Ctext x='50%25' y='55%25' font-size='26' text-anchor='middle' fill='%238A6D2C'%3E%D9%85%D8%B3%D8%AA%D9%85%D8%B3%D9%83%3C/text%3E%3C/svg%3E";

/** Local demo dataset (only used in demo mode). Rich + time-relative so every
 *  status (fresh/stuck/debt/follow-ups/idle staff) is visible immediately. */
export function seedDemoData(): InternalData {
  const year = new Date().getFullYear();
  const mk = monthKey(new Date());
  const call = (n: number, o: Partial<CallLog> & Pick<CallLog, 'contacted_at'>): CallLog => ({
    id: `demo-call-00000000-0000-0000-0000-000000000${String(n).padStart(3, '0')}`,
    employer_id: null, job_id: null, form_id: null,
    caller_id: EMPLOYEE_ID, caller_name: 'أحمد الموظف',
    outcome: 'تم الرد - مهتم', duration_min: null, notes: '',
    ...o,
    created_at: o.contacted_at, updated_at: o.contacted_at,
  });
  return {
    profiles: [
      { id: MANAGER_ID, email: 'manager@maksab.demo', full_name: 'مدير النظام', role: 'manager', is_active: true, created_at: daysAgo(60), updated_at: daysAgo(60) },
      { id: EMPLOYEE_ID, email: 'employee@maksab.demo', full_name: 'أحمد الموظف', role: 'employee', is_active: true, created_at: daysAgo(45), updated_at: daysAgo(45) },
      { id: SARA_ID, email: 'sara@maksab.demo', full_name: 'سارة العبيدي', role: 'employee', is_active: true, created_at: daysAgo(50), updated_at: daysAgo(15) },
      { id: KHALID_ID, email: 'khalid@maksab.demo', full_name: 'خالد الجبوري', role: 'employee', is_active: true, created_at: daysAgo(55), updated_at: daysAgo(55) },
    ],
    employers: [
      {
        id: EMPLOYER_1, name: 'محل الأمانة للملابس', company_name: 'الأمانة', phone: '07701234567', phone2: '',
        email: '', area: 'بغداد - المنصور', address_text: 'تقاطع الرواد، مجاور صيدلية المنصور',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Al+Rawad+Mansour+Baghdad',
        latitude: 33.3152, longitude: 44.3486, notes: 'يطلب بائعين شباب بخبرة سنة على الأقل.',
        last_contacted_at: at(0, 9, 15), calls_this_month: 3, calls_month_key: mk,
        created_by: MANAGER_ID, created_at: daysAgo(40), updated_at: daysAgo(0),
      },
      {
        id: EMPLOYER_2, name: 'مطعم الشام العراقي', company_name: 'الشام', phone: '07809876543', phone2: '07701112233',
        email: '', area: 'بغداد - الكرادة', address_text: 'شارع 62، قرب ساحة الواثق',
        location_url: '', latitude: null, longitude: null, notes: 'يحتاج كاشير وكابتن صالة.',
        last_contacted_at: daysAgo(20), calls_this_month: 0, calls_month_key: '',
        created_by: MANAGER_ID, created_at: daysAgo(35), updated_at: daysAgo(20),
      },
      {
        id: EMPLOYER_3, name: 'شركة النور للتقنية', company_name: 'النور', phone: '07501239876', phone2: '',
        email: '', area: 'أربيل - عينكاوا', address_text: 'شارع 100، بناية النور ط2',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Erbil+Ainkawa',
        latitude: 36.159, longitude: 44.009, notes: '',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk,
        created_by: EMPLOYEE_ID, created_at: daysAgo(20), updated_at: daysAgo(1),
      },
      {
        id: EMPLOYER_4, name: 'مركز الهلال الطبي', company_name: 'الهلال', phone: '07801114455', phone2: '',
        email: '', area: 'الحلة - شارع 40', address_text: 'مجمع الهلال الطبي، الطابق الثاني',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Hilla+Iraq',
        latitude: 32.482, longitude: 44.431, notes: 'عيادة أسنان وجلدية — يحتاج سكرتيرة وممرضة.',
        last_contacted_at: at(0, 11, 20), calls_this_month: 1, calls_month_key: mk,
        created_by: SARA_ID, created_at: daysAgo(25), updated_at: daysAgo(0),
      },
      {
        id: EMPLOYER_5, name: 'شركة الأفق للشحن واللوجستي', company_name: 'الأفق', phone: '07713334455', phone2: '07809998877',
        email: '', area: 'بغداد - باب المعظم', address_text: 'ساحة عدن، مخازن الأفق',
        location_url: '', latitude: null, longitude: null, notes: 'توصيل مطاعم — بونص على كل طلب.',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk,
        created_by: SARA_ID, created_at: daysAgo(12), updated_at: daysAgo(1),
      },
      {
        id: EMPLOYER_6, name: 'أزياء بغداد الحديثة', company_name: 'أزياء بغداد', phone: '07515556677', phone2: '07702223344',
        email: '', area: 'بغداد - زيونة', address_text: 'شارع الربيعي، مجاور مول زيونة',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Zayouna+Baghdad',
        latitude: 33.292, longitude: 44.45, notes: 'محل ملابس نسائية — يفضل موظفات.',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk,
        created_by: EMPLOYEE_ID, created_at: daysAgo(18), updated_at: daysAgo(1),
      },
      {
        id: EMPLOYER_7, name: 'مطعم كبابجي الحاتي', company_name: 'الحاتي', phone: '07807771122', phone2: '',
        email: '', area: 'بغداد - الأعظمية', address_text: 'شارع الضباط، قرب جامع الإمام الأعظم',
        location_url: '', latitude: null, longitude: null, notes: 'مطعم مشاوي عائلي، دوام مسائي.',
        last_contacted_at: daysAgo(20), calls_this_month: 0, calls_month_key: '',
        created_by: KHALID_ID, created_at: daysAgo(28), updated_at: daysAgo(20),
      },
      {
        id: EMPLOYER_8, name: 'معرض النصر للسيارات', company_name: 'النصر', phone: '07708889900', phone2: '07504445566',
        email: '', area: 'البصرة - الجزائر', address_text: 'شارع الجزائر، معرض النصر',
        location_url: '', latitude: null, longitude: null, notes: '',
        last_contacted_at: daysAgo(4), calls_this_month: 1, calls_month_key: mk,
        created_by: MANAGER_ID, created_at: daysAgo(9), updated_at: daysAgo(4),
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
        image_url: '', gender_required: 'لا فرق', vacancies: 2, interview_place: '',
        last_contacted_at: at(0, 9, 15), calls_this_month: 3, calls_month_key: mk,
        created_by: MANAGER_ID, created_at: daysAgo(30), updated_at: daysAgo(0),
      },
      {
        id: JOB_2, job_code: 'JOB-1002', title: 'كابتن صالة مطعم', category: 'ضيافة',
        description: 'استقبال الزبائن ومتابعة الطلبات.', requirements: 'خبرة بمطاعم، لغة إنجليزية أساسية',
        salary_text: '600,000 دينار + عمولة', working_hours: '11ص - 11م',
        employer_id: EMPLOYER_2, employer_name: 'مطعم الشام العراقي', employer_phone: '07809876543',
        area: 'بغداد - الكرادة', address_text: 'شارع 62، قرب ساحة الواثق',
        location_url: '', latitude: null, longitude: null, status: 'متاحة',
        image_url: '', gender_required: 'لا فرق', vacancies: 2, interview_place: '',
        last_contacted_at: daysAgo(20), calls_this_month: 0, calls_month_key: '',
        created_by: MANAGER_ID, created_at: daysAgo(26), updated_at: daysAgo(20),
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
      {
        id: JOB_4, job_code: 'JOB-1004', title: 'سائق توصيل طلبات', category: 'لوجستي',
        description: 'توصيل طلبات مطاعم بدراجة الشركة.', requirements: 'إجازة سوق، معرفة بمناطق بغداد',
        salary_text: '650,000 دينار + بونص', working_hours: '12م - 12ص',
        employer_id: EMPLOYER_5, employer_name: 'شركة الأفق للشحن واللوجستي', employer_phone: '07713334455',
        area: 'بغداد - باب المعظم', address_text: 'ساحة عدن، مخازن الأفق',
        location_url: '', latitude: null, longitude: null, status: 'متاحة',
        image_url: '', gender_required: 'ذكر', vacancies: 3, interview_place: 'مقر الشركة الرئيسي',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk, pinned_at: daysAgo(1),
        created_by: SARA_ID, created_at: daysAgo(2), updated_at: daysAgo(1),
      },
      {
        id: JOB_5, job_code: 'JOB-1005', title: 'مندوب مبيعات خارجي', category: 'مبيعات',
        description: 'زيارة محلات وتسويق منتجات الملابس بالجملة.', requirements: 'سيارة خاصة، خبرة مبيعات ميدانية',
        salary_text: '800,000 دينار + عمولة', working_hours: '9ص - 5م',
        employer_id: EMPLOYER_6, employer_name: 'أزياء بغداد الحديثة', employer_phone: '07515556677',
        area: 'بغداد - زيونة', address_text: 'شارع الربيعي، مجاور مول زيونة',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Zayouna+Baghdad',
        latitude: 33.292, longitude: 44.45, status: 'متاحة',
        image_url: '', gender_required: 'لا فرق', vacancies: 2, interview_place: '',
        last_contacted_at: daysAgo(1), calls_this_month: 1, calls_month_key: mk,
        created_by: EMPLOYEE_ID, created_at: daysAgo(15), updated_at: daysAgo(1),
      },
      {
        id: JOB_6, job_code: 'JOB-1006', title: 'محاسب مالي', category: 'إداري',
        description: 'إدارة الحسابات والقيود اليومية للشركة.', requirements: 'بكالوريوس محاسبة، خبرة برامج محاسبية',
        salary_text: '900,000 دينار', working_hours: '8ص - 4م',
        employer_id: EMPLOYER_3, employer_name: 'شركة النور للتقنية', employer_phone: '07501239876',
        area: 'أربيل - عينكاوا', address_text: 'شارع 100، بناية النور ط2',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Erbil+Ainkawa',
        latitude: 36.159, longitude: 44.009, status: 'مشغولة',
        image_url: '', gender_required: 'لا فرق', vacancies: 1, interview_place: '',
        last_contacted_at: daysAgo(9), calls_this_month: 0, calls_month_key: '',
        created_by: MANAGER_ID, created_at: daysAgo(25), updated_at: daysAgo(9),
      },
      {
        id: JOB_7, job_code: 'JOB-1007', title: 'ممرضة جناح داخلي', category: 'صحي',
        description: 'عناية بمرضى الجناح الداخلي ومتابعة العلامات الحيوية.', requirements: 'دبلوم تمريض، خبرة سنة',
        salary_text: '750,000 دينار', working_hours: '7ص - 7م (مناوبات)',
        employer_id: EMPLOYER_4, employer_name: 'مركز الهلال الطبي', employer_phone: '07801114455',
        area: 'الحلة - شارع 40', address_text: 'مجمع الهلال الطبي، الطابق الثاني',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Hilla+Iraq',
        latitude: 32.482, longitude: 44.431, status: 'موقوفة',
        image_url: '', gender_required: 'أنثى', vacancies: 1, interview_place: 'إدارة المركز',
        last_contacted_at: daysAgo(6), calls_this_month: 0, calls_month_key: '',
        created_by: SARA_ID, created_at: daysAgo(20), updated_at: daysAgo(6),
      },
      {
        id: JOB_8, job_code: 'JOB-1008', title: 'خياطة ملابس نسائية', category: 'حرفي',
        description: 'خياطة وتعديل ملابس نسائية داخل المشغل.', requirements: 'خبرة خياطة سنتين على الأقل',
        salary_text: '500,000 دينار', working_hours: '9ص - 4م',
        employer_id: EMPLOYER_6, employer_name: 'أزياء بغداد الحديثة', employer_phone: '07515556677',
        area: 'بغداد - زيونة', address_text: 'شارع الربيعي، مجاور مول زيونة',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Zayouna+Baghdad',
        latitude: 33.292, longitude: 44.45, status: 'متاحة',
        image_url: '', gender_required: 'أنثى', vacancies: 2, interview_place: '',
        last_contacted_at: null, calls_this_month: 0, calls_month_key: '',
        created_by: EMPLOYEE_ID, created_at: daysAgo(5), updated_at: daysAgo(5),
      },
      {
        id: JOB_9, job_code: 'JOB-1009', title: 'سكرتيرة استقبال عيادات', category: 'إداري',
        description: 'استقبال المراجعين وحجز المواعيد وإدارة الملفات.', requirements: 'مظهر لائق، إجادة واتساب وحاسوب',
        salary_text: '550,000 دينار', working_hours: '9ص - 7م',
        employer_id: EMPLOYER_4, employer_name: 'مركز الهلال الطبي', employer_phone: '07801114455',
        area: 'الحلة - شارع 40', address_text: 'مجمع الهلال الطبي، الطابق الثاني',
        location_url: 'https://www.google.com/maps/search/?api=1&query=Hilla+Iraq',
        latitude: 32.482, longitude: 44.431, status: 'متاحة',
        image_url: '', gender_required: 'أنثى', vacancies: 1, interview_place: 'مكتب الاستقبال',
        last_contacted_at: at(0, 11, 20), calls_this_month: 1, calls_month_key: mk,
        created_by: SARA_ID, created_at: daysAgo(8), updated_at: daysAgo(0),
      },
      {
        id: JOB_10, job_code: 'JOB-1010', title: 'ميكانيكي سيارات', category: 'حرفي',
        description: 'صيانة محركات وسيارات حديثة داخل الورشة.', requirements: 'خبرة 3 سنوات، شهادة معتمدة',
        salary_text: '850,000 دينار', working_hours: '8ص - 6م',
        employer_id: EMPLOYER_8, employer_name: 'معرض النصر للسيارات', employer_phone: '07708889900',
        area: 'البصرة - الجزائر', address_text: 'شارع الجزائر، معرض النصر',
        location_url: '', latitude: null, longitude: null, status: 'متاحة',
        image_url: '', gender_required: 'ذكر', vacancies: 1, interview_place: '',
        last_contacted_at: daysAgo(4), calls_this_month: 1, calls_month_key: mk,
        created_by: MANAGER_ID, created_at: daysAgo(9), updated_at: daysAgo(4),
      },
      {
        id: JOB_11, job_code: 'JOB-1011', title: 'عامل تحميل بمخزن', category: 'لوجستي',
        description: 'تحميل وتفريغ وترتيب بضائع المخزن.', requirements: 'لياقة بدنية، دوام مرن',
        salary_text: '450,000 دينار', working_hours: '8ص - 6م',
        employer_id: EMPLOYER_5, employer_name: 'شركة الأفق للشحن واللوجستي', employer_phone: '07713334455',
        area: 'بغداد - باب المعظم', address_text: 'ساحة عدن، مخازن الأفق',
        location_url: '', latitude: null, longitude: null, status: 'مشغولة',
        image_url: '', gender_required: 'ذكر', vacancies: 2, interview_place: '',
        last_contacted_at: daysAgo(7), calls_this_month: 0, calls_month_key: '',
        created_by: SARA_ID, created_at: daysAgo(22), updated_at: daysAgo(7),
      },
      {
        id: JOB_12, job_code: 'JOB-1012', title: 'كاشير مطعم مشاوي', category: 'ضيافة',
        description: 'استلام الدفعات وإصدار الفواتير للزبائن.', requirements: 'خبرة كاشير، دقة بالأرقام',
        salary_text: '500,000 دينار', working_hours: '4م - 12ص',
        employer_id: EMPLOYER_7, employer_name: 'مطعم كبابجي الحاتي', employer_phone: '07807771122',
        area: 'بغداد - الأعظمية', address_text: 'شارع الضباط، قرب جامع الإمام الأعظم',
        location_url: '', latitude: null, longitude: null, status: 'متاحة',
        image_url: '', gender_required: 'لا فرق', vacancies: 4, interview_place: '',
        last_contacted_at: daysAgo(20), calls_this_month: 0, calls_month_key: '',
        created_by: KHALID_ID, created_at: daysAgo(28), updated_at: daysAgo(20),
      },
    ],
    forms: [
      {
        id: FORM_1, form_code: `FRM-${year}-0001`, applicant_name: 'محمد علي حسن', phone: '07704445566', phone2: '07801110022',
        email: 'mohammed@example.com', gender: 'ذكر', age: 24, education: 'سادس إعدادي',
        experience: 'سنتين مبيعات', skills: 'تعامل مع الزبائن، POS', address_text: 'المنصور - حي الجامعة', area: 'بغداد - المنصور',
        package_type: '5 فرص', allowed_opportunities: 5, used_opportunities: 3, remaining_opportunities: 2,
        assigned_employee_id: EMPLOYEE_ID, assigned_employee_name: 'أحمد الموظف', promoter_name: 'حيدر المياحي', promoter_id: PROMOTER_1, created_by_name: 'أحمد الموظف', created_by: EMPLOYEE_ID, photo_url: PHOTO_SVG, status: 'قيد المتابعة',
        notes: 'يفضل وظائف المبيعات القريبة من سكنه.',
        attachments: [{ name: 'هوية محمد علي.jpg', url: DOC_SVG, kind: 'image' }, { name: 'cv-mohammed.pdf', url: DOC_SVG, kind: 'pdf' }],
        archived_at: null, form_price: 10000,
        created_at: daysAgoMonth(9), updated_at: daysAgo(3),
      },
      {
        id: FORM_2, form_code: `FRM-${year}-0002`, applicant_name: 'زينب كريم محمد', phone: '07807778899', phone2: '',
        email: '', gender: 'أنثى', age: 22, education: 'معهد فني', experience: 'سنة كاشير',
        skills: 'حاسوب، محاسبة أساسية', address_text: 'الكرادة - شارع فلسطين', area: 'بغداد - الكرادة',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 2, remaining_opportunities: 0,
        assigned_employee_id: EMPLOYEE_ID, assigned_employee_name: 'أحمد الموظف', promoter_name: 'حيدر المياحي', promoter_id: PROMOTER_1, created_by_name: 'أحمد الموظف', created_by: EMPLOYEE_ID, photo_url: '', status: 'قيد المتابعة',
        notes: 'استنفدت الفرصتين — أي إسناد جديد يحتاج تجاوز المدير مع سبب.',
        attachments: [], archived_at: null, form_price: 10000,
        created_at: daysAgoMonth(32), updated_at: daysAgo(5),
      },
      {
        id: FORM_3, form_code: `FRM-${year}-0003`, applicant_name: 'يوسف عمر خالد', phone: '07503332211', phone2: '07705556677',
        email: 'youssef@example.com', gender: 'ذكر', age: 27, education: 'بكالوريوس حاسبات', experience: '3 سنوات صيانة',
        skills: 'صيانة هواتف، سوفت وير', address_text: 'عينكاوا', area: 'أربيل - عينكاوا',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
        assigned_employee_id: MANAGER_ID, assigned_employee_name: 'مدير النظام', promoter_name: '', created_by_name: 'مدير النظام', created_by: MANAGER_ID, photo_url: '', status: 'جديدة',
        notes: 'استمارة عالقة تجريبية: بلا أي إسناد منذ 12 يوماً.',
        attachments: [], archived_at: null, form_price: 10000,
        created_at: daysAgo(12), updated_at: daysAgo(12),
      },
      {
        id: FORM_4, form_code: `FRM-${year}-0004`, applicant_name: 'علي حسين جواد', phone: '07716667788', phone2: '',
        email: '', gender: 'ذكر', age: 20, education: '', experience: '',
        skills: '', address_text: 'مدينة الصدر - قطاع 12', area: 'بغداد - مدينة الصدر',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
        assigned_employee_id: SARA_ID, assigned_employee_name: 'سارة العبيدي', promoter_name: '', created_by_name: 'سارة العبيدي', created_by: SARA_ID, photo_url: '', status: 'جديدة',
        notes: 'ملف ناقص تجريبي: بلا صورة ولا مهارات بعد.',
        attachments: [], archived_at: null, form_price: 10000,
        created_at: at(0, 9, 5), updated_at: at(0, 9, 5),
      },
      {
        id: FORM_5, form_code: `FRM-${year}-0005`, applicant_name: 'فاطمة الزهراء علي', phone: '07802221133', phone2: '07704443322',
        email: 'fatima@example.com', gender: 'أنثى', age: 23, education: 'معهد إدارة', experience: 'سنة استقبال عيادات',
        skills: 'حاسوب، واتساب أعمال، حجوزات', address_text: 'الحلة - شارع 40', area: 'الحلة',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 2, remaining_opportunities: 0,
        assigned_employee_id: SARA_ID, assigned_employee_name: 'سارة العبيدي', promoter_name: 'أم نور', promoter_id: PROMOTER_2, created_by_name: 'سارة العبيدي', created_by: SARA_ID, photo_url: PHOTO_SVG, status: 'قيد المتابعة',
        notes: 'ملف مكتمل تجريبي: صورة ومستمسكات وكل الحقول.',
        attachments: [{ name: 'هوية فاطمة.jpg', url: DOC_SVG, kind: 'image' }],
        archived_at: null, form_price: 10000,
        created_at: daysAgo(1), updated_at: daysAgo(0),
      },
      {
        id: FORM_6, form_code: `FRM-${year}-0006`, applicant_name: 'حسن محمد رضا', phone: '07703334455', phone2: '',
        email: '', gender: 'ذكر', age: 29, education: 'بكالوريوس محاسبة', experience: '4 سنوات محاسبة شركات',
        skills: 'قيود محاسبية، Excel', address_text: 'أربيل - حي الجامعة', area: 'أربيل',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 1, remaining_opportunities: 1,
        assigned_employee_id: MANAGER_ID, assigned_employee_name: 'مدير النظام', promoter_name: '', created_by_name: 'مدير النظام', created_by: MANAGER_ID, photo_url: '', status: 'تم التوظيف',
        notes: 'تم توظيفه محاسباً بشركة النور.',
        attachments: [{ name: 'شهادة حسن.pdf', url: DOC_SVG, kind: 'pdf' }],
        archived_at: null, form_price: 10000,
        created_at: daysAgo(24), updated_at: daysAgo(18),
      },
      {
        id: FORM_7, form_code: `FRM-${year}-0007`, applicant_name: 'مريم سامي عبد', phone: '07507778899', phone2: '07805554433',
        email: 'maryam@example.com', gender: 'أنثى', age: 25, education: 'دبلوم تمريض', experience: 'سنتين جناح داخلي',
        skills: 'رعاية مرضى، قياس علامات حيوية', address_text: 'كربلاء - حي الحسين', area: 'كربلاء',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 1, remaining_opportunities: 1,
        assigned_employee_id: SARA_ID, assigned_employee_name: 'سارة العبيدي', promoter_name: '', created_by_name: 'سارة العبيدي', created_by: SARA_ID, photo_url: PHOTO_SVG, status: 'قيد المتابعة',
        notes: 'لم تدفع سعر الاستمارة بعد — عليها مستحق كامل.',
        attachments: [{ name: 'هوية مريم.jpg', url: DOC_SVG, kind: 'image' }, { name: 'شهادة تمريض.pdf', url: DOC_SVG, kind: 'pdf' }],
        archived_at: null, form_price: 10000,
        created_at: daysAgo(6), updated_at: daysAgo(2),
      },
      {
        id: FORM_8, form_code: `FRM-${year}-0008`, applicant_name: 'عمر فاروق ثابت', phone: '07709990011', phone2: '',
        email: '', gender: 'ذكر', age: 31, education: 'متوسطة', experience: 'تحميل ومخازن',
        skills: 'رافعة شوكية', address_text: 'بغداد - الشعب', area: 'بغداد - الشعب',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
        assigned_employee_id: EMPLOYEE_ID, assigned_employee_name: 'أحمد الموظف', promoter_name: '', created_by_name: 'أحمد الموظف', created_by: EMPLOYEE_ID, photo_url: '', status: 'ملغاة',
        notes: 'أُلغي وسافر خارج المحافظة.',
        attachments: [], archived_at: daysAgo(3), form_price: 10000,
        created_at: daysAgo(30), updated_at: daysAgo(3),
      },
      {
        id: FORM_9, form_code: `FRM-${year}-0009`, applicant_name: 'ليث كريم ناصر', phone: '07806667788', phone2: '',
        email: '', gender: 'ذكر', age: 26, education: 'إعدادية', experience: 'سنة توصيل طلبات',
        skills: 'قيادة دراجة، معرفة بمناطق بغداد', address_text: 'بغداد - الدورة', area: 'بغداد - الدورة',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 1, remaining_opportunities: 1,
        assigned_employee_id: KHALID_ID, assigned_employee_name: 'خالد الجبوري', promoter_name: 'حيدر المياحي', promoter_id: PROMOTER_1, created_by_name: 'خالد الجبوري', created_by: KHALID_ID, photo_url: '', status: 'قيد المتابعة',
        notes: 'أُسندت له فرصة سائق توصيل قبل 20 يوماً ولم تُتابع.',
        attachments: [], archived_at: null, form_price: 10000,
        created_at: daysAgo(21), updated_at: daysAgo(20),
      },
      {
        id: FORM_10, form_code: `FRM-${year}-0010`, applicant_name: 'هدى باسم جواد', phone: '07501112233', phone2: '',
        email: '', gender: 'أنثى', age: 21, education: 'سادس إعدادي', experience: '',
        skills: 'خياطة نسائية', address_text: 'بغداد - الأمين', area: 'بغداد - الأمين',
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
        assigned_employee_id: EMPLOYEE_ID, assigned_employee_name: 'أحمد الموظف', promoter_name: '', created_by_name: 'أحمد الموظف', created_by: EMPLOYEE_ID, photo_url: '', status: 'جديدة',
        notes: 'جديدة اليوم — مرشحة لفرصة الخياطة JOB-1008.',
        attachments: [], archived_at: null, form_price: 10000,
        created_at: at(0, 8, 40), updated_at: at(0, 8, 40),
      },
    ],
    opportunities: [
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000001', form_id: FORM_1, job_id: JOB_1, employer_id: EMPLOYER_1,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'أول فرصة: مقابلة يوم الأحد.',
        next_follow_up_at: at(0, 10, 30),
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
        next_follow_up_at: daysAgo(-1),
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
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000006', form_id: FORM_5, job_id: JOB_5, employer_id: EMPLOYER_6,
        assigned_by: SARA_ID, assigned_by_name: 'سارة العبيدي', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'موعدها متأخر يومين — متابعة مستحقة متأخرة تجريبية.',
        next_follow_up_at: daysAgo(2),
        created_at: daysAgo(1), updated_at: daysAgo(1),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000007', form_id: FORM_6, job_id: JOB_6, employer_id: EMPLOYER_3,
        assigned_by: MANAGER_ID, assigned_by_name: 'مدير النظام', status: 'تم التوظيف', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'باشر العمل فعلياً بشركة النور.',
        created_at: daysAgo(19), updated_at: daysAgo(18),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000008', form_id: FORM_9, job_id: JOB_4, employer_id: EMPLOYER_5,
        assigned_by: KHALID_ID, assigned_by_name: 'خالد الجبوري', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'فُتحت قبل 20 يوماً وبانتظار متابعة خالد.',
        created_at: daysAgo(20), updated_at: daysAgo(20),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000009', form_id: FORM_1, job_id: JOB_12, employer_id: EMPLOYER_7,
        assigned_by: EMPLOYEE_ID, assigned_by_name: 'أحمد الموظف', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'فرصة كاشير كاحتياط.',
        created_at: daysAgo(3), updated_at: daysAgo(3),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000010', form_id: FORM_2, job_id: JOB_1, employer_id: EMPLOYER_1,
        assigned_by: MANAGER_ID, assigned_by_name: 'مدير النظام', status: 'مُسندة', counts_toward_quota: true,
        is_quota_override: true, override_reason: 'صاحب العمل طلب مرشحة احتياطية بشكل عاجل لمعرض نهاية الأسبوع.', notes: 'تجاوز مدير موثق بسجل التدقيق.',
        created_at: daysAgo(4), updated_at: daysAgo(4),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000011', form_id: FORM_7, job_id: JOB_9, employer_id: EMPLOYER_4,
        assigned_by: SARA_ID, assigned_by_name: 'سارة العبيدي', status: 'مرفوضة من صاحب العمل', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'رفضها صاحب العمل لعدم الخبرة بالحجوزات الإلكترونية.',
        created_at: daysAgo(2), updated_at: daysAgo(2),
      },
      {
        id: 'demo-opp-00000000-0000-0000-0000-000000000012', form_id: FORM_5, job_id: JOB_8, employer_id: EMPLOYER_6,
        assigned_by: SARA_ID, assigned_by_name: 'سارة العبيدي', status: 'مرفوضة من المرشح', counts_toward_quota: true,
        is_quota_override: false, override_reason: '', notes: 'فضلت فرصة المندوب على الخياطة.',
        created_at: daysAgo(1), updated_at: daysAgo(1),
      },
    ],
    callLogs: [
      {
        id: 'demo-call-00000000-0000-0000-0000-000000000001', employer_id: EMPLOYER_1, job_id: JOB_1, form_id: null,
        caller_id: EMPLOYEE_ID, caller_name: 'أحمد الموظف', contacted_at: daysAgo(3), outcome: 'تم الرد - مهتم', duration_min: 6,
        notes: 'أكد بقاء الوظيفة متاحة وطلب إرسال مرشحين هذا الأسبوع.', created_at: daysAgo(3), updated_at: daysAgo(3),
      },
      {
        id: 'demo-call-00000000-0000-0000-0000-000000000002', employer_id: EMPLOYER_1, job_id: JOB_1, form_id: null,
        caller_id: EMPLOYEE_ID, caller_name: 'أحمد الموظف', contacted_at: daysAgo(10), outcome: 'مشغول', duration_min: 1,
        notes: 'طلب معاودة بعد الظهر.', created_at: daysAgo(10), updated_at: daysAgo(10),
      },
      {
        id: 'demo-call-00000000-0000-0000-0000-000000000003', employer_id: EMPLOYER_3, job_id: JOB_3, form_id: null,
        caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: daysAgo(1), outcome: 'الوظيفة امتلأت', duration_min: 4,
        notes: 'امتلأت الوظيفة، طلبوا الاحتفاظ بأرقام فنيين احتياط.', created_at: daysAgo(1), updated_at: daysAgo(1),
      },
      call(4, { employer_id: EMPLOYER_1, job_id: JOB_1, contacted_at: at(0, 9, 15), outcome: 'تم الرد - مهتم', duration_min: 7, notes: 'تأكيد جديد: الوظيفة ما زالت متاحة، المقابلات يوم الأحد.' }),
      call(5, { employer_id: EMPLOYER_4, job_id: JOB_9, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(0, 11, 20), outcome: 'تواصل واتساب', duration_min: 5, notes: 'قالب واتساب: طلب مستمسكات — أرسلت إعلان الوظيفة وطلبت سيرة المرشحات.' }),
      call(6, { form_id: FORM_5, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(0, 11, 35), outcome: 'تواصل واتساب', notes: 'قالب واتساب للزبون: تأكيد الاستلام — تم استلام استمارة فاطمة الزهراء علي بنجاح.' }),
      call(7, { employer_id: EMPLOYER_5, job_id: JOB_4, caller_id: EMPLOYEE_ID, contacted_at: at(1, 10, 5), outcome: 'طلب معاودة الاتصال', duration_min: 2, notes: 'المسؤول مشغول باجتماع، نتصل غداً صباحاً.' }),
      call(8, { employer_id: EMPLOYER_6, job_id: JOB_5, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(1, 12, 40), outcome: 'تم الرد - مهتم', duration_min: 9, notes: 'مهتم بالمندوب، طلب إرسال 3 سير ذاتية قبل الخميس.' }),
      call(9, { employer_id: EMPLOYER_3, job_id: JOB_6, caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: at(1, 9, 0), outcome: 'تم الرد - مهتم', duration_min: 12, notes: 'تم توظيف المحاسب، أغلقوا الشاغر.' }),
      call(10, { form_id: FORM_7, employer_id: EMPLOYER_4, job_id: JOB_9, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(2, 13, 10), outcome: 'تواصل واتساب', notes: 'قالب واتساب للزبون: تذكير بالمستحق — بانتظار تسديد مريم سامي لمبلغ الاستمارة.' }),
      call(11, { form_id: FORM_1, employer_id: EMPLOYER_1, job_id: JOB_1, caller_id: EMPLOYEE_ID, contacted_at: at(2, 15, 25), outcome: 'تواصل واتساب', notes: 'قالب واتساب للزبون: دعوة مقابلة — محمد علي مرشح لوظيفة بائع ملابس.' }),
      call(12, { employer_id: EMPLOYER_8, job_id: JOB_10, caller_id: EMPLOYEE_ID, contacted_at: at(4, 11, 45), outcome: 'رقم خاطئ', duration_min: 1, notes: 'الرقم الثاني لا يرد والرقم الأساسي مغلق — يحتاج تصحيح.' }),
      call(13, { employer_id: EMPLOYER_6, job_id: JOB_8, caller_id: EMPLOYEE_ID, contacted_at: at(5, 10, 20), outcome: 'لا رد', notes: 'لم يرد أحد — الوظيفة بانتظار أول مكالمة منذ إنشائها.' }),
      call(14, { employer_id: EMPLOYER_4, job_id: JOB_7, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(6, 9, 50), outcome: 'تم الرد - مهتم', duration_min: 8, notes: 'أوقفوا شاغر الممرضة مؤقتاً لحين اكتمال الجناح.' }),
      call(15, { employer_id: EMPLOYER_5, job_id: JOB_11, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(7, 14, 15), outcome: 'الوظيفة امتلأت', duration_min: 3, notes: 'امتلأ شاغر التحميل، احتفظوا بأرقام احتياط.' }),
      call(16, { employer_id: EMPLOYER_2, job_id: JOB_2, caller_id: EMPLOYEE_ID, contacted_at: at(8, 12, 5), outcome: 'لا رد', notes: 'هاتف المطعم لا يرد منذ أيام — جرّب الرقم الثاني.' }),
      call(17, { employer_id: EMPLOYER_6, job_id: JOB_5, caller_id: EMPLOYEE_ID, contacted_at: at(9, 16, 30), outcome: 'غير مهتم', duration_min: 2, notes: 'قال إنهم أوقفوا التوظيف الخارجي هذا الشهر.' }),
      call(18, { employer_id: EMPLOYER_1, job_id: JOB_1, caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: at(12, 11, 10), outcome: 'تواصل واتساب', duration_min: 4, notes: 'أرسلنا قائمة مرشحين عبر واتساب وننتظر الرد.' }),
      call(19, { employer_id: EMPLOYER_7, job_id: JOB_12, caller_id: KHALID_ID, caller_name: 'خالد الجبوري', contacted_at: at(20, 13, 20), outcome: 'تم الرد - مهتم', duration_min: 6, notes: 'آخر مكالمة لخالد: المطعم مهتم بالكاشير، طلب مرشحين.' }),
      call(20, { employer_id: EMPLOYER_2, job_id: JOB_2, caller_id: KHALID_ID, caller_name: 'خالد الجبوري', contacted_at: at(20, 15, 45), outcome: 'لا رد', notes: 'آخر مكالمة لخالد أيضاً — لم يسجل أي مكالمة منذ 20 يوماً.' }),
      call(21, { employer_id: EMPLOYER_5, job_id: JOB_4, caller_id: KHALID_ID, caller_name: 'خالد الجبوري', contacted_at: at(20, 17, 5), outcome: 'مشغول', duration_min: 1, notes: 'مشغول — ثم لم يتابع فرصة السائق التي أسندها.' }),
      call(22, { employer_id: EMPLOYER_3, job_id: JOB_6, caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: at(16, 10, 40), outcome: 'طلب معاودة الاتصال', duration_min: 3, notes: 'طلبوا معاودة بعد إرسال الوصف الوظيفي الرسمي.' }),
      call(23, { employer_id: EMPLOYER_4, job_id: JOB_9, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(3, 10, 15), outcome: 'تم الرد - مهتم', duration_min: 6, notes: 'العيادة تبحث عن سكرتيرة بخبرة حجوزات إلكترونية.' }),
      call(24, { employer_id: EMPLOYER_8, job_id: JOB_10, caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: at(4, 12, 30), outcome: 'أخرى', duration_min: 5, notes: 'طلبوا إرسال صور الورشة قبل أي إسناد.' }),
      call(25, { employer_id: EMPLOYER_6, job_id: JOB_8, caller_id: SARA_ID, caller_name: 'سارة العبيدي', contacted_at: at(13, 9, 35), outcome: 'لا رد', notes: 'محاولة999: لا رد من إدارة المحل.' }),
      call(26, { employer_id: EMPLOYER_2, job_id: JOB_2, caller_id: EMPLOYEE_ID, contacted_at: at(15, 14, 50), outcome: 'تواصل واتساب', duration_min: 3, notes: 'أُرسل إعلان كابتن الصالة عبر واتساب بانتظار رد المالك.' }),
      call(27, { form_id: FORM_3, caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: at(11, 11, 55), outcome: 'تواصل واتساب', notes: 'قالب واتساب للزبون: تأكيد الاستلام — يوسف بانتظار أول فرصة منذ 12 يوماً.' }),
      call(28, { employer_id: EMPLOYER_5, job_id: JOB_11, caller_id: EMPLOYEE_ID, contacted_at: at(18, 9, 25), outcome: 'تم الرد - مهتم', duration_min: 5, notes: 'أكدوا حاجتهم لعاملي تحميل فوراً.' }),
      call(29, { employer_id: EMPLOYER_7, job_id: JOB_12, caller_id: EMPLOYEE_ID, contacted_at: at(14, 18, 20), outcome: 'مشغول', duration_min: 1, notes: 'المطعم مزدحم وقت الغداء — نتصل بعد العاشرة.' }),
      call(30, { employer_id: EMPLOYER_4, job_id: JOB_7, caller_id: MANAGER_ID, caller_name: 'مدير النظام', contacted_at: at(24, 10, 10), outcome: 'تم الرد - مهتم', duration_min: 10, notes: 'اتفاق مبدئي على فتح شاغر الممرضة الشهر القادم.' }),
    ],
    auditLogs: [
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000001', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'create_job', entity_type: 'internal_jobs', entity_id: JOB_1,
        entity_label: 'JOB-1001 — بائع ملابس رجالي', details: {}, reason: '', created_at: daysAgo(30),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000002', actor_id: SARA_ID, actor_name: 'سارة العبيدي',
        actor_role: 'employee', action: 'create_form', entity_type: 'internal_forms', entity_id: FORM_4,
        entity_label: `FRM-${year}-0004 — علي حسين جواد`, details: {}, reason: '', created_at: at(0, 9, 5),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000003', actor_id: EMPLOYEE_ID, actor_name: 'أحمد الموظف',
        actor_role: 'employee', action: 'create_payment', entity_type: 'internal_payments', entity_id: 'demo-pay-00000000-0000-0000-0000-000000000003',
        entity_label: `FRM-${year}-0001 — محمد علي حسن`, details: {}, reason: 'دفعة كاملة 10,000 د.ع — إيصال #1003', created_at: daysAgo(2),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000004', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'quota_override', entity_type: 'internal_form_opportunities', entity_id: 'demo-opp-00000000-0000-0000-0000-000000000010',
        entity_label: `FRM-${year}-0002 — زينب كريم محمد`, details: {}, reason: 'صاحب العمل طلب مرشحة احتياطية بشكل عاجل لمعرض نهاية الأسبوع.', created_at: daysAgo(4),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000005', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'create_charge', entity_type: 'internal_charges', entity_id: 'demo-charge-00000000-0000-0000-0000-000000000002',
        entity_label: 'مركز الهلال الطبي — رسم توظيف سكرتيرة', details: {}, reason: 'رسم 25,000 د.ع مستحق على صاحب العمل.', created_at: daysAgo(6),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000006', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'delete_form', entity_type: 'internal_forms', entity_id: 'demo-form-deleted-0001',
        entity_label: `FRM-${year}-0099 — استمارة تجريبية مكررة`, details: {}, reason: 'حذف استمارة مكررة بنفس الرقم بعد التحقق.', created_at: daysAgo(9),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000007', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'role_change', entity_type: 'internal_profiles', entity_id: SARA_ID,
        entity_label: 'سارة العبيدي', details: {}, reason: 'ترقية من متدربة إلى موظفة بعد فترة التجربة.', created_at: daysAgo(15),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000008', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'box_transfer', entity_type: 'internal_box_transfers', entity_id: 'demo-transfer-0001',
        entity_label: 'تحويل 30,000 د.ع — الصندوق النقدي ← زين كاش', details: {}, reason: 'تغطية مصاريف الأسبوع.', created_at: daysAgo(3),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000009', actor_id: MANAGER_ID, actor_name: 'مدير النظام',
        actor_role: 'manager', action: 'create_expense', entity_type: 'internal_expenses', entity_id: 'demo-exp-00000000-0000-0000-0000-000000000001',
        entity_label: 'حملة إعلان فيسبوك', details: {}, reason: 'مصروف 20,000 د.ع من الحساب المصرفي.', created_at: daysAgo(4),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000010', actor_id: EMPLOYEE_ID, actor_name: 'أحمد الموظف',
        actor_role: 'employee', action: 'update_call', entity_type: 'internal_call_logs', entity_id: 'demo-call-00000000-0000-0000-0000-000000000016',
        entity_label: 'مكالمة مطعم الشام العراقي', details: {}, reason: 'تحديث نتيجة المكالمة: لا رد.', created_at: daysAgo(8),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000011', actor_id: SARA_ID, actor_name: 'سارة العبيدي',
        actor_role: 'employee', action: 'create_employer', entity_type: 'internal_employers', entity_id: EMPLOYER_5,
        entity_label: 'شركة الأفق للشحن واللوجستي', details: {}, reason: '', created_at: daysAgo(12),
      },
      {
        id: 'demo-audit-00000000-0000-0000-0000-000000000012', actor_id: KHALID_ID, actor_name: 'خالد الجبوري',
        actor_role: 'employee', action: 'assign_opportunity', entity_type: 'internal_form_opportunities', entity_id: 'demo-opp-00000000-0000-0000-0000-000000000008',
        entity_label: `FRM-${year}-0009 — ليث كريم ناصر ← JOB-1004`, details: {}, reason: 'آخر إجراء موثق لخالد قبل 20 يوماً.', created_at: daysAgo(20),
      },
    ],
    cashboxes: [
      { id: BOX_CASH, name: 'الصندوق النقدي', kind: 'cash', opening_balance: 50000, is_active: true, notes: '', created_at: daysAgo(60), updated_at: daysAgo(60) },
      { id: BOX_ZAIN, name: 'زين كاش', kind: 'zaincash', opening_balance: 0, is_active: true, notes: '', created_at: daysAgo(60), updated_at: daysAgo(60) },
      { id: BOX_BANK, name: 'حساب مصرفي', kind: 'bank', opening_balance: 250000, is_active: true, notes: '', created_at: daysAgo(60), updated_at: daysAgo(60) },
    ],
    payments: [
      { id: 'demo-pay-00000000-0000-0000-0000-000000000001', receipt_no: 1001, kind: 'employer', form_id: null, employer_id: EMPLOYER_1, job_id: JOB_1, amount: 15000, method: 'نقد', cashbox_id: BOX_CASH, paid_at: daysAgo(2), received_by: EMPLOYEE_ID, received_by_name: 'أحمد الموظف', notes: 'دفعة أولى من رسم التوظيف.', created_at: daysAgo(2), updated_at: daysAgo(2) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000002', receipt_no: 1002, kind: 'employer', form_id: null, employer_id: EMPLOYER_3, job_id: JOB_3, amount: 10000, method: 'زين كاش', cashbox_id: BOX_ZAIN, paid_at: daysAgo(6), received_by: MANAGER_ID, received_by_name: 'مدير النظام', notes: '', created_at: daysAgo(6), updated_at: daysAgo(6) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000003', receipt_no: 1003, kind: 'form', form_id: FORM_1, employer_id: null, job_id: null, amount: 10000, method: 'نقد', cashbox_id: BOX_CASH, paid_at: daysAgo(2), received_by: EMPLOYEE_ID, received_by_name: 'أحمد الموظف', notes: 'سعر الاستمارة كاملاً.', created_at: daysAgo(2), updated_at: daysAgo(2) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000004', receipt_no: 1004, kind: 'form', form_id: FORM_2, employer_id: null, job_id: null, amount: 4000, method: 'زين كاش', cashbox_id: BOX_ZAIN, paid_at: daysAgo(3), received_by: SARA_ID, received_by_name: 'سارة العبيدي', notes: 'دفعة جزئية — المتبقي 6,000 د.ع.', created_at: daysAgo(3), updated_at: daysAgo(3) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000005', receipt_no: 1005, kind: 'employer', form_id: null, employer_id: EMPLOYER_4, job_id: JOB_9, amount: 10000, method: 'نقد', cashbox_id: BOX_CASH, paid_at: daysAgo(5), received_by: MANAGER_ID, received_by_name: 'مدير النظام', notes: 'دفعة أولى من رسم السكرتيرة.', created_at: daysAgo(5), updated_at: daysAgo(5) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000006', receipt_no: 1006, kind: 'employer', form_id: null, employer_id: EMPLOYER_2, job_id: JOB_2, amount: 15000, method: 'زين كاش', cashbox_id: BOX_ZAIN, paid_at: daysAgo(7), received_by: EMPLOYEE_ID, received_by_name: 'أحمد الموظف', notes: 'رسم توظيف كابتن الصالة كاملاً.', created_at: daysAgo(7), updated_at: daysAgo(7) },
      { id: 'demo-pay-00000000-0000-0000-0000-000000000007', receipt_no: 1007, kind: 'form', form_id: FORM_6, employer_id: null, job_id: null, amount: 10000, method: 'تحويل مصرفي', cashbox_id: BOX_BANK, paid_at: daysAgo(18), received_by: MANAGER_ID, received_by_name: 'مدير النظام', notes: 'سعر الاستمارة كاملاً.', created_at: daysAgo(18), updated_at: daysAgo(18) },
    ],
    charges: [
      { id: 'demo-charge-00000000-0000-0000-0000-000000000001', employer_id: EMPLOYER_1, job_id: JOB_1, title: 'رسم توظيف ناجح', amount: 30000, charged_at: daysAgo(9), charged_by_name: 'مدير النظام', notes: 'يُستكمل عند بدء المرشح العمل.', created_at: daysAgo(9), updated_at: daysAgo(9) },
      { id: 'demo-charge-00000000-0000-0000-0000-000000000002', employer_id: EMPLOYER_4, job_id: JOB_9, title: 'رسم توظيف سكرتيرة', amount: 25000, charged_at: daysAgo(6), charged_by_name: 'مدير النظام', notes: 'على صاحب العمل — دُفع 10,000 وبقي 15,000.', created_at: daysAgo(6), updated_at: daysAgo(6) },
      { id: 'demo-charge-00000000-0000-0000-0000-000000000003', employer_id: EMPLOYER_2, job_id: JOB_2, title: 'رسم توظيف كابتن صالة', amount: 15000, charged_at: daysAgo(11), charged_by_name: 'أحمد الموظف', notes: 'مدفوع كاملاً بإيصال #1006.', created_at: daysAgo(11), updated_at: daysAgo(11) },
      { id: 'demo-charge-00000000-0000-0000-0000-000000000004', employer_id: EMPLOYER_5, job_id: JOB_4, title: 'رسم توظيف سائقين', amount: 20000, charged_at: daysAgo(2), charged_by_name: 'سارة العبيدي', notes: 'غير مدفوع بعد — يظهر بشارة «عليه مستحقات».', created_at: daysAgo(2), updated_at: daysAgo(2) },
      { id: 'demo-charge-00000000-0000-0000-0000-000000000005', employer_id: EMPLOYER_7, job_id: JOB_12, title: 'رسم توظيف كاشير', amount: 18000, charged_at: daysAgo(14), charged_by_name: 'خالد الجبوري', notes: 'غير مدفوع — متابعة من خالد متوقفة.', created_at: daysAgo(14), updated_at: daysAgo(14) },
    ],
    expenses: [
      { id: 'demo-exp-00000000-0000-0000-0000-000000000001', title: 'حملة إعلان فيسبوك', category: 'إعلانات وتسويق', amount: 20000, cashbox_id: BOX_BANK, spent_at: daysAgo(4), spent_by_name: 'مدير النظام', notes: '', created_at: daysAgo(4), updated_at: daysAgo(4) },
      { id: 'demo-exp-00000000-0000-0000-0000-000000000002', title: 'قرطاسية ومطبوعات استمارات', category: 'قرطاسية', amount: 15000, cashbox_id: BOX_CASH, spent_at: daysAgo(6), spent_by_name: 'سارة العبيدي', notes: '', created_at: daysAgo(6), updated_at: daysAgo(6) },
      { id: 'demo-exp-00000000-0000-0000-0000-000000000003', title: 'أجور نقل المرشحين للمقابلات', category: 'نقل ومواصلات', amount: 25000, cashbox_id: BOX_ZAIN, spent_at: daysAgo(1), spent_by_name: 'أحمد الموظف', notes: '', created_at: daysAgo(1), updated_at: daysAgo(1) },
    ],
    transfers: [
      { id: 'demo-transfer-0001', from_box_id: BOX_CASH, to_box_id: BOX_ZAIN, amount: 30000, transferred_at: daysAgo(3), transferred_by_name: 'مدير النظام', notes: 'تغطية مصاريف الأسبوع.', created_at: daysAgo(3), updated_at: daysAgo(3) },
    ],
    promoters: [
      { id: PROMOTER_1, code: 'PRM-0001', name: 'حيدر المياحي', phone: '07701112233', phone2: '', notes: 'يجيب استمارات مبيعات وتوصيل من منطقته.', commission_type: 'fixed', commission_value: 2000, is_active: true, created_by: MANAGER_ID, created_at: daysAgo(45), updated_at: daysAgo(10) },
      { id: PROMOTER_2, code: 'PRM-0002', name: 'أم نور', phone: '07805556677', phone2: '', notes: '', commission_type: 'percent', commission_value: 30, is_active: true, created_by: MANAGER_ID, created_at: daysAgo(30), updated_at: daysAgo(1) },
    ],
    promoterLedger: [
      { id: 'demo-pledger-00000000-0000-0000-0000-000000000001', promoter_id: PROMOTER_1, kind: 'commission', amount: 2000, form_id: FORM_1, cashbox_id: null, method: '', notes: 'عمولة استمارة تلقائية', created_by_name: 'أحمد الموظف', created_at: daysAgo(9), updated_at: daysAgo(9) },
      { id: 'demo-pledger-00000000-0000-0000-0000-000000000002', promoter_id: PROMOTER_1, kind: 'commission', amount: 2000, form_id: FORM_2, cashbox_id: null, method: '', notes: 'عمولة استمارة تلقائية', created_by_name: 'أحمد الموظف', created_at: daysAgo(32), updated_at: daysAgo(32) },
      { id: 'demo-pledger-00000000-0000-0000-0000-000000000003', promoter_id: PROMOTER_1, kind: 'commission', amount: 2000, form_id: FORM_9, cashbox_id: null, method: '', notes: 'عمولة استمارة تلقائية', created_by_name: 'خالد الجبوري', created_at: daysAgo(21), updated_at: daysAgo(21) },
      { id: 'demo-pledger-00000000-0000-0000-0000-000000000004', promoter_id: PROMOTER_1, kind: 'payout', amount: -2000, form_id: null, cashbox_id: BOX_CASH, method: 'نقد', notes: 'صرف مستحقات عند الحضور للمكتب.', created_by_name: 'مدير النظام', created_at: daysAgo(5), updated_at: daysAgo(5) },
      { id: 'demo-pledger-00000000-0000-0000-0000-000000000005', promoter_id: PROMOTER_2, kind: 'commission', amount: 3000, form_id: FORM_5, cashbox_id: null, method: '', notes: 'عمولة استمارة تلقائية (30%)', created_by_name: 'سارة العبيدي', created_at: daysAgo(1), updated_at: daysAgo(1) },
    ],
    settings: { default_form_price: 10000 },
  };
}
