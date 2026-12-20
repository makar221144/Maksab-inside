import { useEffect, useState } from 'react';
import type { FormRecord, Job, Profile } from '../lib/types';
import { avatarClsOf, callsThisMonthFor, dayKeyOf, downloadCsv, fmtMoney, hasLocation, isThisMonth, monthKey, relAge } from '../lib/utils';
import type { useInternalData } from '../hooks/useInternalData';
import type { ViewKey } from './Header';
import type { CallTarget } from './CallModal';
import {
  AlertIcon, BriefcaseIcon, CheckCircleIcon, ChevronLeftIcon, ClockIcon, DownloadIcon,
  FileTextIcon, MegaphoneIcon, PhoneIcon, ShieldIcon, TargetIcon, TrendingUpIcon, UsersIcon, WalletIcon,
} from './icons';
import { buildTodayTasks } from '../lib/tasks';
import { employerTotals, formBalance } from './Accounts';
import { promoterBalance } from '../lib/promoters';

type Api = ReturnType<typeof useInternalData>;

function CountUp({ value, format }: { value: number; format?: (n: number) => string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const dur = 800;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format ? format(n) : n}</>;
}

/**
 * Overview (النظرة العامة) — premium redesign following the UI UX Pro Max
 * design system (nextlevelbuilder/ui-ux-pro-max-skill): glassmorphism hero,
 * gradient KPI cards with week deltas, donut for monthly finance mix and a
 * 7-day calls sparkline. Calm density, staggered entrance, reduced-motion safe.
 */
