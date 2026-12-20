import { useEffect, useState } from 'react';
import type { FormRecord, Job, Profile } from '../lib/types';
import { avatarClsOf, callsThisMonthFor, dayKeyOf, downloadCsv, fmtDate, fmtMoney, hasLocation, isThisMonth, monthKey, relAge } from '../lib/utils';
import { Badge, CallMonthBadge, QuotaBar } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { ViewKey } from './Header';
import type { CallTarget } from './CallModal';
import {
  AlertIcon, BriefcaseIcon, BuildingIcon, ChartIcon, FileTextIcon, PhoneIcon, TargetIcon, UsersIcon, WalletIcon,
} from './icons';
import { buildTodayTasks } from '../lib/tasks';
import { employerTotals, formBalance } from './Accounts';
import { promoterBalance } from '../lib/promoters';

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

export function Dashboard({ api, profile, go, onWhatsAppCall, openQrJob, openQrForm, onOpenJob, onOpenForm }: {
  api: Api;
  profile: Profile;
  go: (v: ViewKey) => void;
  onWhatsAppCall: (t: CallTarget) => void;
  openQrJob: (jobId: string) => void;
  openQrForm: (formId: string) => void;
  onOpenJob: (j: Job) => void;
  onOpenForm: (f: FormRecord) => void;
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

  const todayTasks = buildTodayTasks(data);

  const DAY_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const weekBars = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = dayKeyOf(d.toISOString());
    return { key, label: DAY_NAMES[d.getDay()], today: i === 6, count: data.callLogs.filter((c) => dayKeyOf(c.contacted_at) === key).length };
  });
  const weekMax = Math.max(1, ...weekBars.map((b) => b.count));
  const weekAgo7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const outcomeCounts = new Map<string, number>();
  data.callLogs.filter((c) => c.contacted_at >= weekAgo7).forEach((c) => outcomeCounts.set(c.outcome, (outcomeCounts.get(c.outcome) ?? 0) + 1));
  const weekOutcomes = [...outcomeCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const weekOutcomeTotal = [...outcomeCounts.values()].reduce((a, b) => a + b, 0);

  const leaderboard = data.profiles
    .map((pr) => {
      const nm = pr.full_name || pr.email;
      const calls = data.callLogs.filter((c) => isThisMonth(c.contacted_at) && (c.caller_id === pr.id || c.caller_name === nm)).length;
      const formsMade = data.forms.filter((f) => isThisMonth(f.created_at) && (f.created_by === pr.id || f.created_by_name === nm)).length;
      const hires = data.opportunities.filter((o) => isThisMonth(o.created_at) && o.status === 'تم التوظيف' && (o.assigned_by === pr.id || o.assigned_by_name === nm)).length;
      return { pr, nm, calls, formsMade, hires };
    })
    .sort((a, b) => (b.calls + b.hires * 3) - (a.calls + a.hires * 3));
  const leaderMax = Math.max(1, ...leaderboard.map((x) => x.calls));

  const monthIn = data.payments.filter((x) => isThisMonth(x.paid_at)).reduce((a, x) => a + Number(x.amount || 0), 0);
  const monthOut = data.expenses.filter((x) => isThisMonth(x.spent_at)).reduce((a, x) => a + Number(x.amount || 0), 0);
  const promotersDue = data.promoters.reduce((a, pr) => { const b = promoterBalance(pr.id, data.promoterLedger); return a + (b > 0 ? b : 0); }, 0);
  const topDebts = data.employers
    .map((e) => ({ e, remaining: employerTotals(e.id, data.charges, data.payments).remaining }))
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 3);
  const topFormDebts = data.forms
    .map((f) => ({ f, remaining: formBalance(f, data.payments).remaining }))
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 3);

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

            <section className="card dash-tasks-card">
        <div className="panel-head">
          <span className="panel-ico red" aria-hidden><TargetIcon size={20} /></span>
          <h3>مهامي اليوم ({todayTasks.length})</h3>
          <span className="spacer" />
          <span className="sub">مرتبة بالأولوية — ابدأ من الأعلى</span>
        </div>
        {todayTasks.length === 0 ? (
          <p className="sub">كل شي تمام اليوم — لا مهام مستحقة.</p>
        ) : (
          <div className="list-stack">
            {todayTasks.slice(0, 6).map((t) => {
              const emp = t.whatsappEmployerId ? data.employers.find((e) => e.id === t.whatsappEmployerId) ?? null : null;
              const frm = t.formId ? data.forms.find((f) => f.id === t.formId) ?? null : null;
              const jb = t.jobId ? data.jobs.find((j) => j.id === t.jobId) ?? null : null;
              return (
                <div key={t.id} className="mini-card row-between task-row">
                  <span className={`task-prio p${t.priority}`} aria-hidden>{t.priority}</span>
                  <div className="task-main">
                    <strong>{t.title}</strong>
                    <span className="sub">{t.sub}</span>
                  </div>
                  <Badge tone={t.tone}>{t.priority === 1 ? 'فوري' : t.priority === 2 ? 'مهم' : 'متابعة'}</Badge>
                  {emp && <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => onWhatsAppCall({ employerId: emp.id, employer: emp })}><PhoneIcon size={13} /> واتساب</button>}
                  <button type="button" className="btn btn-sm" onClick={() => {
                    if (frm) onOpenForm(frm);
                    else if (jb) onOpenJob(jb);
                    else if (t.employerId) go('accounts');
                    else go('logs');
                  }}>فتح</button>
                </div>
              );
            })}
          </div>
        )}
        {todayTasks.length > 6 && <p className="sub">و {todayTasks.length - 6} مهمة أخرى — تفاصيلها بالأقسام أدناه وبجرس التنبيهات بالأعلى.</p>}
      </section>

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
            <span className="panel-ico gold" aria-hidden><ChartIcon size={20} /></span>
            <h3>مكالمات آخر 7 أيام</h3>
          </div>
          <div className="week-bars">
            {weekBars.map((b) => (
              <div key={b.key} className="wb-col">
                <span className="wb-n">{b.count || ''}</span>
                <div className={`wb-bar${b.today ? ' today' : ''}`} style={{ height: `${Math.max(4, Math.round((b.count / weekMax) * 100))}%` }} title={`${b.label}: ${b.count} مكالمة`} />
                <span className="wb-l">{b.today ? 'اليوم' : b.label}</span>
              </div>
            ))}
          </div>
          {weekOutcomes.length > 0 && (
            <>
              <h4 className="section-title">نتائج آخر 7 أيام</h4>
              <div className="outcome-dist dash-od">
                {weekOutcomes.map(([label, n]) => {
                  const pct = weekOutcomeTotal ? Math.round((n / weekOutcomeTotal) * 100) : 0;
                  return (
                    <div key={label} className="od-row dash-od-row">
                      <span className="od-lbl">{label}</span>
                      <span className="od-bar"><span className="od-fill" style={{ width: `${pct}%` }} /></span>
                      <span className="od-n">{n} · {pct}%</span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className="card">
          <div className="panel-head">
            <span className="panel-ico blue" aria-hidden><UsersIcon size={20} /></span>
            <h3>أداء الفريق هذا الشهر</h3>
          </div>
          {leaderboard.length === 0 ? <p className="sub">لا أعضاء بالفريق بعد.</p> : (
            <div className="list-stack">
              {leaderboard.map((x) => (
                <div key={x.pr.id} className="mini-card leader-row">
                  <span className={`avatar-init ${avatarClsOf(x.nm)}`} aria-hidden>{(x.nm || '؟').trim().charAt(0)}</span>
                  <div className="leader-main">
                    <div className="leader-top"><strong>{x.nm}</strong><span className="sub">{x.pr.role === 'manager' ? 'مدير' : 'موظف'}</span></div>
                    <span className="sub">مكالمات: {x.calls} · استمارات فتحها: {x.formsMade} · توظيفات: {x.hires}</span>
                    <span className="od-bar leader-bar"><span className="od-fill" style={{ width: `${Math.round((x.calls / leaderMax) * 100)}%` }} /></span>
                  </div>
                </div>
              ))}
            </div>
          )}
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

<section className="card">
        <div className="panel-head">
          <span className="panel-ico gold" aria-hidden><WalletIcon size={20} /></span>
          <h3>لقطة مالية — هذا الشهر</h3>
          <span className="spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('accounts')}>قسم الحسابات</button>
        </div>
        <div className="logs-stats fin-stats">
          <div className="log-stat-cell"><span className="dc-lbl">تحصيلات الشهر</span><strong className="acc-amount-in">{fmtMoney(monthIn)}</strong></div>
          <div className="log-stat-cell"><span className="dc-lbl">مصروفات الشهر</span><strong className="acc-amount-out">{fmtMoney(monthOut)}</strong></div>
          <div className="log-stat-cell"><span className="dc-lbl">الصافي</span><strong className={monthIn - monthOut >= 0 ? 'acc-amount-in' : 'acc-amount-out'}>{fmtMoney(monthIn - monthOut)}</strong></div>
          <div className="log-stat-cell"><span className="dc-lbl">مستحقات مروجين معلقة</span><strong className="acc-amount-out">{fmtMoney(promotersDue)}</strong></div>
        </div>
        <div className="grid-2">
          <div>
            <h4 className="section-title">أكبر ديون أصحاب العمل</h4>
            {topDebts.length === 0 ? <p className="sub">لا ديون على أصحاب العمل.</p> : (
              <div className="list-stack">
                {topDebts.map(({ e, remaining }) => (
                  <div key={e.id} className="mini-card row-between">
                    <strong>{e.name}</strong>
                    <Badge tone="red">{fmtMoney(remaining)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <h4 className="section-title">أكبر مستحقات الزبائن</h4>
            {topFormDebts.length === 0 ? <p className="sub">لا مستحقات على الزبائن.</p> : (
              <div className="list-stack">
                {topFormDebts.map(({ f, remaining }) => (
                  <div key={f.id} className="mini-card row-between">
                    <div><span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong></div>
                    <Badge tone="amber">{fmtMoney(remaining)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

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
