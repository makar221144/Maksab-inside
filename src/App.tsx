import { useCallback, useEffect, useRef, useState } from 'react';
import type { Employer, FormRecord, Job, Profile, Promoter } from './lib/types';
import { supabase } from './lib/supabase';
import { useInternalData } from './hooks/useInternalData';
import { fmtDate, fmtMoney, hasLocation, mapsUrl, nowIso, phoneDigits, remainingOf, uid, whatsappUrl } from './lib/utils';
import { Header, type ViewKey } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { SettingsView } from './components/Settings';
import { PromotersView } from './components/Promoters';
import { PromoterPortal } from './components/PromoterPortal';
import { Badge } from './components/ui';
import { buildTodayTasks, type TodayTask } from './lib/tasks';
import { JobsView, jobToQr } from './components/Jobs';
import { EmployersView } from './components/Employers';
import { FormsView, attachmentsOf, formToQr } from './components/Forms';
import { LogsView } from './components/Logs';
import { AccountsView, boxNameOf, formBalance, type AccountPreset, type ReceiptPrintData, type ReportPrintData, type StatementPrintData } from './components/Accounts';
import { CallModal, type CallTarget } from './components/CallModal';
import { QrModal, qrText, type QrPayload } from './components/QrModal';
import { QrImage } from './components/QrCode';
import { LoginScreen } from './components/Login';
import { Modal } from './components/ui';
import { createPortal } from 'react-dom';

const DEMO_PROFILE_KEY = 'maksab.demo.profile.v1';
const THEME_KEY = 'maksab.theme.v1';

const DEMO_PROFILES: Record<'manager' | 'employee', Profile> = {
  manager: {
    id: 'demo-manager-0000-0000-0000-000000000001', email: 'manager@maksab.demo',
    full_name: 'مدير النظام', role: 'manager', is_active: true,
  },
  employee: {
    id: 'demo-employee-0000-0000-0000-000000000002', email: 'employee@maksab.demo',
    full_name: 'أحمد الموظف', role: 'employee', is_active: true,
  },
};

type PrintState =
  | { type: 'qr'; payload: QrPayload }
  | { type: 'form'; form: FormRecord }
  | { type: 'stickers'; jobs: Job[] }
  | { type: 'receipt'; receipt: ReceiptPrintData }
  | { type: 'statement'; statement: StatementPrintData }
  | { type: 'report'; report: ReportPrintData }
  | null;

