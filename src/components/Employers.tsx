import { useEffect, useMemo, useState } from 'react';
import type { Employer, Job, Profile } from '../lib/types';
import { callsThisMonthFor, copyText, dayKeyOf, downloadCsv, fmtDate, fmtMoney, hasLocation, includesQ, mapsUrl, nowIso, relAge, uid } from '../lib/utils';
import { Badge, CallMonthBadge, EmptyState, Field, FilterBar, Modal, jobStatusTone } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';
import { AlertIcon, BriefcaseIcon, ClockIcon, MapPinIcon, PencilIcon, PhoneIcon } from './icons';
import { employerTotals } from './Accounts';

type Api = ReturnType<typeof useInternalData>;

const blank = (): Employer => ({
  id: uid(), name: '', company_name: '', phone: '', phone2: '', email: '', area: '', address_text: '',
  location_url: '', latitude: null, longitude: null, notes: '', last_contacted_at: null,
  calls_this_month: 0, calls_month_key: '', created_at: nowIso(), updated_at: nowIso(),
});

const AVATAR_CLASSES = ['av-gold', 'av-navy', 'av-blue', 'av-green', 'av-violet'];
const avatarClsOf = (name: string): string => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_CLASSES[h % AVATAR_CLASSES.length];
};

function empMapUrl(e: Employer): string {
  if (e.latitude != null && e.longitude != null) {
    return `https://www.google.com/maps?q=${e.latitude},${e.longitude}&z=15&output=embed`;
  }
  const q = [e.area, e.address_text].filter(Boolean).join(' ');
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed` : '';
}

function waTemplatesForEmployer(e: Employer) {
  return [
    { label: 'دعوة مقابلة', text: `السلام عليكم ${e.name}، معك فريق مكسب للتوظيف. بخصوص الوظائف الشاغرة لديكم: ندعوكم لحضور مقابلة مع المرشحين. يرجى تأكيد الموعد المناسب لكم.` },
    { label: 'طلب مستمسكات', text: `السلام عليكم ${e.name}، يرجى إرسال المستمسكات المطلوبة لاستكمال إجراءات التوظيف للمرشحين.` },
    { label: 'تأكيد استلام', text: `السلام عليكم ${e.name}، تم استلام طلبكم والاحتفاظ ببياناتكم، وسنتواصل معكم فور توفر مرشحين مناسبين لوظائفكم.` },
  ];
}

export function EmployersView({ api, profile, openCall, onWhatsAppCall, onRegisterPayment, onAddCharge, onOpenAccounts, onOpenJob, onAddJobFor, onOpenStatement, focusEmployerId, onFocusConsumed, createNonce, onCreateConsumed, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  onWhatsAppCall: (t: CallTarget, text?: string, note?: string) => void;
  onRegisterPayment: (e: Employer) => void;
  onAddCharge: (e: Employer) => void;
  onOpenAccounts: () => void;
  onOpenJob: (j: Job) => void;
  onAddJobFor: (e: Employer) => void;
  onOpenStatement: (e: Employer) => void;
  focusEmployerId: string | null;
  onFocusConsumed: () => void;
  createNonce: number;
  onCreateConsumed: () => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [q, setQ] = useState('');
  const [callFilter, setCallFilter] = useState<'all' | 'zero' | 'called'>('all');
  const [quick, setQuick] = useState<'all' | 'nocall' | 'avail' | 'debt' | 'noloc'>('all');
  const [sortBy, setSortBy] = useState<'new' | 'name' | 'contact' | 'jobs'>('new');
  const [area, setArea] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const advancedActive = (callFilter !== 'all' ? 1 : 0) + (area ? 1 : 0) + (quick !== 'all' ? 1 : 0);
  const [editing, setEditing] = useState<Employer | null>(null);
  const [detail, setDetail] = useState<Employer | null>(null);

  // Deep-link from logs: open a specific employer's details.
  useEffect(() => {
    if (!focusEmployerId) return;
    const e = data.employers.find((x) => x.id === focusEmployerId);
    if (e) setDetail(e);
    onFocusConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEmployerId]);

  // Quick-add deep link: open a blank employer form.
  useEffect(() => {
    if (!createNonce) return;
    setEditing(blank());
    onCreateConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createNonce]);
  const [confirmDelete, setConfirmDelete] = useState<Employer | null>(null);

  const areas = useMemo(() => [...new Set(data.employers.map((e) => e.area).filter(Boolean))], [data.employers]);

  const jobsCountByEmployer = useMemo(() => {
    const m = new Map<string, number>();
    data.jobs.forEach((j) => { if (j.employer_id) m.set(j.employer_id, (m.get(j.employer_id) ?? 0) + 1); });
    return m;
  }, [data.jobs]);

  const rows = useMemo(() => data.employers.filter((e) => {
    if (q && !(includesQ(e.name, q) || includesQ(e.phone, q) || includesQ(e.phone2, q) || includesQ(e.company_name, q) || includesQ(e.address_text, q) || includesQ(e.area, q))) return false;
    if (area && e.area !== area) return false;
    const c = callsThisMonthFor(data.callLogs, 'employer_id', e.id);
    if (callFilter === 'zero' && c !== 0) return false;
    if (callFilter === 'called' && c === 0) return false;
    if (quick === 'nocall' && c !== 0) return false;
    if (quick === 'avail' && !data.jobs.some((j) => j.employer_id === e.id && j.status === 'متاحة')) return false;
    if (quick === 'debt' && employerTotals(e.id, data.charges, data.payments).remaining <= 0) return false;
    if (quick === 'noloc' && hasLocation(e)) return false;
    return true;
  }).sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name, 'ar');
    if (sortBy === 'contact') return (b.last_contacted_at ?? '').localeCompare(a.last_contacted_at ?? '');
    if (sortBy === 'jobs') {
      const diff = (jobsCountByEmployer.get(b.id) ?? 0) - (jobsCountByEmployer.get(a.id) ?? 0);
      if (diff !== 0) return diff;
    }
    return b.created_at.localeCompare(a.created_at);
  }), [data.employers, data.jobs, data.callLogs, data.charges, data.payments, jobsCountByEmployer, q, area, callFilter, quick, sortBy]);

  const save = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editing) return;
    const isNew = !data.employers.some((e) => e.id === editing.id);
    api.saveEmployer({ ...editing, updated_at: nowIso() }, profile, isNew);
    notify(isNew ? 'تمت إضافة صاحب العمل' : 'تم حفظ التعديلات');
    setEditing(null);
  };

  const exportCsv = () => {
    downloadCsv(`employers-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((e) => ({
      'الاسم': e.name, 'الشركة': e.company_name, 'الهاتف': e.phone, 'هاتف2': e.phone2,
      'المنطقة': e.area, 'العنوان': e.address_text, 'آخر اتصال': e.last_contacted_at ?? '',
      'اتصالات هذا الشهر': callsThisMonthFor(data.callLogs, 'employer_id', e.id),
    })));
  };

  return (
    <div>
      <div className="toolbar">
        <h2>أصحاب العمل ({rows.length})</h2>
        <div className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}>تصدير CSV</button>
        <button type="button" className="btn btn-primary" onClick={() => setEditing(blank())}>+ صاحب عمل جديد</button>
      </div>

      <FilterBar
        open={showFilters}
        onToggle={() => setShowFilters((v) => !v)}
        activeCount={advancedActive}
        search={(
          <Field label="بحث (اسم / هاتف / شركة / عنوان)">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اكتب للبحث..." />
          </Field>
        )}
      >
        <Field label="مكالمات هذا الشهر">
          <select value={callFilter} onChange={(e) => setCallFilter(e.target.value as typeof callFilter)}>
            <option value="all">الكل</option>
            <option value="zero">لم يُتصل به هذا الشهر (أولوية)</option>
            <option value="called">تم الاتصال هذا الشهر</option>
          </select>
        </Field>
        <Field label="المنطقة">
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">كل المناطق</option>
            {areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
      </FilterBar>

      <div className="job-quick-row">
        <div className="job-chips" role="group" aria-label="فلاتر سريعة">
          {([['all', 'الكل'], ['nocall', 'لم يُتصل به هذا الشهر'], ['avail', 'عنده وظائف متاحة'], ['debt', 'عليه مستحقات'], ['noloc', 'بدون لوكيشن']] as const).map(([k, lbl]) => (
            <button key={k} type="button" className={`job-chip${quick === k ? ' active' : ''}`} onClick={() => setQuick(k)} aria-pressed={quick === k}>{lbl}</button>
          ))}
        </div>
        <span className="spacer" />
        <select className="job-sort-sel" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="الترتيب">
          <option value="new">الأحدث أولاً</option>
          <option value="name">الاسم (أ - ي)</option>
          <option value="contact">آخر اتصال</option>
          <option value="jobs">الأكثر وظائف</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا أصحاب عمل مطابقين" sub="غيّر الفلاتر أو أضف صاحب عمل جديد." action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing(blank())}>+ صاحب عمل جديد</button>
        } />
      ) : (
        <div className="emp-list">
          {rows.map((e) => {
            const c = callsThisMonthFor(data.callLogs, 'employer_id', e.id);
            const jobsCount = data.jobs.filter((j) => j.employer_id === e.id).length;
            const availCount = data.jobs.filter((j) => j.employer_id === e.id && j.status === 'متاحة').length;
            const tot = employerTotals(e.id, data.charges, data.payments);
            return (
              <article key={e.id} className={`emp-card${c === 0 ? ' emp-card-warn' : ''}`}>
                <div className="emp-card-top">
                  <span className={`avatar-init avatar-init-lg ${avatarClsOf(e.name)}`} aria-hidden>{(e.name || '؟').trim().charAt(0)}</span>
                  <div className="emp-card-headinfo">
                    <strong>{e.name}</strong>
                    {e.company_name && <span className="sub">{e.company_name}</span>}
                  </div>
                  <span className={`loc-ico${hasLocation(e) ? ' has' : ''}`} title={hasLocation(e) ? 'لديه لوكيشن' : 'بدون لوكيشن'} aria-label={hasLocation(e) ? 'لديه لوكيشن' : 'بدون لوكيشن'}>
                    <MapPinIcon size={18} />
                  </span>
                </div>
                <div className="emp-phones">
                  <button type="button" className="code-pill mono emp-phone-btn" dir="ltr" title="اضغط لنسخ الرقم" onClick={async () => { const ok = await copyText(e.phone); notify(ok ? 'تم نسخ الرقم' : 'تعذّر النسخ', ok); }}>{e.phone}</button>
                  {e.phone2
                    ? <button type="button" className="code-pill mono code-pill-soft emp-phone-btn" dir="ltr" title="اضغط لنسخ الرقم" onClick={async () => { const ok = await copyText(e.phone2); notify(ok ? 'تم نسخ الرقم' : 'تعذّر النسخ', ok); }}>{e.phone2}</button>
                    : <span className="emp-no-phone2" title="الهاتف الثاني غير مسجل"><AlertIcon size={14} /><span>بدون هاتف ثانٍ</span></span>}
                  {tot.remaining > 0 && (
                    <button type="button" className="badge badge-red emp-debt-btn" title="فتح قسم الحسابات" onClick={onOpenAccounts}>عليه {fmtMoney(tot.remaining)}</button>
                  )}
                </div>
                <div className="emp-lines">
                  <div className="emp-line"><MapPinIcon size={15} /><span>{[e.area, e.address_text].filter(Boolean).join(' — ') || 'بدون عنوان'}</span></div>
                  <div className="emp-line"><BriefcaseIcon size={15} /><span>{jobsCount} وظيفة{availCount > 0 && <> · <strong>{availCount} متاحة</strong></>}</span></div>
                  <div className="emp-line"><ClockIcon size={15} /><span>آخر اتصال: {e.last_contacted_at ? (dayKeyOf(e.last_contacted_at) === dayKeyOf(nowIso()) ? 'اليوم' : relAge(e.last_contacted_at)) : 'لا يوجد اتصال'}</span></div>
                  <div className="emp-line"><PhoneIcon size={15} /><span><CallMonthBadge count={c} /></span></div>
                </div>
                <button type="button" className="btn btn-whatsapp emp-cta" onClick={() => onWhatsAppCall({ employerId: e.id, employer: e })}><PhoneIcon size={16} /> تواصل واتساب</button>
                <div className="emp-actions">
                  <button type="button" className="btn btn-sm grow" onClick={() => setDetail(e)}>عرض</button>
                  <button type="button" className="btn btn-lapis btn-sm" onClick={() => setEditing(e)}><PencilIcon size={13} /> تعديل</button>
                  {hasLocation(e) && (
                    <a className="btn btn-sm" href={mapsUrl(e)} target="_blank" rel="noreferrer">الموقع</a>
                  )}
                  <button type="button" className="btn btn-sm" onClick={async () => {
                    const ok = await copyText(`${e.name}\nالهاتف: ${e.phone}\nالعنوان: ${e.address_text}\nاللوكيشن: ${mapsUrl(e)}`);
                    notify(ok ? 'تم النسخ' : 'تعذّر النسخ', ok);
                  }}>نسخ</button>
                  {isManager && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(e)}>حذف</button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <Modal title={data.employers.some((e) => e.id === editing.id) ? 'تعديل صاحب عمل' : 'صاحب عمل جديد'} onClose={() => setEditing(null)} wide
          footer={(
            <>
              <button className="btn btn-outline" type="button" onClick={() => setEditing(null)}>إلغاء</button>
              <button className="btn btn-gold" type="submit" form="emp-form">حفظ</button>
            </>
          )}>
          <form id="emp-form" onSubmit={save}>
            <div className="form-grid">
              <Field label="اسم صاحب العمل *"><input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
              <Field label="اسم المحل / الشركة"><input value={editing.company_name} onChange={(e) => setEditing({ ...editing, company_name: e.target.value })} /></Field>
              <Field label="رقم الهاتف *"><input required value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="هاتف ثانوي"><input value={editing.phone2} onChange={(e) => setEditing({ ...editing, phone2: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="البريد الإلكتروني"><input type="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="المنطقة"><input value={editing.area} onChange={(e) => setEditing({ ...editing, area: e.target.value })} placeholder="مثال: بغداد - المنصور" /></Field>
              <div className="full"><Field label="العنوان الكامل"><input value={editing.address_text} onChange={(e) => setEditing({ ...editing, address_text: e.target.value })} /></Field></div>
              <div className="full"><Field label="رابط لوكيشن جوجل ماب" hint="أو أدخل الإحداثيات بالأسفل">
                <input value={editing.location_url} onChange={(e) => setEditing({ ...editing, location_url: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} placeholder="https://maps.google.com/..." />
              </Field></div>
              <Field label="Latitude"><input type="number" step="any" value={editing.latitude ?? ''} onChange={(e) => setEditing({ ...editing, latitude: e.target.value === '' ? null : Number(e.target.value) })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="Longitude"><input type="number" step="any" value={editing.longitude ?? ''} onChange={(e) => setEditing({ ...editing, longitude: e.target.value === '' ? null : Number(e.target.value) })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              {(editing.latitude != null || editing.longitude != null || editing.address_text) && empMapUrl(editing) && (
                <div className="full">
                  <div className="map-preview">
                    <iframe title="معاينة موقع صاحب العمل" src={empMapUrl(editing)} loading="lazy" style={{ height: 180 }} />
                  </div>
                </div>
              )}
              <div className="full"><Field label="ملاحظات"><textarea value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></Field></div>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={detail.name} subtitle={detail.company_name || 'صاحب عمل'} onClose={() => setDetail(null)} wide>
          <div className="detail-head">
            <span className={`avatar-init avatar-init-lg ${avatarClsOf(detail.name)}`} aria-hidden>{(detail.name || '؟').trim().charAt(0)}</span>
            <div>
              <strong style={{ fontSize: 17 }}>{detail.name}</strong>
              <span className="sub">{detail.company_name || 'بدون اسم شركة'}</span>
            </div>
            <span style={{ flex: 1 }} />
            <Badge tone={hasLocation(detail) ? 'green' : 'red'}>{hasLocation(detail) ? 'لديه لوكيشن' : 'بدون لوكيشن'}</Badge>
          </div>

          <div className="detail-grid">
            <div className="detail-cell"><span className="dc-lbl">الهاتف</span><span className="dc-val mono">{detail.phone || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">هاتف ثانوي</span><span className="dc-val mono">{detail.phone2 || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">البريد الإلكتروني</span><span className="dc-val">{detail.email || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">المنطقة</span><span className="dc-val">{detail.area || '—'}</span></div>
            <div className="detail-cell"><span className="dc-lbl">آخر اتصال</span><span className="dc-val">{fmtDate(detail.last_contacted_at)}</span></div>
            <div className="detail-cell"><span className="dc-lbl">اتصالات هذا الشهر</span><span className="dc-val"><CallMonthBadge count={callsThisMonthFor(data.callLogs, 'employer_id', detail.id)} /></span></div>
          </div>

          <h4 className="section-title">الوضع المالي</h4>
          {(() => { const t = employerTotals(detail.id, data.charges, data.payments); return (
            <div className="emp-fin-summary">
              <div className="emp-fin-cell"><span className="dc-lbl">إجمالي الرسوم</span><strong>{fmtMoney(t.charged)}</strong></div>
              <div className="emp-fin-cell"><span className="dc-lbl">المدفوع</span><strong className="acc-amount-in">{fmtMoney(t.paid)}</strong></div>
              <div className="emp-fin-cell"><span className="dc-lbl">المتبقي عليه</span><strong className={t.remaining > 0 ? 'acc-amount-out' : 'acc-amount-in'}>{fmtMoney(Math.max(0, t.remaining))}</strong></div>
              <button type="button" className="btn btn-sm" onClick={() => onOpenStatement(detail)}>كشف حساب</button>
            </div>
          ); })()}

          {detail.notes && (
            <>
              <h4 className="section-title">ملاحظات</h4>
              <p style={{ margin: 0 }}>{detail.notes}</p>
            </>
          )}

          <h4 className="section-title">لوكيشن الشركة</h4>
          <p className="sub" style={{ fontSize: 13.5, display: 'block' }}>
            {[detail.area, detail.address_text].filter(Boolean).join(' — ') || 'لا يوجد عنوان مسجل بعد.'}
          </p>
          {empMapUrl(detail) ? (
            <div className="map-preview">
              <iframe title="لوكيشن صاحب العمل" src={empMapUrl(detail)} loading="lazy" />
            </div>
          ) : (
            <div className="map-preview map-empty">لا يوجد موقع محدد بعد — أضف رابط اللوكيشن أو الإحداثيات من زر «تعديل».</div>
          )}
          <div className="form-actions" style={{ marginTop: 10 }}>
            <a className="btn btn-gold btn-sm" href={mapsUrl(detail)} target="_blank" rel="noreferrer">فتح في خرائط جوجل</a>
            <button type="button" className="btn btn-sm" onClick={async () => {
              const ok = await copyText(`${detail.name}\nالهاتف: ${detail.phone}\nالعنوان: ${detail.address_text}\nاللوكيشن: ${mapsUrl(detail)}`);
              notify(ok ? 'تم النسخ' : 'تعذّر النسخ', ok);
            }}>نسخ البيانات واللوكيشن</button>
          </div>

          <h4 className="section-title">وظائفه ({data.jobs.filter((j) => j.employer_id === detail.id).length})</h4>
          <div className="list-stack">
            {data.jobs.filter((j) => j.employer_id === detail.id).length === 0 && <p className="sub">لا وظائف مرتبطة بعد — أضف وظيفة واختر هذا صاحب العمل من نموذج الوظيفة.</p>}
            {data.jobs.filter((j) => j.employer_id === detail.id).map((j) => (
              <button key={j.id} type="button" className="mini-card row-between emp-job-row" title="فتح تفاصيل الوظيفة" onClick={() => { setDetail(null); onOpenJob(j); }}>
                <span className="emp-job-meta">
                  <span><span className="mono">{j.job_code}</span> — <strong>{j.title}</strong></span>
                  <span className="sub">{j.salary_text || 'بدون راتب'} · {j.working_hours || '—'}</span>
                </span>
                <Badge tone={jobStatusTone(j.status)}>{j.status}</Badge>
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-lapis btn-sm" style={{ marginTop: 10 }} onClick={() => { setDetail(null); onAddJobFor(detail); }}>+ وظيفة جديدة لهذا صاحب العمل</button>

          <h4 className="section-title">سجل مكالماته</h4>
          <div className="list-stack">
            {data.callLogs.filter((c) => c.employer_id === detail.id).length === 0 && <p className="sub">لا مكالمات مسجلة.</p>}
            {[...data.callLogs.filter((c) => c.employer_id === detail.id)].sort((a, b) => b.contacted_at.localeCompare(a.contacted_at)).slice(0, 10).map((c) => (
              <div key={c.id} className="mini-card">
                <strong>{c.outcome}</strong> <span className="sub">{fmtDate(c.contacted_at)} · {c.caller_name}</span>
                {c.notes && <p>{c.notes}</p>}
              </div>
            ))}
          </div>

          {data.callLogs.filter((c) => c.employer_id === detail.id).length > 10 && (
            <p className="sub">يوجد {data.callLogs.filter((c) => c.employer_id === detail.id).length - 10} مكالمة أقدم — راجعها من قسم السجلات.</p>
          )}

          <h4 className="section-title">رسائل واتساب جاهزة</h4>
          <div className="wa-templates">
            {waTemplatesForEmployer(detail).map((t) => (
              <button key={t.label} type="button" className="btn btn-sm btn-wa-outline" onClick={() => onWhatsAppCall({ employerId: detail.id, employer: detail }, t.text, `قالب واتساب: ${t.label}`)}>{t.label}</button>
            ))}
          </div>

          <div className="form-actions">
            <button type="button" className="btn btn-lapis" onClick={() => { setDetail(null); setEditing(detail); }}><PencilIcon size={15} /> تعديل</button>
            <button type="button" className="btn btn-whatsapp" onClick={() => onWhatsAppCall({ employerId: detail.id, employer: detail })}><PhoneIcon size={15} /> اتصال واتساب</button>
            <button type="button" className="btn" onClick={() => { openCall({ employerId: detail.id, employer: detail }); setDetail(null); }}>تسجيل نتيجة مكالمة</button>
            <button type="button" className="btn btn-gold" onClick={() => onRegisterPayment(detail)}>تسجيل دفعة</button>
            <button type="button" className="btn" onClick={() => onAddCharge(detail)}>+ إضافة رسم</button>
            <button type="button" className="btn" onClick={() => setDetail(null)}>إغلاق</button>
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="تأكيد الحذف" onClose={() => setConfirmDelete(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDelete(null)}>إلغاء</button>
              <button type="button" className="btn btn-danger" onClick={() => {
                api.deleteWithAudit('employers', confirmDelete.id, 'internal_employers', 'employer', confirmDelete.name, profile);
                notify('تم حذف صاحب العمل');
                setConfirmDelete(null);
              }}>حذف نهائي</button>
            </>
          )}>
          <p>حذف صاحب العمل <strong>{confirmDelete.name}</strong> نهائياً؟</p>
          <p className="sub">
            مرتبط به حالياً: {data.jobs.filter((j) => j.employer_id === confirmDelete.id).length} وظيفة ·{' '}
            {data.callLogs.filter((c) => c.employer_id === confirmDelete.id).length} مكالمة ·{' '}
            {data.charges.filter((c) => c.employer_id === confirmDelete.id).length} رسم ·{' '}
            {data.payments.filter((p) => p.employer_id === confirmDelete.id).length} دفعة
          </p>
          <p className="sub">لا يمكن التراجع عن هذا الإجراء. الوظائف والقيود المرتبطة قد تبقى ببياناتها النصية أو تُحذف حسب قيود قاعدة البيانات — تأكد قبل التأكيد.</p>
        </Modal>
      )}
    </div>
  );
}
