import { useMemo, useState } from 'react';
import type { Employer, Profile } from '../lib/types';
import { callsThisMonthFor, copyText, downloadCsv, fmtDate, hasLocation, includesQ, mapsUrl, nowIso, uid } from '../lib/utils';
import { Badge, CallMonthBadge, EmptyState, Field, Modal } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';
import { PencilIcon, PhoneIcon } from './icons';

type Api = ReturnType<typeof useInternalData>;

const blank = (): Employer => ({
  id: uid(), name: '', company_name: '', phone: '', phone2: '', email: '', area: '', address_text: '',
  location_url: '', latitude: null, longitude: null, notes: '', last_contacted_at: null,
  calls_this_month: 0, calls_month_key: '', created_at: nowIso(), updated_at: nowIso(),
});

export function EmployersView({ api, profile, openCall, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [q, setQ] = useState('');
  const [callFilter, setCallFilter] = useState<'all' | 'zero' | 'called'>('all');
  const [area, setArea] = useState('');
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

      <div className="filters">
        <Field label="بحث (اسم / هاتف / شركة / عنوان)">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اكتب للبحث..." />
        </Field>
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
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا أصحاب عمل مطابقين" sub="غيّر الفلاتر أو أضف صاحب عمل جديد." action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing(blank())}>+ صاحب عمل جديد</button>
        } />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>صاحب العمل</th><th>الهاتف</th><th>المنطقة / العنوان</th><th>لوكيشن</th><th>آخر اتصال</th><th>مكالمات الشهر</th><th>إجراءات</th></tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const c = callsThisMonthFor(data.callLogs, 'employer_id', e.id);
                return (
                  <tr key={e.id} className={c === 0 ? 'row-danger' : ''}>
                    <td><strong>{e.name}</strong>{e.company_name && <span className="sub">{e.company_name}</span>}</td>
                    <td className="mono">{e.phone}{e.phone2 && <span className="sub">{e.phone2}</span>}</td>
                    <td>{e.area || '—'}<span className="sub">{e.address_text}</span></td>
                    <td>{hasLocation(e) ? <Badge tone="green">نعم</Badge> : <Badge tone="red">لا</Badge>}</td>
                    <td>{fmtDate(e.last_contacted_at)}</td>
                    <td><CallMonthBadge count={c} /></td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openCall({ employerId: e.id, employer: e })}><PhoneIcon size={13} /> مكالمة</button>
                        <button type="button" className="btn btn-sm" onClick={() => setDetail(e)}>عرض</button>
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
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title={data.employers.some((e) => e.id === editing.id) ? 'تعديل صاحب عمل' : 'صاحب عمل جديد'} onClose={() => setEditing(null)} wide>
          <form onSubmit={save}>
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
              <div className="full"><Field label="ملاحظات"><textarea value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></Field></div>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">حفظ</button>
              <button className="btn" type="button" onClick={() => setEditing(null)}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <dl className="kv">
            <dt>الشركة / المحل</dt><dd>{detail.company_name || '—'}</dd>
            <dt>الهاتف</dt><dd className="mono">{detail.phone} {detail.phone2}</dd>
            <dt>البريد</dt><dd>{detail.email || '—'}</dd>
            <dt>العنوان</dt><dd>{detail.area} — {detail.address_text}</dd>
            <dt>آخر اتصال</dt><dd>{fmtDate(detail.last_contacted_at)}</dd>
            <dt>اتصالات الشهر</dt><dd><CallMonthBadge count={callsThisMonthFor(data.callLogs, 'employer_id', detail.id)} /></dd>
            <dt>ملاحظات</dt><dd>{detail.notes || '—'}</dd>
          </dl>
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
          <div className="form-actions">
            {hasLocation(detail) && <a className="btn btn-primary" href={mapsUrl(detail)} target="_blank" rel="noreferrer">فتح اللوكيشن في الخرائط</a>}
            <button type="button" className="btn btn-primary" onClick={() => { openCall({ employerId: detail.id, employer: detail }); setDetail(null); }}>تسجيل مكالمة</button>
            <button type="button" className="btn btn-lapis" onClick={() => { setDetail(null); setEditing(detail); }}><PencilIcon size={15} /> تعديل</button>
            <button type="button" className="btn" onClick={() => setDetail(null)}>إغلاق</button>
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="تأكيد الحذف" onClose={() => setConfirmDelete(null)}>
          <p>حذف صاحب العمل <strong>{confirmDelete.name}</strong> نهائياً؟</p>
          <div className="form-actions">
            <button type="button" className="btn btn-danger" onClick={() => {
              api.deleteWithAudit('employers', confirmDelete.id, 'internal_employers', 'employer', confirmDelete.name, profile);
              notify('تم حذف صاحب العمل');
              setConfirmDelete(null);
            }}>حذف نهائي</button>
            <button type="button" className="btn" onClick={() => setConfirmDelete(null)}>إلغاء</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
