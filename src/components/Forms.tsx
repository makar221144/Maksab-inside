import { useEffect, useMemo, useRef, useState } from 'react';
import type { Employer, FormAttachment, FormRecord, FormStatus, Job, OpportunityStatus, Profile } from '../lib/types';
import { avatarClsOf, copyText, dayKeyOf, downloadCsv, fmtDate, fmtMoney, hasLocation, includesQ, inRange, isValidIqPhone, mapsUrl, nextFormCode, nowIso, phoneDigits, relAge, remainingOf, uid } from '../lib/utils';
import { Badge, Drawer, EmptyState, Field, FilterBar, HoldButton, Modal, QuotaBar, formQuotaTone, jobStatusTone } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { QrPayload } from './QrModal';
import { AlertIcon, CameraIcon, CheckIcon, FileTextIcon, PencilIcon, PhoneIcon } from './icons';
import { CameraModal, MAX_PHOTO_BYTES, compressImageFile, photoErrorMessage } from './CameraCapture';
import { formBalance } from './Accounts';
import { syncFormCommission } from '../lib/promoters';

type Api = ReturnType<typeof useInternalData>;

const blank = (code: string, profile: Profile): FormRecord => ({
  id: uid(), form_code: code, applicant_name: '', phone: '', phone2: '', email: '', gender: '', age: null,
  education: '', experience: '', skills: '', address_text: '', area: '', package_type: 'فرصتان',
  allowed_opportunities: 2, used_opportunities: 0, remaining_opportunities: 2,
  assigned_employee_id: profile.id.startsWith('demo-') ? null : profile.id,
  assigned_employee_name: profile.full_name || profile.email, status: 'جديدة', notes: '',
  promoter_name: '', promoter_id: null, created_by_name: profile.full_name || profile.email, photo_url: '',
  created_by: profile.id.startsWith('demo-') ? null : profile.id,
  created_at: nowIso(), updated_at: nowIso(),
  attachments: [], archived_at: null, form_price: 0,
});

export const attachmentsOf = (f: FormRecord): FormAttachment[] => (Array.isArray(f.attachments) ? f.attachments : []);

export function formCompleteness(f: FormRecord) {
  const checks = [
    { label: 'صورة شخصية', ok: !!f.photo_url },
    { label: 'هاتف ثانٍ', ok: !!(f.phone2 ?? '').trim() },
    { label: 'بريد إلكتروني', ok: !!(f.email ?? '').trim() },
    { label: 'مستمسكات مرفوعة', ok: attachmentsOf(f).length > 0 },
    { label: 'منطقة السكن', ok: !!(f.area ?? '').trim() },
    { label: 'مهارات أو خبرة', ok: !!(f.skills?.trim() || f.experience?.trim()) },
  ];
  const done = checks.filter((c) => c.ok).length;
  return { checks, missing: checks.filter((c) => !c.ok).map((c) => c.label), pct: Math.round((done / checks.length) * 100) };
}

export const formIsFresh = (f: FormRecord): boolean =>
  Date.now() - new Date(f.created_at).getTime() < 48 * 3600 * 1000;

function waTemplatesForForm(f: FormRecord, firstJob: Job | null, missing: string[], remainingMoney: number) {
  const t: { label: string; text: string }[] = [
    { label: 'تأكيد الاستلام', text: `السلام عليكم ${f.applicant_name}، تم استلام استمارتك (${f.form_code}) بنجاح وحفظها لدينا. سنراجع طلبك ونتواصل معك عند توفر فرصة مناسبة لمهاراتك. شكراً لثقتك بفريق مكسب للتوظيف.` },
  ];
  if (firstJob) {
    t.push({ label: 'دعوة مقابلة', text: `السلام عليكم ${f.applicant_name}، بخصوص فرصة «${firstJob.title}» (${firstJob.job_code}) لدى ${firstJob.employer_name || 'صاحب عمل'}: تم ترشيحك للمقابلة. يرجى تأكيد إمكانية الحضور لنحدد الموعد المناسب. بالتوفيق!` });
  }
  if (missing.length > 0) {
    t.push({ label: 'طلب مستمسكات ناقصة', text: `السلام عليكم ${f.applicant_name}، لإكمال ملف استمارتك (${f.form_code}) نحتاج منك: ${missing.join('، ')}. يمكنك إرسالها عبر واتساب أو الحضور إلى المكتب. شكراً لتعاونك.` });
  }
  if (remainingMoney > 0) {
    t.push({ label: 'تذكير بالمستحق', text: `السلام عليكم ${f.applicant_name}، تذكير ودي من فريق مكسب: المبلغ المتبقي على استمارتك (${f.form_code}) هو ${fmtMoney(remainingMoney)}. يمكنك التسديد في المكتب أو التواصل معنا للاستفسار. شكراً لك.` });
  }
  return t;
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('read'));
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(file);
  });
}

async function fileToAttachment(file: File): Promise<FormAttachment> {
  if (file.size > MAX_PHOTO_BYTES) throw new Error('size');
  if (file.type.startsWith('image/')) {
    return { name: file.name, url: await compressImageFile(file, 1280), kind: 'image', size: file.size };
  }
  if (file.type === 'application/pdf') {
    return { name: file.name, url: await readDataUrl(file), kind: 'pdf', size: file.size };
  }
  throw new Error('type');
}

export function formToQr(f: FormRecord): QrPayload {
  return {
    kind: 'form', code: f.form_code, title: f.applicant_name,
    subtitle: `${f.phone} · ${f.area || ''}`,
    meta: `المتبقي: ${remainingOf(f)} من ${f.allowed_opportunities} فرص · الحالة: ${f.status}`,
    date: f.created_at,
  };
}

