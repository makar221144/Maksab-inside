import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormRecord, Profile } from './lib/types';
import { supabase } from './lib/supabase';
import { useInternalData } from './hooks/useInternalData';
import { fmtDate, remainingOf } from './lib/utils';
import { Header, type ViewKey } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { JobsView, jobToQr } from './components/Jobs';
import { EmployersView } from './components/Employers';
import { FormsView, formToQr } from './components/Forms';
import { AuditLogsView, CallLogsView, TeamView } from './components/Logs';
import { CallModal, type CallTarget } from './components/CallModal';
import { QrModal, qrText, type QrPayload } from './components/QrModal';
import { QrImage } from './components/QrCode';
import { LoginScreen } from './components/Login';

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
  | null;

export default function App() {
  const api = useInternalData();
  const { data, demoMode } = api;
  const [profile, setProfile] = useState<Profile | null>(() => {
    try {
      const raw = localStorage.getItem(DEMO_PROFILE_KEY);
      return raw ? (JSON.parse(raw) as Profile) : null;
    } catch { return null; }
  });
  const [authBusy, setAuthBusy] = useState(false);
  const [view, setView] = useState<ViewKey>('dashboard');
  const [theme, setTheme] = useState<string>(() => localStorage.getItem(THEME_KEY) || 'light');
  const [callTarget, setCallTarget] = useState<CallTarget | null>(null);
  const [qrPayload, setQrPayload] = useState<QrPayload | null>(null);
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
  const doPrintForm = (f: FormRecord) => {
    setPrintState({ type: 'form', form: f });
    window.setTimeout(() => window.print(), 250);
  };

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

  const syncErrors = api.pending.filter((p) => p.lastError);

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
        theme={theme}
        toggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        demoMode={demoMode}
      />

      <main className="main">
        {api.loadError && (
          <div className="alert alert-error no-print" role="alert">
            {api.loadError}{' '}
            <button type="button" className="btn btn-sm" onClick={() => void api.reload()}>إعادة محاولة الاتصال</button>
          </div>
        )}
        {syncErrors.length > 0 && (
          <div className="alert alert-error no-print" role="alert">
            فشلت مزامنة {syncErrors.length} عملية — ستتم إعادة المحاولة تلقائياً عند عودة الاتصال.{' '}
            <button type="button" className="btn btn-sm" onClick={() => void api.syncNow()}>مزامنة الآن</button>
          </div>
        )}
        {demoMode && (
          <div className="alert no-print">
            🧪 وضع تجريبي محلي ببيانات على هذا الجهاز فقط. للاستخدام الحقيقي اضبط Supabase ثم شغّل <span className="mono">supabase/migration_internal.sql</span>.
          </div>
        )}

        {api.loading ? (
          <div className="spinner" aria-label="جاري التحميل" />
        ) : view === 'dashboard' ? (
          <Dashboard
            api={api} profile={profile} go={setView}
            openCall={setCallTarget}
            openQrJob={(id) => { const j = data.jobs.find((x) => x.id === id); if (j) setQrPayload(jobToQr(j)); }}
            openQrForm={(id) => { const f = data.forms.find((x) => x.id === id); if (f) setQrPayload(formToQr(f)); }}
          />
        ) : view === 'jobs' ? (
          <JobsView api={api} profile={profile} openCall={setCallTarget} openQr={setQrPayload} notify={notify} />
        ) : view === 'employers' ? (
          <EmployersView api={api} profile={profile} openCall={setCallTarget} notify={notify} />
        ) : view === 'forms' ? (
          <FormsView api={api} profile={profile} openQr={setQrPayload} printForm={doPrintForm} notify={notify} />
        ) : view === 'calls' ? (
          <CallLogsView api={api} openCall={setCallTarget} />
        ) : view === 'audit' ? (
          <AuditLogsView api={api} />
        ) : (
          <TeamView api={api} profile={profile} notify={notify} />
        )}
      </main>

      <footer className="footer no-print">
        مكسب — نظام الإدارة الداخلية · جداول internal_* معزولة بالكامل عن موقع الشركة العام · يعمل أوفلاين ويُزامن تلقائياً
      </footer>

      {callTarget && (
        <CallModal api={api} profile={profile} target={callTarget} onClose={() => setCallTarget(null)} notify={notify} />
      )}
      {qrPayload && (
        <QrModal payload={qrPayload} onClose={() => setQrPayload(null)} onPrint={doPrint} />
      )}

      {toast && (
        <div className={`toast no-print ${toast.ok ? 'toast-ok' : 'toast-error'}`} role="status">{toast.msg}</div>
      )}

      {/* ---- print-only sheets ---- */}
      <div className="print-area" aria-hidden>
        {printState?.type === 'qr' && (
          <div className="print-sheet qr-card">
            <h2>مكسب — {printState.payload.kind === 'job' ? 'باركود وظيفة' : 'باركود استمارة'}</h2>
            <QrImage value={qrText(printState.payload)} size={220} />
            <div className="qr-code-big">{printState.payload.code}</div>
            <h3>{printState.payload.title}</h3>
            <p>{printState.payload.subtitle}</p>
            <p>{printState.payload.meta}</p>
            <p>التاريخ: {fmtDate(printState.payload.date)}</p>
          </div>
        )}
        {printState?.type === 'form' && (
          <div className="print-sheet">
            <h2>استمارة متقدم — شركة التوظيف</h2>
            <dl className="kv">
              <dt>كود الاستمارة</dt><dd className="mono">{printState.form.form_code}</dd>
              <dt>الاسم</dt><dd>{printState.form.applicant_name}</dd>
              <dt>الهاتف</dt><dd className="mono">{printState.form.phone} {printState.form.phone2}</dd>
              <dt>البريد</dt><dd>{printState.form.email || '—'}</dd>
              <dt>العمر / الجنس</dt><dd>{printState.form.age ?? '—'} · {printState.form.gender || '—'}</dd>
              <dt>التحصيل الدراسي</dt><dd>{printState.form.education || '—'}</dd>
              <dt>الخبرة</dt><dd>{printState.form.experience || '—'}</dd>
              <dt>المهارات</dt><dd>{printState.form.skills || '—'}</dd>
              <dt>المنطقة / العنوان</dt><dd>{printState.form.area} — {printState.form.address_text}</dd>
              <dt>الباقة</dt><dd>{printState.form.package_type}</dd>
              <dt>الفرص</dt><dd>المسموحة: {printState.form.allowed_opportunities} · المستخدمة: {printState.form.used_opportunities} · المتبقي: {remainingOf(printState.form)}</dd>
              <dt>المسؤول</dt><dd>{printState.form.assigned_employee_name || '—'}</dd>
              <dt>الحالة</dt><dd>{printState.form.status}</dd>
              <dt>تاريخ الإنشاء</dt><dd>{fmtDate(printState.form.created_at)}</dd>
              <dt>ملاحظات</dt><dd>{printState.form.notes || '—'}</dd>
            </dl>
            <QrImage value={qrText(formToQr(printState.form))} size={130} />
          </div>
        )}
      </div>
    </div>
  );
}
