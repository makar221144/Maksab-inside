import { useEffect, useMemo, useRef, useState } from 'react';
import type { Employer, FormRecord, Job, JobStatus, Profile } from '../lib/types';
import { callsThisMonthFor, copyText, downloadCsv, fmtDate, fmtMoney, hasLocation, includesQ, inRange, isValidIqPhone, mapsUrl, nextFormCode, nextJobCode, nowIso, relAge, remainingOf, uid } from '../lib/utils';
import { Badge, CallMonthBadge, EmptyState, Field, FilterBar, HoldButton, Modal, jobStatusTone } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';
import type { QrPayload } from './QrModal';
import { BriefcaseIcon, BuildingIcon, CheckCircleIcon, ClockIcon, FileTextIcon, GridIcon, ImageIcon, ListIcon, MapPinIcon, MoneyIcon, PencilIcon, PhoneIcon, PinIcon, PrinterIcon, SendIcon, UsersIcon } from './icons';

type Api = ReturnType<typeof useInternalData>;

const blank = (code: string): Job => ({
  id: uid(), job_code: code, title: '', category: '', description: '', requirements: '',
  salary_text: '', working_hours: '', employer_id: null, employer_name: '', employer_phone: '',
  area: '', address_text: '', location_url: '', latitude: null, longitude: null, status: 'متاحة', archived_at: null, pinned_at: null,
  image_url: '', gender_required: 'لا فرق', vacancies: 1, interview_place: '',
  last_contacted_at: null, calls_this_month: 0, calls_month_key: '', created_at: nowIso(), updated_at: nowIso(),
});

export function mapEmbedFor(j: Job): string {
  if (j.latitude != null && j.longitude != null) {
    return `https://www.google.com/maps?q=${j.latitude},${j.longitude}&z=15&output=embed`;
  }
  const q = [j.area, j.address_text].filter(Boolean).join(' ');
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed` : '';
}

export function jobToQr(j: Job): QrPayload {
  return {
    kind: 'job', code: j.job_code, title: j.title,
    subtitle: `${j.employer_name} · ${j.area || j.address_text || ''}`,
    meta: `${j.salary_text || ''} ${j.working_hours ? '· ' + j.working_hours : ''} · الحالة: ${j.status}`,
    date: j.created_at, locationUrl: mapsUrl(j),
  };
}

export function jobCopyText(j: Job): string {
  return [
    `وظيفة ${j.job_code} — ${j.title}`,
    `صاحب العمل: ${j.employer_name} (${j.employer_phone})`,
    j.salary_text ? `الراتب: ${j.salary_text}` : '',
    j.working_hours ? `ساعات العمل: ${j.working_hours}` : '',
    j.requirements ? `المتطلبات: ${j.requirements}` : '',
    `العنوان: ${[j.area, j.address_text].filter(Boolean).join(' — ')}`,
    `الموقع: ${mapsUrl(j)}`,
  ].filter(Boolean).join('\n');
}

const JOB_CATEGORIES = ['مبيعات', 'تسويق', 'تقنية المعلومات', 'خدمة الزبائن', 'محاسبة ومالية', 'موارد بشرية', 'لوجستيات', 'ضيافة وسفر', 'صحة', 'تعليم وتدريب', 'صناعة وحرف', 'بناء وتشييد', 'أخرى'];
const GOVERNORATES = ['بغداد', 'البصرة', 'أربيل', 'دهوك', 'السليمانية', 'حلبجة', 'الموصل', 'صلاح الدين', 'كركوك', 'ديالى', 'الأنبار', 'بابل', 'كربلاء', 'النجف', 'القادسية', 'المثنى', 'ذي قار', 'ميسان', 'واسط', 'أخرى'];
const SHIFTS = ['صباحي', 'مسائي', 'ليلي', 'صباحي + مسائي', 'دوام كامل', 'مناوبات'];
const GENDERS = ['لا فرق', 'ذكر', 'أنثى'];
const NUM = /^\d+$/;
const MIN_Z = 0.6;
const MAX_Z = 2.5;

interface JobImgState {
  src: string;
  zoom: number;
  x: number;
  y: number;
}

function bakeImage(img: HTMLImageElement, st: JobImgState): string {
  const W = 1000;
  const H = 700;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const natW = img.naturalWidth || 1;
  const natH = img.naturalHeight || 1;
  const fit = Math.max(W / natW, H / natH) * st.zoom;
  const dw = natW * fit;
  const dh = natH * fit;
  const dx = (W - dw) / 2 + st.x;
  const dy = (H - dh) / 2 + st.y;
  ctx.drawImage(img, dx, dy, dw, dh);
  return c.toDataURL('image/jpeg', 0.82);
}

function JobImageEditor({ state, setState }: { state: JobImgState | null; setState: (s: JobImgState | null) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ px: number; py: number; sx: number; sy: number } | null>(null);

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) {
      alert('يرجى اختيار صورة بصيغة JPG أو PNG');
      return;
    }
    if (f.size > 25 * 1024 * 1024) {
      alert('حجم الصورة يتجاوز 25MB');
      return;
    }
    const r = new FileReader();
    r.onload = () => setState({ src: String(r.result), zoom: 1, x: 0, y: 0 });
    r.readAsDataURL(f);
  };

  const setZoom = (z: number) => {
    if (!state) return;
    const zoom = Math.min(MAX_Z, Math.max(MIN_Z, Math.round(z * 50) / 50));
    setState({ ...state, zoom });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!state) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { px: e.clientX, py: e.clientY, sx: state.x, sy: state.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!state || !dragRef.current) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    const k = 1000 / rect.width;
    setState({
      ...state,
      x: dragRef.current.sx + (e.clientX - dragRef.current.px) * k,
      y: dragRef.current.sy + (e.clientY - dragRef.current.py) * k,
    });
  };
  const endDrag = () => { dragRef.current = null; };

  const hint = state
    ? 'اسحب الصورة لتحريكها داخل الإطار · استخدم + و− للتكبير'
    : 'JPG/PNG حتى 25MB — ستُقصّ تلقائياً بنسبة 10:7 عند الحفظ';

  return (
    <div className="full">
      <div className="job-img-stage" ref={stageRef}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        {state ? (
          <img src={state.src} alt="" draggable={false}
            style={{ transform: `translate(${state.x / 10}%, ${state.y / 10}%) scale(${state.zoom})`, width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div className="job-img-empty"><ImageIcon size={38} /><div>لا توجد صورة بعد — اختر صورة لتظهر المعاينة هنا</div></div>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden
        onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="job-img-controls">
        <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>اختر صورة</button>
        {state ? (
          <>
            <button type="button" className="btn btn-sm" onClick={() => setZoom(state.zoom + 0.2)} aria-label="تكبير">＋</button>
            <button type="button" className="btn btn-sm" onClick={() => setZoom(state.zoom - 0.2)} aria-label="تصغير">－</button>
            <input type="range" min={MIN_Z} max={MAX_Z} step={0.2} value={state.zoom}
              onChange={(e) => setZoom(Number(e.target.value))} aria-label="التكبير" />
            <button type="button" className="btn btn-sm" onClick={() => setState({ ...state, zoom: 1, x: 0, y: 0 })}>إعادة الضبط</button>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setState(null)}>إزالة الصورة</button>
          </>
        ) : null}
      </div>
      <p className="job-img-hint">{hint}</p>
    </div>
  );
}

function jobAdText(j: Job): string {
  const link = `${window.location.origin}${window.location.pathname}#job=${j.job_code}`;
  return [
    'وظيفة شاغرة — مكسب للتوظيف',
    `العنوان الوظيفي: ${j.title}`,
    j.employer_name ? `جهة العمل: ${j.employer_name}` : '',
    j.salary_text ? `الراتب: ${j.salary_text}` : '',
    j.working_hours ? `الدوام: ${j.working_hours}` : '',
    j.area ? `المنطقة: ${j.area}` : '',
    `الشواغر المطلوبة: ${j.vacancies ?? 1}`,
    `رابط تفاصيل الوظيفة والتقديم: ${link}`,
  ].filter(Boolean).join('\n');
}

