import type { Profile } from '../lib/types';
import { callsThisMonthFor, fmtDate, isThisMonth, monthKey } from '../lib/utils';
import { Badge, CallMonthBadge, QuotaBar } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { ViewKey } from './Header';
import type { CallTarget } from './CallModal';

type Api = ReturnType<typeof useInternalData>;

export function Dashboard({ api, profile, go, openCall, openQrJob, openQrForm }: {
  api: Api;
  profile: Profile;
  go: (v: ViewKey) => void;
  openCall: (t: CallTarget) => void;
  openQrJob: (jobId: string) => void;
  openQrForm: (formId: string) => void;
}) {
  const { data } = api;
  const availableJobs = data.jobs.filter((j) => j.status === 'متاحة');
  const callsThisMonth = data.callLogs.filter((c) => monthKey(c.contacted_at) === monthKey(new Date())).length;
  const uncontactedEmployers = data.employers.filter(
    (e) => callsThisMonthFor(data.callLogs, 'employer_id', e.id) === 0,
  );
  const uncontactedJobs = data.jobs.filter(
    (j) => j.status === 'متاحة' && callsThisMonthFor(data.callLogs, 'job_id', j.id) === 0,
  );
  const exhaustedForms = data.forms.filter((f) => f.remaining_opportunities <= 0 && f.status !== 'ملغاة');
  const recentCalls = [...data.callLogs]
    .sort((a, b) => b.contacted_at.localeCompare(a.contacted_at))
    .slice(0, 6);

  const nameOfEmployer = (id: string | null) => data.employers.find((e) => e.id === id)?.name ?? '—';
  const titleOfJob = (id: string | null) => {
    const j = data.jobs.find((x) => x.id === id);
    return j ? `${j.job_code} — ${j.title}` : '—';
  };

  return (
    <div>
      <div className="toolbar">
        <h2>أهلاً {profile.full_name || profile.email} 👋</h2>
        <div className="spacer" />
        <Badge tone={profile.role === 'manager' ? 'violet' : 'blue'}>{profile.role === 'manager' ? 'مدير' : 'موظف'}</Badge>
      </div>

      <div className="stats-grid">
        <div className="stat-card"><div className="num">{availableJobs.length}</div><div className="lbl">وظائف متاحة الآن</div></div>
        <div className="stat-card"><div className="num">{data.forms.length}</div><div className="lbl">استمارة إجمالاً</div></div>
        <div className={`stat-card ${exhaustedForms.length ? 'danger' : ''}`}><div className="num">{exhaustedForms.length}</div><div className="lbl">استمارات استنفدت الفرص</div></div>
        <div className="stat-card"><div className="num">{callsThisMonth}</div><div className="lbl">اتصالات هذا الشهر</div></div>
        <div className={`stat-card ${uncontactedEmployers.length ? 'warn' : ''}`}>
          <div className="num">{uncontactedEmployers.length}</div>
          <div className="lbl">أصحاب عمل لم يُتصل بهم هذا الشهر</div>
        </div>
        <div className="stat-card"><div className="num">{data.employers.length}</div><div className="lbl">صاحب عمل مسجل</div></div>
      </div>

      <div className="grid-2">
        <section className="card">
          <h3>🎯 أولوية اليوم — لم يُتصل بهم هذا الشهر</h3>
          {uncontactedEmployers.length === 0 && <p className="sub">ممتاز! تم الاتصال بكل أصحاب العمل هذا الشهر.</p>}
          <div className="list-stack">
            {uncontactedEmployers.slice(0, 5).map((e) => (
              <div key={e.id} className="mini-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <div>
                  <strong>{e.name}</strong>
                  <span className="sub">{e.phone} · {e.area || '—'}</span>
                  <CallMonthBadge count={0} />
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openCall({ employerId: e.id, employer: e })}>
                  تسجيل مكالمة
                </button>
              </div>
            ))}
          </div>
          {uncontactedJobs.length > 0 && (
            <>
              <h4 className="section-title">وظائف متاحة بانتظار أول مكالمة</h4>
              <div className="list-stack">
                {uncontactedJobs.slice(0, 4).map((j) => (
                  <div key={j.id} className="mini-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <div>
                      <span className="mono">{j.job_code}</span> — <strong>{j.title}</strong>
                      <span className="sub">{j.employer_name} · {j.area || '—'}</span>
                    </div>
                    <button type="button" className="btn btn-sm" onClick={() => openQrJob(j.id)}>QR</button>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="card">
          <h3>📞 أحدث المكالمات</h3>
          {recentCalls.length === 0 && <p className="sub">لا مكالمات مسجلة بعد.</p>}
          <div className="list-stack">
            {recentCalls.map((c) => (
              <div key={c.id} className="mini-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>{nameOfEmployer(c.employer_id)}</strong>
                  <Badge tone={isThisMonth(c.contacted_at) ? 'green' : 'gray'}>{fmtDate(c.contacted_at)}</Badge>
                </div>
                <span className="sub">{titleOfJob(c.job_id)} · {c.outcome} · بواسطة {c.caller_name || '—'}</span>
                {c.notes && <p style={{ margin: '4px 0 0' }}>{c.notes}</p>}
              </div>
            ))}
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-sm" onClick={() => go('calls')}>كل سجل المكالمات</button>
            <button type="button" className="btn btn-sm" onClick={() => go('jobs')}>كل الوظائف</button>
            <button type="button" className="btn btn-sm" onClick={() => go('forms')}>كل الاستمارات</button>
          </div>
        </section>
      </div>

      {exhaustedForms.length > 0 && (
        <section className="card" style={{ marginTop: 14 }}>
          <h3>⛔ استمارات مكتملة — تحتاج تدخل المدير قبل أي إسناد جديد</h3>
          <div className="list-stack">
            {exhaustedForms.slice(0, 5).map((f) => (
              <div key={f.id} className="mini-card" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div>
                  <span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong> <span className="sub">{f.phone}</span>
                </div>
                <QuotaBar used={f.used_opportunities} allowed={f.allowed_opportunities} />
                <button type="button" className="btn btn-sm" onClick={() => openQrForm(f.id)}>QR</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