export default function App() {
  const api = useInternalData();
  useEffect(() => { if (api.loadError) setLoadDismissed(false); }, [api.loadError]);
  const { data, demoMode } = api;
  const [profile, setProfile] = useState<Profile | null>(() => {
    try {
      const raw = localStorage.getItem(DEMO_PROFILE_KEY);
      return raw ? (JSON.parse(raw) as Profile) : null;
    } catch { return null; }
  });
  const [authBusy, setAuthBusy] = useState(false);
  const [loadDismissed, setLoadDismissed] = useState(false);
  const [view, setView] = useState<ViewKey>('dashboard');
  const [theme, setTheme] = useState<string>(() => localStorage.getItem(THEME_KEY) || 'light');
  const [callTarget, setCallTarget] = useState<CallTarget | null>(null);
  const [qrPayload, setQrPayload] = useState<QrPayload | null>(null);
  const [phoneSearch, setPhoneSearch] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [jobCreateNonce, setJobCreateNonce] = useState(0);
  const [empCreateNonce, setEmpCreateNonce] = useState(0);
  const [formCreateNonce, setFormCreateNonce] = useState(0);
  const [promoterCreateNonce, setPromoterCreateNonce] = useState(0);
  const openFormDeep = (f: FormRecord) => { setFocusFormId(f.id); setView('forms'); };
  const openJobDeep = (j: Job) => { setFocusJobId(j.id); setView('jobs'); };
  const openEmployerDeep = (e: Employer) => { setFocusEmployerId(e.id); setView('employers'); };
  const openPromoterDeep = (pr: Promoter) => { setFocusPromoterId(pr.id); setView('promoters'); };
  const [accountPreset, setAccountPreset] = useState<AccountPreset | null>(null);
  const [focusJobId, setFocusJobId] = useState<string | null>(null);
  const [jobPresetEmployer, setJobPresetEmployer] = useState<Employer | null>(null);
  const [focusEmployerId, setFocusEmployerId] = useState<string | null>(null);
  const [focusFormId, setFocusFormId] = useState<string | null>(null);
  const [focusPromoterId, setFocusPromoterId] = useState<string | null>(null);
  const [showSyncDetails, setShowSyncDetails] = useState(false);
  const [printState, setPrintState] = useState<PrintState>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  /* theme */
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ }
  }, [theme]);

  /* ---------------- Supabase auth ---------------- */
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    const applySession = async (userId: string, email: string) => {
      try {
        const { data: row, error } = await supabase!
          .from('internal_profiles').select('*').eq('id', userId).maybeSingle();
        if (!live) return;
        if (row) { setProfile(row as Profile); return; }
        if (error) throw error;
        const fresh: Profile = {
          id: userId, email, full_name: email.split('@')[0] || email,
          role: 'employee', is_active: true,
        };
        const { error: insErr } = await supabase!
          .from('internal_profiles')
          .insert({ id: fresh.id, email: fresh.email, full_name: fresh.full_name, role: 'employee' });
        if (insErr) console.warn('[maksab] profile insert failed', insErr);
        if (live) setProfile(fresh);
      } catch (e) {
        console.warn('[maksab] profile load failed (run migration_internal.sql?)', e);
        if (live) {
          setProfile({
            id: userId, email, full_name: email.split('@')[0] || email, role: 'employee', is_active: true,
          });
        }
      }
    };
    supabase.auth.getSession().then(({ data: s }) => {
      const u = s.session?.user;
      if (u && live) void applySession(u.id, u.email ?? '');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      if (u) void applySession(u.id, u.email ?? '');
      else if (live) setProfile((p) => (demoMode ? p : null));
    });
    return () => { live = false; sub.subscription.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const supabaseLogin = async (email: string, password: string): Promise<string> => {
    if (!supabase) return 'Supabase غير مضبوط في متغيرات البيئة';
    setAuthBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setAuthBusy(false);
    if (error) return error.message === 'Invalid login credentials' ? 'بيانات الدخول غير صحيحة' : error.message;
    return '';
  };

  const demoLogin = (role: 'manager' | 'employee') => {
    const p = DEMO_PROFILES[role];
    try { localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
    setProfile(p);
    notify(`تم الدخول التجريبي كـ ${role === 'manager' ? 'مدير' : 'موظف'}`);
  };

  const logout = async () => {
    if (supabase && !demoMode) { try { await supabase.auth.signOut(); } catch { /* ignore */ } }
    try { localStorage.removeItem(DEMO_PROFILE_KEY); } catch { /* ignore */ }
    setProfile(null);
    setView('dashboard');
  };

  /* ---------------- QR lookup & print ---------------- */
  const qrLookup = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 9 && /^[+0-9\s-]+$/.test(raw.trim())) { setGlobalSearchQuery(raw.trim()); setPhoneSearch(digits); return; }
    if (raw.trim().length >= 2 && !/^(job-|frm-)/i.test(raw.trim())) { setGlobalSearchQuery(raw.trim()); setPhoneSearch(raw.trim()); return; }
    const code = raw.trim().toUpperCase();
    const job = data.jobs.find((j) => j.job_code.toUpperCase() === code);
    if (job) { setQrPayload(jobToQr(job)); return; }
    const form = data.forms.find((f) => f.form_code.toUpperCase() === code);
    if (form) { setQrPayload(formToQr(form)); return; }
    // also allow scanning the full QR text payload
    const job2 = data.jobs.find((j) => qrText(jobToQr(j)).toUpperCase().includes(code));
    if (job2) { setQrPayload(jobToQr(job2)); return; }
    const form2 = data.forms.find((f) => qrText(formToQr(f)).toUpperCase().includes(code));
    if (form2) { setQrPayload(formToQr(form2)); return; }
    notify(`لا يوجد سجل بالرمز «${raw}» — تأكد من الكود أو أن البيانات مزامنة`, false);
  };

  const doPrint = (p: QrPayload) => {
    setPrintState({ type: 'qr', payload: p });
    window.setTimeout(() => window.print(), 700);
  };
  const whatsappCall = (target: CallTarget, customText?: string, customNote?: string) => {
    if (!profile) return;
    const job = target.job ?? (target.jobId ? data.jobs.find((j) => j.id === target.jobId) ?? null : null);
    const employer = target.employer
      ?? (target.employerId ? data.employers.find((e) => e.id === target.employerId) ?? null : null)
      ?? (job?.employer_id ? data.employers.find((e) => e.id === job.employer_id) ?? null : null);
    const form = target.form ?? (target.formId ? data.forms.find((f) => f.id === target.formId) ?? null : null);
    const phone = form ? form.phone : (employer?.phone || job?.employer_phone || '');
    const url = whatsappUrl(phone, customText ?? (job ? `السلام عليكم، بخصوص وظيفة «${job.title}» (${job.job_code})` : form ? `السلام عليكم ${form.applicant_name}، معك فريق مكسب للتوظيف بخصوص استمارتك (${form.form_code})` : undefined));
    if (!url) {
      if (form) {
        notify('لا يوجد رقم هاتف صالح للزبون — تحقق من الرقم بالاستمارة', false);
        return;
      }
      notify('لا يوجد رقم هاتف صالح لهذا صاحب العمل — سجّل المكالمة يدوياً', false);
      setCallTarget(target);
      return;
    }
    window.open(url, '_blank', 'noopener');
    const when = nowIso();
    api.addCallLog({
      id: uid(),
      employer_id: employer?.id ?? job?.employer_id ?? null,
      job_id: job?.id ?? null,
      form_id: form?.id ?? null,
      caller_id: profile.id.startsWith('demo-') ? null : profile.id,
      caller_name: profile.full_name || profile.email,
      contacted_at: when,
      outcome: 'تواصل واتساب',
      notes: customNote ?? (form ? `فتح محادثة واتساب مع الزبون ${form.form_code} — ${form.applicant_name}` : job ? `فتح محادثة واتساب بخصوص ${job.job_code} — ${job.title}` : 'فتح محادثة واتساب مع صاحب العمل'),
      created_at: when,
      updated_at: when,
    }, profile);
    notify('تم فتح واتساب وتسجيل المكالمة بالسجلات');
  };

  const doPrintForm = (f: FormRecord) => {
    setPrintState({ type: 'form', form: f });
    window.setTimeout(() => window.print(), 250);
  };
  const printStickers = (jobs: Job[]) => {
    setPrintState({ type: 'stickers', jobs });
    window.setTimeout(() => window.print(), 400);
  };
  const printReceipt = (r: ReceiptPrintData) => { setPrintState({ type: 'receipt', receipt: r }); window.setTimeout(() => window.print(), 300); };
  const printStatement = (st: StatementPrintData) => { setPrintState({ type: 'statement', statement: st }); window.setTimeout(() => window.print(), 300); };
  const printReport = (r: ReportPrintData) => { setPrintState({ type: 'report', report: r }); window.setTimeout(() => window.print(), 300); };
  const payForForm = (f: FormRecord) => { setAccountPreset({ kind: 'form', formId: f.id }); setView('accounts'); };
  const payForEmployer = (e: { id: string }) => { setAccountPreset({ kind: 'employer', employerId: e.id }); setView('accounts'); };
  const chargeForEmployer = (e: { id: string }) => { setAccountPreset({ kind: 'employer', employerId: e.id, charge: true }); setView('accounts'); };
  const openJobFromEmployer = (j: Job) => { setFocusJobId(j.id); setView('jobs'); };
  const addJobForEmployer = (e: Employer) => { setJobPresetEmployer(e); setView('jobs'); };
  const openStatementForEmployer = (e: Employer) => { setAccountPreset({ kind: 'employer', employerId: e.id, statement: true }); setView('accounts'); };

  /* deep link from a scanned job QR (#job=<9-char code>) -> open printable sheet */
  useEffect(() => {
    if (!profile || api.loading) return;
    const m = window.location.hash.match(/^#job=(.+)$/);
    if (!m) return;
    const code = decodeURIComponent(m[1]).trim().toUpperCase();
    const job = data.jobs.find((j) => j.job_code.toUpperCase() === code);
    if (!job) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setView('jobs');
    doPrint(jobToQr(job));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, api.loading, data.jobs]);

  // Public promoter self-service page (#promoter) — no login required.
  const isPromoterPortal = window.location.hash === '#promoter' || window.location.search.includes('promoter');
  if (isPromoterPortal) {
    return <PromoterPortal data={data} />;
  }

  if (!profile) {
    return (
      <LoginScreen
        demoMode={demoMode}
        onSupabaseLogin={supabaseLogin}
        onDemoLogin={demoLogin}
        busy={authBusy}
      />
    );
  }

  const syncErrors = api.pending.filter((p) => p.lastError && !p.dead);
  const deadOps = api.pending.filter((p) => p.dead);
  const phoneMatchForms = phoneSearch
    ? data.forms.filter((f) => !f.archived_at && (phoneDigits(f.phone).includes(phoneSearch) || phoneDigits(f.phone2).includes(phoneSearch)))
    : [];
  const phoneMatchEmployers = phoneSearch
    ? data.employers.filter((e) => phoneDigits(e.phone).includes(phoneSearch) || phoneDigits(e.phone2).includes(phoneSearch))
    : [];
  const phoneMatchCalls = phoneSearch
    ? data.callLogs.filter((c) => phoneMatchEmployers.some((e) => e.id === c.employer_id)).slice(0, 5)
    : [];

  // NOTE: plain computation (not useMemo) — this sits after the `if (!profile)`
  // early return, so no Hooks may be called here.
  const todayAlerts = api.loading ? [] : buildTodayTasks(data);

  const openTaskDeep = (t: TodayTask) => {
    if (t.formId) { const f = data.forms.find((x) => x.id === t.formId); if (f) { openFormDeep(f); return; } }
    if (t.jobId) { const j = data.jobs.find((x) => x.id === t.jobId); if (j) { openJobDeep(j); return; } }
    if (t.employerId) { const e = data.employers.find((x) => x.id === t.employerId); if (e) { openEmployerDeep(e); return; } }
    setView('logs');
  };

  const handleQuickAdd = (kind: 'job' | 'form' | 'employer' | 'call' | 'promoter') => {
    if (kind === 'job') { setView('jobs'); setJobCreateNonce((n) => n + 1); }
    else if (kind === 'employer') { setView('employers'); setEmpCreateNonce((n) => n + 1); }
    else if (kind === 'form') { setView('forms'); setFormCreateNonce((n) => n + 1); }
    else if (kind === 'promoter') { setView('promoters'); setPromoterCreateNonce((n) => n + 1); }
    else { setCallTarget({}); }
  };

  return (
    <div className="app-shell">
      <Header
        profile={profile}
        view={view}
        setView={setView}
        syncState={api.syncState}
        pendingCount={api.pendingCount}
        online={api.online}
        onSync={() => { void api.syncNow().then(() => notify('تمت محاولة المزامنة')); }}
        onLogout={() => void logout()}
        onQrLookup={qrLookup}
        alerts={todayAlerts}
        onOpenTask={openTaskDeep}
        onQuickAdd={handleQuickAdd}
        theme={theme}
        toggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        demoMode={demoMode}
      />

      <main className="main">
        {api.loadError && !loadDismissed && (
          <div className="alert alert-error no-print" role="alert">
            {api.loadError}{' '}
            <button type="button" className="btn btn-sm" onClick={() => void api.reload()}>إعادة محاولة الاتصال</button>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setLoadDismissed(true)}>إخفاء</button>
          </div>
        )}
        {deadOps.length > 0 && (
          <div className="alert alert-amber no-print" role="alert">
            <strong>توقفت {deadOps.length} عملية عن المزامنة نهائياً.</strong>{' '}
            <span className="sub">السيرفر يرفضها كل مرة — راجع التفاصيل ثم احذفها من الطابور أو أعد المحاولة.</span>{' '}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setShowSyncDetails((v) => !v)} aria-expanded={showSyncDetails}>
              {showSyncDetails ? 'إخفاء التفاصيل' : 'التفاصيل والحل'}
            </button>
            {showSyncDetails && (
              <ul className="sync-error-list">
                {deadOps.map((op) => (
                  <li key={op.opId}>
                    <span className="mono sync-err-table" dir="ltr">{op.table}</span>
                    <span className="sync-dead-tag">متوقفة</span>
                    <span className="sync-err-msg">{op.lastError}</span>
                    {op.deadReason && <span className="sync-err-reason">{op.deadReason}</span>}
                    <button
                      type="button" className="btn btn-sm"
                      onClick={() => { void api.retrySyncOp(op.opId); notify('جارٍ إعادة محاولة العملية'); }}
                    >
                      إعادة محاولة
                    </button>
                    <button
                      type="button" className="btn btn-sm btn-danger"
                      onClick={() => { void api.discardSyncOp(op.opId); notify('تم حذف العملية المتوقفة من الطابور'); }}
                    >
                      حذف من الطابور
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {syncErrors.length > 0 && (
          <div className="alert alert-error no-print" role="alert">
            <strong>فشلت مزامنة {syncErrors.length} عملية.</strong>{' '}
            <button type="button" className="btn btn-sm" onClick={() => void api.syncNow()}>إعادة المحاولة</button>{' '}
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setShowSyncDetails((v) => !v)} aria-expanded={showSyncDetails}>
              {showSyncDetails ? 'إخفاء التفاصيل' : 'التفاصيل والحل'}
            </button>
            {showSyncDetails && (
              <ul className="sync-error-list">
                {syncErrors.map((op) => (
                  <li key={op.opId}>
                    <span className="mono sync-err-table" dir="ltr">{op.table}</span>
                    <span className="sync-err-msg">{op.lastError}</span>
                    <span className="sub">({op.attempts} محاولة)</span>{' '}
                    <button
                      type="button" className="btn btn-sm btn-danger"
                      onClick={() => { void api.discardSyncOp(op.opId); notify('تم حذف العملية الفاشلة من طابور المزامنة'); }}
                    >
                      حذف من الطابور
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {demoMode && (
          <div className="alert no-print">
            وضع تجريبي — البيانات محلية على هذا الجهاز فقط.
          </div>
        )}

        {api.loading ? (
          <div className="spinner" aria-label="جاري التحميل" />
        ) : view === 'dashboard' ? (
          <Dashboard
            api={api} profile={profile} go={setView}
            onWhatsAppCall={whatsappCall}
            onOpenJob={openJobDeep} onOpenForm={openFormDeep}
            openQrJob={(id) => { const j = data.jobs.find((x) => x.id === id); if (j) setQrPayload(jobToQr(j)); }}
            openQrForm={(id) => { const f = data.forms.find((x) => x.id === id); if (f) setQrPayload(formToQr(f)); }}
          />
        ) : view === 'jobs' ? (
          <JobsView api={api} profile={profile} openCall={setCallTarget} onWhatsAppCall={whatsappCall} openQr={setQrPayload} printStickers={printStickers} printForm={doPrintForm} focusJobId={focusJobId} onFocusConsumed={() => setFocusJobId(null)} jobPresetEmployer={jobPresetEmployer} onJobPresetConsumed={() => setJobPresetEmployer(null)} createNonce={jobCreateNonce} onCreateConsumed={() => setJobCreateNonce(0)} notify={notify} />
        ) : view === 'employers' ? (
          <EmployersView api={api} profile={profile} openCall={setCallTarget} onWhatsAppCall={whatsappCall} onRegisterPayment={payForEmployer} onAddCharge={chargeForEmployer} onOpenAccounts={() => setView('accounts')} onOpenJob={openJobFromEmployer} onAddJobFor={addJobForEmployer} onOpenStatement={openStatementForEmployer} focusEmployerId={focusEmployerId} onFocusConsumed={() => setFocusEmployerId(null)} createNonce={empCreateNonce} onCreateConsumed={() => setEmpCreateNonce(0)} notify={notify} />
        ) : view === 'forms' ? (
          <FormsView api={api} profile={profile} openQr={setQrPayload} printForm={doPrintForm} onRegisterPayment={payForForm} onWhatsAppForm={(f, text, note) => whatsappCall({ form: f, formId: f.id }, text, note)} focusFormId={focusFormId} onFocusConsumed={() => setFocusFormId(null)} createNonce={formCreateNonce} onCreateConsumed={() => setFormCreateNonce(0)} notify={notify} />
        ) : view === 'promoters' ? (
          <PromotersView api={api} profile={profile} notify={notify} onOpenForm={openFormDeep} focusPromoterId={focusPromoterId} onFocusConsumed={() => setFocusPromoterId(null)} createNonce={promoterCreateNonce} onCreateConsumed={() => setPromoterCreateNonce(0)} />
        ) : view === 'accounts' ? (
          <AccountsView api={api} profile={profile} preset={accountPreset} onPresetConsumed={() => setAccountPreset(null)} onPrintReceipt={printReceipt} onPrintStatement={printStatement} onPrintReport={printReport} notify={notify} />
        ) : view === 'settings' ? (
          <SettingsView api={api} profile={profile} go={setView} notify={notify} />
        ) : (
          <LogsView api={api} profile={profile} openCall={setCallTarget} onWhatsAppCall={whatsappCall} onOpenEmployer={(e) => { setFocusEmployerId(e.id); setView('employers'); }} onOpenJob={(j) => { setFocusJobId(j.id); setView('jobs'); }} onOpenForm={(f) => { setFocusFormId(f.id); setView('forms'); }} notify={notify} />
        )}
      </main>

      <footer className="footer no-print">
        مكسب — الإدارة الداخلية · أوفلاين ويُزامن تلقائياً
      </footer>

      {callTarget && (
        <CallModal api={api} profile={profile} target={callTarget} onClose={() => setCallTarget(null)} notify={notify} />
      )}
      {qrPayload && (
        <QrModal payload={qrPayload} onClose={() => setQrPayload(null)} onPrint={doPrint} />
      )}

      {phoneSearch && (
        <Modal title="بحث شامل" onClose={() => setPhoneSearch(null)} wide>
          <div className="gs-search">
            <input
              autoFocus value={globalSearchQuery}
              placeholder="ابحث بالاسم أو رقم الهاتف أو الكود…"
              onChange={(e) => {
                const v = e.target.value;
                setGlobalSearchQuery(v);
                const d = v.replace(/\D/g, '');
                setPhoneSearch(d.length >= 4 ? d : (v.trim() || ' '));
              }}
            />
          </div>
          {(() => {
            const q = globalSearchQuery.trim().toLowerCase();
            const qd = q.replace(/\D/g, '');
            const hit = (name: string, code: string, phone?: string | null) =>
              (q.length >= 2 && name.toLowerCase().includes(q)) ||
              (q.length >= 2 && code.toLowerCase().includes(q)) ||
              (qd.length >= 4 && (phone ?? '').replace(/\D/g, '').includes(qd));
            const allForms = data.forms.filter((f) => !f.archived_at && (phoneMatchForms.includes(f) || hit(f.applicant_name, f.form_code, f.phone) || (f.phone2 ? hit(f.applicant_name, f.form_code, f.phone2) : false)));
            const allEmps = data.employers.filter((e) => phoneMatchEmployers.includes(e) || hit(e.name, '', e.phone));
            const jobHits = data.jobs.filter((j) => hit(j.title, j.job_code, j.employer_phone ?? '') || hit(j.employer_name, '', j.employer_phone ?? ''));
            const promoterHits = data.promoters.filter((p) => hit(p.name, p.code, p.phone));
            const callHits = data.callLogs.filter((c) => {
              const empN = c.employer_id ? (data.employers.find((e) => e.id === c.employer_id)?.name ?? '') : '';
              const jobT = c.job_id ? (data.jobs.find((j) => j.id === c.job_id)?.title ?? '') : '';
              const formN = c.form_id ? (data.forms.find((f) => f.id === c.form_id)?.applicant_name ?? '') : '';
              return hit(empN, '', '') || hit(jobT, '', '') || hit(formN, '', '') || hit(c.notes ?? '', '', '') || hit(c.outcome, '', '');
            });
            if (allForms.length === 0 && allEmps.length === 0 && jobHits.length === 0 && promoterHits.length === 0 && callHits.length === 0) {
              return <p className="sub">لا نتائج — جرّب اسماً أو رقماً مختلفاً.</p>;
            }
            return (
              <>
                {allForms.length > 0 && (
                  <>
                    <h4 className="section-title">الاستمارات ({allForms.length})</h4>
                    <div className="list-stack">
                      {allForms.map((f) => (
                        <button key={f.id} type="button" className="mini-card row-between gs-row" onClick={() => { openFormDeep(f); setPhoneSearch(null); }} style={{ textAlign: 'start' }}>
                          <span><span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong>{f.phone ? ` · ${f.phone}` : ''} · متبقي {remainingOf(f)}</span>
                          <Badge tone="blue">{f.status}</Badge>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {allEmps.length > 0 && (
                  <>
                    <h4 className="section-title">أصحاب العمل ({allEmps.length})</h4>
                    <div className="list-stack">
                      {allEmps.map((e) => (
                        <button key={e.id} type="button" className="mini-card row-between gs-row" onClick={() => { openEmployerDeep(e); setPhoneSearch(null); }} style={{ textAlign: 'start' }}>
                          <span><strong>{e.name}</strong>{e.phone ? ` · ${e.phone}` : ''}</span>
                          <Badge tone="violet">{e.area || 'صاحب عمل'}</Badge>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {jobHits.length > 0 && (
                  <>
                    <h4 className="section-title">الوظائف ({jobHits.length})</h4>
                    <div className="list-stack">
                      {jobHits.map((j) => (
                        <button key={j.id} type="button" className="mini-card row-between gs-row" onClick={() => { openJobDeep(j); setPhoneSearch(null); }} style={{ textAlign: 'start' }}>
                          <span><span className="mono">{j.job_code}</span> — <strong>{j.title}</strong></span>
                          <Badge tone={j.status === 'متاحة' ? 'green' : 'gray'}>{j.status}</Badge>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {promoterHits.length > 0 && (
                  <>
                    <h4 className="section-title">المروجون ({promoterHits.length})</h4>
                    <div className="list-stack">
                      {promoterHits.map((p) => (
                        <button key={p.id} type="button" className="mini-card row-between gs-row" onClick={() => { openPromoterDeep(p); setPhoneSearch(null); }} style={{ textAlign: 'start' }}>
                          <span><span className="mono">{p.code}</span> — <strong>{p.name}</strong>{p.phone ? ` · ${p.phone}` : ''}</span>
                          <Badge tone={p.is_active ? 'green' : 'gray'}>{p.is_active ? 'نشط' : 'معطّل'}</Badge>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {callHits.length > 0 && (
                  <>
                    <h4 className="section-title">المكالمات ({callHits.length})</h4>
                    <div className="list-stack">
                      {callHits.slice(0, 8).map((c) => (
                        <button key={c.id} type="button" className="mini-card row-between gs-row" onClick={() => { setView('logs'); setPhoneSearch(null); }} style={{ textAlign: 'start' }}>
                          <span><strong>{(c.employer_id ? data.employers.find((e) => e.id === c.employer_id)?.name : '') || (c.job_id ? data.jobs.find((j) => j.id === c.job_id)?.title : '') || (c.form_id ? data.forms.find((f) => f.id === c.form_id)?.applicant_name : '') || 'مكالمة'}</strong> · {c.outcome}</span>
                          <Badge tone="blue">{fmtDate(c.contacted_at)}</Badge>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            );
          })()}
        </Modal>
      )}
      {toast && (
        <div className={`toast no-print ${toast.ok ? 'toast-ok' : 'toast-error'}`} role="status">{toast.msg}</div>
      )}

      {/* ---- print-only sheets (portaled so ONLY the sheet prints) ---- */}
      {createPortal(
        <div className="print-area" aria-hidden>
          {printState?.type === 'stickers' && (
            <div className="print-sheet">
              <div className="print-head">
                <div>
                  <div className="print-brand">مكسب — ملصقات وظائف</div>
                  <div className="print-sub">شركة التوظيف · نظام الإدارة الداخلية</div>
                </div>
                <div className="print-code">{printState.jobs.length} ملصقات</div>
              </div>
              <div className="sticker-grid">
                {printState.jobs.map((j) => (
                  <div key={j.id} className="sticker">
                    <QrImage value={qrText(jobToQr(j))} size={92} />
                    <div className="sticker-info">
                      <strong>{j.title}</strong>
                      <span className="mono">{j.job_code}</span>
                      <span>{j.salary_text || '—'}</span>
                      <span>{j.employer_name || '—'} · {j.area || '—'}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="print-foot">امسح ملصق الوظيفة لفتح صفحة طباعتها · مكسب — الإدارة الداخلية</p>
            </div>
          )}
          {printState?.type === 'receipt' && (() => {
            const r = printState.receipt;
            const pay = r.payment;
            return (
              <div className="print-sheet receipt-sheet">
                <div className="print-head">
                  <div>
                    <div className="print-brand">مكسب — وصل قبض</div>
                    <div className="print-sub">شركة التوظيف · نظام الإدارة الداخلية</div>
                  </div>
                  <div className="print-code">{pay.receipt_no > 0 ? `#${pay.receipt_no}` : 'وصل قبض'}</div>
                </div>
                <div className="receipt-amount">{fmtMoney(Number(pay.amount))}</div>
                <dl className="print-kv">
                  <div className="kv-item span2"><dt>استلمنا من</dt><dd>{r.payerLabel}</dd></div>
                  <div className="kv-item span2"><dt>لقاء</dt><dd>{r.forLabel}</dd></div>
                  <div className="kv-item"><dt>طريقة الدفع</dt><dd>{pay.method}</dd></div>
                  <div className="kv-item"><dt>الصندوق</dt><dd>{boxNameOf(data, pay.cashbox_id)}</dd></div>
                  <div className="kv-item"><dt>التاريخ</dt><dd>{fmtDate(pay.paid_at)}</dd></div>
                  <div className="kv-item"><dt>استلمها</dt><dd>{pay.received_by_name || '—'}</dd></div>
                  {pay.notes && <div className="kv-item span2"><dt>ملاحظات</dt><dd>{pay.notes}</dd></div>}
                </dl>
                <div className="receipt-foot">
                  <QrImage value={`وصل قبض #${pay.receipt_no} — مكسب\nالمبلغ: ${fmtMoney(Number(pay.amount))}\nمن: ${r.payerLabel}\nلقاء: ${r.forLabel}\nالتاريخ: ${fmtDate(pay.paid_at)}`} size={96} />
                  <p className="print-foot">شكراً لتعاملكم مع مكسب · تاريخ الطباعة: {fmtDate(new Date().toISOString())}</p>
                </div>
              </div>
            );
          })()}
          {printState?.type === 'statement' && (
            <div className="print-sheet">
              <div className="print-head">
                <div>
                  <div className="print-brand">مكسب — كشف حساب</div>
                  <div className="print-sub">{printState.statement.subtitle}</div>
                </div>
                <div className="print-code">{printState.statement.title}</div>
              </div>
              <table className="stmt-table">
                <thead><tr><th>التاريخ</th><th>البيان</th><th>المبلغ</th><th>الرصيد</th></tr></thead>
                <tbody>
                  {printState.statement.rows.map((r, i) => (
                    <tr key={i}>
                      <td>{fmtDate(r.date)}</td>
                      <td>{r.label}</td>
                      <td className={r.amount >= 0 ? 't-out' : 't-in'}>{r.amount >= 0 ? `+${fmtMoney(r.amount)}` : `−${fmtMoney(-r.amount)}`}</td>
                      <td>{fmtMoney(r.balance)}</td>
                    </tr>
                  ))}
                  {printState.statement.rows.length === 0 && <tr><td colSpan={4}>لا حركات مالية</td></tr>}
                </tbody>
              </table>
              <p className="stmt-closing">
                الرصيد الختامي: {printState.statement.closing > 0 ? `عليه ${fmtMoney(printState.statement.closing)}` : printState.statement.closing < 0 ? `له ${fmtMoney(-printState.statement.closing)}` : 'مسدّد بالكامل'}
              </p>
              <p className="print-foot">مكسب — الإدارة الداخلية · تاريخ الطباعة: {fmtDate(new Date().toISOString())}</p>
            </div>
          )}
          {printState?.type === 'report' && (
            <div className="print-sheet">
              <div className="print-head">
                <div>
                  <div className="print-brand">مكسب — {printState.report.title}</div>
                  <div className="print-sub">شركة التوظيف · نظام الإدارة الداخلية</div>
                </div>
                <div className="print-code">{printState.report.rangeLabel}</div>
              </div>
              <dl className="print-kv">
                {printState.report.lines.map((l) => (
                  <div key={l.label} className={`kv-item span2 rpt-line${l.strong ? ' strong' : ''}`}><dt>{l.label}</dt><dd>{l.value}</dd></div>
                ))}
              </dl>
              <p className="print-foot">تاريخ الطباعة: {fmtDate(new Date().toISOString())}</p>
            </div>
          )}
          {printState?.type === 'qr' && (() => {
            const pl = printState.payload;
            const job = pl.kind === 'job' ? data.jobs.find((x) => x.job_code === pl.code) ?? null : null;
            return (
              <div className="print-sheet">
                <div className="print-head">
                  <div>
                    <div className="print-brand">مكسب — {pl.kind === 'job' ? 'بطاقة وظيفة' : 'بطاقة استمارة'}</div>
                    <div className="print-sub">شركة التوظيف · نظام الإدارة الداخلية</div>
                  </div>
                  <div className="print-code">{pl.code}</div>
                </div>
                <div className="print-qr-row center">
                  <div className="print-qr-item">
                    <QrImage value={qrText(pl)} size={168} />
                    <div className="cap">{pl.title}</div>
                    <div className="cap mono">{pl.code}</div>
                  </div>
                </div>
                <dl className="print-kv">
                  {job ? (<>
                    <div className="kv-item"><dt>الحالة</dt><dd>{job.status}</dd></div>
                    <div className="kv-item"><dt>التصنيف</dt><dd>{job.category || '—'}</dd></div>
                    <div className="kv-item"><dt>الراتب</dt><dd>{job.salary_text || '—'}</dd></div>
                    <div className="kv-item"><dt>الدوام</dt><dd>{job.working_hours || '—'}</dd></div>
                    <div className="kv-item"><dt>الجنس المطلوب</dt><dd>{job.gender_required || 'لا فرق'}</dd></div>
                    <div className="kv-item"><dt>الشواغر</dt><dd>{job.vacancies ?? 1}</dd></div>
                    <div className="kv-item span2"><dt>صاحب العمل</dt><dd>{job.employer_name || '—'}{job.employer_phone && <> · <span className="mono">{job.employer_phone}</span></>}</dd></div>
                    <div className="kv-item span2"><dt>العنوان</dt><dd>{[job.area, job.address_text].filter(Boolean).join(' — ') || '—'}</dd></div>
                    {hasLocation(job) && (
                      <div className="kv-item span2"><dt>اللوكيشن</dt><dd className="mono loc-link" dir="ltr">{mapsUrl(job)}</dd></div>
                    )}
                  </>) : (<>
                    <div className="kv-item span2"><dt>التفاصيل</dt><dd>{pl.subtitle || '—'}</dd></div>
                    <div className="kv-item span2"><dt>ملخص</dt><dd>{pl.meta || '—'}</dd></div>
                  </>)}
                  <div className="kv-item"><dt>التاريخ</dt><dd>{fmtDate(pl.date)}</dd></div>
                </dl>
                <p className="print-foot">امسح الباركود لفتح صفحة طباعة {pl.kind === 'job' ? 'هذه الوظيفة' : 'هذه الاستمارة'} · مكسب — الإدارة الداخلية</p>
              </div>
            );
          })()}
          {printState?.type === 'form' && (() => {
            const f = printState.form;
            const opps = data.opportunities.filter((o) => o.form_id === f.id);
            const jobOf = (id: string | null) => data.jobs.find((j) => j.id === id) ?? null;
            const locJobs = opps
              .map((o) => jobOf(o.job_id))
              .filter((j): j is Job => !!j && hasLocation(j));
            const fullText = [
              `MAKSAB-FORM | ${f.form_code}`,
              `الاسم: ${f.applicant_name}`,
              `الهاتف: ${f.phone}${f.phone2 ? ` / ${f.phone2}` : ''}`,
              f.email ? `البريد: ${f.email}` : '',
              `العمر/الجنس: ${f.age ?? '—'} · ${f.gender || '—'}`,
              `التحصيل: ${f.education || '—'}`,
              `المنطقة/العنوان: ${f.area} — ${f.address_text}`,
              `الخبرة: ${f.experience || '—'}`,
              `المهارات: ${f.skills || '—'}`,
              `الباقة: ${f.package_type} | مسموحة: ${f.allowed_opportunities} | مستخدمة: ${f.used_opportunities} | متبقية: ${remainingOf(f)}`,
              `المسؤول: ${f.assigned_employee_name || '—'} | المنشئ: ${f.created_by_name || '—'} | المروج: ${f.promoter_name || '—'}`,
              `الحالة: ${f.status}`,
              f.notes ? `ملاحظات: ${f.notes}` : '',
              '— الفرص المسندة —',
              ...opps.map((o, i) => {
                const j = jobOf(o.job_id);
                return j
                  ? `${i + 1}) ${j.job_code} — ${j.title} | صاحب العمل: ${j.employer_name} | هاتف: ${j.employer_phone} | راتب: ${j.salary_text || '—'} | دوام: ${j.working_hours || '—'} | عنوان: ${[j.area, j.address_text].filter(Boolean).join(' — ')} | لوكيشن: ${mapsUrl(j)}`
                  : `${i + 1}) وظيفة محذوفة`;
              }),
            ].filter(Boolean).join('\n');
            return (
              <div className="print-sheet">
                <div className="print-head">
                  <div>
                    <div className="print-brand">مكسب — استمارة متقدم</div>
                    <div className="print-sub">شركة التوظيف · نظام الإدارة الداخلية</div>
                  </div>
                  <div className="print-code">{f.form_code}</div>
                </div>

                <h3 className="print-sec">بيانات الزبون</h3>
                <div className="print-cust">
                  <dl className="print-kv">
                    <div className="kv-item"><dt>الاسم</dt><dd>{f.applicant_name}</dd></div>
                    <div className="kv-item"><dt>الهاتف</dt><dd className="mono">{f.phone}{f.phone2 ? ` / ${f.phone2}` : ''}</dd></div>
                    <div className="kv-item"><dt>العمر / الجنس</dt><dd>{f.age ?? '—'} · {f.gender || '—'}</dd></div>
                    <div className="kv-item"><dt>التحصيل الدراسي</dt><dd>{f.education || '—'}</dd></div>
                    <div className="kv-item"><dt>البريد الإلكتروني</dt><dd>{f.email || '—'}</dd></div>
                    <div className="kv-item"><dt>المنطقة</dt><dd>{f.area || '—'}</dd></div>
                    <div className="kv-item span2"><dt>العنوان</dt><dd>{f.address_text || '—'}</dd></div>
                    <div className="kv-item"><dt>الخبرة</dt><dd>{f.experience || '—'}</dd></div>
                    <div className="kv-item"><dt>المهارات</dt><dd>{f.skills || '—'}</dd></div>
                    <div className="kv-item span2"><dt>الباقة</dt><dd>{f.package_type} — مسموحة: {f.allowed_opportunities} · مستخدمة: {f.used_opportunities} · متبقية: {remainingOf(f)}</dd></div>
                    <div className="kv-item"><dt>الموظف المسؤول</dt><dd>{f.assigned_employee_name || '—'}</dd></div>
                    <div className="kv-item"><dt>الحالة</dt><dd>{f.status}</dd></div>
                    {formBalance(f, data.payments).price > 0 && (<>
                      <div className="kv-item"><dt>سعر الاستمارة</dt><dd>{fmtMoney(formBalance(f, data.payments).price)}</dd></div>
                      <div className="kv-item"><dt>المدفوع</dt><dd>{fmtMoney(formBalance(f, data.payments).paid)}</dd></div>
                      <div className="kv-item"><dt>المتبقي</dt><dd>{fmtMoney(Math.max(0, formBalance(f, data.payments).remaining))}</dd></div>
                    </>)}
                    {attachmentsOf(f).length > 0 && (
                      <div className="kv-item span2"><dt>المرفقات</dt><dd>{attachmentsOf(f).map((a) => a.name).join(' · ')}</dd></div>
                    )}
                    <div className="kv-item"><dt>المنشئ</dt><dd>{f.created_by_name || '—'}</dd></div>
                    <div className="kv-item"><dt>المروج</dt><dd>{f.promoter_name || '—'}</dd></div>
                    {f.notes && <div className="kv-item span2"><dt>ملاحظات</dt><dd>{f.notes}</dd></div>}
                  </dl>
                  <div className="print-photo-box">
                    {f.photo_url
                      ? <img className="print-photo" src={f.photo_url} alt="صورة الزبون" />
                      : <span className="print-photo-ph">{(f.applicant_name || '؟').trim().charAt(0)}</span>}
                    <div className="print-photo-cap">{f.applicant_name}</div>
                  </div>
                </div>

                <h3 className="print-sec">الفرص المسندة ({opps.length})</h3>
                {opps.length === 0 && <p style={{ margin: '2px 0' }}>لا فرص مسندة بعد.</p>}
                {opps.map((o) => {
                  const j = jobOf(o.job_id);
                  if (!j) return <p key={o.id} style={{ margin: '2px 0' }}>وظيفة محذوفة ({o.status})</p>;
                  return (
                    <div key={o.id} className="print-opp">
                      <div className="print-opp-head">{j.job_code} — {j.title} <span>({o.status})</span></div>
                      <dl className="print-kv">
                        <div className="kv-item"><dt>التصنيف</dt><dd>{j.category || '—'}</dd></div>
                        <div className="kv-item"><dt>الراتب</dt><dd>{j.salary_text || '—'}</dd></div>
                        <div className="kv-item"><dt>الدوام</dt><dd>{j.working_hours || '—'}</dd></div>
                        <div className="kv-item"><dt>الجنس المطلوب</dt><dd>{j.gender_required || 'لا فرق'}</dd></div>
                        <div className="kv-item span2"><dt>صاحب العمل</dt><dd>{j.employer_name || '—'}{j.employer_phone && <> · <span className="mono">{j.employer_phone}</span></>}</dd></div>
                        <div className="kv-item span2"><dt>عنوان الشركة</dt><dd>{[j.area, j.address_text].filter(Boolean).join(' — ') || '—'}</dd></div>
                        {hasLocation(j) && (
                          <div className="kv-item span2"><dt>اللوكيشن</dt><dd className="mono loc-link" dir="ltr">{mapsUrl(j)}</dd></div>
                        )}
                      </dl>
                    </div>
                  );
                })}

                <h3 className="print-sec">باركود الاستمارة والمواقع</h3>
                <div className="print-qr-row">
                  <div className="print-qr-item">
                    <QrImage value={fullText} size={150} />
                    <div className="cap">باركود الاستمارة — كل التفاصيل</div>
                    <div className="cap mono">{f.form_code}</div>
                  </div>
                  {locJobs.map((j) => (
                    <div key={j.id} className="print-qr-item">
                      <QrImage value={mapsUrl(j)} size={118} />
                      <div className="cap">لوكيشن: {j.employer_name || j.job_code}</div>
                      <div className="cap mono loc-link" dir="ltr">{mapsUrl(j)}</div>
                    </div>
                  ))}
                </div>
                <p className="print-foot">
                  امسح باركود الاستمارة لعرض كل التفاصيل · امسح باركود اللوكيشن لفتح موقع صاحب العمل في الخرائط · تاريخ الطباعة: {fmtDate(new Date().toISOString())}
                </p>
              </div>
            );
          })()}
        </div>,
        document.body,
      )}
    </div>
  );
}