export function FormsView({ api, profile, openQr, printForm, onRegisterPayment, onWhatsAppForm, focusFormId, onFocusConsumed, createNonce, onCreateConsumed, notify }: {
  api: Api; profile: Profile;
  openQr: (p: QrPayload) => void;
  printForm: (f: FormRecord) => void;
  onRegisterPayment: (f: FormRecord) => void;
  onWhatsAppForm: (f: FormRecord, text?: string, note?: string) => void;
  focusFormId: string | null;
  onFocusConsumed: () => void;
  createNonce: number;
  onCreateConsumed: () => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [q, setQ] = useState('');
  const [quotaFilter, setQuotaFilter] = useState<'all' | 'has' | 'exhausted'>('all');
  const [pkg, setPkg] = useState('');
  const [employee, setEmployee] = useState('');
  const [status, setStatus] = useState('');
  const [jobF, setJobF] = useState('');
  const [employerF, setEmployerF] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [quick, setQuick] = useState<'all' | 'new' | 'hasquota' | 'exhaustedq' | 'debt' | 'nophoto' | 'followdue'>('all');
  const [sortBy, setSortBy] = useState<'new' | 'old' | 'exhaust' | 'name'>('new');
  const [attachCamOpen, setAttachCamOpen] = useState(false);
  const advancedActive = [pkg, employee, jobF, employerF, status, from, to].filter(Boolean).length + (quotaFilter !== 'all' ? 1 : 0) + (showArchived ? 1 : 0) + (quick !== 'all' ? 1 : 0);
  const [editing, setEditing] = useState<FormRecord | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  // Deep-link from logs: open a specific applicant's drawer.
  useEffect(() => {
    if (!focusFormId) return;
    if (data.forms.some((f) => f.id === focusFormId)) setDetailId(focusFormId);
    onFocusConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFormId]);
  const [assignFor, setAssignFor] = useState<FormRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FormRecord | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<FormRecord | null>(null);
  const [camOpen, setCamOpen] = useState(false);
  const photoFileRef = useRef<HTMLInputElement>(null);
  const attachFileRef = useRef<HTMLInputElement>(null);
  const [pickJobId, setPickJobId] = useState('');

  const pickedJob = data.jobs.find((j) => j.id === pickJobId) ?? null;

  const openNewForm = () => {
    const b = blank(nextFormCode(data.forms), profile);
    b.form_price = Number(data.settings.default_form_price ?? 10000) || 0;
    setEditing(b);
    setPickJobId('');
  };

  // Quick-add deep link: open a blank form.
  useEffect(() => {
    if (!createNonce) return;
    openNewForm();
    onCreateConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createNonce]);

  const detail = detailId ? data.forms.find((f) => f.id === detailId) ?? null : null;

  const creatorName = (f: FormRecord) =>
    f.created_by_name
    || (f.created_by ? (data.profiles.find((pr) => pr.id === f.created_by)?.full_name || data.profiles.find((pr) => pr.id === f.created_by)?.email || '') : '')
    || '—';

  const rows = useMemo(() => data.forms.filter((f) => {
    if (!showArchived && f.archived_at) return false;
    const linkedJobs = data.opportunities
      .filter((o) => o.form_id === f.id)
      .map((o) => data.jobs.find((j) => j.id === o.job_id))
      .filter((j): j is Job => !!j);
    if (q) {
      const hay = [f.applicant_name, f.phone, f.form_code, f.skills, f.promoter_name, f.created_by_name,
        ...linkedJobs.flatMap((j) => [j.title, j.job_code, j.employer_name])]
        .join(' ');
      if (!includesQ(hay, q)) return false;
    }
    if (jobF && !data.opportunities.some((o) => o.form_id === f.id && o.job_id === jobF)) return false;
    if (employerF && !data.opportunities.some((o) => o.form_id === f.id
      && (o.employer_id === employerF || data.jobs.find((j) => j.id === o.job_id)?.employer_id === employerF))) return false;
    const rem = remainingOf(f);
    if (quotaFilter === 'has' && rem <= 0) return false;
    if (quotaFilter === 'exhausted' && rem > 0) return false;
    if (pkg && f.package_type !== pkg) return false;
    const empProf = data.profiles.find((pr) => pr.id === employee);
    if (employee && f.assigned_employee_id !== employee && f.assigned_employee_name !== employee && f.assigned_employee_name !== (empProf ? (empProf.full_name || empProf.email) : '')) return false;
    if (status && f.status !== status) return false;
    if (!inRange(f.created_at, from, to)) return false;
    if (quick === 'new' && !formIsFresh(f)) return false;
    if (quick === 'hasquota' && rem <= 0) return false;
    if (quick === 'exhaustedq' && rem > 0) return false;
    if (quick === 'debt' && formBalance(f, data.payments).remaining <= 0) return false;
    if (quick === 'nophoto' && f.photo_url) return false;
    if (quick === 'followdue' && !data.opportunities.some((o) => o.form_id === f.id && o.status === 'مُسندة' && o.next_follow_up_at && o.next_follow_up_at.slice(0, 10) <= dayKeyOf(nowIso()))) return false;
    return true;
  }).sort((a, b) => {
    if (sortBy === 'old') return a.created_at.localeCompare(b.created_at);
    if (sortBy === 'exhaust') {
      const diff = remainingOf(a) - remainingOf(b);
      if (diff !== 0) return diff;
    }
    if (sortBy === 'name') return a.applicant_name.localeCompare(b.applicant_name, 'ar');
    return b.created_at.localeCompare(a.created_at);
  }), [data.forms, data.opportunities, data.jobs, data.profiles, data.payments, q, quotaFilter, pkg, employee, status, jobF, employerF, showArchived, from, to, quick, sortBy]);

  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editing) return;
    const isNew = !data.forms.some((f) => f.id === editing.id);
    const normalized: FormRecord = {
      ...editing,
      created_by_name: editing.created_by_name || profile.full_name || profile.email,
      created_by: editing.created_by ?? (profile.id.startsWith('demo-') ? null : profile.id),
      remaining_opportunities: Math.max(0, editing.allowed_opportunities - editing.used_opportunities),
      form_price: Math.max(0, Number(editing.form_price ?? 0) || 0),
      updated_at: nowIso(),
    };
    const phoneKey = phoneDigits(editing.phone);
    if (phoneKey.length >= 9) {
      const dup = data.forms.find((f) => f.id !== editing.id && !f.archived_at && phoneDigits(f.phone) === phoneKey);
      if (dup && !window.confirm(`تنبيه: رقم الهاتف مستخدم في استمارة سابقة (${dup.form_code} — ${dup.applicant_name}).\nهل تريد المتابعة وحفظ هذه الاستمارة؟`)) return;
    }
    api.saveForm(normalized, profile, isNew);
    // Promoter wallet: credit/reverse the form commission automatically.
    for (const e of syncFormCommission(data, normalized, profile)) {
      api.upsertLocal('promoterLedger', e, 'internal_promoter_ledger');
      api.writeAudit(profile, e.kind === 'commission' ? 'promoter_commission' : 'promoter_adjustment', 'internal_promoter_ledger', e.id,
        `${data.promoters.find((pr2) => pr2.id === e.promoter_id)?.name ?? 'مروج'} — ${normalized.form_code}`, normalized.applicant_name);
    }
    if (isNew && pickJobId) {
      const job = data.jobs.find((j) => j.id === pickJobId);
      const remainingNow = normalized.allowed_opportunities - normalized.used_opportunities;
      if (job && remainingNow > 0) {
        api.addOpportunity({
          id: uid(), form_id: normalized.id, job_id: job.id, employer_id: job.employer_id ?? null,
          assigned_by: profile.id.startsWith('demo-') ? null : profile.id,
          assigned_by_name: profile.full_name || profile.email,
          status: 'مُسندة', counts_toward_quota: true, is_quota_override: false, override_reason: '',
          notes: '', created_at: nowIso(), updated_at: nowIso(),
        }, profile);
        notify('تم إنشاء الاستمارة وإسناد الوظيفة');
      } else {
        notify('تم إنشاء الاستمارة — لم تُسند الوظيفة لاستنفاد الرصيد', false);
      }
      setPickJobId('');
    } else {
      notify(isNew ? 'تم إنشاء الاستمارة' : 'تم حفظ التعديلات');
    }
    setEditing(null);
  };

  const exportCsv = () => downloadCsv(`forms-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((f) => ({
    'كود الاستمارة': f.form_code, 'الاسم': f.applicant_name, 'الهاتف': f.phone, 'المنطقة': f.area,
    'الباقة': f.package_type, 'الفرص المسموحة': f.allowed_opportunities, 'المستخدم': f.used_opportunities,
    'المتبقي': remainingOf(f), 'سعر الاستمارة': formBalance(f, data.payments).price, 'المدفوع': formBalance(f, data.payments).paid, 'المتبقي مالياً': formBalance(f, data.payments).remaining, 'الموظف المسؤول': f.assigned_employee_name, 'المنشئ': creatorName(f), 'المروج': f.promoter_name, 'صورة الزبون': f.photo_url ? 'نعم' : 'لا', 'الحالة': f.status,
    'التاريخ': fmtDate(f.created_at),
  })));

  const setPackage = (f: FormRecord, p: string): FormRecord => ({
    ...f, package_type: p,
    allowed_opportunities: p === 'فرصتان' ? 2 : p === '5 فرص' ? 5 : f.allowed_opportunities,
  });

  return (
    <div>
      <div className="toolbar">
        <h2>الاستمارات ({rows.length})</h2>
        <div className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}>تصدير CSV</button>
        <button type="button" className="btn btn-primary" onClick={openNewForm}>+ استمارة جديدة</button>
      </div>

      <FilterBar
        open={showFilters}
        onToggle={() => setShowFilters((v) => !v)}
        activeCount={advancedActive}
        search={(
          <Field label="بحث (كود / اسم / هاتف)">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="كود الاستمارة (9 خانات) أو اسم المتقدم..." />
          </Field>
        )}
      >
        <Field label="رصيد الفرص">
          <select value={quotaFilter} onChange={(e) => setQuotaFilter(e.target.value as typeof quotaFilter)}>
            <option value="all">الكل</option>
            <option value="has">لديه فرص متبقية</option>
            <option value="exhausted">استنفد الفرص</option>
          </select>
        </Field>
        <Field label="الباقة">
          <select value={pkg} onChange={(e) => setPkg(e.target.value)}>
            <option value="">كل الباقات</option><option>فرصتان</option><option>5 فرص</option><option>مخصصة</option>
          </select>
        </Field>
        <Field label="الموظف المسؤول">
          <select value={employee} onChange={(e) => setEmployee(e.target.value)}>
            <option value="">كل الموظفين</option>
            {data.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
            {[...new Set(data.forms.map((f) => f.assigned_employee_name).filter(Boolean))]
              .filter((n) => !data.profiles.some((p) => (p.full_name || p.email) === n))
              .map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="الوظيفة">
          <select value={jobF} onChange={(e) => setJobF(e.target.value)}>
            <option value="">كل الوظائف</option>
            {data.jobs.map((j) => <option key={j.id} value={j.id}>{j.job_code} — {j.title}</option>)}
          </select>
        </Field>
        <Field label="صاحب العمل">
          <select value={employerF} onChange={(e) => setEmployerF(e.target.value)}>
            <option value="">كل أصحاب العمل</option>
            {data.employers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </Field>
        <Field label="الحالة">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">كل الحالات</option>
            <option>جديدة</option><option>قيد المتابعة</option><option>تم التوظيف</option><option>ملغاة</option><option>موقوفة</option>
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
          {([['all', 'الكل'], ['new', 'جديدة'], ['hasquota', 'عندها رصيد'], ['exhaustedq', 'مستنفدة'], ['debt', 'عليها متبقي مالي'], ['nophoto', 'بلا صورة'], ['followdue', 'متابعة مستحقة اليوم']] as const).map(([k, lbl]) => (
            <button key={k} type="button" className={`job-chip${quick === k ? ' active' : ''}`} onClick={() => setQuick(k)} aria-pressed={quick === k}>{lbl}</button>
          ))}
        </div>
        <span className="spacer" />
        <select className="job-sort-sel" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="الترتيب">
          <option value="new">الأحدث أولاً</option>
          <option value="old">الأقدم أولاً</option>
          <option value="exhaust">الأقرب للاستنفاد</option>
          <option value="name">الاسم (أ - ي)</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا استمارات مطابقة" sub="غيّر الفلاتر أو أنشئ استمارة جديدة." action={
          <button type="button" className="btn btn-primary" onClick={openNewForm}>+ استمارة جديدة</button>
        } />
      ) : (
        <div className="hcard-list">
          {rows.map((f) => (
            <article key={f.id} className={`hcard${remainingOf(f) <= 0 ? ' hcard-danger' : ''}${f.archived_at ? ' is-archived' : ''}${formIsFresh(f) && !f.archived_at ? ' is-fresh' : ''}`}>
              <div className="hcard-main">
                {f.photo_url
                  ? <img className="avatar-thumb avatar-thumb-lg" src={f.photo_url} alt="" />
                  : <span className={`avatar-init avatar-init-lg ${avatarClsOf(f.applicant_name)}`} aria-hidden>{(f.applicant_name || '؟').trim().charAt(0)}</span>}
                <div className="hcard-info">
                  <strong>{f.applicant_name}</strong>
                  <span className="code-pill mono" dir="ltr">{f.form_code}</span>
                  {formIsFresh(f) && !f.archived_at && <Badge tone="green">{relAge(f.created_at)}</Badge>}
                  {attachmentsOf(f).length > 0 && (
                    <span className="attach-count" title={`${attachmentsOf(f).length} مستمسك مرفوع بالاستمارة`}><FileTextIcon size={12} /> {attachmentsOf(f).length} مستند</span>
                  )}
                  {f.archived_at && <Badge tone="gray">مؤرشفة</Badge>}
                  <span className="sub">{f.area}</span>
                </div>
              </div>
              <div className="hcard-meta">
                <div className="hm"><span className="hm-l">الهاتف</span><button type="button" className="code-pill mono emp-phone-btn" dir="ltr" title="اضغط لنسخ الرقم" onClick={async () => { const ok = await copyText(f.phone); notify(ok ? 'تم نسخ الرقم' : 'تعذّر النسخ', ok); }}>{f.phone}</button></div>
                <div className="hm"><span className="hm-l">الباقة والرصيد</span><Badge tone="blue">{f.package_type}</Badge><QuotaBar used={f.used_opportunities} allowed={f.allowed_opportunities} /></div>
                <div className="hm"><span className="hm-l">الموظف المسؤول</span><span>{f.assigned_employee_name || '—'}</span></div>
                <div className="hm"><span className="hm-l">المنشئ / المروج</span><span>{creatorName(f)}{f.promoter_name && <span className="sub">المروج: {f.promoter_name}</span>}</span></div>
                <div className="hm"><span className="hm-l">الحالة</span><Badge tone={formQuotaTone(remainingOf(f))}>{f.status}</Badge></div>
                {(() => { const fc = formCompleteness(f); const tone = fc.pct >= 80 ? 'fc-ok' : fc.pct >= 50 ? 'fc-mid' : 'fc-low'; return (
                  <div className="hm"><span className="hm-l">اكتمال الملف</span><span className="fc-wrap" title={fc.missing.length ? `الناقص: ${fc.missing.join('، ')}` : 'الملف مكتمل'}>
                    <span className="fc-bar"><span className={`fc-fill ${tone}`} style={{ width: `${fc.pct}%` }} /></span>
                    <span className="fc-pct">{fc.pct}%{fc.missing.length ? ` · ينقص: ${fc.missing.slice(0, 2).join('، ')}${fc.missing.length > 2 ? '…' : ''}` : ''}</span>
                  </span></div>
                ); })()}
                {formBalance(f, data.payments).price > 0 && (
                  <div className="hm"><span className="hm-l">الدفع</span>{(() => { const fb = formBalance(f, data.payments); return fb.remaining <= 0 ? <Badge tone="green">مدفوعة بالكامل</Badge> : fb.paid > 0 ? <Badge tone="amber">جزئي — متبقي {fmtMoney(fb.remaining)}</Badge> : <Badge tone="red">غير مدفوعة — {fmtMoney(fb.remaining)}</Badge>; })()}</div>
                )}
                <div className="hm"><span className="hm-l">تاريخ الإنشاء</span><span>{fmtDate(f.created_at)}</span></div>
              </div>
              <div className="hcard-actions">
                <div className="hcard-actions-row">
                  <button type="button" className="btn btn-primary btn-sm grow" onClick={() => setDetailId(f.id)}>فتح الفرص ({remainingOf(f)} متبقي)</button>
                </div>
                <div className="hcard-actions-row">
                  <button type="button" className="btn btn-sm" onClick={() => setAssignFor(f)}>+ فرصة جديدة</button>
                  <button type="button" className="btn btn-sm" onClick={() => openQr(formToQr(f))}>QR</button>
                  <button type="button" className="btn btn-sm" onClick={() => printForm(f)}>طباعة</button>
                  <button type="button" className="btn btn-lapis btn-sm" onClick={() => { setEditing(f); setPickJobId(''); }}><PencilIcon size={13} /> تعديل</button>
                  {f.archived_at
                    ? <button type="button" className="btn btn-sm" onClick={() => { api.saveForm({ ...f, archived_at: null, updated_at: nowIso() }, profile, false); notify('تمت استعادة الاستمارة'); }}>استعادة</button>
                    : <HoldButton className="btn btn-sm" ariaLabel="أرشفة الاستمارة — اضغط مطولاً" onHold={() => setConfirmArchive(f)}>أرشفة</HoldButton>}
                  {isManager && <HoldButton className="btn btn-danger btn-sm" ariaLabel="حذف الاستمارة — اضغط مطولاً" onHold={() => setConfirmDelete(f)}>حذف</HoldButton>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <Modal title={data.forms.some((f) => f.id === editing.id) ? 'تعديل استمارة' : 'استمارة جديدة'} onClose={() => setEditing(null)} wide
          footer={(
            <>
              <button className="btn btn-outline" type="button" onClick={() => setEditing(null)}>إلغاء</button>
              <button className="btn btn-gold" type="submit" form="form-record-form">حفظ الاستمارة</button>
            </>
          )}>
          <form id="form-record-form" onSubmit={save}>
            <div className="form-grid">
              <Field label="صورة الزبون">
                <button
                  type="button" className="photo-tile"
                  onClick={() => setCamOpen(true)}
                  aria-label="التقاط صورة الزبون بالكاميرا"
                >
                  {editing.photo_url
                    ? <img src={editing.photo_url} alt="صورة الزبون" />
                    : <><CameraIcon size={28} /><span>اضغط للتصوير</span></>}
                </button>
                <div className="photo-actions">
                  <button
                    type="button" className="btn btn-sm"
                    onClick={(e) => { e.preventDefault(); photoFileRef.current?.click(); }}
                  >
                    رفع صورة من الجهاز
                  </button>
                  {editing.photo_url && (
                    <button
                      type="button" className="btn btn-sm btn-danger"
                      onClick={() => setEditing({ ...editing, photo_url: '' })}
                    >
                      إزالة الصورة
                    </button>
                  )}
                </div>
                <input
                  ref={photoFileRef} type="file" accept="image/*" hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      const url = await compressImageFile(f);
                      setEditing({ ...editing, photo_url: url });
                      notify('تم رفع الصورة');
                    } catch (err) {
                      notify(photoErrorMessage(err), false);
                    }
                  }}
                />
              </Field>
              <Field label="مرفقات الزبون (مستمسكات — صور أو PDF حتى 25MB)">
                <div>
                  <div className="attach-list">
                    {attachmentsOf(editing).length === 0 && <span className="sub">لا مرفقات بعد — أضف هوية/شهادة/CV</span>}
                    {attachmentsOf(editing).map((a, i) => (
                      <span key={i} className="attach-chip">
                        <a href={a.url} target="_blank" rel="noreferrer">{a.name}</a>
                        <span className="sub">{a.kind === 'pdf' ? 'PDF' : 'صورة'}</span>
                        <button type="button" className="btn btn-sm btn-danger attach-x" aria-label="إزالة المرفق"
                          onClick={(e) => { e.preventDefault(); setEditing({ ...editing, attachments: attachmentsOf(editing).filter((_, xi) => xi !== i) }); }}>✕</button>
                      </span>
                    ))}
                  </div>
                  <button type="button" className="btn btn-sm" onClick={(e) => { e.preventDefault(); attachFileRef.current?.click(); }}>إضافة مرفق</button>
                  <button type="button" className="btn btn-sm" onClick={(e) => { e.preventDefault(); setAttachCamOpen(true); }}><CameraIcon size={13} /> تصوير مستمسك</button>
                  <input
                    ref={attachFileRef} type="file" accept="image/*,application/pdf" multiple hidden
                    onChange={async (e) => {
                      const files = [...(e.target.files ?? [])];
                      e.target.value = '';
                      if (!files.length) return;
                      const added: FormAttachment[] = [];
                      for (const file of files) {
                        try { added.push(await fileToAttachment(file)); }
                        catch (err) { notify(photoErrorMessage(err), false); }
                      }
                      if (added.length) {
                        setEditing({ ...editing, attachments: [...attachmentsOf(editing), ...added] });
                        notify(`تمت إضافة ${added.length} مرفق`);
                      }
                    }}
                  />
                </div>
              </Field>
              <Field label="كود الاستمارة"><input value={editing.form_code} onChange={(e) => setEditing({ ...editing, form_code: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="اسم المتقدم *"><input required value={editing.applicant_name} onChange={(e) => setEditing({ ...editing, applicant_name: e.target.value })} /></Field>
              <Field label="الهاتف *">
                <input required value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} />
                {editing.phone.trim() && (isValidIqPhone(editing.phone)
                  ? <small className="hint hint-ok">رقم عراقي صحيح ✓</small>
                  : <small className="hint hint-warn">تأكد من الرقم: يبدأ بـ 07 ويتكون من 11 رقماً</small>)}
              </Field>
              <Field label="هاتف ثانوي">
                <input value={editing.phone2} onChange={(e) => setEditing({ ...editing, phone2: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} />
                {editing.phone2.trim() && (isValidIqPhone(editing.phone2)
                  ? <small className="hint hint-ok">رقم عراقي صحيح ✓</small>
                  : <small className="hint hint-warn">تأكد من الرقم: يبدأ بـ 07 ويتكون من 11 رقماً</small>)}
              </Field>
              {(() => {
                const key = phoneDigits(editing.phone);
                const dup = key.length >= 9 ? data.forms.find((x) => x.id !== editing.id && !x.archived_at && phoneDigits(x.phone) === key) : null;
                if (!dup) return null;
                return (
                  <div className="full dup-alert" role="alert">
                    <AlertIcon size={16} />
                    <span>هذا الرقم مسجل في استمارة سابقة: <strong>{dup.form_code} — {dup.applicant_name}</strong></span>
                    <button type="button" className="btn btn-sm" onClick={() => { setEditing(null); setDetailId(dup.id); }}>فتح الاستمارة القديمة</button>
                  </div>
                );
              })()}
              <Field label="البريد الإلكتروني"><input type="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="الجنس">
                <select value={editing.gender} onChange={(e) => setEditing({ ...editing, gender: e.target.value })}>
                  <option value="">—</option><option>ذكر</option><option>أنثى</option>
                </select>
              </Field>
              <Field label="العمر"><input type="number" min={0} value={editing.age ?? ''} onChange={(e) => setEditing({ ...editing, age: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
              <Field label="التحصيل الدراسي"><input value={editing.education} onChange={(e) => setEditing({ ...editing, education: e.target.value })} /></Field>
              <Field label="منطقة السكن"><input value={editing.area} onChange={(e) => setEditing({ ...editing, area: e.target.value })} /></Field>
              <Field label="العنوان"><input value={editing.address_text} onChange={(e) => setEditing({ ...editing, address_text: e.target.value })} /></Field>
              <Field label="باقة الفرص" hint="مخصصة: حدّد العدد بالحقل التالي">
                <select value={editing.package_type} onChange={(e) => setEditing(setPackage(editing, e.target.value))}>
                  <option>فرصتان</option><option>5 فرص</option><option>مخصصة</option>
                </select>
              </Field>
              <Field label="الفرص المسموحة">
                <input type="number" min={0} value={editing.allowed_opportunities} onChange={(e) => setEditing({ ...editing, allowed_opportunities: Math.max(0, Number(e.target.value) || 0) })} />
              </Field>
              <Field label="سعر الاستمارة (د.ع)" hint="المبلغ المستحق على الزبون — يُتابع بقسم الحسابات">
                <input type="number" min={0} step="any" inputMode="numeric" value={editing.form_price ?? 0} onChange={(e) => setEditing({ ...editing, form_price: Math.max(0, Number(e.target.value) || 0) })} />
              </Field>
              <Field label="الموظف المسؤول">
                <select value={editing.assigned_employee_id ?? ''} onChange={(e) => {
                  const p = data.profiles.find((x) => x.id === e.target.value);
                  setEditing({ ...editing, assigned_employee_id: p?.id ?? null, assigned_employee_name: p ? (p.full_name || p.email) : e.target.value });
                }}>
                  <option value="">— بدون إسناد —</option>
                  {data.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
                </select>
              </Field>
              <Field label="المروج" hint="اختر مروجاً مسجلاً لتُضاف عمولته لمحفظته تلقائياً عند الحفظ">
                <select value={editing.promoter_id ?? ''} onChange={(e) => {
                  const pr = data.promoters.find((x) => x.id === e.target.value);
                  setEditing({ ...editing, promoter_id: pr?.id ?? null, promoter_name: pr ? pr.name : editing.promoter_name });
                }}>
                  <option value="">— بدون ربط بمروج مسجل —</option>
                  {data.promoters.filter((pr) => pr.is_active || pr.id === editing.promoter_id).map((pr) => (
                    <option key={pr.id} value={pr.id}>{pr.code} — {pr.name}</option>
                  ))}
                </select>
                <input
                  value={editing.promoter_name} style={{ marginTop: 6 }}
                  onChange={(e) => {
                    const nm = e.target.value;
                    const pr = data.promoters.find((x) => x.name === nm);
                    setEditing({ ...editing, promoter_name: nm, promoter_id: pr?.id ?? null });
                  }}
                  placeholder="أو اكتب اسم المروج يدوياً"
                />
              </Field>
              <Field label="المنشئ (منشئ الاستمارة)">
                <input value={editing.created_by_name || profile.full_name || profile.email} disabled />
              </Field>
              <Field label="الحالة">
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as FormStatus })}>
                  <option>جديدة</option><option>قيد المتابعة</option><option>تم التوظيف</option><option>ملغاة</option><option>موقوفة</option>
                </select>
              </Field>
              <div className="full"><Field label="الخبرة"><textarea value={editing.experience} onChange={(e) => setEditing({ ...editing, experience: e.target.value })} /></Field></div>
              <div className="full"><Field label="المهارات"><textarea value={editing.skills} onChange={(e) => setEditing({ ...editing, skills: e.target.value })} /></Field></div>
              <div className="full"><Field label="ملاحظات"><textarea value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></Field></div>
            </div>
            {!data.forms.some((f) => f.id === editing.id) && (
              <>
                <div className="form-group-title" style={{ marginTop: 18 }}>الوظيفة المرشحة (اختياري)</div>
                <Field label="اختر الوظيفة" hint="اختيارها يسند الفرصة تلقائياً عند حفظ الاستمارة الجديدة">
                  <select value={pickJobId} onChange={(e) => setPickJobId(e.target.value)}>
                    <option value="">— بدون وظيفة الآن —</option>
                    {data.jobs.map((j) => (
                      <option key={j.id} value={j.id}>{j.job_code} — {j.title} · {j.employer_name}</option>
                    ))}
                  </select>
                </Field>
                {pickedJob && (
                  <div className="opp-detail">
                    <div className="opp-row">
                      <strong>{pickedJob.job_code} — {pickedJob.title}</strong>
                      <Badge tone={jobStatusTone(pickedJob.status)}>{pickedJob.status}</Badge>
                    </div>
                    <div className="sub">{pickedJob.category || '—'} · {pickedJob.salary_text || 'بدون راتب محدد'} · {pickedJob.working_hours || '—'} · {pickedJob.gender_required || 'لا فرق'} · الشواغر: {pickedJob.vacancies ?? 1}</div>
                    <div className="opp-row" style={{ marginTop: 4 }}>
                      <span>صاحب العمل: <strong>{pickedJob.employer_name || '—'}</strong>{pickedJob.employer_phone && <> · <span className="mono">{pickedJob.employer_phone}</span></>}</span>
                    </div>
                    <div className="sub">
                      {[pickedJob.area, pickedJob.address_text].filter(Boolean).join(' — ') || 'بدون عنوان'}
                      {hasLocation(pickedJob) && <> · <a href={mapsUrl(pickedJob)} target="_blank" rel="noreferrer">الموقع على الخريطة</a></>}
                    </div>
                  </div>
                )}
              </>
            )}
            <p style={{ marginTop: 10 }}>
              الرصيد الحالي: <Badge tone={formQuotaTone(remainingOf(editing))}>
                {remainingOf(editing) <= 0 ? `مكتملة ${editing.used_opportunities}/${editing.allowed_opportunities}` : `المتبقي: ${remainingOf(editing)} من ${editing.allowed_opportunities} فرص`}
              </Badge>
            </p>
          </form>
        </Modal>
      )}

      {detail && (
        <FormDetail
          api={api} profile={profile} form={detail}
          onClose={() => setDetailId(null)}
          onAssign={() => setAssignFor(detail)}
          onPrint={() => printForm(detail)}
          onPay={() => onRegisterPayment(detail)}
          onQr={() => openQr(formToQr(detail))}
          onWhatsAppForm={onWhatsAppForm}
          notify={notify}
        />
      )}

      {assignFor && (
        <AssignModal
          api={api} profile={profile}
          form={data.forms.find((f) => f.id === assignFor.id) ?? assignFor}
          onClose={() => setAssignFor(null)}
          notify={notify}
        />
      )}

      {camOpen && editing && (
        <CameraModal
          onClose={() => setCamOpen(false)}
          onCapture={(url) => { setEditing({ ...editing, photo_url: url }); setCamOpen(false); }}
        />
      )}

      {attachCamOpen && editing && (
        <CameraModal
          title="تصوير مستمسك"
          onClose={() => setAttachCamOpen(false)}
          onCapture={(url) => {
            const name = `مستمسك-${new Date().toISOString().slice(0, 16).replace('T', '-')}.jpg`;
            setEditing({ ...editing, attachments: [...attachmentsOf(editing), { name, url, kind: 'image' }] });
            setAttachCamOpen(false);
            notify('تمت إضافة المستمسك المصوّر');
          }}
        />
      )}

      {confirmDelete && (
        <Modal title="تأكيد الحذف" onClose={() => setConfirmDelete(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDelete(null)}>إلغاء</button>
              <button type="button" className="btn btn-danger" onClick={() => {
                api.deleteWithAudit('forms', confirmDelete.id, 'internal_forms', 'form', `${confirmDelete.form_code} — ${confirmDelete.applicant_name}`, profile);
                notify('تم حذف الاستمارة');
                setConfirmDelete(null);
              }}>حذف نهائي</button>
            </>
          )}>
          <p>حذف الاستمارة <strong>{confirmDelete.form_code} — {confirmDelete.applicant_name}</strong> نهائياً؟</p>
        </Modal>
      )}

      {confirmArchive && (
        <Modal title="تأكيد الأرشفة" onClose={() => setConfirmArchive(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmArchive(null)}>إلغاء</button>
              <button type="button" className="btn btn-gold" onClick={() => {
                api.saveForm({ ...confirmArchive, archived_at: nowIso(), updated_at: nowIso() }, profile, false);
                notify('تمت أرشفة الاستمارة');
                setConfirmArchive(null);
              }}>أرشفة الاستمارة</button>
            </>
          )}>
          <p>أرشفة الاستمارة <strong>{confirmArchive.form_code} — {confirmArchive.applicant_name}</strong>؟ ستختفي من القائمة ويمكن استعادتها لاحقاً من فلتر «المؤرشفة».</p>
        </Modal>
      )}
    </div>
  );
}

function FormDetail({ api, profile, form, onClose, onAssign, onPay, onPrint, onQr, onWhatsAppForm, notify }: {
  api: Api; profile: Profile; form: FormRecord;
  onClose: () => void; onAssign: () => void; onPay: () => void; onPrint: () => void; onQr: () => void;
  onWhatsAppForm: (f: FormRecord, text?: string, note?: string) => void;
  notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const creator = form.created_by_name
    || data.profiles.find((pr) => pr.id === form.created_by)?.full_name
    || data.profiles.find((pr) => pr.id === form.created_by)?.email
    || '—';
  const opps = data.opportunities.filter((o) => o.form_id === form.id);
  const remaining = remainingOf(form);
  const fb = formBalance(form, data.payments);
  const jobLabel = (id: string | null) => {
    const j = data.jobs.find((x) => x.id === id);
    return j ? `${j.job_code} — ${j.title} (${j.employer_name})` : id ? 'وظيفة محذوفة' : 'بدون وظيفة';
  };
  return (
    <Drawer title={`${form.form_code} — ${form.applicant_name}`} onClose={onClose}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <Badge tone="blue">{form.package_type}</Badge>
        <Badge tone={formQuotaTone(remaining)}>
          {remaining <= 0 ? `مكتملة ${form.used_opportunities}/${form.allowed_opportunities}` : `المتبقي: ${remaining} من ${form.allowed_opportunities} فرص`}
        </Badge>
        <Badge>{form.status}</Badge>
      </div>
      {form.photo_url && <img className="form-photo" src={form.photo_url} alt="صورة الزبون" />}
      <QuotaBar used={form.used_opportunities} allowed={form.allowed_opportunities} />
      {(() => {
        const stages = [
          { label: 'بيانات أساسية', done: !!form.phone?.trim() && !!form.area?.trim() },
          { label: 'مستمسكات', done: !!form.photo_url || attachmentsOf(form).length > 0 },
          { label: 'مسندة لفرصة', done: opps.length > 0 },
          { label: 'تم التوظيف', done: form.status === 'تم التوظيف' || opps.some((o) => o.status === 'تم التوظيف') },
        ];
        const currentIdx = stages.findIndex((s) => !s.done);
        return (
          <>
            <h4 className="section-title">مسار الاستمارة</h4>
            <div className="form-pipe">
              {stages.map((s, i) => (
                <div key={s.label} className={`pipe-step${s.done ? ' done' : ''}${i === currentIdx ? ' current' : ''}`}>
                  <span className="pipe-dot">{s.done ? <CheckIcon size={13} /> : i + 1}</span>
                  <span className="pipe-lbl">{s.label}</span>
                </div>
              ))}
            </div>
          </>
        );
      })()}
      <dl className="kv" style={{ marginTop: 16 }}>
        <dt>الهاتف</dt><dd className="mono">{form.phone} {form.phone2}</dd>
        <dt>البريد</dt><dd>{form.email || '—'}</dd>
        <dt>العمر / الجنس</dt><dd>{form.age ?? '—'} · {form.gender || '—'}</dd>
        <dt>التحصيل</dt><dd>{form.education || '—'}</dd>
        <dt>السكن</dt><dd>{form.area} — {form.address_text}</dd>
        <dt>الخبرة</dt><dd>{form.experience || '—'}</dd>
        <dt>المهارات</dt><dd>{form.skills || '—'}</dd>
        <dt>المسؤول</dt><dd>{form.assigned_employee_name || '—'}</dd>
        <dt>المنشئ</dt><dd>{creator}</dd>
        <dt>المروج</dt><dd>{form.promoter_name || '—'}{form.promoter_id ? ` (${data.promoters.find((pr) => pr.id === form.promoter_id)?.code ?? ''})` : ''}</dd>
        <dt>أنشئت</dt><dd>{fmtDate(form.created_at)}</dd>
        <dt>ملاحظات</dt><dd>{form.notes || '—'}</dd>
        {fb.price > 0 && (<>
          <dt>سعر الاستمارة</dt><dd>{fmtMoney(fb.price)}</dd>
          <dt>المدفوع</dt><dd><span className="acc-amount-in">{fmtMoney(fb.paid)}</span></dd>
          <dt>المتبقي</dt><dd><strong className={fb.remaining > 0 ? 'acc-amount-out' : 'acc-amount-in'}>{fmtMoney(Math.max(0, fb.remaining))}</strong></dd>
        </>)}
      </dl>

      {attachmentsOf(form).length > 0 && (
        <>
          <h4 className="section-title">مرفقات الزبون ({attachmentsOf(form).length})</h4>
          <div className="attach-list">
            {attachmentsOf(form).map((a, i) => (
              <span key={i} className="attach-chip">
                <a href={a.url} target="_blank" rel="noreferrer">{a.name}</a>
                <span className="sub">{a.kind === 'pdf' ? 'PDF' : 'صورة'}</span>
              </span>
            ))}
          </div>
        </>
      )}

      <h4 className="section-title">واتساب للزبون</h4>
      <div className="wa-templates">
        {waTemplatesForForm(form, (() => { const o = opps.find((x) => x.status === 'مُسندة'); return o ? data.jobs.find((j) => j.id === o.job_id) ?? null : null; })(), formCompleteness(form).missing, fb.remaining).map((t) => (
          <button key={t.label} type="button" className="btn btn-sm btn-wa-outline" onClick={() => onWhatsAppForm(form, t.text, `قالب واتساب للزبون: ${t.label}`)}>{t.label}</button>
        ))}
      </div>

      <h4 className="section-title">الفرص المسندة ({opps.length})</h4>
      {remaining <= 0 && (
        <div className="alert alert-error" role="alert">
          استنفدت هذه الاستمارة رصيد الفرص ({form.used_opportunities}/{form.allowed_opportunities}).
          {profile.role === 'manager'
            ? ' يمكنك التجاوز بسبب إلزامي يُسجَّل بالتدقيق.'
            : ' الإسناد الجديد يتطلب تجاوز المدير بسبب مسجل.'}
        </div>
      )}
      <div className="list-stack">
        {opps.length === 0 && <p className="sub">لا فرص مسندة بعد — هذه الاستمارة لديها {remaining} فرص متبقية.</p>}
        {opps.map((o) => (
          <div key={o.id} className="mini-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong>{jobLabel(o.job_id)}</strong>
              <Badge tone={o.status === 'تم التوظيف' ? 'green' : o.status === 'ملغاة' ? 'red' : 'blue'}>{o.status}</Badge>
            </div>
            <span className="sub">
              {fmtDate(o.created_at)} · بواسطة {o.assigned_by_name || '—'}
              {o.counts_toward_quota ? ' · تُحسب من الرصيد' : ' · لا تُحسب من الرصيد'}
              {o.is_quota_override ? ' · تجاوز مدير' : ''}
            </span>
            {(() => {
              const j = data.jobs.find((x) => x.id === o.job_id);
              if (!j) return null;
              return (
                <div className="opp-detail">
                  <div className="opp-row">
                    <strong>{j.job_code} — {j.title}</strong>
                    <Badge tone={jobStatusTone(j.status)}>{j.status}</Badge>
                  </div>
                  <div className="sub">{j.category || '—'} · {j.salary_text || 'بدون راتب محدد'} · {j.working_hours || '—'} · {j.gender_required || 'لا فرق'} · الشواغر: {j.vacancies ?? 1}</div>
                  <div className="opp-row" style={{ marginTop: 4 }}>
                    <span>صاحب العمل: <strong>{j.employer_name || '—'}</strong>{j.employer_phone && <> · <span className="mono">{j.employer_phone}</span></>}</span>
                  </div>
                  <div className="sub">
                    {[j.area, j.address_text].filter(Boolean).join(' — ') || 'بدون عنوان'}
                    {hasLocation(j) && <> · <a href={mapsUrl(j)} target="_blank" rel="noreferrer">الموقع على الخريطة</a></>}
                  </div>
                </div>
              );
            })()}
            {o.override_reason && <p>سبب التجاوز: {o.override_reason}</p>}
            {o.notes && <p>{o.notes}</p>}
            <div style={{ marginTop: 8, maxWidth: 260 }}>
              <Field label="موعد المتابعة التالية">
                <input
                  type="date"
                  value={o.next_follow_up_at ? o.next_follow_up_at.slice(0, 10) : ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    api.updateOpportunity({ ...o, next_follow_up_at: v ? new Date(v).toISOString() : null, updated_at: nowIso() }, profile);
                    notify(v ? 'تم حفظ موعد المتابعة' : 'تم مسح موعد المتابعة');
                  }}
                />
              </Field>
            </div>
            <div style={{ marginTop: 8, maxWidth: 260 }}>
              <Field label="تحديث حالة الفرصة">
                <select
                  value={o.status}
                  onChange={(e) => {
                    api.updateOpportunity({ ...o, status: e.target.value as OpportunityStatus, updated_at: nowIso() }, profile);
                    notify('تم تحديث حالة الفرصة');
                  }}
                >
                  <option>مُسندة</option><option>مرفوضة من المرشح</option><option>مرفوضة من صاحب العمل</option><option>تم التوظيف</option><option>ملغاة</option>
                </select>
              </Field>
            </div>
          </div>
        ))}
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={onAssign} disabled={remaining <= 0 && profile.role !== 'manager'}>
          + إسناد فرصة جديدة
        </button>
        {fb.price > 0 && <button type="button" className="btn btn-gold" onClick={onPay}>تسجيل دفعة</button>}
        <button type="button" className="btn btn-whatsapp" onClick={() => onWhatsAppForm(form)}><PhoneIcon size={15} /> واتساب</button>
        <button type="button" className="btn" onClick={onQr}>QR</button>
        <button type="button" className="btn" onClick={onPrint}>طباعة الاستمارة</button>
        <button type="button" className="btn" onClick={onClose}>إغلاق</button>
      </div>
    </Drawer>
  );
}

function AssignModal({ api, profile, form, onClose, notify }: {
  api: Api; profile: Profile; form: FormRecord;
  onClose: () => void; notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const remaining = remainingOf(form);
  const blocked = remaining <= 0;
  const [jobId, setJobId] = useState('');
  const [notes, setNotes] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobId) { notify('اختر وظيفة أولاً', false); return; }
    if (blocked && !isManager) { notify('لا توجد فرص متبقية — ممنوع الإسناد', false); return; }
    if (blocked && override && !reason.trim()) { notify('سبب التجاوز مطلوب', false); return; }
    if (blocked && !override) { notify('الرصيد مستنفد — فعّل تجاوز المدير بسبب', false); return; }
    const job = data.jobs.find((j) => j.id === jobId);
    api.addOpportunity({
      id: uid(), form_id: form.id, job_id: jobId, employer_id: job?.employer_id ?? null,
      assigned_by: profile.id.startsWith('demo-') ? null : profile.id,
      assigned_by_name: profile.full_name || profile.email,
      status: 'مُسندة', counts_toward_quota: true,
      is_quota_override: blocked && override,
      override_reason: blocked && override ? reason.trim() : '',
      notes: notes.trim(), next_follow_up_at: followUp ? new Date(followUp).toISOString() : null,
      created_at: nowIso(), updated_at: nowIso(),
    }, profile);
    notify(blocked && override ? 'تم الإسناد (تجاوز مدير مسجل)' : 'تم إسناد الفرصة');
    onClose();
  };

  return (
    <Modal title={`إسناد فرصة — ${form.form_code} (${form.applicant_name})`} onClose={onClose}
      footer={(
        <>
          <button className="btn btn-outline" type="button" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="assign-form" disabled={blocked && !isManager}>
            {blocked ? 'إسناد بتجاوز المدير' : 'إسناد الفرصة واستهلاك الرصيد'}
          </button>
        </>
      )}>
      <form id="assign-form" onSubmit={submit}>
        <p>
          الرصيد: <Badge tone={formQuotaTone(remaining)}>
            {remaining <= 0 ? `مكتملة ${form.used_opportunities}/${form.allowed_opportunities}` : `المتبقي: ${remaining} من ${form.allowed_opportunities} فرص`}
          </Badge>
        </p>
        {blocked && (
          <div className="alert alert-error" role="alert">
            الرصيد مستنفد — الإسناد العادي ممنوع.
            {isManager ? ' يمكنك التجاوز بسبب إلزامي يُسجَّل بالتدقيق.' : ' التجاوز للمدير فقط وبسبب إلزامي.'}
          </div>
        )}
        <div className="form-grid">
          <div className="full">
            <Field label="الوظيفة المرشحة *">
              <select value={jobId} onChange={(e) => setJobId(e.target.value)} required>
                <option value="">— اختر وظيفة —</option>
                {data.jobs.map((j) => (
                  <option key={j.id} value={j.id}>{j.job_code} — {j.title} · {j.employer_name} · {j.status}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="full">
            <Field label="موعد المتابعة التالية (اختياري)">
              <input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
            </Field>
          </div>
          <div className="full">
            <Field label="ملاحظات الإسناد">
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="موعد المقابلة، تعليمات للمرشح..." />
            </Field>
          </div>
          {blocked && isManager && (
            <>
              <div className="full">
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700 }}>
                  <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} style={{ width: 'auto' }} />
                  تجاوز رصيد الفرص (مدير) — سيُسجل في التدقيق
                </label>
              </div>
              {override && (
                <div className="full">
                  <Field label="سبب التجاوز * (إلزامي)">
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} required={override} placeholder="مثال: صاحب العمل طلب مرشحاً احتياطياً بشكل عاجل..." />
                  </Field>
                </div>
              )}
            </>
          )}
        </div>

      </form>
    </Modal>
  );
}
