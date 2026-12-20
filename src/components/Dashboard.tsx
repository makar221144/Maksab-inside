import type { FormRecord, Job, Profile } from '../lib/types';
import { avatarClsOf, callsThisMonthFor, dayKeyOf, downloadCsv, fmtMoney, hasLocation, isThisMonth, monthKey, relAge } from '../lib/utils';
import type { useInternalData } from '../hooks/useInternalData';
import type { ViewKey } from './Header';
import type { CallTarget } from './CallModal';
import {
  AlertIcon, BriefcaseIcon, CheckCircleIcon, ChevronLeftIcon, ClockIcon, DownloadIcon,
  FileTextIcon, MegaphoneIcon, PhoneIcon, ShieldIcon, TargetIcon, UsersIcon, WalletIcon,
} from './icons';
import { buildTodayTasks } from '../lib/tasks';
import { employerTotals, formBalance } from './Accounts';
import { promoterBalance } from '../lib/promoters';

type Api = ReturnType<typeof useInternalData>;

/**
 * Overview (النظرة العامة) — intentionally short and calm:
 * greeting, 4 key stat cards, today's tasks, one unified alerts card,
 * and a compact finance + recent-calls row. Detail lives in each section.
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
  const promotersDue = data.promoters.reduce((a, pr) => { const b = promoterBalance(pr.id, data.promoterLedger); return a + (b > 0 ? b : 0); }, 0);
  const topEmployerDebt = data.employers
    .map((e) => ({ e, remaining: employerTotals(e.id, data.charges, data.payments).remaining }))
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)[0] ?? null;
  const topFormDebt = data.forms
    .map((f) => ({ f, remaining: formBalance(f, data.payments).remaining }))
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)[0] ?? null;

  const weekStats = {
    calls: data.callLogs.filter((c) => c.contacted_at >= sevenDaysAgoIso).length,
    forms: data.forms.filter((f) => f.created_at >= sevenDaysAgoIso).length,
    opps: data.opportunities.filter((o) => o.created_at >= sevenDaysAgoIso).length,
    jobs: data.jobs.filter((j) => j.created_at >= sevenDaysAgoIso).length,
  };
  const exportWeek = () => downloadCsv(`weekly-report-${todayKey}.csv`, [
    { المؤشر: 'مكالمات مسجلة (آخر 7 أيام)', العدد: weekStats.calls },
    { المؤشر: 'استمارات جديدة', العدد: weekStats.forms },
    { المؤشر: 'فرص مسندة', العدد: weekStats.opps },
    { المؤشر: 'وظائف جديدة', العدد: weekStats.jobs },
    { المؤشر: 'متابعات مستحقة الآن', العدد: dueFollowUps.length },
    { المؤشر: 'وظائف متاحة الآن', العدد: availableJobs.length },
  ]);

  const stats = [
    { n: availableJobs.length, lbl: 'وظائف متاحة الآن', cls: 'gold', Icon: BriefcaseIcon, view: 'jobs' as ViewKey, money: false },
    { n: newForms.length, lbl: 'استمارات جديدة', cls: 'blue', Icon: FileTextIcon, view: 'forms' as ViewKey, money: false },
    { n: dueFollowUps.length, lbl: 'متابعات مستحقة اليوم', cls: 'red', Icon: ClockIcon, view: 'forms' as ViewKey, money: false },
    { n: promotersDue, lbl: 'مستحقات مروجين معلقة', cls: 'violet', Icon: MegaphoneIcon, view: 'promoters' as ViewKey, money: true },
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
    <div className="ov-empty">
      <span className="big" aria-hidden><CheckCircleIcon size={26} /></span>
      <strong>{strong}</strong>
      <span className="sub">{sub}</span>
    </div>
  );

  return (
    <div className="ov-wrap">
      <div className="ov-head">
        <div>
          <h2>أهلاً بك، {profile.full_name || profile.email}</h2>
          <p>{todayLong} · <b>{availableJobs.length}</b> وظيفة متاحة · <b>{callsThisMonth}</b> مكالمة هذا الشهر</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={exportWeek}>
          <DownloadIcon size={15} /> تقرير الأسبوع
        </button>
      </div>

      <div className="ov-stats">
        {stats.map((s) => (
          <button key={s.lbl} type="button" className="ov-stat" onClick={() => go(s.view)}>
            <span className={`ov-ic ${s.cls}`} aria-hidden><s.Icon size={22} /></span>
            <span className="num">{s.money ? fmtMoney(s.n) : s.n}</span>
            <span className="lbl">{s.lbl}</span>
          </button>
        ))}
      </div>

      <div className="ov-grid">
        <section className="card ov-card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><TargetIcon size={19} /></span>
            <h3>مهامي اليوم</h3>
            <span className="ov-count">{todayTasks.length}</span>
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
                  <div key={t.id} className="ov-row">
                    <span className={`ov-dot p${t.priority}`} title={t.priority === 1 ? 'فوري' : t.priority === 2 ? 'مهم' : 'متابعة'} aria-hidden />
                    <div className="ov-row-main">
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

        <section className="card ov-card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={19} /></span>
            <h3>تنبيهات تحتاج انتباهك</h3>
            <span className="spacer" />
            {alerts.length > 0 && <span className="ov-count">{alerts.length}</span>}
          </div>
          {alerts.length === 0 ? emptyState('كل شيء تحت السيطرة', 'لا تنبيهات حالياً — البيانات مكتملة والمتابعات بمكانها.') : (
            alerts.map((a) => (
              <button key={a.label} type="button" className="ov-alert" onClick={() => go(a.view)}>
                <span className={`ov-ic sm ${a.tone}`} aria-hidden><a.Icon size={18} /></span>
                <span className="lbl">{a.label}</span>
                <span className={`ov-pill ${a.tone}`}>{a.n}</span>
                <span className="chev" aria-hidden><ChevronLeftIcon size={17} /></span>
              </button>
            ))
          )}
        </section>
      </div>

      <div className="ov-grid2">
        <section className="card ov-card">
          <div className="panel-head">
            <span className="panel-ico gold" aria-hidden><WalletIcon size={19} /></span>
            <h3>المالية هذا الشهر</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('accounts')}>قسم الحسابات</button>
          </div>
          <div className="ov-fin">
            <div className="ov-fin-cell">
              <span className="v acc-amount-in">{fmtMoney(monthIn)}</span>
              <span className="l">تحصيلات الشهر</span>
            </div>
            <div className="ov-fin-cell">
              <span className="v acc-amount-out">{fmtMoney(monthOut)}</span>
              <span className="l">مصروفات الشهر</span>
            </div>
            <div className="ov-fin-cell">
              <span className={`v ${monthIn - monthOut >= 0 ? 'acc-amount-in' : 'acc-amount-out'}`}>{fmtMoney(monthIn - monthOut)}</span>
              <span className="l">الصافي</span>
            </div>
          </div>
          {topEmployerDebt && (
            <div className="ov-debt">
              <span>أكبر دين — {topEmployerDebt.e.name}</span>
              <span className="ov-pill red">{fmtMoney(topEmployerDebt.remaining)}</span>
            </div>
          )}
          {topFormDebt && (
            <div className="ov-debt">
              <span>أكبر مستحق زبون — {topFormDebt.f.applicant_name}</span>
              <span className="ov-pill amber">{fmtMoney(topFormDebt.remaining)}</span>
            </div>
          )}
          {!topEmployerDebt && !topFormDebt && <p className="sub">لا ديون أو مستحقات معلقة حالياً.</p>}
        </section>

        <section className="card ov-card">
          <div className="panel-head">
            <span className="panel-ico blue" aria-hidden><PhoneIcon size={19} /></span>
            <h3>أحدث المكالمات</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('logs')}>كل السجلات</button>
          </div>
          {recentCalls.length === 0 ? (
            <p className="sub">لا مكالمات مسجلة بعد.</p>
          ) : (
            recentCalls.map((c) => {
              const nm = nameOfEmployer(c.employer_id);
              return (
                <div key={c.id} className="ov-row">
                  <span className={`avatar-init ${avatarClsOf(nm)}`} aria-hidden>{(nm || '؟').trim().charAt(0)}</span>
                  <div className="ov-row-main">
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
