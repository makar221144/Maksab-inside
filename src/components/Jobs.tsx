import { useMemo, useState } from 'react';
import type { Job, JobStatus, Profile } from '../lib/types';
import { callsThisMonthFor, copyText, downloadCsv, fmtDate, hasLocation, includesQ, inRange, mapsUrl, nextJobCode, nowIso, uid } from '../lib/utils';
import { Badge, CallMonthBadge, EmptyState, Field, Modal, jobStatusTone } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';
import type { QrPayload } from './QrModal';

type Api = ReturnType<typeof useInternalData>;

const blank = (code: string): Job => ({
  id: uid(), job_code: code, title: '', category: '', description: '', requirements: '',
  salary_text: '', working_hours: '', employer_id: null, employer_name: '', employer_phone: '',
  area: '', address_text: '', location_url: '', latitude: null, longitude: null, status: 'متاحة',
  last_contacted_at: null, calls_this_month: 0, calls_month_key: '', created_at: nowIso(), updated_at: nowIso(),
});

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
    `اللوكيشن: ${mapsUrl(j)}`,
  ].filter(Boolean).join('\n');
}

export function JobsView({ api, profile, openCall, openQr, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  openQr: (p: QrPayload) => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [area, setArea] = useState('');
  const [locFilter, setLocFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [callFilter, setCallFilter] = useState<'all' | 'zero' | 'called'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editing, setEditing] = useState<Job | null>(null);
  const [detail, setDetail] = useState<Job | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Job | null>(null);

  const areas = useMemo(() => [...new Set(data.jobs.map((j) => j.area).filter(Boolean))], [data.jobs]);

  const rows = useMemo(() => data.jobs.filter((j) => {
    if (q && !(includesQ(j.title, q) || includesQ(j.job_code, q) || includesQ(j.employer_phone, q) || includesQ(j.employer_name, q) || includesQ(j.category, q))) return false;
    if (status && j.status !== status) return false;
    if (area && j.area !== area) return false;
    if (locFilter === 'yes' && !hasLocation(j)) return false;
    if (locFilter === 'no' && hasLocation(j)) return false;
    const c = callsThisMonthFor(data.callLogs, 'job_id', j.id);
    // jobs never directly called but whose employer was called count as contacted for display fallback handled in badge count only
    if (callFilter === 'zero' && c !== 0) return false;
    if (callFilter === 'called' && c === 0) return false;
    if (!inRange(j.created_at, from, to)) return false;
    return true;
  }), [data.jobs, data.callLogs, q, status, area, locFilter, callFilter, from, to]);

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
    const isNew = !data.jobs.some((j) => j.id === editing.id);
    api.saveJob({ ...editing, updated_at: nowIso() }, profile, isNew);
    notify(isNew ? 'تمت إضافة الوظيفة' : 'تم حفظ التعديلات');
    setEditing(null);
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
        <button type="button" className="btn btn-primary" onClick={() => setEditing(blank(nextJobCode(data.jobs)))}>+ وظيفة جديدة</button>
      </div>

      <div className="filters">
        <Field label="بحث (عنوان / كود / هاتف صاحب العمل)">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="JOB-1001 أو اسم..." />
        </Field>
        <Field label="الحالة">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">كل الحالات</option>
            <option>متاحة</option><option>مشغولة</option><option>موقوفة</option>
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
        <Field label="من تاريخ"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="إلى تاريخ"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا وظائف مطابقة" sub="جرّب تغيير الفلاتر أو أضف وظيفة جديدة." action={
          <button type="button" className="btn btn-primary" onClick={() => setEditing(blank(nextJobCode(data.jobs)))}>+ وظيفة جديدة</button>
        } />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>الكود / العنوان</th><th>صاحب العمل</th><th>الراتب / الساعات</th><th>الموقع</th><th>الحالة</th><th>آخر اتصال</th><th>اتصالات الشهر</th><th>إجراءات</th></tr>
            </thead>
            <tbody>
              {rows.map((j) => {
                const c = callsThisMonthFor(data.callLogs, 'job_id', j.id);
                return (
                  <tr key={j.id} className={c === 0 && j.status === 'متاحة' ? 'row-warn' : ''}>
                    <td><span className="mono">{j.job_code}</span><br /><strong>{j.title}</strong>{j.category && <span className="sub">{j.category}</span>}</td>
                    <td>{j.employer_name || '—'}<span className="sub mono">{j.employer_phone}</span></td>
                    <td>{j.salary_text || '—'}<span className="sub">{j.working_hours}</span></td>
                    <td>{j.area || j.address_text || '—'}{hasLocation(j) ? <span className="sub">📍 لديه لوكيشن</span> : <span className="sub">بدون لوكيشن</span>}</td>
                    <td><Badge tone={jobStatusTone(j.status)}>{j.status}</Badge></td>
                    <td>{fmtDate(j.last_contacted_at)}</td>
                    <td><CallMonthBadge count={c} /></td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => openCall({ jobId: j.id, job: j, employerId: j.employer_id })}>📞 مكالمة</button>
                        <button type="button" className="btn btn-sm" onClick={() => setDetail(j)}>عرض</button>
                        <button type="button" className="btn btn-sm" onClick={() => openQr(jobToQr(j))}>QR</button>
                        <a type="button" className="btn btn-sm" href={mapsUrl(j)} target="_blank" rel="noreferrer">فتح اللوكيشن في الخرائط</a>
                        <button type="button" className="btn btn-sm" onClick={async () => {
                          const ok = await copyText(jobCopyText(j));
                          notify(ok ? 'تم نسخ اللوكيشن والتفاصيل' : 'تعذّر النسخ', ok);
                        }}>نسخ اللوكيشن والتفاصيل</button>
                        <button type="button" className="btn btn-sm" onClick={() => setEditing(j)}>تعديل</button>
                        {isManager && <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(j)}>حذف</button>}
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
        <Modal title={data.jobs.some((j) => j.id === editing.id) ? 'تعديل وظيفة' : 'وظيفة جديدة'} onClose={() => setEditing(null)} wide>
          <form onSubmit={save}>
            <div className="form-grid">
              <Field label="كود الوظيفة"><input value={editing.job_code} onChange={(e) => setEditing({ ...editing, job_code: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="العنوان الوظيفي *"><input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></Field>
              <Field label="التصنيف"><input value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} placeholder="مبيعات، ضيافة، تقنية..." /></Field>
              <Field label="الحالة">
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as JobStatus })}>
                  <option>متاحة</option><option>مشغولة</option><option>موقوفة</option>
                </select>
              </Field>
              <Field label="صاحب العمل (اختياري)">
                <select value={editing.employer_id ?? ''} onChange={(e) => setEditing(applyEmployer(editing, e.target.value))}>
                  <option value="">— بدون ربط —</option>
                  {data.employers.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.phone}</option>)}
                </select>
              </Field>
              <Field label="اسم صاحب العمل"><input value={editing.employer_name} onChange={(e) => setEditing({ ...editing, employer_name: e.target.value })} /></Field>
              <Field label="هاتف صاحب العمل"><input value={editing.employer_phone} onChange={(e) => setEditing({ ...editing, employer_phone: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="الراتب"><input value={editing.salary_text} onChange={(e) => setEditing({ ...editing, salary_text: e.target.value })} placeholder="550,000 دينار" /></Field>
              <Field label="ساعات العمل"><input value={editing.working_hours} onChange={(e) => setEditing({ ...editing, working_hours: e.target.value })} placeholder="9ص - 9م" /></Field>
              <Field label="المنطقة"><input value={editing.area} onChange={(e) => setEditing({ ...editing, area: e.target.value })} /></Field>
              <div className="full"><Field label="العنوان الكامل"><input value={editing.address_text} onChange={(e) => setEditing({ ...editing, address_text: e.target.value })} /></Field></div>
              <div className="full"><Field label="رابط لوكيشن جوجل ماب" hint="أو أدخل الإحداثيات بالأسفل">
                <input value={editing.location_url} onChange={(e) => setEditing({ ...editing, location_url: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} placeholder="https://maps.google.com/..." />
              </Field></div>
              <Field label="Latitude"><input type="number" step="any" value={editing.latitude ?? ''} onChange={(e) => setEditing({ ...editing, latitude: e.target.value === '' ? null : Number(e.target.value) })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <Field label="Longitude"><input type="number" step="any" value={editing.longitude ?? ''} onChange={(e) => setEditing({ ...editing, longitude: e.target.value === '' ? null : Number(e.target.value) })} dir="ltr" style={{ textAlign: 'left' }} /></Field>
              <div className="full"><Field label="المتطلبات"><textarea value={editing.requirements} onChange={(e) => setEditing({ ...editing, requirements: e.target.value })} /></Field></div>
              <div className="full"><Field label="وصف الوظيفة"><textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field></div>
            </div>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">حفظ الوظيفة</button>
              <button className="btn" type="button" onClick={() => setEditing(null)}>إلغاء</button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`${detail.job_code} — ${detail.title}`} onClose={() => setDetail(null)} wide>
          <dl className="kv">
            <dt>الحالة</dt><dd><Badge tone={jobStatusTone(detail.status)}>{detail.status}</Badge></dd>
            <dt>التصنيف</dt><dd>{detail.category || '—'}</dd>
            <dt>صاحب العمل</dt><dd>{detail.employer_name} <span className="mono">({detail.employer_phone})</span></dd>
            <dt>الراتب / الساعات</dt><dd>{detail.salary_text || '—'} · {detail.working_hours || '—'}</dd>
            <dt>العنوان</dt><dd>{detail.area} — {detail.address_text}</dd>
            <dt>اللوكيشن</dt><dd>{hasLocation(detail) ? <a href={mapsUrl(detail)} target="_blank" rel="noreferrer">فتح في خرائط جوجل</a> : 'غير متوفر'}</dd>
            <dt>آخر اتصال</dt><dd>{fmtDate(detail.last_contacted_at)}</dd>
            <dt>اتصالات الشهر</dt><dd><CallMonthBadge count={callsThisMonthFor(data.callLogs, 'job_id', detail.id)} /></dd>
            <dt>المتطلبات</dt><dd>{detail.requirements || '—'}</dd>
            <dt>الوصف</dt><dd>{detail.description || '—'}</dd>
          </dl>
          <h4 className="section-title">سجل مكالمات الوظيفة</h4>
          <div className="list-stack">
            {data.callLogs.filter((c) => c.job_id === detail.id).length === 0 && <p className="sub">لا مكالمات مسجلة لهذه الوظيفة.</p>}
            {data.callLogs.filter((c) => c.job_id === detail.id).map((c) => (
              <div key={c.id} className="mini-card"><strong>{c.outcome}</strong> <span className="sub">{fmtDate(c.contacted_at)} · {c.caller_name}</span>{c.notes && <p>{c.notes}</p>}</div>
            ))}
          </div>
          <div className="form-actions">
            <a className="btn btn-primary" href={mapsUrl(detail)} target="_blank" rel="noreferrer">فتح اللوكيشن في الخرائط</a>
            <button type="button" className="btn" onClick={async () => { notify((await copyText(jobCopyText(detail))) ? 'تم نسخ اللوكيشن والتفاصيل' : 'تعذّر النسخ'); }}>نسخ اللوكيشن والتفاصيل</button>
            <button type="button" className="btn btn-primary" onClick={() => { openCall({ jobId: detail.id, job: detail, employerId: detail.employer_id }); setDetail(null); }}>تسجيل مكالمة</button>
            <button type="button" className="btn" onClick={() => openQr(jobToQr(detail))}>عرض QR</button>
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="تأكيد الحذف" onClose={() => setConfirmDelete(null)}>
          <p>حذف الوظيفة <strong>{confirmDelete.job_code} — {confirmDelete.title}</strong> نهائياً؟ سيتم تسجيل الحذف في سجل التدقيق.</p>
          <div className="form-actions">
            <button type="button" className="btn btn-danger" onClick={() => {
              api.deleteWithAudit('jobs', confirmDelete.id, 'internal_jobs', 'job', `${confirmDelete.job_code} — ${confirmDelete.title}`, profile);
              notify('تم حذف الوظيفة وتسجيله في التدقيق');
              setConfirmDelete(null);
            }}>حذف نهائي</button>
            <button type="button" className="btn" onClick={() => setConfirmDelete(null)}>إلغاء</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