function waTemplatesFor(j: Job) {
  return [
    { label: 'دعوة مقابلة', text: `السلام عليكم، معك فريق مكسب للتوظيف. بخصوص وظيفة «${j.title}» (${j.job_code}): ندعوكم لحضور مقابلة مع المرشحين. يرجى تأكيد الموعد المناسب لكم.` },
    { label: 'طلب مستمسكات', text: `السلام عليكم، بخصوص وظيفة «${j.title}» (${j.job_code}): يرجى إرسال المستمسكات المطلوبة للمرشحين (البطاقة الموحدة والشهادة الدراسية) لاستكمال إجراءات التوظيف.` },
    { label: 'تأكيد استلام', text: `السلام عليكم، تم استلام طلبكم بخصوص وظيفة «${j.title}» (${j.job_code}) والاحتفاظ به، وسنتواصل معكم فور توفر مرشحين مناسبين.` },
  ];
}

export function JobsView({ api, profile, openCall, onWhatsAppCall, openQr, printStickers, printForm, focusJobId, onFocusConsumed, jobPresetEmployer, onJobPresetConsumed, createNonce, onCreateConsumed, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  onWhatsAppCall: (t: CallTarget, text?: string, note?: string) => void;
  openQr: (p: QrPayload) => void;
  printStickers: (jobs: Job[]) => void;
  printForm: (f: FormRecord) => void;
  focusJobId: string | null;
  onFocusConsumed: () => void;
  jobPresetEmployer: Employer | null;
  onJobPresetConsumed: () => void;
  createNonce: number;
  onCreateConsumed: () => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [categoryF, setCategoryF] = useState('');
  const [genderF, setGenderF] = useState('');
  const [shiftF, setShiftF] = useState('');
  const [area, setArea] = useState('');
  const [locFilter, setLocFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [callFilter, setCallFilter] = useState<'all' | 'zero' | 'called'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [quick, setQuick] = useState<'all' | 'available' | 'nocall' | 'noloc' | 'nearfull'>('all');
  const [sortBy, setSortBy] = useState<'new' | 'old' | 'fill'>('new');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => (localStorage.getItem('maksab-jobs-view') === 'list' ? 'list' : 'grid'));
  const advancedActive = [categoryF, genderF, shiftF, area, from, to].filter(Boolean).length + (locFilter !== 'all' ? 1 : 0) + (callFilter !== 'all' ? 1 : 0) + (showArchived ? 1 : 0) + (quick !== 'all' ? 1 : 0);
  const [editing, setEditing] = useState<Job | null>(null);
  const [applyJob, setApplyJob] = useState<Job | null>(null);
  const [jobImg, setJobImg] = useState<JobImgState | null>(null);
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [gender, setGender] = useState('لا فرق');
  const [vacancies, setVacancies] = useState('1');
  const [interviewPlace, setInterviewPlace] = useState('');
  const [areaSel, setAreaSel] = useState('');
  const [shift, setShift] = useState('صباحي');
  const [categorySel, setCategorySel] = useState('');
  const [formError, setFormError] = useState('');

  const openNewJob = () => {
    const b = blank(nextJobCode(data.jobs));
    setEditing(b);
    setJobImg(null);
    setSalaryMin(''); setSalaryMax(''); setGender('لا فرق'); setVacancies('1');
    setInterviewPlace(''); setAreaSel(''); setShift('صباحي'); setCategorySel('');
    setFormError('');
  };

  // Quick-add deep link: open a blank job form.
  useEffect(() => {
    if (!createNonce) return;
    openNewJob();
    onCreateConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createNonce]);

  const openEditJob = (j: Job) => {
    setEditing(j);
    setJobImg(j.image_url ? { src: j.image_url, zoom: 1, x: 0, y: 0 } : null);
    const m = j.salary_text.match(/([\d,\u0660-\u0669]+)\s*(?:-|–|الى|إلى)\s*([\d,\u0660-\u0669]+)/);
    setSalaryMin(m ? m[1].replace(/,/g, '') : (j.salary_text.match(/[\d,\u0660-\u0669]+/)?.[0].replace(/,/g, '') ?? ''));
    setSalaryMax(m ? m[2].replace(/,/g, '') : '');
    setGender(j.gender_required || 'لا فرق');
    setVacancies(String(j.vacancies ?? 1));
    setInterviewPlace(j.interview_place || '');
    setAreaSel(GOVERNORATES.includes(j.area) ? j.area : '');
    setShift(j.working_hours || 'صباحي');
    setCategorySel(j.category || '');
    setFormError('');
  };
  const [detail, setDetail] = useState<Job | null>(null);

  // Deep-link from employers: open a specific job's details.
  useEffect(() => {
    if (!focusJobId) return;
    const j = data.jobs.find((x) => x.id === focusJobId);
    if (j) setDetail(j);
    onFocusConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusJobId]);

  // Deep-link from employers: new job prefilled with that employer.
  useEffect(() => {
    if (!jobPresetEmployer) return;
    const b = blank(nextJobCode(data.jobs));
    b.employer_id = jobPresetEmployer.id;
    b.employer_name = jobPresetEmployer.name;
    b.employer_phone = jobPresetEmployer.phone;
    b.area = jobPresetEmployer.area;
    b.address_text = jobPresetEmployer.address_text;
    b.location_url = jobPresetEmployer.location_url;
    b.latitude = jobPresetEmployer.latitude;
    b.longitude = jobPresetEmployer.longitude;
    setEditing(b);
    onJobPresetConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobPresetEmployer]);
  const [confirmDelete, setConfirmDelete] = useState<Job | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<Job | null>(null);

  const areas = useMemo(() => [...new Set(data.jobs.map((j) => j.area).filter(Boolean))], [data.jobs]);
  const categories = useMemo(() => [...new Set(data.jobs.map((j) => j.category).filter(Boolean))], [data.jobs]);
  const shifts = useMemo(() => [...new Set(data.jobs.map((j) => j.working_hours).filter(Boolean))], [data.jobs]);
  const statusCounts = useMemo(() => ({
    all: data.jobs.length,
    'متاحة': data.jobs.filter((j) => j.status === 'متاحة').length,
    'مشغولة': data.jobs.filter((j) => j.status === 'مشغولة').length,
    'موقوفة': data.jobs.filter((j) => j.status === 'موقوفة').length,
  }), [data.jobs]);

  const activeOppsByJob = useMemo(() => {
    const m = new Map<string, number>();
    data.opportunities.forEach((o) => {
      if (o.job_id && (o.status === 'مُسندة' || o.status === 'تم التوظيف')) m.set(o.job_id, (m.get(o.job_id) ?? 0) + 1);
    });
    return m;
  }, [data.opportunities]);

  const rows = useMemo(() => data.jobs.filter((j) => {
    if (!showArchived && j.archived_at) return false;
    if (q && !(includesQ(j.title, q) || includesQ(j.job_code, q) || includesQ(j.employer_phone, q) || includesQ(j.employer_name, q) || includesQ(j.category, q) || includesQ(j.area, q) || includesQ(j.address_text, q) || includesQ(j.salary_text, q) || includesQ(j.requirements, q))) return false;
    if (status && j.status !== status) return false;
    if (categoryF && j.category !== categoryF) return false;
    if (genderF && (j.gender_required || 'لا فرق') !== genderF) return false;
    if (shiftF && j.working_hours !== shiftF) return false;
    if (area && j.area !== area) return false;
    if (locFilter === 'yes' && !hasLocation(j)) return false;
    if (locFilter === 'no' && hasLocation(j)) return false;
    const c = callsThisMonthFor(data.callLogs, 'job_id', j.id);
    if (quick === 'available' && j.status !== 'متاحة') return false;
    if (quick === 'nocall' && c !== 0) return false;
    if (quick === 'noloc' && hasLocation(j)) return false;
    if (quick === 'nearfull') {
      const vacQ = j.vacancies ?? 1;
      const actQ = activeOppsByJob.get(j.id) ?? 0;
      if (!(j.status === 'متاحة' && vacQ - actQ <= 1)) return false;
    }
    // jobs never directly called but whose employer was called count as contacted for display fallback handled in badge count only
    if (callFilter === 'zero' && c !== 0) return false;
    if (callFilter === 'called' && c === 0) return false;
    if (!inRange(j.created_at, from, to)) return false;
    return true;
  }).sort((a, b) => {
    const pa = a.pinned_at ? 1 : 0;
    const pb = b.pinned_at ? 1 : 0;
    if (pa !== pb) return pb - pa;
    if (pa && pb) return String(b.pinned_at).localeCompare(String(a.pinned_at));
    if (sortBy === 'old') return a.created_at.localeCompare(b.created_at);
    if (sortBy === 'fill') {
      const fa = (activeOppsByJob.get(a.id) ?? 0) / Math.max(1, a.vacancies ?? 1);
      const fb2 = (activeOppsByJob.get(b.id) ?? 0) / Math.max(1, b.vacancies ?? 1);
      if (fb2 !== fa) return fb2 - fa;
    }
    return b.created_at.localeCompare(a.created_at);
  }), [data.jobs, data.callLogs, activeOppsByJob, q, status, categoryF, genderF, shiftF, area, locFilter, callFilter, showArchived, quick, sortBy, from, to]);

  const applyEmployer = (job: Job, employerId: string): Job => {
    const emp = data.employers.find((e) => e.id === employerId);
    if (!emp) return { ...job, employer_id: null, employer_name: '', employer_phone: '' };
    return {
      ...job, employer_id: emp.id, employer_name: emp.name, employer_phone: emp.phone,
      area: emp.area || job.area, address_text: emp.address_text || job.address_text,
      location_url: emp.location_url || job.location_url,
      latitude: job.latitude ?? emp.latitude, longitude: job.longitude ?? emp.longitude,
    };
  };

  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editing) return;
    setFormError('');
    const title = editing.title.trim();
    if (!title) { setFormError('يرجى إدخال عنوان الوظيفة'); return; }
    if (!editing.employer_name.trim() || !editing.employer_phone.trim()) {
      setFormError('يرجى إدخال اسم صاحب العمل وهاتفه'); return;
    }
    const min = salaryMin.trim();
    const max = salaryMax.trim();
    if (min && !NUM.test(min.replace(/,/g, ''))) { setFormError('الأجر الأدنى يجب أن يكون رقماً'); return; }
    if (max && !NUM.test(max.replace(/,/g, ''))) { setFormError('الأجر الأعلى يجب أن يكون رقماً'); return; }
    if (min && max && Number(max.replace(/,/g, '')) < Number(min.replace(/,/g, ''))) {
      setFormError('الأجر الأعلى يجب أن يكون أكبر من أو يساوي الأجر الأدنى'); return;
    }
    if (vacancies.trim() && !NUM.test(vacancies.trim())) { setFormError('عدد الشواغر يجب أن يكون رقماً'); return; }
    const salary_text = min && max
      ? `${Number(min.replace(/,/g, '')).toLocaleString('en-US')} - ${Number(max.replace(/,/g, '')).toLocaleString('en-US')} دينار`
      : min
        ? `${Number(min.replace(/,/g, '')).toLocaleString('en-US')} دينار`
        : max
          ? `${Number(max.replace(/,/g, '')).toLocaleString('en-US')} دينار`
          : editing.salary_text;
    let image_url = jobImg ? editing.image_url : '';
    const isNew = !data.jobs.some((j) => j.id === editing.id);
    const finish = () => {
      api.saveJob({
        ...editing,
        title,
        category: categorySel || editing.category,
        area: areaSel || editing.area,
        salary_text,
        working_hours: shift,
        gender_required: gender,
        vacancies: vacancies.trim() ? Number(vacancies.trim()) : 1,
        interview_place: interviewPlace.trim(),
        image_url,
        updated_at: nowIso(),
      }, profile, isNew);
      notify(isNew ? 'تمت إضافة الوظيفة' : 'تم حفظ التعديلات');
      setEditing(null);
    };
    if (jobImg) {
      const img = new Image();
      img.onload = () => { image_url = bakeImage(img, jobImg); finish(); };
      img.onerror = () => { setFormError('تعذّر معالجة الصورة — حاول اختيار صورة أخرى'); };
      img.src = jobImg.src;
    } else {
      finish();
    }
  };

  const exportCsv = () => downloadCsv(`jobs-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((j) => ({
    'الكود': j.job_code, 'العنوان الوظيفي': j.title, 'التصنيف': j.category, 'صاحب العمل': j.employer_name,
    'الهاتف': j.employer_phone, 'الراتب': j.salary_text, 'المنطقة': j.area, 'الحالة': j.status,
    'لديه لوكيشن': hasLocation(j) ? 'نعم' : 'لا',
    'اتصالات هذا الشهر': callsThisMonthFor(data.callLogs, 'job_id', j.id),
  })));

  return (
    <div>
      <div className="toolbar">
        <h2>الوظائف ({rows.length})</h2>
        <div className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}>تصدير CSV</button>
        <button type="button" className="btn" onClick={() => printStickers(rows.slice(0, 8))} disabled={!rows.length}>طباعة ملصقات QR</button>
        <button type="button" className="btn btn-primary" onClick={() => openNewJob()}>+ وظيفة جديدة</button>
      </div>

      <div className="status-chips" role="group" aria-label="فلترة حسب الحالة">
        <button type="button" className={`status-chip chip-all ${status === '' ? 'active' : ''}`} onClick={() => setStatus('')}>الكل <b>{statusCounts.all}</b></button>
        <button type="button" className={`status-chip chip-green ${status === 'متاحة' ? 'active' : ''}`} onClick={() => setStatus('متاحة')}>متاحة <b>{statusCounts['متاحة']}</b></button>
        <button type="button" className={`status-chip chip-red ${status === 'مشغولة' ? 'active' : ''}`} onClick={() => setStatus('مشغولة')}>مشغولة <b>{statusCounts['مشغولة']}</b></button>
        <button type="button" className={`status-chip chip-amber ${status === 'موقوفة' ? 'active' : ''}`} onClick={() => setStatus('موقوفة')}>موقوفة <b>{statusCounts['موقوفة']}</b></button>
      </div>

      <FilterBar
        open={showFilters}
        onToggle={() => setShowFilters((v) => !v)}
        activeCount={advancedActive}
        search={(
          <Field label="بحث">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="كود الوظيفة (9 خانات) أو اسم..." />
          </Field>
        )}
      >
        <Field label="التصنيف">
          <select value={categoryF} onChange={(e) => setCategoryF(e.target.value)}>
            <option value="">كل التصنيفات</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="الجنس المطلوب">
          <select value={genderF} onChange={(e) => setGenderF(e.target.value)}>
            <option value="">الكل</option>
            {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </Field>
        <Field label="الدوام">
          <select value={shiftF} onChange={(e) => setShiftF(e.target.value)}>
            <option value="">كل الأوقات</option>
            {shifts.map((sh) => <option key={sh} value={sh}>{sh}</option>)}
          </select>
        </Field>
        <Field label="المنطقة / العنوان">
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">كل المناطق</option>
            {areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
        <Field label="لديه لوكيشن؟">
          <select value={locFilter} onChange={(e) => setLocFilter(e.target.value as typeof locFilter)}>
            <option value="all">الكل</option><option value="yes">نعم</option><option value="no">لا</option>
          </select>
        </Field>
        <Field label="مكالمات هذا الشهر">
          <select value={callFilter} onChange={(e) => setCallFilter(e.target.value as typeof callFilter)}>
            <option value="all">الكل</option>
            <option value="zero">لم يُتصل به هذا الشهر</option>
            <option value="called">تم الاتصال هذا الشهر</option>
          </select>
        </Field>
        <Field label="المؤرشفة">
          <select value={showArchived ? 'yes' : 'no'} onChange={(e) => setShowArchived(e.target.value === 'yes')}>
            <option value="no">إخفاء المؤرشفة</option>
            <option value="yes">إظهار المؤرشفة</option>
          </select>
        </Field>
        <Field label="من تاريخ"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="إلى تاريخ"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </FilterBar>

      <div className="job-quick-row">
        <div className="job-chips" role="group" aria-label="فلاتر سريعة">
          {([['all', 'الكل'], ['available', 'متاحة'], ['nocall', 'لم يُتصل بها'], ['noloc', 'بلا لوكيشن'], ['nearfull', 'قريبة من الامتلاء']] as const).map(([k, lbl]) => (
            <button key={k} type="button" className={`job-chip${quick === k ? ' active' : ''}`} onClick={() => setQuick(k)} aria-pressed={quick === k}>{lbl}</button>
          ))}
        </div>
        <span className="spacer" />
        <select className="job-sort-sel" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="الترتيب">
          <option value="new">الأحدث أولاً</option>
          <option value="old">الأقدم أولاً</option>
          <option value="fill">قرب الامتلاء</option>
        </select>
        <div className="job-view-toggle" role="group" aria-label="طريقة العرض">
          <button type="button" className={viewMode === 'grid' ? 'active' : ''} onClick={() => { setViewMode('grid'); localStorage.setItem('maksab-jobs-view', 'grid'); }} aria-pressed={viewMode === 'grid'}><GridIcon size={14} /> شبكة</button>
          <button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => { setViewMode('list'); localStorage.setItem('maksab-jobs-view', 'list'); }} aria-pressed={viewMode === 'list'}><ListIcon size={14} /> قائمة</button>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا وظائف مطابقة" sub="جرّب تغيير الفلاتر أو أضف وظيفة جديدة." action={
          <button type="button" className="btn btn-primary" onClick={() => openNewJob()}>+ وظيفة جديدة</button>
        } />
      ) : (
        <div className={viewMode === 'list' ? 'job-grid list-mode' : 'job-grid'}>
          {rows.map((j) => {
            const c = callsThisMonthFor(data.callLogs, 'job_id', j.id);
            const tone = jobStatusTone(j.status);
            const act = activeOppsByJob.get(j.id) ?? 0;
            const vac = j.vacancies ?? 1;
            return (
              <article key={j.id} className={`job-card${c === 0 && j.status === 'متاحة' ? ' job-card-warn' : ''}${j.archived_at ? ' is-archived' : ''}${j.pinned_at ? ' job-card-pinned' : ''}`} onClick={(e) => { if ((e.target as HTMLElement).closest('button, a, select, input, textarea')) return; setDetail(j); }}>
                <div className="job-card-media">
                  {j.image_url
                    ? <img src={j.image_url} alt="" loading="lazy" />
                    : <span className="job-card-media-ph" aria-hidden><BriefcaseIcon size={46} /></span>}
                  <select
                    className={`job-status-pill st-${tone} job-status-select`}
                    value={j.status} aria-label="تغيير حالة الوظيفة" title="اضغط لتغيير الحالة"
                    onChange={(e) => {
                      const v = e.target.value as JobStatus;
                      api.saveJob({ ...j, status: v, updated_at: nowIso() }, profile, false);
                      notify(`تم تغيير الحالة إلى «${v}»`);
                    }}
                  >
                    <option value="متاحة">متاحة</option>
                    <option value="مشغولة">مشغولة</option>
                    <option value="موقوفة">موقوفة</option>
                  </select>
                  <span className="job-card-code mono">{j.job_code}</span>
                  <div className="job-media-stack">
                    <span className="job-age-badge">{relAge(j.created_at)}</span>
                    {c === 0 && j.status === 'متاحة' && !j.archived_at && <span className="job-wait-badge">بانتظار أول اتصال</span>}
                  </div>
                  <button
                    type="button"
                    className={`job-pin-btn${j.pinned_at ? ' pinned' : ''}`}
                    title={j.pinned_at ? 'إلغاء التثبيت' : 'تثبيت الوظيفة بالأعلى'}
                    aria-label={j.pinned_at ? 'إلغاء تثبيت الوظيفة' : 'تثبيت الوظيفة بالأعلى'}
                    onClick={() => {
                      const pin = j.pinned_at ? null : nowIso();
                      api.saveJob({ ...j, pinned_at: pin, updated_at: nowIso() }, profile, false);
                      notify(pin ? 'تم تثبيت الوظيفة بالأعلى' : 'تم إلغاء التثبيت');
                    }}
                  >
                    <PinIcon size={15} />
                  </button>
                </div>
                <div className="job-card-body">
                  <h3 className="job-card-title">{j.title}</h3>
                  <div className="job-line">
                    <BuildingIcon size={14} />
                    <span>{j.category || 'عام'} · {j.gender_required || 'لا فرق'}</span>
                  </div>
                  <div className="job-line job-salary">
                    <MoneyIcon size={14} />
                    <span>{j.salary_text || 'بدون راتب محدد'}</span>
                  </div>
                  <div className="job-line job-line-hours">
                    <ClockIcon size={14} />
                    <span>{j.working_hours || '—'}</span>
                  </div>
                  <div className="job-line job-line-vac">
                    <UsersIcon size={14} />
                    <span>الشواغر: {vac}</span>
                  </div>
                  <div className="job-line">
                    <span className={`loc-ico${hasLocation(j) ? ' has' : ''}`} aria-hidden><MapPinIcon size={14} /></span>
                    <span>{j.area || j.address_text || '—'}{j.employer_name ? ` · ${j.employer_name}` : ''}</span>
                  </div>
                  {(vac > 1 || act > 0) && (
                    <div className="job-fill">
                      <div className="job-fill-head">
                        <span>امتلأت {act} من {vac}</span>
                        <span className={act >= vac ? 'job-fill-done' : ''}>{act >= vac ? 'اكتملت الشواغر' : `متبقي ${vac - act}`}</span>
                      </div>
                      <div className="job-fill-track" aria-hidden>
                        <div className="job-fill-bar" style={{ width: `${Math.min(100, Math.round((act / Math.max(1, vac)) * 100))}%` }} />
                      </div>
                    </div>
                  )}
                  <div className="job-card-foot">
                    <span>آخر اتصال: {fmtDate(j.last_contacted_at)}</span>
                    <CallMonthBadge count={c} />
                  </div>
                  <div className="job-cta-row">
                    <button type="button" className="btn btn-whatsapp job-cta" onClick={() => onWhatsAppCall({ jobId: j.id, job: j, employerId: j.employer_id })}><PhoneIcon size={15} /> واتساب <span aria-hidden>↑</span></button>
                    <button type="button" className="btn btn-primary job-cta" onClick={() => setApplyJob(j)}><SendIcon size={15} /> تقديم</button>
                  </div>
                  <div className="job-sub-actions">
                    <button type="button" className="btn btn-sm" onClick={() => setDetail(j)}>عرض</button>
                    <button type="button" className="btn btn-sm" onClick={() => openQr(jobToQr(j))}>QR</button>
                    <a type="button" className="btn btn-sm" href={mapsUrl(j)} target="_blank" rel="noreferrer">الموقع</a>
                    <button type="button" className="btn btn-sm" onClick={async () => {
                      const ok = await copyText(jobCopyText(j));
                      notify(ok ? 'تم نسخ الموقع والتفاصيل' : 'تعذّر النسخ', ok);
                    }}>نسخ التفاصيل</button>
                    <button type="button" className="btn btn-sm" onClick={async () => {
                      const ok = await copyText(jobAdText(j));
                      notify(ok ? 'تم نسخ إعلان الوظيفة' : 'تعذّر النسخ', ok);
                    }}>نسخ إعلان</button>
                    <button type="button" className="btn btn-lapis btn-sm" onClick={() => openEditJob(j)}><PencilIcon size={13} /> تعديل</button>
                    {j.archived_at
                      ? <button type="button" className="btn btn-sm" onClick={() => { api.saveJob({ ...j, archived_at: null, updated_at: nowIso() }, profile, false); notify('تمت استعادة الوظيفة'); }}>استعادة</button>
                      : <HoldButton className="btn btn-sm" ariaLabel="أرشفة الوظيفة — اضغط مطولاً" onHold={() => setConfirmArchive(j)}>أرشفة</HoldButton>}
                    {isManager && <HoldButton className="btn btn-danger btn-sm" ariaLabel="حذف الوظيفة — اضغط مطولاً" onHold={() => setConfirmDelete(j)}>حذف</HoldButton>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {applyJob && (
        <ApplyModal api={api} profile={profile} job={applyJob} printForm={printForm} notify={notify} onClose={() => setApplyJob(null)} />
      )}

      {editing && (
        <Modal
          title={data.jobs.some((j) => j.id === editing.id) ? `تعديل الوظيفة ${editing.job_code}` : 'إضافة وظيفة جديدة'}
          subtitle="سيُولَّد كود الوظيفة تلقائياً (9 أحرف وأرقام عشوائية)"
          onClose={() => setEditing(null)}
          wide
          footer={(
            <form id="job-form" onSubmit={save} style={{ display: 'contents' }}>
              <button className="btn btn-outline" type="button" onClick={() => setEditing(null)}>إلغاء</button>
              <button className="btn btn-gold" type="submit">
                {data.jobs.some((j) => j.id === editing.id) ? 'حفظ التعديلات' : 'إضافة الوظيفة'}
              </button>
            </form>
          )}
        >
          <form id="job-form-fields" onSubmit={save}>
            <div className="job-form-grid">
              <JobImageEditor state={jobImg} setState={setJobImg} />

              <div className="full form-group-title">تفاصيل الوظيفة</div>

              <Field label="عنوان الوظيفة *">
                <input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="مثال: سائق توصيل" dir="auto" />
              </Field>

              <Field label="التصنيف">
                <select value={categorySel} onChange={(e) => setCategorySel(e.target.value)}>
                  <option value="">اختر التصنيف…</option>
                  {JOB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>

              <Field label="المحافظة">
                <select value={areaSel} onChange={(e) => setAreaSel(e.target.value)}>
                  <option value="">اختر المحافظة…</option>
                  {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </Field>

              <Field label="الدوام">
                <select value={shift} onChange={(e) => setShift(e.target.value)}>
                  {shift && !SHIFTS.includes(shift) ? <option value={shift}>{shift}</option> : null}
                  {SHIFTS.map((sh) => <option key={sh} value={sh}>{sh}</option>)}
                </select>
              </Field>

              <Field label="الأجر الأدنى (د.ع)">
                <input type="number" min="0" step="1" inputMode="numeric" value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)} placeholder="مثال: 400000" dir="ltr" style={{ textAlign: 'left' }} />
              </Field>
              <Field label="الأجر الأعلى (د.ع)">
                <input type="number" min="0" step="1" inputMode="numeric" value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)} placeholder="مثال: 650000" dir="ltr" style={{ textAlign: 'left' }} />
              </Field>

              <div className="full">
                <Field label="الجنس المطلوب">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {GENDERS.map((g) => (
                      <button key={g} type="button"
                        className={`btn btn-sm ${gender === g ? 'btn-gold' : 'btn-outline'}`}
                        onClick={() => setGender(g)}>{g}</button>
                    ))}
                  </div>
                </Field>
              </div>

              <Field label="عدد الشواغر">
                <input type="number" min="1" step="1" inputMode="numeric" value={vacancies}
                  onChange={(e) => setVacancies(e.target.value)} dir="ltr" style={{ textAlign: 'left' }} />
              </Field>
              <Field label="مكان المقابلة">
                <input value={interviewPlace} onChange={(e) => setInterviewPlace(e.target.value)} placeholder="مثال: مقر الشركة — المنصور" dir="auto" />
              </Field>

              <div className="full form-group-title">الشروط والمتطلبات</div>
              <div className="full">
                <Field label="الشروط (نقطة لكل شرط)">
                  <textarea value={editing.requirements} onChange={(e) => setEditing({ ...editing, requirements: e.target.value })}
                    placeholder="سطر لكل شرط…" rows={4} />
                </Field>
              </div>

              <div className="full form-group-title">صاحب العمل (داخلي)</div>
              <div className="full">
                <Field label="اختيار صاحب عمل مسجل" hint="اختياره يعبّي الاسم والهاتف والعنوان والموقع تلقائياً — وتقدر تعدّلهم بعدها">
                  <select value={editing.employer_id ?? ''} onChange={(e) => setEditing(applyEmployer(editing, e.target.value))}>
                    <option value="">— بدون اختيار (اكتب البيانات يدوياً) —</option>
                    {data.employers.map((e) => (
                      <option key={e.id} value={e.id}>{e.name}{e.company_name ? ` — ${e.company_name}` : ''} · {e.phone}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="اسم صاحب العمل (داخلي) *">
                <input required value={editing.employer_name} onChange={(e) => setEditing({ ...editing, employer_name: e.target.value })} dir="auto" />
              </Field>
              <Field label="هاتف صاحب العمل *">
                <input required value={editing.employer_phone} onChange={(e) => setEditing({ ...editing, employer_phone: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} />
              </Field>
              <Field label="عنوان صاحب العمل (داخلي)">
                <input value={editing.address_text} onChange={(e) => setEditing({ ...editing, address_text: e.target.value })} dir="auto" />
              </Field>
              <div className="full">
                <Field label="رابط لوكيشن جوجل ماب" hint="أو أدخل الإحداثيات بالأسفل">
                  <input value={editing.location_url} onChange={(e) => setEditing({ ...editing, location_url: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} placeholder="https://maps.google.com/..." />
                </Field>
              </div>
              <Field label="Latitude (خط العرض)">
                <input type="number" step="any" value={editing.latitude ?? ''} onChange={(e) => setEditing({ ...editing, latitude: e.target.value === '' ? null : Number(e.target.value) })} dir="ltr" style={{ textAlign: 'left' }} placeholder="33.3152" />
              </Field>
              <Field label="Longitude (خط الطول)">
                <input type="number" step="any" value={editing.longitude ?? ''} onChange={(e) => setEditing({ ...editing, longitude: e.target.value === '' ? null : Number(e.target.value) })} dir="ltr" style={{ textAlign: 'left' }} placeholder="44.3486" />
              </Field>

              <div className="full">
                <p className="internal-note">الحقول الداخلية (اسم/هاتف/عنوان صاحب العمل) لا تُعرض في الموقع العام</p>
              </div>

              {formError ? (
                <div className="full" role="alert" style={{ color: 'var(--danger)', fontWeight: 700, fontSize: 13.5 }}>{formError}</div>
              ) : null}
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`${detail.job_code} — ${detail.title}`} subtitle="تفاصيل الوظيفة الكاملة" onClose={() => setDetail(null)} wide>
          {detail.image_url && <img className="job-detail-img" src={detail.image_url} alt="" />}

          <div className="detail-grid">
            <div className="detail-cell"><span className="dc-lbl">الحالة</span><span className="dc-val"><Badge tone={jobStatusTone(detail.status)}>{detail.status}</Badge></span>
              <select value={detail.status} style={{ marginTop: 8 }} aria-label="تغيير حالة الوظيفة" onChange={(e) => {
                const updated = { ...detail, status: e.target.value as JobStatus, updated_at: nowIso() };
                api.saveJob(updated, profile, false);
                setDetail(updated);
                notify('تم تحديث حالة الوظيفة');
              }}>
                <option>متاحة</option><option>مشغولة</option><option>موقوفة</option>
              </select>
            </div>
            <div className="detail-cell"><span className="dc-lbl">التصنيف</span><span className="dc-val">{detail.category || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">المحافظة / المنطقة</span><span className="dc-val">{detail.area || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">الدوام</span><span className="dc-val">{detail.working_hours || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">الراتب</span><span className="dc-val">{detail.salary_text || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">الجنس المطلوب</span><span className="dc-val">{detail.gender_required || 'لا فرق'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">عدد الشواغر</span><span className="dc-val">{detail.vacancies ?? 1}</span></div>
            <div className="detail-cell"><span className="dc-lbl">آخر اتصال</span><span className="dc-val">{fmtDate(detail.last_contacted_at)}</span></div>
            <div className="detail-cell"><span className="dc-lbl">اتصالات هذا الشهر</span><span className="dc-val"><CallMonthBadge count={callsThisMonthFor(data.callLogs, 'job_id', detail.id)} /></span></div>
            <div className="detail-cell"><span className="dc-lbl">تاريخ الإضافة</span><span className="dc-val">{fmtDate(detail.created_at)}</span></div>
          </div>

          {detail.requirements && (
            <>
              <h4 className="section-title">الشروط والمتطلبات</h4>
              <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{detail.requirements}</p>
            </>
          )}
          {detail.description && (
            <>
              <h4 className="section-title">وصف الوظيفة</h4>
              <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{detail.description}</p>
            </>
          )}

          <h4 className="section-title">صاحب العمل (داخلي)</h4>
          <div className="detail-grid">
            <div className="detail-cell"><span className="dc-lbl">الاسم</span><span className="dc-val">{detail.employer_name || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">الهاتف</span><span className="dc-val mono">{detail.employer_phone || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">العنوان</span><span className="dc-val">{detail.address_text || '—'}</span></div>
          </div>
          <p className="internal-note">الحقول الداخلية (اسم/هاتف/عنوان صاحب العمل) لا تُعرض في الموقع العام</p>

          <h4 className="section-title">لوكيشن الشركة</h4>
          <p className="sub" style={{ fontSize: 13.5, display: 'block' }}>
            {[detail.area, detail.address_text].filter(Boolean).join(' — ') || 'لا يوجد عنوان مسجل لهذه الشركة بعد.'}
          </p>
          {mapEmbedFor(detail) ? (
            <div className="map-preview">
              <iframe title="موقع الشركة على الخريطة" src={mapEmbedFor(detail)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
          ) : (
            <div className="map-preview map-empty">لا يوجد موقع محدد بعد — أضف رابط الموقع أو الإحداثيات من زر «تعديل».</div>
          )}
          <div className="form-actions" style={{ marginTop: 10 }}>
            <a className="btn btn-gold btn-sm" href={mapsUrl(detail)} target="_blank" rel="noreferrer"><MapPinIcon size={15} /> فتح في خرائط جوجل</a>
            {detail.location_url && (
              <button type="button" className="btn btn-sm" onClick={async () => {
                const ok = await copyText(detail.location_url);
                notify(ok ? 'تم نسخ رابط الموقع' : 'تعذّر النسخ', ok);
              }}>نسخ رابط الموقع</button>
            )}
            <button type="button" className="btn btn-sm" onClick={async () => {
              const ok = await copyText(jobCopyText(detail));
              notify(ok ? 'تم نسخ الموقع والتفاصيل' : 'تعذّر النسخ', ok);
            }}>نسخ الموقع والتفاصيل</button>
            <button type="button" className="btn btn-sm" onClick={async () => {
              const ok = await copyText(jobAdText(detail));
              notify(ok ? 'تم نسخ إعلان الوظيفة' : 'تعذّر النسخ', ok);
            }}>نسخ إعلان الوظيفة</button>
          </div>

          {detail.interview_place && (
            <>
              <h4 className="section-title">مكان المقابلة</h4>
              <p style={{ margin: 0 }}>{detail.interview_place}</p>
            </>
          )}

          <h4 className="section-title">سجل مكالمات الوظيفة</h4>
          <div className="list-stack">
            {data.callLogs.filter((c) => c.job_id === detail.id).length === 0 && <p className="sub">لا مكالمات مسجلة لهذه الوظيفة.</p>}
            {data.callLogs.filter((c) => c.job_id === detail.id).map((c) => (
              <div key={c.id} className="mini-card"><strong>{c.outcome}</strong> <span className="sub">{fmtDate(c.contacted_at)} · {c.caller_name}</span>{c.notes && <p>{c.notes}</p>}</div>
            ))}
          </div>

          <h4 className="section-title">رسائل واتساب جاهزة</h4>
          <div className="wa-templates">
            {waTemplatesFor(detail).map((t) => (
              <button key={t.label} type="button" className="btn btn-sm btn-wa-outline" onClick={() => onWhatsAppCall({ jobId: detail.id, job: detail, employerId: detail.employer_id }, t.text, `قالب واتساب: ${t.label}`)}>{t.label}</button>
            ))}
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-lapis" onClick={() => { setDetail(null); openEditJob(detail); }}><PencilIcon size={15} /> تعديل الوظيفة</button>
            <button type="button" className="btn btn-whatsapp" onClick={() => onWhatsAppCall({ jobId: detail.id, job: detail, employerId: detail.employer_id })}><PhoneIcon size={15} /> واتساب</button>
            <button type="button" className="btn btn-primary" onClick={() => setApplyJob(detail)}><SendIcon size={15} /> تقديم</button>
            <button type="button" className="btn" onClick={() => { openCall({ jobId: detail.id, job: detail, employerId: detail.employer_id }); setDetail(null); }}>تسجيل نتيجة مكالمة</button>
            <button type="button" className="btn" onClick={() => openQr(jobToQr(detail))}>عرض QR</button>
            {detail.archived_at
              ? <button type="button" className="btn" onClick={() => { api.saveJob({ ...detail, archived_at: null, updated_at: nowIso() }, profile, false); notify('تمت استعادة الوظيفة'); setDetail({ ...detail, archived_at: null }); }}>استعادة الوظيفة</button>
              : <HoldButton className="btn" ariaLabel="أرشفة الوظيفة — اضغط مطولاً" onHold={() => { setDetail(null); setConfirmArchive(detail); }}>أرشفة الوظيفة</HoldButton>}
            {isManager && (
              <HoldButton className="btn btn-danger" ariaLabel="حذف الوظيفة — اضغط مطولاً" onHold={() => { setDetail(null); setConfirmDelete(detail); }}>حذف</HoldButton>
            )}
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="تأكيد الحذف" onClose={() => setConfirmDelete(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDelete(null)}>إلغاء</button>
              <button type="button" className="btn btn-danger" onClick={() => {
                api.deleteWithAudit('jobs', confirmDelete.id, 'internal_jobs', 'job', `${confirmDelete.job_code} — ${confirmDelete.title}`, profile);
                notify('تم حذف الوظيفة');
                setConfirmDelete(null);
              }}>حذف نهائي</button>
            </>
          )}>
          <p>حذف الوظيفة <strong>{confirmDelete.job_code} — {confirmDelete.title}</strong> نهائياً؟</p>
        </Modal>
      )}

      {confirmArchive && (
        <Modal title="تأكيد الأرشفة" onClose={() => setConfirmArchive(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmArchive(null)}>إلغاء</button>
              <button type="button" className="btn btn-gold" onClick={() => {
                api.saveJob({ ...confirmArchive, archived_at: nowIso(), updated_at: nowIso() }, profile, false);
                notify('تمت أرشفة الوظيفة');
                setConfirmArchive(null);
              }}>أرشفة الوظيفة</button>
            </>
          )}>
          <p>أرشفة الوظيفة <strong>{confirmArchive.job_code} — {confirmArchive.title}</strong>؟ ستختفي من القائمة ويمكن استعادتها لاحقاً من فلتر «المؤرشفة».</p>
        </Modal>
      )}
    </div>
  );
}

/**
 * Apply to a job (تقديم): either create a brand-new form and assign it to this
 * job in one step, or pick an existing form. Quota rules mirror the Forms
 * assign flow exactly (manager override with a mandatory reason).
 */
function ApplyModal({ api, profile, job, printForm, notify, onClose }: {
  api: Api; profile: Profile; job: Job;
  printForm: (f: FormRecord) => void;
  notify: (m: string, ok?: boolean) => void; onClose: () => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [phone2, setPhone2] = useState('');
  const [area, setArea] = useState('');
  const [skills, setSkills] = useState('');
  const [price, setPrice] = useState(String(data.settings.default_form_price ?? 10000));
  const [q, setQ] = useState('');
  const [selFormId, setSelFormId] = useState('');
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [doneForm, setDoneForm] = useState<FormRecord | null>(null);

  const candidates = data.forms.filter((f) => !f.archived_at && f.status !== 'ملغاة');
  const qq = q.trim().toLowerCase();
  const filtered = qq
    ? candidates.filter((f) => [f.applicant_name, f.form_code, f.phone, f.phone2 ?? ''].join(' ').toLowerCase().includes(qq))
    : candidates;
  const selForm = candidates.find((f) => f.id === selFormId) ?? null;
  const selRemaining = selForm ? remainingOf(selForm) : 0;
  const blocked = !!selForm && selRemaining <= 0;
  const dup = selForm
    ? data.opportunities.some((o) => o.form_id === selForm.id && o.job_id === job.id && o.status === 'مُسندة')
    : false;

  const createOpp = (formId: string, ov: boolean, rs: string) => {
    api.addOpportunity({
      id: uid(), form_id: formId, job_id: job.id, employer_id: job.employer_id ?? null,
      assigned_by: profile.id.startsWith('demo-') ? null : profile.id,
      assigned_by_name: profile.full_name || profile.email,
      status: 'مُسندة', counts_toward_quota: true,
      is_quota_override: ov, override_reason: ov ? rs : '',
      notes: notes.trim(), next_follow_up_at: null,
      created_at: nowIso(), updated_at: nowIso(),
    }, profile);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'new') {
      if (!name.trim()) { notify('أدخل اسم المتقدم أولاً', false); return; }
      if (!phone.trim()) { notify('أدخل رقم هاتف المتقدم', false); return; }
      if (!isValidIqPhone(phone)) { notify('رقم الهاتف غير صحيح — تأكد منه', false); return; }
      const f: FormRecord = {
        id: uid(), form_code: nextFormCode(data.forms), applicant_name: name.trim(),
        phone: phone.trim(), phone2: phone2.trim(), email: '', gender: '', age: null,
        education: '', experience: '', skills: skills.trim(), address_text: '', area: area.trim(),
        package_type: 'فرصتان', allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
        assigned_employee_id: profile.id.startsWith('demo-') ? null : profile.id,
        assigned_employee_name: profile.full_name || profile.email, status: 'جديدة', notes: '',
        promoter_name: '', promoter_id: null, created_by_name: profile.full_name || profile.email,
        photo_url: '', created_by: profile.id.startsWith('demo-') ? null : profile.id,
        created_at: nowIso(), updated_at: nowIso(), attachments: [], archived_at: null,
        form_price: Number(price) || 0,
      };
      api.saveForm(f, profile, true);
      createOpp(f.id, false, '');
      notify('تم إنشاء الاستمارة وتقديمها على الوظيفة');
      setDoneForm(f);
      return;
    }
    if (!selForm) { notify('اختر استمارة أولاً', false); return; }
    if (dup) { notify('هذه الاستمارة مقدّمة أصلاً على هذه الوظيفة', false); return; }
    if (blocked && !isManager) { notify('لا توجد فرص متبقية بهذه الاستمارة — ممنوع التقديم', false); return; }
    if (blocked && !override) { notify('رصيد الفرص مستنفد — فعّل تجاوز المدير بسبب', false); return; }
    if (blocked && override && !reason.trim()) { notify('سبب التجاوز مطلوب', false); return; }
    createOpp(selForm.id, blocked && override, reason.trim());
    notify(blocked && override ? 'تم التقديم (تجاوز مدير مسجل)' : 'تم تقديم الاستمارة على الوظيفة');
    setDoneForm(selForm);
  };

  return (
    <Modal title={`تقديم على وظيفة — ${job.job_code} (${job.title})`} onClose={onClose}
      footer={doneForm ? (
        <>
          <button className="btn btn-outline" type="button" onClick={onClose}>إغلاق</button>
          <button className="btn btn-gold" type="button" onClick={() => printForm(doneForm)}><PrinterIcon size={15} /> طباعة الاستمارة</button>
        </>
      ) : (
        <>
          <button className="btn btn-outline" type="button" onClick={onClose}>إلغاء</button>
          <button className="btn btn-primary" type="submit" form="apply-form"
            disabled={mode === 'existing' && (!selForm || dup || (blocked && !isManager))}>
            {mode === 'new' ? 'إنشاء الاستمارة والتقديم' : blocked ? 'تقديم بتجاوز المدير' : 'تقديم الاستمارة على الوظيفة'}
          </button>
        </>
      )}>
      {doneForm ? (
        <div className="apply-done">
          <span className="apply-done-ico"><CheckCircleIcon size={26} /></span>
          <h3 className="apply-done-title">تم التقديم بنجاح</h3>
          <p className="sub apply-done-sub">الاستمارة معروضة بالأسفل — اطبعها الآن إذا احتجت، أو أغلق النافذة.</p>
          <div className="apply-done-card">
            <div className="apply-done-row"><span>الاسم</span><strong>{doneForm.applicant_name || '—'}</strong></div>
            <div className="apply-done-row"><span>كود الاستمارة</span><strong className="mono">{doneForm.form_code}</strong></div>
            <div className="apply-done-row"><span>الهاتف</span><strong className="mono">{doneForm.phone}</strong></div>
            <div className="apply-done-row"><span>سعر الاستمارة</span><strong>{fmtMoney(doneForm.form_price ?? 0)}</strong></div>
            <div className="apply-done-row"><span>الوظيفة</span><strong>{job.title}</strong></div>
          </div>
        </div>
      ) : (
      <form id="apply-form" onSubmit={submit}>
        <p className="sub" style={{ marginTop: 0 }}>
          {job.employer_name || '—'}{job.area ? ` · ${job.area}` : ''} · الشواغر: {job.vacancies ?? 1}
        </p>
        <div className="apply-modes" role="tablist" aria-label="نوع التقديم">
          <button type="button" role="tab" aria-selected={mode === 'new'} className={`apply-mode${mode === 'new' ? ' on' : ''}`} onClick={() => setMode('new')}>
            <FileTextIcon size={16} /> استمارة جديدة
          </button>
          <button type="button" role="tab" aria-selected={mode === 'existing'} className={`apply-mode${mode === 'existing' ? ' on' : ''}`} onClick={() => setMode('existing')}>
            <UsersIcon size={16} /> من استمارات سابقة
          </button>
        </div>
        {mode === 'new' ? (
          <div className="form-grid">
            <Field label="اسم المتقدم الكامل *">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: محمد علي حسن" autoFocus />
            </Field>
            <Field label="رقم الهاتف *">
              <input value={phone} dir="ltr" style={{ textAlign: 'left' }} inputMode="tel" onChange={(e) => setPhone(e.target.value)} placeholder="07xxxxxxxxx" />
            </Field>
            <Field label="هاتف ثانٍ (اختياري)">
              <input value={phone2} dir="ltr" style={{ textAlign: 'left' }} inputMode="tel" onChange={(e) => setPhone2(e.target.value)} placeholder="07xxxxxxxxx" />
            </Field>
            <Field label="المنطقة">
              <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="مثال: بغداد - المنصور" />
            </Field>
            <Field label="سعر الاستمارة (د.ع)">
              <input type="number" min={0} step="any" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
            <Field label="المهارات أو الخبرة">
              <input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="مثال: خبرة سنتين بمطعم" />
            </Field>
            <Field label="ملاحظات التقديم">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أي تفاصيل إضافية..." />
            </Field>
          </div>
        ) : (
          <>
            <Field label="ابحث عن استمارة">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الكود أو الرقم..." autoFocus />
            </Field>
            <div className="apply-list">
              {filtered.slice(0, 30).map((f) => {
                const rem = remainingOf(f);
                const isDup = data.opportunities.some((o) => o.form_id === f.id && o.job_id === job.id && o.status === 'مُسندة');
                return (
                  <button key={f.id} type="button" disabled={isDup}
                    className={`apply-row${selFormId === f.id ? ' on' : ''}${!isManager && rem <= 0 ? ' dis' : ''}`}
                    onClick={() => setSelFormId(f.id)}>
                    <span className="mono">{f.form_code}</span>
                    <span className="apply-row-main">
                      <strong>{f.applicant_name}</strong>
                      <span className="sub">{f.phone}{f.area ? ` · ${f.area}` : ''}</span>
                    </span>
                    {isDup
                      ? <span className="pd-pill amber">مقدّمة أصلاً</span>
                      : rem <= 0
                        ? <span className="pd-pill red">لا فرص متبقية</span>
                        : <span className="pd-pill violet">متبقي {rem}</span>}
                  </button>
                );
              })}
              {filtered.length === 0 && <p className="sub">لا استمارات مطابقة لبحثك.</p>}
            </div>
            {filtered.length > 30 && <p className="sub">تظهر أول 30 نتيجة — ضيّق البحث لعرض الباقي.</p>}
            {selForm && blocked && (
              <div className="apply-blocked">
                <p className="sub" style={{ margin: '0 0 8px' }}>
                  رصيد فرص هذه الاستمارة مستنفد.{isManager ? ' يمكنك التقديم بتجاوز المدير بعد كتابة السبب.' : ' الإسناد العادي ممنوع.'}
                </p>
                {isManager && (
                  <>
                    <label className="apply-check">
                      <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                      تجاوز المدير (يُسجَّل بسبب إلزامي)
                    </label>
                    {override && (
                      <Field label="سبب التجاوز *">
                        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: توفر شواغر إضافية بنفس الوظيفة..." />
                      </Field>
                    )}
                  </>
                )}
              </div>
            )}
            <Field label="ملاحظات التقديم">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أي تفاصيل إضافية..." />
            </Field>
          </>
        )}
      </form>
      )}
    </Modal>
  );
}
