import { useMemo, useState } from 'react';
import { CALL_OUTCOMES, type Employer, type FormRecord, type Job, type Profile } from '../lib/types';
import { callsThisMonthFor, uid } from '../lib/utils';
import { Badge, Field, Modal } from './ui';
import type { useInternalData } from '../hooks/useInternalData';

type Api = ReturnType<typeof useInternalData>;

export interface CallTarget {
  employerId?: string | null;
  jobId?: string | null;
  formId?: string | null;
  employer?: Employer | null;
  job?: Job | null;
  form?: FormRecord | null;
}

export function CallModal({ api, profile, target, onClose, notify }: {
  api: Api;
  profile: Profile;
  target: CallTarget;
  onClose: () => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const [employerId, setEmployerId] = useState<string>(target.employerId ?? target.employer?.id ?? target.job?.employer_id ?? '');
  const [jobId, setJobId] = useState<string>(target.jobId ?? target.job?.id ?? '');
  const [outcome, setOutcome] = useState<string>('تم الرد - مهتم');
  const [notes, setNotes] = useState('');
  const [contactedAt, setContactedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [duration, setDuration] = useState('');

  const employer = useMemo(() => data.employers.find((e) => e.id === employerId) ?? null, [data.employers, employerId]);
  const jobsOfEmployer = useMemo(
    () => (employerId ? data.jobs.filter((j) => j.employer_id === employerId) : data.jobs),
    [data.jobs, employerId],
  );

  const employerCalls = employerId ? callsThisMonthFor(data.callLogs, 'employer_id', employerId) : 0;
  const jobCalls = jobId ? callsThisMonthFor(data.callLogs, 'job_id', jobId) : 0;
  const alreadyCalled = employerCalls > 0 || jobCalls > 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employerId && !jobId) { notify('اختر صاحب عمل أو وظيفة أولاً', false); return; }
    const when = new Date(contactedAt).toISOString();
    api.addCallLog({
      id: uid(),
      employer_id: employerId || null,
      job_id: jobId || null,
      form_id: null,
      caller_id: profile.id.startsWith('demo-') ? null : profile.id,
      caller_name: profile.full_name || profile.email,
      contacted_at: when,
      outcome,
      duration_min: duration.trim() === '' ? null : Math.max(0, Number(duration) || 0),
      notes: notes.trim(),
      created_at: when,
      updated_at: when,
    }, profile);
    notify('تم تسجيل المكالمة');
    onClose();
  };

  return (
    <Modal title="تسجيل مكالمة جديدة" onClose={onClose}
      footer={(
        <>
          <button className="btn btn-outline" type="button" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="call-form">حفظ المكالمة</button>
        </>
      )}>
      <form id="call-form" onSubmit={submit}>
        {alreadyCalled && (
          <div className="alert" role="alert">
            تم الاتصال {Math.max(employerCalls, jobCalls)} مرات هذا الشهر
            {employerCalls > 0 && jobCalls > 0 && employerCalls !== jobCalls ? ` (صاحب العمل: ${employerCalls} · الوظيفة: ${jobCalls})` : ''}
            {' '}— تابع عند الحاجة فقط.
          </div>
        )}
        <div className="form-grid">
          <Field label="صاحب العمل">
            <select value={employerId} onChange={(ev) => setEmployerId(ev.target.value)}>
              <option value="">— اختر صاحب عمل —</option>
              {data.employers.map((e) => (
                <option key={e.id} value={e.id}>{e.name} — {e.phone}</option>
              ))}
            </select>
          </Field>
          <Field label="الوظيفة (اختياري)">
            <select value={jobId} onChange={(ev) => setJobId(ev.target.value)}>
              <option value="">— بدون وظيفة محددة —</option>
              {jobsOfEmployer.map((j) => (
                <option key={j.id} value={j.id}>{j.job_code} — {j.title}</option>
              ))}
            </select>
          </Field>
          <Field label="نتيجة المكالمة">
            <select value={outcome} onChange={(ev) => setOutcome(ev.target.value)}>
              {CALL_OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </Field>
          <Field label="وقت الاتصال">
            <input type="datetime-local" value={contactedAt} onChange={(ev) => setContactedAt(ev.target.value)} required />
          </Field>
          <Field label="مدة المكالمة (دقائق)" hint="اختياري — تُحتسب ضمن متوسط مدة المكالمات في السجلات">
            <input type="number" min={0} step={1} inputMode="numeric" value={duration} onChange={(ev) => setDuration(ev.target.value)} placeholder="مثال: 5" />
          </Field>
          <div className="full">
            <Field label="ملاحظات المكالمة">
              <textarea value={notes} onChange={(ev) => setNotes(ev.target.value)} placeholder="ملخص المكالمة..." />
            </Field>
          </div>
        </div>
        {employer && (
          <p style={{ marginTop: 10 }}>
            <Badge tone={employerCalls > 0 ? 'amber' : 'red'}>
              {employerCalls > 0 ? `تم الاتصال به ${employerCalls} مرات هذا الشهر` : 'لم يُتصل بصاحب العمل هذا الشهر بعد'}
            </Badge>
          </p>
        )}

      </form>
    </Modal>
  );
}