export function Dashboard({ api, profile, go, onWhatsAppCall, onOpenJob, onOpenForm }: {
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

  const todayLong = new Intl.DateTimeFormat('ar-IQ', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());
  const todayKey = dayKeyOf(new Date().toISOString());

  const availableJobs = data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة');
  const newForms = data.forms.filter((f) => !f.archived_at && f.status === 'جديدة');
  const callsThisMonth = data.callLogs.filter((c) => monthKey(c.contacted_at) === monthKey(new Date())).length;
  const dueFollowUps = data.opportunities.filter(
    (o) => o.next_follow_up_at && o.status === 'مُسندة' && o.next_follow_up_at.slice(0, 10) <= todayKey,
  );
  const overdueCount = dueFollowUps.filter((o) => (o.next_follow_up_at ?? '').slice(0, 10) < todayKey).length;
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();
  const stuckForms = data.forms.filter(
    (f) => !f.archived_at && (f.status === 'جديدة' || f.status === 'قيد المتابعة') && f.created_at < sevenDaysAgoIso && !data.opportunities.some((o) => o.form_id === f.id),
  );
  const exhaustedForms = data.forms.filter((f) => !f.archived_at && f.remaining_opportunities <= 0 && f.status !== 'ملغاة');
  const idleEmployees = data.profiles.filter((pr) => {
    if (pr.is_active === false || (pr.created_at ?? '') >= sevenDaysAgoIso) return false;
    const nm = pr.full_name || pr.email;
    const last = data.callLogs
      .filter((c) => c.caller_id === pr.id || c.caller_name === nm)
      .sort((x, y) => y.contacted_at.localeCompare(x.contacted_at))[0];
    return !last || last.contacted_at < sevenDaysAgoIso;
  });
  const uncontactedEmployers = data.employers.filter((e) => callsThisMonthFor(data.callLogs, 'employer_id', e.id) === 0);
  const uncontactedJobs = data.jobs.filter(
    (j) => !j.archived_at && j.status === 'متاحة' && callsThisMonthFor(data.callLogs, 'job_id', j.id) === 0,
  );
  const fourteenDaysAgo = new Date(Date.now() - 14 * 86400000).toISOString();
  const qualityTotal =
    data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة' && !hasLocation(j)).length +
    data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة' && !j.image_url).length +
    data.employers.filter((e) => !e.phone2).length +
    data.jobs.filter((j) => !j.archived_at && j.status === 'متاحة' && (!j.last_contacted_at || j.last_contacted_at < fourteenDaysAgo)).length;

  const todayTasks = buildTodayTasks(data);
  const recentCalls = [...data.callLogs].sort((a, b) => b.contacted_at.localeCompare(a.contacted_at)).slice(0, 4);

  const monthIn = data.payments.filter((x) => isThisMonth(x.paid_at)).reduce((a, x) => a + Number(x.amount || 0), 0);
  const monthOut = data.expenses.filter((x) => isThisMonth(x.spent_at)).reduce((a, x) => a + Number(x.amount || 0), 0);
  const finTotal = monthIn + monthOut;
  const inPct = finTotal > 0 ? Math.round((monthIn / finTotal) * 100) : 0;
  const promotersDue = data.promoters.reduce((a, pr) => { const b = promoterBalance(pr.id, data.promoterLedger); return a + (b > 0 ? b : 0); }, 0);
  const promotersWithDues = data.promoters.filter((pr) => promoterBalance(pr.id, data.promoterLedger) > 0).length;
  const topEmployerDebt = data.employers
    .map((e) => ({ e, remaining: employerTotals(e.id, data.charges, data.payments).remaining }))
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)[0] ?? null;
  const topFormDebt = data.forms
    .map((f) => ({ f, remaining: formBalance(f, data.payments).remaining }))
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)[0] ?? null;

  const jobsWeek = data.jobs.filter((j) => !j.archived_at && j.created_at >= sevenDaysAgoIso).length;
  const formsWeek = data.forms.filter((f) => !f.archived_at && f.created_at >= sevenDaysAgoIso).length;
  const weekStats = {
    calls: data.callLogs.filter((c) => c.contacted_at >= sevenDaysAgoIso).length,
    forms: formsWeek,
    opps: data.opportunities.filter((o) => o.created_at >= sevenDaysAgoIso).length,
    jobs: jobsWeek,
  };
  const exportWeek = () => downloadCsv(`weekly-report-${todayKey}.csv`, [
    { المؤشر: 'مكالمات مسجلة (آخر 7 أيام)', العدد: weekStats.calls },
    { المؤشر: 'استمارات جديدة', العدد: weekStats.forms },
    { المؤشر: 'فرص مسندة', العدد: weekStats.opps },
    { المؤشر: 'وظائف جديدة', العدد: weekStats.jobs },
    { المؤشر: 'متابعات مستحقة الآن', العدد: dueFollowUps.length },
    { المؤشر: 'وظائف متاحة الآن', العدد: availableJobs.length },
  ]);

  const DAY_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const weekBars = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = dayKeyOf(d.toISOString());
    return { key, label: DAY_NAMES[d.getDay()], today: i === 6, count: data.callLogs.filter((c) => dayKeyOf(c.contacted_at) === key).length };
  });
  const weekMax = Math.max(1, ...weekBars.map((b) => b.count));

  const stats = [
    { n: availableJobs.length, lbl: 'وظائف متاحة الآن', cls: 'blue', Icon: BriefcaseIcon, view: 'jobs' as ViewKey, sub: `أُضيفت ${jobsWeek} هذا الأسبوع`, money: false, trend: true },
    { n: newForms.length, lbl: 'استمارات جديدة', cls: 'amber', Icon: FileTextIcon, view: 'forms' as ViewKey, sub: `وُضعت ${formsWeek} خلال 7 أيام`, money: false, trend: true },
    { n: dueFollowUps.length, lbl: 'متابعات مستحقة اليوم', cls: 'rose', Icon: ClockIcon, view: 'forms' as ViewKey, sub: overdueCount > 0 ? `${overdueCount} منها متأخرة` : 'كلها مستحقة لليوم', money: false, trend: false },
    { n: promotersDue, lbl: 'مستحقات مروجين معلقة', cls: 'violet', Icon: MegaphoneIcon, view: 'promoters' as ViewKey, sub: `${promotersWithDues} مروج بانتظار الصرف`, money: true, trend: false },
  ];

  const alerts = [
    { label: 'متابعات مستحقة الآن', n: dueFollowUps.length, tone: 'red', Icon: ClockIcon, view: 'forms' as ViewKey },
    { label: 'استمارات عالقة بلا إسناد', n: stuckForms.length, tone: 'amber', Icon: AlertIcon, view: 'forms' as ViewKey },
    { label: 'استمارات استنفدت فرصها', n: exhaustedForms.length, tone: 'red', Icon: FileTextIcon, view: 'forms' as ViewKey },
    { label: 'أصحاب عمل لم يُتصل بهم هذا الشهر', n: uncontactedEmployers.length, tone: 'amber', Icon: UsersIcon, view: 'employers' as ViewKey },
    { label: 'وظائف متاحة بانتظار أول مكالمة', n: uncontactedJobs.length, tone: 'amber', Icon: BriefcaseIcon, view: 'jobs' as ViewKey },
    { label: 'موظفون بلا مكالمات حديثة', n: idleEmployees.length, tone: 'amber', Icon: PhoneIcon, view: 'logs' as ViewKey },
    { label: 'ملاحظات على جودة البيانات', n: qualityTotal, tone: 'violet', Icon: ShieldIcon, view: 'jobs' as ViewKey },
  ].filter((a) => a.n > 0);

  const nameOfEmployer = (id: string | null) => data.employers.find((e) => e.id === id)?.name ?? '—';
  const jobTitleOf = (id: string | null) => data.jobs.find((j) => j.id === id)?.title ?? '';

  const emptyState = (strong: string, sub: string) => (
    <div className="pd-empty">
      <span className="big" aria-hidden><CheckCircleIcon size={26} /></span>
      <strong>{strong}</strong>
      <span className="sub">{sub}</span>
    </div>
  );

  return (
    <div>
      <section className="pd-hero pd-rise">
        <h2>أهلاً بك، {profile.full_name || profile.email}</h2>
        <p>{todayLong}</p>
        <div className="pd-chips">
          <button type="button" className="pd-glass" onClick={() => go('jobs')}>
            <BriefcaseIcon size={15} /> <b>{availableJobs.length}</b> وظيفة متاحة
          </button>
          <button type="button" className="pd-glass" onClick={() => go('logs')}>
            <PhoneIcon size={15} /> <b>{callsThisMonth}</b> مكالمة هذا الشهر
          </button>
          <button type="button" className="pd-glass" onClick={exportWeek}>
            <DownloadIcon size={15} /> تقرير الأسبوع
          </button>
        </div>
      </section>

      <div className="pd-kpis">
        {stats.map((s, i) => (
          <button key={s.lbl} type="button" className={`pd-kpi pd-rise ${s.cls}`} style={{ animationDelay: `${i * 70}ms` }} onClick={() => go(s.view)}>
            <span className={`pd-tile ${s.cls}`} aria-hidden><s.Icon size={23} /></span>
            <span className="pd-kpi-num"><CountUp value={s.n} format={s.money ? fmtMoney : undefined} /></span>
            <span className="pd-kpi-lbl">{s.lbl}</span>
            <span className="pd-kpi-sub">{s.trend && <TrendingUpIcon size={13} />}{s.sub}</span>
          </button>
        ))}
      </div>

      <div className="pd-grid">
        <section className="card pd-card pd-rise" style={{ animationDelay: '140ms' }}>
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><TargetIcon size={19} /></span>
            <h3>مهامي اليوم</h3>
            <span className="pd-count">{todayTasks.length}</span>
            <span className="spacer" />
            <span className="sub">مرتبة بالأولوية</span>
          </div>
          {todayTasks.length === 0 ? emptyState('لا مهام مستحقة اليوم', 'كل شيء منجز — يوم هادئ!') : (
            <>
              {todayTasks.slice(0, 5).map((t) => {
                const emp = t.whatsappEmployerId ? data.employers.find((e) => e.id === t.whatsappEmployerId) ?? null : null;
                const frm = t.formId ? data.forms.find((f) => f.id === t.formId) ?? null : null;
                const jb = t.jobId ? data.jobs.find((j) => j.id === t.jobId) ?? null : null;
                return (
                  <div key={t.id} className="pd-row">
                    <span className={`pd-prio p${t.priority}`}>{t.priority === 1 ? 'فوري' : t.priority === 2 ? 'مهم' : 'متابعة'}</span>
                    <div className="pd-row-main">
                      <strong>{t.title}</strong>
                      <span className="sub">{t.sub}</span>
                    </div>
                    {emp && (
                      <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => onWhatsAppCall({ employerId: emp.id, employer: emp })}>
                        <PhoneIcon size={13} /> واتساب
                      </button>
                    )}
                    <button type="button" className="btn btn-sm" onClick={() => {
                      if (frm) onOpenForm(frm);
                      else if (jb) onOpenJob(jb);
                      else if (t.employerId) go('accounts');
                      else go('logs');
                    }}>فتح</button>
                  </div>
                );
              })}
              {todayTasks.length > 5 && (
                <p className="sub" style={{ marginTop: 10 }}>و{todayTasks.length - 5} مهام أخرى — الباقي يوصلك عبر جرس التنبيهات بالأعلى.</p>
              )}
            </>
          )}
        </section>

        <section className="card pd-card pd-rise" style={{ animationDelay: '210ms' }}>
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={19} /></span>
            <h3>تنبيهات تحتاج انتباهك</h3>
            <span className="spacer" />
            {alerts.length > 0 && <span className="pd-count">{alerts.length}</span>}
          </div>
          {alerts.length === 0 ? emptyState('كل شيء تحت السيطرة', 'لا تنبيهات حالياً — البيانات مكتملة والمتابعات بمكانها.') : (
            alerts.map((a) => (
              <button key={a.label} type="button" className="pd-alert" onClick={() => go(a.view)}>
                <span className={`pd-tile sm soft-${a.tone}`} aria-hidden><a.Icon size={18} /></span>
                <span className="lbl">{a.label}</span>
                <span className={`pd-pill ${a.tone}`}>{a.n}</span>
                <span className="chev" aria-hidden><ChevronLeftIcon size={17} /></span>
              </button>
            ))
          )}
        </section>
      </div>

      <div className="pd-grid2">
        <section className="card pd-card pd-rise" style={{ animationDelay: '280ms' }}>
          <div className="panel-head">
            <span className="panel-ico gold" aria-hidden><WalletIcon size={19} /></span>
            <h3>المالية هذا الشهر</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('accounts')}>قسم الحسابات</button>
          </div>
          <div className="pd-fin-top">
            <div
              className="pd-donut"
              role="img"
              aria-label={finTotal > 0 ? `التحصيلات تمثل ${inPct}% من الحركة المالية هذا الشهر` : 'لا حركة مالية هذا الشهر'}
              style={{ background: finTotal > 0 ? `conic-gradient(var(--green) 0 ${inPct}%, var(--red) ${inPct}% 100%)` : 'var(--surface-2)' }}
            >
              <div className="pd-donut-c">
                <span className="pd-donut-v">{fmtMoney(monthIn - monthOut)}</span>
                <span className="pd-donut-l">الصافي</span>
              </div>
            </div>
            <div className="pd-legend">
              <div className="pd-leg-row"><span className="pd-sw in" aria-hidden /><span>تحصيلات الشهر</span><b>{fmtMoney(monthIn)}</b></div>
              <div className="pd-leg-row"><span className="pd-sw out" aria-hidden /><span>مصروفات الشهر</span><b>{fmtMoney(monthOut)}</b></div>
            </div>
          </div>
          {topEmployerDebt && (
            <div className="pd-debt">
              <span>أكبر دين — {topEmployerDebt.e.name}</span>
              <span className="pd-pill red">{fmtMoney(topEmployerDebt.remaining)}</span>
            </div>
          )}
          {topFormDebt && (
            <div className="pd-debt">
              <span>أكبر مستحق زبون — {topFormDebt.f.applicant_name}</span>
              <span className="pd-pill amber">{fmtMoney(topFormDebt.remaining)}</span>
            </div>
          )}
          {!topEmployerDebt && !topFormDebt && <p className="sub">لا ديون أو مستحقات معلقة حالياً.</p>}
        </section>

        <section className="card pd-card pd-rise" style={{ animationDelay: '350ms' }}>
          <div className="panel-head">
            <span className="panel-ico blue" aria-hidden><PhoneIcon size={19} /></span>
            <h3>أحدث المكالمات</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('logs')}>كل السجلات</button>
          </div>
          <div className="pd-sparkbox">
            <div className="pd-spark-cap"><span>مكالمات آخر 7 أيام</span><b>{weekBars.reduce((a, b) => a + b.count, 0)}</b></div>
            <div className="pd-spark" aria-hidden>
              {weekBars.map((b) => (
                <span
                  key={b.key}
                  className={`pd-spark-bar${b.today ? ' today' : ''}`}
                  style={{ height: `${Math.max(14, Math.round((b.count / weekMax) * 100))}%` }}
                  title={`${b.label}: ${b.count} مكالمة`}
                />
              ))}
            </div>
          </div>
          {recentCalls.length === 0 ? (
            <p className="sub">لا مكالمات مسجلة بعد.</p>
          ) : (
            recentCalls.map((c) => {
              const nm = nameOfEmployer(c.employer_id);
              return (
                <div key={c.id} className="pd-row">
                  <span className={`avatar-init ${avatarClsOf(nm)}`} aria-hidden>{(nm || '؟').trim().charAt(0)}</span>
                  <div className="pd-row-main">
                    <strong>{nm}</strong>
                    <span className="sub">{c.outcome}{jobTitleOf(c.job_id) ? ` · ${jobTitleOf(c.job_id)}` : ''} · {relAge(c.contacted_at)}</span>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
