import { useMemo, useState } from 'react';
import type { Employer, Profile } from '../lib/types';
import { callsThisMonthFor, copyText, downloadCsv, fmtDate, hasLocation, includesQ, mapsUrl, nowIso, uid } from '../lib/utils';
import { Badge, CallMonthBadge, EmptyState, Field, FilterBar, Modal, jobStatusTone } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';
import { PencilIcon, PhoneIcon } from './icons';

type Api = ReturnType<typeof useInternalData>;

const blank = (): Employer => ({
  id: uid(), name: '', company_name: '', phone: '', phone2: '', email: '', area: '', address_text: '',
  location_url: '', latitude: null, longitude: null, notes: '', last_contacted_at: null,
  calls_this_month: 0, calls_month_key: '', created_at: nowIso(), updated_at: nowIso(),
});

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

export function EmployersView({ api, profile, openCall, onWhatsAppCall, onRegisterPayment, onAddCharge, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  onWhatsAppCall: (t: CallTarget, text?: string, note?: string) => void;
  onRegisterPayment: (e: Employer) => void;
  onAddCharge: (e: Employer) => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [q, setQ] = useState('');
  const [callFilter, setCallFilter] = useState<'all' | 'zero' | 'called'>('all');
  const [area, setArea] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const advancedActive = (callFilter !== 'all' ? 1 : 0) + (area ? 1 : 0);
  const [editing, setEditing] = useState<Employer | null>(null);
  const [detail, setDetail] = useState<Employer | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Employer | null>(null);

  const areas = useMemo(() => [...new Set(data.employers.map((e) => e.area).filter(Boolean))], [data.employers]);

  const rows = useMemo(() => data.employers.filter((e) => {
    if (q && !(includesQ(e.name, q) || includesQ(e.phone, q) || includesQ(e.company_name, q) || includesQ(e.address_text, q))) return false;
    if (area && e.area !== area) return false;
    const c = callsThisMonthFor(data.callLogs, 'employer_id', e.id);
    if (callFilter === 'zero' && c !== 0) return false;
    if (callFilter === 'called' && c === 0) return false;
    return true;
  }), [data.employers, data.callLogs, q, area, callFilter]);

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

      {rows.length === 0 ? (
        <EmptyState title="لا أصحاب عمل مطابقين" sub="غيّر الفلاتر أو أضف صاحب عمل جديد." action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing(blank())}>+ صاحب عمل جديد</button>
        } />
      ) : (
        <div className="hcard-list">
          {rows.map((e) => {
            const c = callsThisMonthFor(data.callLogs, 'employer_id', e.id);
            const jobsCount = data.jobs.filter((j) => j.employer_id === e.id).length;
            const availCount = data.jobs.filter((j) => j.employer_id === e.id && j.status === 'متاحة').length;
            return (
              <article key={e.id} className={`hcard${c === 0 ? ' hcard-danger' : ''}`}>
                <div className="hcard-main">
                  <span className="avatar-init avatar-init-lg" aria-hidden>{(e.name || '؟').trim().charAt(0)}</span>
                  <div className="hcard-info">
                    <strong>{e.name}</strong>
                    {e.company_name && <span className="sub">{e.company_name}</span>}
                    <span className="code-pill mono" dir="ltr">{e.phone}</span>
                    {e.phone2 && <span className="sub mono" dir="ltr">{e.phone2}</span>}
                  </div>
                </div>
                <div className="hcard-meta">
                  <div className="hm"><span className="hm-l">المنطقة / العنوان</span><span>{e.area || '—'}<span className="sub">{e.address_text}</span></span></div>
                  <div className="hm"><span className="hm-l">وظائفه</span><strong>{jobsCount}</strong>{availCount > 0 && <span className="sub">متاحة: {availCount}</span>}</div>
                  <div className="hm"><span className="hm-l">لديه لوكيشن</span>{hasLocation(e) ? <Badge tone="green">نعم</Badge> : <Badge tone="red">لا</Badge>}</div>
                  <div className="hm"><span className="hm-l">آخر اتصال</span><span>{fmtDate(e.last_contacted_at)}</span></div>
                  <div className="hm"><span className="hm-l">مكالمات هذا الشهر</span><CallMonthBadge count={c} /></div>
                </div>
                <div className="hcard-actions">
                  <div className="hcard-actions-row">
                    <button type="button" className="btn btn-whatsapp btn-sm grow" onClick={() => onWhatsAppCall({ employerId: e.id, employer: e })}><PhoneIcon size={13} /> واتساب</button>
                    <button type="button" className="btn btn-sm" onClick={() => setDetail(e)}>عرض</button>
                  </div>
                  <div className="hcard-actions-row">
                    <button type="button" className="btn btn-lapis btn-sm" onClick={() => setEditing(e)}><PencilIcon size={13} /> تعديل</button>
                    {hasLocation(e) && (
                      <a className="btn btn-sm" href={mapsUrl(e)} target="_blank" rel="noreferrer">الخريطة</a>
                    )}
                    <button type="button" className="btn btn-sm" onClick={async () => {
                      const ok = await copyText(`${e.name}\nالهاتف: ${e.phone}\nالعنوان: ${e.address_text}\nاللوكيشن: ${mapsUrl(e)}`);
                      notify(ok ? 'تم النسخ' : 'تعذّر النسخ', ok);
                    }}>نسخ</button>
                    {isManager && (
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(e)}>حذف</button>
                    )}
                  </div>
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
            <span className="avatar-init avatar-init-lg" aria-hidden>{(detail.name || '؟').trim().charAt(0)}</span>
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
              <div key={j.id} className="mini-card row-between">
                <div>
                  <span className="mono">{j.job_code}</span> — <strong>{j.title}</strong>
                  <span className="sub">{j.salary_text || 'بدون راتب'} · {j.working_hours || '—'}</span>
                </div>
                <Badge tone={jobStatusTone(j.status)}>{j.status}</Badge>
              </div>
            ))}
          </div>

          <h4 className="section-title">سجل مكالماته</h4>
          <div className="list-stack">
            {data.callLogs.filter((c) => c.employer_id === detail.id).length === 0 && <p className="sub">لا مكالمات مسجلة.</p>}
            {data.callLogs.filter((c) => c.employer_id === detail.id).map((c) => (
              <div key={c.id} className="mini-card">
                <strong>{c.outcome}</strong> <span className="sub">{fmtDate(c.contacted_at)} · {c.caller_name}</span>
                {c.notes && <p>{c.notes}</p>}
              </div>
            ))}
          </div>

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
        </Modal>
      )}
    </div>
  );
}
