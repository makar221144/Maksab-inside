import { useEffect, useState } from 'react';
import type { Profile } from '../lib/types';
import { callsThisMonthFor, fmtDate, isThisMonth, monthKey } from '../lib/utils';
import { Badge, CallMonthBadge, QuotaBar } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { ViewKey } from './Header';
import type { CallTarget } from './CallModal';
import {
  AlertIcon, BriefcaseIcon, BuildingIcon, FileTextIcon, PhoneIcon, TargetIcon, UsersIcon,
} from './icons';

type Api = ReturnType<typeof useInternalData>;

function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const dur = 700;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n}</>;
}

export function Dashboard({ api, profile, go, onWhatsAppCall, openQrJob, openQrForm }: {
  api: Api;
  profile: Profile;
  go: (v: ViewKey) => void;
  onWhatsAppCall: (t: CallTarget) => void;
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

  const todayLong = new Intl.DateTimeFormat('ar-IQ', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());

  const stats = [
    { n: availableJobs.length, lbl: 'وظائف متاحة الآن', cls: 'stat-gold', Icon: BriefcaseIcon },
    { n: data.forms.length, lbl: 'استمارة إجمالاً', cls: 'stat-blue', Icon: FileTextIcon },
    { n: exhaustedForms.length, lbl: 'استمارات استنفدت الفرص', cls: 'stat-red', Icon: AlertIcon },
    { n: callsThisMonth, lbl: 'اتصالات هذا الشهر', cls: 'stat-green', Icon: PhoneIcon },
    { n: uncontactedEmployers.length, lbl: 'أصحاب عمل لم يُتصل بهم هذا الشهر', cls: 'stat-amber', Icon: UsersIcon },
    { n: data.employers.length, lbl: 'صاحب عمل مسجل', cls: 'stat-violet', Icon: BuildingIcon },
  ];

  const nameOfEmployer = (id: string | null) => data.employers.find((e) => e.id === id)?.name ?? '—';
  const titleOfJob = (id: string | null) => {
    const j = data.jobs.find((x) => x.id === id);
    return j ? `${j.job_code} — ${j.title}` : '—';
  };

  return (
    <div>
      <section className="dash-hero">
        <h2>أهلاً بك، {profile.full_name || profile.email}</h2>
        <p>
          {todayLong} · لديك <b>{availableJobs.length}</b> وظيفة متاحة الآن و<b>{callsThisMonth}</b> مكالمة
          مسجلة هذا الشهر
        </p>
        <div className="dash-hero-badges">
          <Badge tone={profile.role === 'manager' ? 'violet' : 'blue'}>
            {profile.role === 'manager' ? 'مدير النظام' : 'موظف'}
          </Badge>
          {uncontactedEmployers.length > 0 && (
            <Badge tone="amber">{uncontactedEmployers.length} صاحب عمل بانتظار أول مكالمة هذا الشهر</Badge>
          )}
        </div>
      </section>

      <div className="stats-grid">
        {stats.map((s) => (
          <div key={s.lbl} className={`stat-card ${s.cls}`}>
            <span className="stat-ico" aria-hidden><s.Icon size={24} /></span>
            <span className="stat-txt">
              <span className="num"><CountUp value={s.n} /></span>
              <span className="lbl">{s.lbl}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="panel-head">
            <span className="panel-ico" aria-hidden><TargetIcon size={20} /></span>
            <h3>أولوية اليوم — لم يُتصل بهم هذا الشهر</h3>
          </div>
          {uncontactedEmployers.length === 0 && <p className="sub">ممتاز! تم الاتصال بكل أصحاب العمل هذا الشهر.</p>}
          <div className="list-stack">
            {uncontactedEmployers.slice(0, 5).map((e) => (
              <div key={e.id} className="mini-card row-between">
                <div>
                  <strong>{e.name}</strong>
                  <span className="sub">{e.phone} · {e.area || '—'}</span>
                  <CallMonthBadge count={0} />
                </div>
                <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => onWhatsAppCall({ employerId: e.id, employer: e })}>
                  <PhoneIcon size={13} /> اتصال واتساب
                </button>
              </div>
            ))}
          </div>
          {uncontactedJobs.length > 0 && (
            <>
              <h4 className="section-title">وظائف متاحة بانتظار أول مكالمة</h4>
              <div className="list-stack">
                {uncontactedJobs.slice(0, 4).map((j) => (
                  <div key={j.id} className="mini-card row-between">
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
          <div className="panel-head">
            <span className="panel-ico blue" aria-hidden><PhoneIcon size={20} /></span>
            <h3>أحدث المكالمات</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('logs')}>كل سجل المكالمات</button>
          </div>
          {recentCalls.length === 0 && <p className="sub">لا مكالمات مسجلة بعد.</p>}
          <div className="list-stack">
            {recentCalls.map((c) => (
              <div key={c.id} className="mini-card">
                <div className="row-between">
                  <strong>{nameOfEmployer(c.employer_id)}</strong>
                  <Badge tone={isThisMonth(c.contacted_at) ? 'green' : 'gray'}>{fmtDate(c.contacted_at)}</Badge>
                </div>
                <span className="sub">{titleOfJob(c.job_id)} · {c.outcome} · بواسطة {c.caller_name || '—'}</span>
                {c.notes && <p style={{ margin: '4px 0 0' }}>{c.notes}</p>}
              </div>
            ))}
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-sm" onClick={() => go('jobs')}>كل الوظائف</button>
            <button type="button" className="btn btn-sm" onClick={() => go('forms')}>كل الاستمارات</button>
          </div>
        </section>
      </div>

      {exhaustedForms.length > 0 && (
        <section className="card dash-alert-card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={20} /></span>
            <h3>استمارات مكتملة — تحتاج تدخل المدير قبل أي إسناد جديد</h3>
          </div>
          <div className="list-stack">
            {exhaustedForms.slice(0, 5).map((f) => (
              <div key={f.id} className="mini-card row-between">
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
