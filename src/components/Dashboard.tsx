import { useEffect, useState } from 'react';
import type { Profile } from '../lib/types';
import { callsThisMonthFor, downloadCsv, fmtDate, hasLocation, isThisMonth, monthKey, relAge } from '../lib/utils';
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

function nowIsoDateKey(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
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

  const todayKey = nowIsoDateKey();
  const dueFollowUps = data.opportunities
    .filter((o) => o.next_follow_up_at && o.status === 'مُسندة' && o.next_follow_up_at.slice(0, 10) <= todayKey)
    .sort((a, b) => (a.next_follow_up_at ?? '').localeCompare(b.next_follow_up_at ?? ''));
  const fourteenDaysAgo = new Date(Date.now() - 14 * 86400000).toISOString();
  const qualityAlerts = [
    { label: 'وظائف متاحة بلا لوكيشن', n: data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة' && !hasLocation(j)).length, view: 'jobs' as ViewKey },
    { label: 'وظائف متاحة بلا صورة', n: data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة' && !j.image_url).length, view: 'jobs' as ViewKey },
    { label: 'أصحاب عمل بلا هاتف ثانٍ', n: data.employers.filter((e) => !e.phone2).length, view: 'employers' as ViewKey },
    { label: 'وظائف متاحة لم يُتصل بها منذ أكثر من 14 يوم', n: data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة' && (!j.last_contacted_at || j.last_contacted_at < fourteenDaysAgo)).length, view: 'jobs' as ViewKey },
  ].filter((x) => x.n > 0);
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
  const idleEmployees = data.profiles
    .filter((pr) => pr.is_active !== false && (pr.created_at ?? '') < sevenDaysAgoIso)
    .map((pr) => {
      const nm = pr.full_name || pr.email;
      const last = data.callLogs
        .filter((c) => c.caller_id === pr.id || c.caller_name === nm)
        .sort((x, y) => y.contacted_at.localeCompare(x.contacted_at))[0];
      return { pr, lastAt: last?.contacted_at ?? null };
    })
    .filter((x) => !x.lastAt || x.lastAt < sevenDaysAgoIso)
    .sort((a, b) => (a.lastAt ?? '').localeCompare(b.lastAt ?? ''));
  const stuckForms = data.forms
    .filter((f) => !f.archived_at && (f.status === 'جديدة' || f.status === 'قيد المتابعة') && f.created_at < sevenDaysAgoIso && !data.opportunities.some((o) => o.form_id === f.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const weekAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
  const weekStats = {
    calls: data.callLogs.filter((c) => c.contacted_at >= weekAgoIso).length,
    forms: data.forms.filter((f) => f.created_at >= weekAgoIso).length,
    opps: data.opportunities.filter((o) => o.created_at >= weekAgoIso).length,
    jobs: data.jobs.filter((j) => j.created_at >= weekAgoIso).length,
  };
  const exportWeek = () => downloadCsv(`weekly-report-${todayKey}.csv`, [
    { المؤشر: 'مكالمات مسجلة (آخر 7 أيام)', العدد: weekStats.calls },
    { المؤشر: 'استمارات جديدة', العدد: weekStats.forms },
    { المؤشر: 'فرص مسندة', العدد: weekStats.opps },
    { المؤشر: 'وظائف جديدة', العدد: weekStats.jobs },
    { المؤشر: 'متابعات مستحقة الآن', العدد: dueFollowUps.length },
    { المؤشر: 'وظائف متاحة الآن', العدد: availableJobs.length },
  ]);
  const formOf = (id: string) => data.forms.find((f) => f.id === id);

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

      {dueFollowUps.length > 0 && (
        <section className="card dash-alert-card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><PhoneIcon size={20} /></span>
            <h3>متابعات مستحقة ({dueFollowUps.length})</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('forms')}>كل الاستمارات</button>
          </div>
          <div className="list-stack">
            {dueFollowUps.slice(0, 6).map((o) => {
              const f = formOf(o.form_id);
              const late = (o.next_follow_up_at ?? '').slice(0, 10) < todayKey;
              return (
                <div key={o.id} className="mini-card row-between">
                  <div>
                    <strong>{f ? `${f.form_code} — ${f.applicant_name}` : 'استمارة'}</strong>
                    <span className="sub">{titleOfJob(o.job_id)}</span>
                  </div>
                  <Badge tone={late ? 'red' : 'amber'}>{late ? 'متأخرة' : 'اليوم'} · {fmtDate(o.next_follow_up_at)}</Badge>
                  <button type="button" className="btn btn-sm" onClick={() => go('forms')}>فتح</button>
                </div>
              );
            })}
          </div>
        </section>
      )}

            {stuckForms.length > 0 && (
        <section className="card dash-alert-card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={20} /></span>
            <h3>استمارات عالقة — جديدة بلا إسناد منذ أكثر من 7 أيام ({stuckForms.length})</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('forms')}>كل الاستمارات</button>
          </div>
          <div className="list-stack">
            {stuckForms.slice(0, 5).map((f) => (
              <div key={f.id} className="mini-card row-between">
                <div>
                  <span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong>
                  <span className="sub">{f.phone} · {f.area || '—'} · أُنشئت {fmtDate(f.created_at)}</span>
                </div>
                <Badge tone="amber">{relAge(f.created_at)}</Badge>
                <button type="button" className="btn btn-sm" onClick={() => go('forms')}>فتح</button>
              </div>
            ))}
          </div>
          {stuckForms.length > 5 && <p className="sub">و {stuckForms.length - 5} استمارة أخرى عالقة — راجعها من قسم الاستمارات.</p>}
        </section>
      )}

      {idleEmployees.length > 0 && (
        <section className="card dash-alert-card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={20} /></span>
            <h3>موظفون بلا مكالمات منذ أكثر من 7 أيام ({idleEmployees.length})</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('logs')}>سجل المكالمات</button>
          </div>
          <div className="list-stack">
            {idleEmployees.slice(0, 5).map(({ pr, lastAt }) => (
              <div key={pr.id} className="mini-card row-between">
                <div>
                  <strong>{pr.full_name || pr.email}</strong>
                  <span className="sub">{pr.role === 'manager' ? 'مدير' : 'موظف'}{lastAt ? ` · آخر مكالمة ${fmtDate(lastAt)}` : ' · لا مكالمات مسجلة نهائياً'}</span>
                </div>
                <Badge tone="red">{lastAt ? relAge(lastAt) : 'بلا مكالمات'}</Badge>
              </div>
            ))}
          </div>
          {idleEmployees.length > 5 && <p className="sub">و {idleEmployees.length - 5} موظف آخر بلا مكالمات حديثة — راجعهم من قسم السجلات.</p>}
        </section>
      )}

<div className="grid-2">
        <section className="card">
          <div className="panel-head">
            <span className="panel-ico blue" aria-hidden><FileTextIcon size={20} /></span>
            <h3>نشاط آخر 7 أيام</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-sm" onClick={exportWeek}>تصدير تقرير الأسبوع</button>
          </div>
          <div className="dash-mini-stats">
            <div className="mini-stat"><span className="num">{weekStats.calls}</span><span className="lbl">مكالمة</span></div>
            <div className="mini-stat"><span className="num">{weekStats.forms}</span><span className="lbl">استمارة جديدة</span></div>
            <div className="mini-stat"><span className="num">{weekStats.opps}</span><span className="lbl">فرصة مسندة</span></div>
            <div className="mini-stat"><span className="num">{weekStats.jobs}</span><span className="lbl">وظيفة جديدة</span></div>
          </div>
        </section>

        <section className="card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={20} /></span>
            <h3>تنبيهات جودة البيانات</h3>
          </div>
          {qualityAlerts.length === 0 && <p className="sub">ممتاز! كل البيانات الأساسية مكتملة.</p>}
          <div className="list-stack">
            {qualityAlerts.map((qa) => (
              <div key={qa.label} className="mini-card row-between">
                <span>{qa.label}</span>
                <Badge tone="amber">{qa.n}</Badge>
                <button type="button" className="btn btn-sm" onClick={() => go(qa.view)}>عرض</button>
              </div>
            ))}
          </div>
        </section>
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
