import { useEffect, useMemo, useState } from 'react';
import type { Cashbox, EmployerCharge, FormRecord, InternalData, PaymentRecord, Profile } from '../lib/types';
import { CHARGE_PRESETS, EXPENSE_CATEGORIES, PAYMENT_METHODS } from '../lib/types';
import { dayKeyOf, downloadCsv, fmtDate, fmtMoney, includesQ, inRange, monthKey, nowIso, uid, whatsappUrl } from '../lib/utils';
import { Badge, EmptyState, Field, Modal } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import {
  AlertIcon, BuildingIcon, ChartIcon, FileTextIcon, MoneyIcon, PhoneIcon,
  ReceiptIcon, ScaleIcon, SwapIcon, WalletIcon,
} from './icons';

type Api = ReturnType<typeof useInternalData>;

/* ---------------- shared balance helpers (used by Forms/App too) ---------------- */

export interface FormBalance { price: number; paid: number; remaining: number }

export function formBalance(f: FormRecord, payments: PaymentRecord[]): FormBalance {
  const price = Number(f.form_price ?? 0) || 0;
  const paid = payments.filter((p) => p.form_id === f.id).reduce((a, p) => a + Number(p.amount || 0), 0);
  return { price, paid, remaining: price - paid };
}

export function employerTotals(employerId: string, charges: EmployerCharge[], payments: PaymentRecord[]) {
  const charged = charges.filter((c) => c.employer_id === employerId).reduce((a, c) => a + Number(c.amount || 0), 0);
  const paid = payments.filter((p) => p.employer_id === employerId).reduce((a, p) => a + Number(p.amount || 0), 0);
  return { charged, paid, remaining: charged - paid };
}

export function boxBalanceOf(box: Cashbox, data: InternalData): number {
  const inc = data.payments.filter((p) => p.cashbox_id === box.id).reduce((a, p) => a + Number(p.amount || 0), 0);
  const out = data.expenses.filter((e) => e.cashbox_id === box.id).reduce((a, e) => a + Number(e.amount || 0), 0);
  const tIn = data.transfers.filter((t) => t.to_box_id === box.id).reduce((a, t) => a + Number(t.amount || 0), 0);
  const tOut = data.transfers.filter((t) => t.from_box_id === box.id).reduce((a, t) => a + Number(t.amount || 0), 0);
  return Number(box.opening_balance || 0) + inc - out + tIn - tOut;
}

export const boxNameOf = (data: InternalData, id: string | null): string =>
  data.cashboxes.find((b) => b.id === id)?.name ?? 'بدون صندوق';

export const receiptLabel = (p: PaymentRecord): string => (p.receipt_no > 0 ? `#${p.receipt_no}` : '#—');

export function paymentPayerLabel(data: InternalData, p: PaymentRecord): string {
  if (p.kind === 'form') {
    const f = data.forms.find((x) => x.id === p.form_id);
    return f ? `${f.form_code} — ${f.applicant_name}` : 'استمارة محذوفة';
  }
  const e = data.employers.find((x) => x.id === p.employer_id);
  return e ? e.name : 'صاحب عمل محذوف';
}

export function paymentForLabel(data: InternalData, p: PaymentRecord): string {
  if (p.kind === 'form') {
    const f = data.forms.find((x) => x.id === p.form_id);
    return f ? `سعر استمارة ${f.form_code} — باقة ${f.package_type}` : 'دفعة استمارة';
  }
  const j = data.jobs.find((x) => x.id === p.job_id);
  return j ? `تسديد رسوم وظيفة ${j.job_code} — ${j.title}` : 'تسديد مستحقات صاحب عمل';
}

/* ---------------- print payloads + presets ---------------- */

export interface ReceiptPrintData { payment: PaymentRecord; payerLabel: string; forLabel: string }
export interface StatementRow { date: string; label: string; amount: number; balance: number }
export interface StatementPrintData { title: string; subtitle: string; rows: StatementRow[]; closing: number }
export interface ReportPrintData { title: string; rangeLabel: string; lines: { label: string; value: string; strong?: boolean }[] }
export interface AccountPreset { kind?: 'form' | 'employer'; formId?: string; employerId?: string; jobId?: string; charge?: boolean; statement?: boolean }

const METHOD_TONE: Record<string, 'green' | 'violet' | 'blue' | 'amber' | 'gray'> = {
  'نقد': 'green', 'زين كاش': 'violet', 'حوالة مصرفية': 'blue', 'شيك': 'amber',
};

function CountUpMoney({ value }: { value: number }) {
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
  return <>{fmtMoney(n)}</>;
}

const actorId = (profile: Profile) => (profile.id.startsWith('demo-') ? null : profile.id);
const actorName = (profile: Profile) => profile.full_name || profile.email;

/* ---------------- main view ---------------- */

type TabKey = 'overview' | 'payments' | 'receivables' | 'expenses' | 'boxes' | 'statement' | 'reports';

export function AccountsView({ api, profile, preset, onPresetConsumed, onPrintReceipt, onPrintStatement, onPrintReport, notify }: {
  api: Api;
  profile: Profile;
  preset: AccountPreset | null;
  onPresetConsumed: () => void;
  onPrintReceipt: (r: ReceiptPrintData) => void;
  onPrintStatement: (s: StatementPrintData) => void;
  onPrintReport: (r: ReportPrintData) => void;
  notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [tab, setTab] = useState<TabKey>('overview');
  const [payOpen, setPayOpen] = useState(false);
  const [payPreset, setPayPreset] = useState<AccountPreset | null>(null);
  const [expOpen, setExpOpen] = useState(false);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [chargePreset, setChargePreset] = useState<{ employerId?: string; jobId?: string } | null>(null);
  const [boxOpen, setBoxOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<{ kind: 'payment' | 'expense' | 'charge'; id: string; label: string } | null>(null);
  const [stmtTarget, setStmtTarget] = useState<{ kind: 'form' | 'employer'; id: string } | null>(null);

  useEffect(() => {
    if (!preset) return;
    if (preset.statement && preset.employerId) {
      setStmtTarget({ kind: 'employer', id: preset.employerId });
      setTab('statement');
    } else if (preset.charge) {
      setChargePreset({ employerId: preset.employerId, jobId: preset.jobId });
      setChargeOpen(true);
    } else {
      setPayPreset(preset);
      setPayOpen(true);
    }
    onPresetConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const openPayment = (p?: AccountPreset) => { setPayPreset(p ?? null); setPayOpen(true); };
  const openCharge = (p?: { employerId?: string; jobId?: string }) => { setChargePreset(p ?? null); setChargeOpen(true); };

  const buildReceipt = (p: PaymentRecord): ReceiptPrintData => ({
    payment: p,
    payerLabel: paymentPayerLabel(data, p),
    forLabel: paymentForLabel(data, p),
  });

  const doDelete = () => {
    if (!confirmDel) return;
    if (confirmDel.kind === 'payment') api.deleteWithAudit('payments', confirmDel.id, 'internal_payments', 'payment', confirmDel.label, profile);
    else if (confirmDel.kind === 'expense') api.deleteWithAudit('expenses', confirmDel.id, 'internal_expenses', 'expense', confirmDel.label, profile);
    else api.deleteWithAudit('charges', confirmDel.id, 'internal_charges', 'charge', confirmDel.label, profile);
    notify('تم الحذف وتسجيله بالتدقيق');
    setConfirmDel(null);
  };

  const tabs: { key: TabKey; label: string; Icon: typeof WalletIcon }[] = [
    { key: 'overview', label: 'نظرة مالية', Icon: ChartIcon },
    { key: 'payments', label: 'المدفوعات والوصولات', Icon: ReceiptIcon },
    { key: 'receivables', label: 'المستحقات', Icon: AlertIcon },
    { key: 'expenses', label: 'المصروفات', Icon: MoneyIcon },
    { key: 'boxes', label: 'الصناديق والخزنة', Icon: WalletIcon },
    { key: 'statement', label: 'كشف حساب', Icon: ScaleIcon },
    { key: 'reports', label: 'التقارير', Icon: FileTextIcon },
  ];

  return (
    <div>
      <div className="toolbar">
        <h2>الحسابات</h2>
        <span className="spacer" />
        <button type="button" className="btn btn-gold" onClick={() => openPayment()}>
          <ReceiptIcon size={16} /> تسجيل دفعة جديدة
        </button>
      </div>

      <div className="acc-tabs" role="tablist" aria-label="أقسام الحسابات">
        {tabs.map(({ key, label, Icon }) => (
          <button
            key={key} type="button" role="tab" aria-selected={tab === key}
            className={`acc-tab${tab === key ? ' active' : ''}`}
            onClick={() => setTab(key)}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <OverviewTab api={api} profile={profile} isManager={isManager} notify={notify}
          onOpenPayments={() => setTab('payments')}
          buildReceipt={buildReceipt} onPrintReceipt={onPrintReceipt} />
      )}
      {tab === 'payments' && (
        <PaymentsTab api={api} isManager={isManager} notify={notify}
          onAdd={() => openPayment()} buildReceipt={buildReceipt} onPrintReceipt={onPrintReceipt}
          onDelete={(p) => setConfirmDel({ kind: 'payment', id: p.id, label: `وصل ${receiptLabel(p)} — ${fmtMoney(Number(p.amount))}` })} />
      )}
      {tab === 'receivables' && (
        <ReceivablesTab api={api} notify={notify}
          onPayForm={(f) => openPayment({ kind: 'form', formId: f.id })}
          onPayEmployer={(e) => openPayment({ kind: 'employer', employerId: e.id })}
          onChargeEmployer={(e) => openCharge({ employerId: e.id })}
          onStatement={(kind, id) => { setStmtTarget({ kind, id }); setTab('statement'); }} />
      )}
      {tab === 'expenses' && (
        <ExpensesTab api={api} isManager={isManager} notify={notify}
          onAdd={() => setExpOpen(true)}
          onDelete={(e) => setConfirmDel({ kind: 'expense', id: e.id, label: `${e.title} — ${fmtMoney(Number(e.amount))}` })} />
      )}
      {tab === 'boxes' && (
        <BoxesTab api={api} notify={notify} onAddBox={() => setBoxOpen(true)} onTransfer={() => setTransferOpen(true)} />
      )}
      {tab === 'statement' && (
        <StatementTab api={api} target={stmtTarget} onTargetChange={setStmtTarget} onPrintStatement={onPrintStatement} />
      )}
      {tab === 'reports' && (
        <ReportsTab api={api} isManager={isManager} notify={notify} onPrintReport={onPrintReport} />
      )}

      {payOpen && (
        <PaymentModal api={api} profile={profile} preset={payPreset} notify={notify}
          onClose={() => { setPayOpen(false); setPayPreset(null); }} />
      )}
      {expOpen && <ExpenseModal api={api} profile={profile} notify={notify} onClose={() => setExpOpen(false)} />}
      {chargeOpen && (
        <ChargeModal api={api} profile={profile} preset={chargePreset} notify={notify}
          onClose={() => { setChargeOpen(false); setChargePreset(null); }} />
      )}
      {boxOpen && <BoxModal api={api} profile={profile} notify={notify} onClose={() => setBoxOpen(false)} />}
      {transferOpen && <TransferModal api={api} profile={profile} notify={notify} onClose={() => setTransferOpen(false)} />}

      {confirmDel && (
        <Modal title="تأكيد الحذف" onClose={() => setConfirmDel(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDel(null)}>إلغاء</button>
              <button type="button" className="btn btn-danger" onClick={doDelete}>حذف نهائي</button>
            </>
          )}>
          <p>سيُحذف هذا السجل نهائياً، وسيُوثَّق الحذف في سجل التدقيق:</p>
          <p><strong>{confirmDel.label}</strong></p>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- overview ---------------- */

function OverviewTab({ api, profile, isManager, notify, onOpenPayments, buildReceipt, onPrintReceipt }: {
  api: Api; profile: Profile; isManager: boolean;
  notify: (m: string, ok?: boolean) => void;
  onOpenPayments: () => void;
  buildReceipt: (p: PaymentRecord) => ReceiptPrintData;
  onPrintReceipt: (r: ReceiptPrintData) => void;
}) {
  const { data } = api;
  const mk = monthKey(new Date());
  const todayK = dayKeyOf(nowIso());
  const [priceDraft, setPriceDraft] = useState<string | null>(null);
  const currentPrice = Number(data.settings.default_form_price ?? 10000) || 0;

  const totals = useMemo(() => {
    const inMonth = (iso: string) => monthKey(iso) === mk;
    const incomeMonth = data.payments.filter((p) => inMonth(p.paid_at)).reduce((a, p) => a + Number(p.amount || 0), 0);
    const incomeToday = data.payments.filter((p) => dayKeyOf(p.paid_at) === todayK).reduce((a, p) => a + Number(p.amount || 0), 0);
    const expensesMonth = data.expenses.filter((e) => inMonth(e.spent_at)).reduce((a, e) => a + Number(e.amount || 0), 0);
    const formsDebt = data.forms.filter((f) => !f.archived_at).reduce((a, f) => a + Math.max(0, formBalance(f, data.payments).remaining), 0);
    const empDebt = data.employers.reduce((a, e) => a + Math.max(0, employerTotals(e.id, data.charges, data.payments).remaining), 0);
    const boxesTotal = data.cashboxes.filter((b) => b.is_active).reduce((a, b) => a + boxBalanceOf(b, data), 0);
    return { incomeMonth, incomeToday, expensesMonth, net: incomeMonth - expensesMonth, formsDebt, empDebt, boxesTotal };
  }, [data, mk, todayK]);

  const recentPayments = useMemo(
    () => [...data.payments].sort((a, b) => b.paid_at.localeCompare(a.paid_at)).slice(0, 5),
    [data.payments],
  );
  const oldestDebts = useMemo(
    () => data.forms.filter((f) => !f.archived_at && formBalance(f, data.payments).remaining > 0)
      .sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, 5),
    [data.forms, data.payments],
  );

  if (!isManager) {
    return (
      <section className="card acc-lock">
        <div className="panel-head">
          <span className="panel-ico amber" aria-hidden><AlertIcon size={20} /></span>
          <h3>النظرة المالية للمدير</h3>
        </div>
        <p className="sub">المجاميع والأرصدة الكاملة تظهر لحساب المدير فقط — حرصاً على سرية الحسابات.</p>
        <p className="sub">يمكنك تسجيل المدفوعات والمصروفات والرسوم من التبويبات أعلاه، ومتابعة المستحقات وتذكير الزبائن بالدفع.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-gold btn-sm" onClick={onOpenPayments}>فتح المدفوعات</button>
        </div>
      </section>
    );
  }

  const stats = [
    { n: totals.incomeToday, lbl: 'وارد اليوم', cls: 'stat-green', Icon: ReceiptIcon, money: true },
    { n: totals.incomeMonth, lbl: 'وارد هذا الشهر', cls: 'stat-gold', Icon: ChartIcon, money: true },
    { n: totals.expensesMonth, lbl: 'مصروفات هذا الشهر', cls: 'stat-red', Icon: MoneyIcon, money: true },
    { n: totals.formsDebt + totals.empDebt, lbl: 'مستحقات مفتوحة (ما زالت على الزبائن)', cls: 'stat-amber', Icon: AlertIcon, money: true },
    { n: totals.boxesTotal, lbl: 'إجمالي أرصدة الصناديق الآن', cls: 'stat-blue', Icon: WalletIcon, money: true },
    { n: data.payments.filter((p) => monthKey(p.paid_at) === mk).length, lbl: 'وصولات هذا الشهر', cls: 'stat-violet', Icon: ReceiptIcon, money: false },
  ];

  return (
    <div>
      <section className="acc-hero">
        <div className="acc-hero-glow" aria-hidden />
        <div className="acc-hero-main">
          <span className="acc-hero-lbl">صافي هذا الشهر</span>
          <span className="acc-hero-num"><CountUpMoney value={totals.net} /></span>
          <span className="acc-hero-sub">
            الوارد {fmtMoney(totals.incomeMonth)} · المصروفات {fmtMoney(totals.expensesMonth)}
          </span>
        </div>
        <div className="acc-hero-side">
          <div className="acc-hero-side-item">
            <span>بالخزنة والصناديق</span>
            <strong>{fmtMoney(totals.boxesTotal)}</strong>
          </div>
          <div className="acc-hero-side-item">
            <span>على الزبائن (مستحقات)</span>
            <strong>{fmtMoney(totals.formsDebt + totals.empDebt)}</strong>
          </div>
          <div className="acc-hero-side-item">
            <span>وارد اليوم</span>
            <strong>{fmtMoney(totals.incomeToday)}</strong>
          </div>
        </div>
      </section>

      <div className="stats-grid">
        {stats.map((s) => (
          <div key={s.lbl} className={`stat-card ${s.cls}`}>
            <span className="stat-ico" aria-hidden><s.Icon size={24} /></span>
            <span className="stat-txt">
              <span className="num">{s.money ? fmtMoney(s.n) : s.n}</span>
              <span className="lbl">{s.lbl}</span>
            </span>
          </div>
        ))}
      </div>

      <section className="card">
        <div className="panel-head">
          <span className="panel-ico blue" aria-hidden><MoneyIcon size={20} /></span>
          <h3>إعدادات الأسعار</h3>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = Math.max(0, Math.floor(Number(priceDraft ?? currentPrice) || 0));
            api.saveSetting('default_form_price', v);
            api.writeAudit(profile, 'update_setting', 'internal_app_settings', 'default_form_price', `سعر الاستمارة الافتراضي: ${fmtMoney(v)}`);
            setPriceDraft(null);
            notify('تم حفظ سعر الاستمارة الافتراضي');
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', maxWidth: 520 }}
        >
          <Field label="سعر الاستمارة الافتراضي (د.ع)" hint="يُطبَّق على الاستمارات الجديدة فقط — الاستمارات القديمة تحتفظ بسعرها.">
            <input
              type="number" min={0} step="any" inputMode="numeric"
              value={priceDraft ?? String(currentPrice)}
              onChange={(e) => setPriceDraft(e.target.value)}
            />
          </Field>
          <button type="submit" className="btn btn-gold btn-sm">حفظ السعر</button>
        </form>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="panel-head">
            <span className="panel-ico" aria-hidden><ReceiptIcon size={20} /></span>
            <h3>أحدث المدفوعات</h3>
            <span className="spacer" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenPayments}>كل الوصولات</button>
          </div>
          {recentPayments.length === 0 && <p className="sub">لا مدفوعات مسجلة بعد.</p>}
          <div className="list-stack">
            {recentPayments.map((p) => (
              <div key={p.id} className="mini-card row-between">
                <div>
                  <strong>{paymentPayerLabel(data, p)}</strong>
                  <span className="sub">وصل {receiptLabel(p)} · {fmtDate(p.paid_at)} · {p.received_by_name}</span>
                </div>
                <span className="acc-amount-in">{fmtMoney(Number(p.amount))}</span>
                <button type="button" className="btn btn-sm" onClick={() => onPrintReceipt(buildReceipt(p))}>الوصل</button>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><AlertIcon size={20} /></span>
            <h3>أقدم المستحقات</h3>
          </div>
          {oldestDebts.length === 0 && <p className="sub">ممتاز! لا مستحقات قديمة على الاستمارات.</p>}
          <div className="list-stack">
            {oldestDebts.map((f) => {
              const fb = formBalance(f, data.payments);
              return (
                <div key={f.id} className="mini-card row-between">
                  <div>
                    <span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong>
                    <span className="sub">منذ {fmtDate(f.created_at)}</span>
                  </div>
                  <Badge tone="red">المتبقي {fmtMoney(fb.remaining)}</Badge>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ---------------- payments tab ---------------- */

function PaymentsTab({ api, isManager, notify, onAdd, buildReceipt, onPrintReceipt, onDelete }: {
  api: Api; isManager: boolean;
  notify: (m: string, ok?: boolean) => void;
  onAdd: () => void;
  buildReceipt: (p: PaymentRecord) => ReceiptPrintData;
  onPrintReceipt: (r: ReceiptPrintData) => void;
  onDelete: (p: PaymentRecord) => void;
}) {
  const { data } = api;
  const [q, setQ] = useState('');
  const [kindF, setKindF] = useState<'all' | 'form' | 'employer'>('all');
  const [methodF, setMethodF] = useState('');

  const rows = useMemo(() => data.payments.filter((p) => {
    if (kindF !== 'all' && p.kind !== kindF) return false;
    if (methodF && p.method !== methodF) return false;
    if (q) {
      const hay = `${paymentPayerLabel(data, p)} ${paymentForLabel(data, p)} ${p.receipt_no} ${p.received_by_name} ${p.notes}`;
      if (!includesQ(hay, q)) return false;
    }
    return true;
  }).sort((a, b) => b.paid_at.localeCompare(a.paid_at)), [data, q, kindF, methodF]);

  const total = rows.reduce((a, p) => a + Number(p.amount || 0), 0);

  return (
    <div>
      <div className="filter-top" style={{ marginBottom: 12 }}>
        <div className="search-bar" style={{ flex: 1, minWidth: 200 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم الوصل، الاسم، الكود..." aria-label="بحث المدفوعات" />
        </div>
        <select value={kindF} onChange={(e) => setKindF(e.target.value as 'all' | 'form' | 'employer')} aria-label="نوع الدفعة" style={{ maxWidth: 180 }}>
          <option value="all">كل المدفوعات</option>
          <option value="form">على استمارات</option>
          <option value="employer">من أصحاب عمل</option>
        </select>
        <select value={methodF} onChange={(e) => setMethodF(e.target.value)} aria-label="طريقة الدفع" style={{ maxWidth: 170 }}>
          <option value="">كل الطرق</option>
          {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
        </select>
        <button type="button" className="btn btn-gold btn-sm" onClick={onAdd}>+ تسجيل دفعة</button>
      </div>
      <p className="sub" style={{ marginBottom: 10 }}>المجموع المعروض: <strong>{fmtMoney(total)}</strong> · {rows.length} عملية</p>

      {rows.length === 0 && (
        <EmptyState title="لا مدفوعات مطابقة" sub="جرّب تغيير البحث أو سجّل دفعة جديدة." action={
          <button type="button" className="btn btn-gold btn-sm" onClick={onAdd}>+ تسجيل دفعة</button>
        } />
      )}
      <div className="hcard-list">
        {rows.map((p) => (
          <article key={p.id} className="hcard">
            <div className="hcard-main">
              <div className="hcard-title-row">
                <span className="code-pill mono" dir="ltr">{receiptLabel(p)}</span>
                <strong>{paymentPayerLabel(data, p)}</strong>
                <Badge tone={METHOD_TONE[p.method] ?? 'gray'}>{p.method}</Badge>
              </div>
              <span className="hcard-sub">{paymentForLabel(data, p)}</span>
              <div className="hcard-meta">
                <span className="hm"><span className="hm-l">المبلغ</span><span className="acc-amount-in">{fmtMoney(Number(p.amount))}</span></span>
                <span className="hm"><span className="hm-l">الصندوق</span><strong>{boxNameOf(data, p.cashbox_id)}</strong></span>
                <span className="hm"><span className="hm-l">التاريخ</span>{fmtDate(p.paid_at)}</span>
                <span className="hm"><span className="hm-l">استلمها</span>{p.received_by_name || '—'}</span>
              </div>
              {p.notes && <p className="hcard-notes">{p.notes}</p>}
            </div>
            <div className="hcard-actions-row">
              <button type="button" className="btn btn-sm btn-gold" onClick={() => onPrintReceipt(buildReceipt(p))}><ReceiptIcon size={13} /> طباعة الوصل</button>
              {isManager && <button type="button" className="btn btn-danger btn-sm" onClick={() => onDelete(p)}>حذف</button>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ---------------- receivables tab ---------------- */

function ReceivablesTab({ api, notify, onPayForm, onPayEmployer, onChargeEmployer, onStatement }: {
  api: Api;
  notify: (m: string, ok?: boolean) => void;
  onPayForm: (f: FormRecord) => void;
  onPayEmployer: (e: { id: string; name: string }) => void;
  onChargeEmployer: (e: { id: string; name: string }) => void;
  onStatement: (kind: 'form' | 'employer', id: string) => void;
}) {
  const { data } = api;
  const [q, setQ] = useState('');

  const formDebts = useMemo(() => data.forms
    .filter((f) => !f.archived_at && formBalance(f, data.payments).remaining > 0)
    .filter((f) => !q || includesQ(`${f.form_code} ${f.applicant_name} ${f.phone}`, q))
    .sort((a, b) => a.created_at.localeCompare(b.created_at)),
  [data.forms, data.payments, q]);

  const empDebts = useMemo(() => data.employers
    .map((e) => ({ e, t: employerTotals(e.id, data.charges, data.payments) }))
    .filter(({ t }) => t.remaining > 0)
    .filter(({ e }) => !q || includesQ(`${e.name} ${e.phone}`, q))
    .sort((a, b) => a.t.remaining - b.t.remaining),
  [data.employers, data.charges, data.payments, q]);

  const remindForm = (f: FormRecord, remaining: number) => {
    const msg = `السلام عليكم ${f.applicant_name}، تذكير من مكسب للتوظيف: المبلغ المتبقي بخصوص استمارتكم ${f.form_code} هو ${fmtMoney(remaining)}. شكراً لكم.`;
    if (!f.phone) { notify('الزبون ما عنده رقم هاتف', false); return; }
    window.open(whatsappUrl(f.phone, msg), '_blank', 'noopener');
  };
  const remindEmployer = (name: string, phone: string, remaining: number) => {
    const msg = `السلام عليكم ${name}، تذكير من مكسب للتوظيف: المبلغ المتبقي عليكم هو ${fmtMoney(remaining)}. شكراً لكم.`;
    if (!phone) { notify('صاحب العمل ما عنده رقم هاتف', false); return; }
    window.open(whatsappUrl(phone, msg), '_blank', 'noopener');
  };

  const formsTotal = formDebts.reduce((a, f) => a + formBalance(f, data.payments).remaining, 0);
  const empTotal = empDebts.reduce((a, x) => a + x.t.remaining, 0);

  return (
    <div>
      <div className="filter-top" style={{ marginBottom: 12 }}>
        <div className="search-bar" style={{ flex: 1, minWidth: 200 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم، الكود، أو الرقم..." aria-label="بحث المستحقات" />
        </div>
      </div>

      <h4 className="section-title">استمارات عليها مبلغ متبقٍ ({formDebts.length}) — الإجمالي {fmtMoney(formsTotal)}</h4>
      {formDebts.length === 0 && <EmptyState title="لا مستحقات على الاستمارات" sub="كل الزبائن مسدّدين أو أسعار الاستمارات غير مدخلة بعد." />}
      <div className="list-stack" style={{ marginBottom: 22 }}>
        {formDebts.map((f) => {
          const fb = formBalance(f, data.payments);
          const pct = fb.price > 0 ? Math.min(100, Math.round((fb.paid / fb.price) * 100)) : 0;
          return (
            <div key={f.id} className="mini-card acc-debt-card">
              <div className="row-between">
                <div>
                  <span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong>
                  <span className="sub">{f.phone} · باقة {f.package_type}</span>
                </div>
                <Badge tone={fb.paid > 0 ? 'amber' : 'red'}>{fb.paid > 0 ? 'دفع جزئي' : 'غير مدفوعة'}</Badge>
              </div>
              <div className="acc-pay-progress" aria-hidden>
                <div className="acc-pay-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="row-between acc-debt-nums">
                <span>السعر <strong>{fmtMoney(fb.price)}</strong></span>
                <span>المدفوع <strong className="acc-amount-in">{fmtMoney(fb.paid)}</strong></span>
                <span>المتبقي <strong className="acc-amount-out">{fmtMoney(fb.remaining)}</strong></span>
              </div>
              <div className="hcard-actions-row" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => remindForm(f, fb.remaining)}><PhoneIcon size={13} /> تذكير واتساب</button>
                <button type="button" className="btn btn-gold btn-sm" onClick={() => onPayForm(f)}>تسجيل دفعة</button>
                <button type="button" className="btn btn-sm" onClick={() => onStatement('form', f.id)}>كشف حساب</button>
              </div>
            </div>
          );
        })}
      </div>

      <h4 className="section-title">أصحاب عمل عليهم رسوم ({empDebts.length}) — الإجمالي {fmtMoney(empTotal)}</h4>
      {empDebts.length === 0 && <EmptyState title="لا مستحقات على أصحاب العمل" sub="أضف رسماً جديداً من زر «إضافة رسم» ببطاقة صاحب العمل أو من هنا." />}
      <div className="list-stack">
        {empDebts.map(({ e, t }) => (
          <div key={e.id} className="mini-card acc-debt-card">
            <div className="row-between">
              <div>
                <strong>{e.name}</strong>
                <span className="sub">{e.phone} · {e.area || '—'}</span>
              </div>
              <Badge tone="red">المتبقي {fmtMoney(t.remaining)}</Badge>
            </div>
            <div className="row-between acc-debt-nums">
              <span>إجمالي الرسوم <strong>{fmtMoney(t.charged)}</strong></span>
              <span>المدفوع <strong className="acc-amount-in">{fmtMoney(t.paid)}</strong></span>
              <span>المتبقي <strong className="acc-amount-out">{fmtMoney(t.remaining)}</strong></span>
            </div>
            <div className="hcard-actions-row" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => remindEmployer(e.name, e.phone, t.remaining)}><PhoneIcon size={13} /> تذكير واتساب</button>
              <button type="button" className="btn btn-gold btn-sm" onClick={() => onPayEmployer(e)}>تسجيل دفعة</button>
              <button type="button" className="btn btn-sm" onClick={() => onChargeEmployer(e)}>+ إضافة رسم</button>
              <button type="button" className="btn btn-sm" onClick={() => onStatement('employer', e.id)}>كشف حساب</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- expenses tab ---------------- */

function ExpensesTab({ api, isManager, notify, onAdd, onDelete }: {
  api: Api; isManager: boolean;
  notify: (m: string, ok?: boolean) => void;
  onAdd: () => void;
  onDelete: (e: { id: string; title: string; amount: number }) => void;
}) {
  const { data } = api;
  const [q, setQ] = useState('');
  const [catF, setCatF] = useState('');
  const rows = useMemo(() => data.expenses.filter((e) => {
    if (catF && e.category !== catF) return false;
    if (q && !includesQ(`${e.title} ${e.category} ${e.notes} ${e.spent_by_name}`, q)) return false;
    return true;
  }).sort((a, b) => b.spent_at.localeCompare(a.spent_at)), [data.expenses, q, catF]);

  const mk = monthKey(new Date());
  const monthTotal = data.expenses.filter((e) => monthKey(e.spent_at) === mk).reduce((a, e) => a + Number(e.amount || 0), 0);

  return (
    <div>
      <div className="filter-top" style={{ marginBottom: 12 }}>
        <div className="search-bar" style={{ flex: 1, minWidth: 200 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالمصروف..." aria-label="بحث المصروفات" />
        </div>
        <select value={catF} onChange={(e) => setCatF(e.target.value)} aria-label="التصنيف" style={{ maxWidth: 190 }}>
          <option value="">كل التصنيفات</option>
          {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button type="button" className="btn btn-gold btn-sm" onClick={onAdd}>+ تسجيل مصروف</button>
      </div>
      <p className="sub" style={{ marginBottom: 10 }}>مصروفات هذا الشهر: <strong className="acc-amount-out">{fmtMoney(monthTotal)}</strong> · المعروض {rows.length}</p>
      {rows.length === 0 && (
        <EmptyState title="لا مصروفات مطابقة" sub="سجّل أول مصروف حتى تبين الأرقام هنا." action={
          <button type="button" className="btn btn-gold btn-sm" onClick={onAdd}>+ تسجيل مصروف</button>
        } />
      )}
      <div className="hcard-list">
        {rows.map((e) => (
          <article key={e.id} className="hcard">
            <div className="hcard-main">
              <div className="hcard-title-row">
                <strong>{e.title}</strong>
                <Badge tone="gray">{e.category}</Badge>
              </div>
              <div className="hcard-meta">
                <span className="hm"><span className="hm-l">المبلغ</span><span className="acc-amount-out">{fmtMoney(Number(e.amount))}</span></span>
                <span className="hm"><span className="hm-l">من صندوق</span><strong>{boxNameOf(data, e.cashbox_id)}</strong></span>
                <span className="hm"><span className="hm-l">التاريخ</span>{fmtDate(e.spent_at)}</span>
                <span className="hm"><span className="hm-l">سجّلها</span>{e.spent_by_name || '—'}</span>
              </div>
              {e.notes && <p className="hcard-notes">{e.notes}</p>}
            </div>
            {isManager && (
              <div className="hcard-actions-row">
                <button type="button" className="btn btn-danger btn-sm" onClick={() => onDelete(e)}>حذف</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

/* ---------------- boxes tab ---------------- */

const boxIconOf = (kind: string) => (kind === 'zaincash' ? PhoneIcon : kind === 'bank' ? BuildingIcon : kind === 'cash' ? MoneyIcon : WalletIcon);
const BOX_KIND_LABEL: Record<string, string> = { cash: 'نقدي', zaincash: 'زين كاش', bank: 'مصرفي', other: 'أخرى' };

function BoxesTab({ api, notify, onAddBox, onTransfer }: {
  api: Api;
  notify: (m: string, ok?: boolean) => void;
  onAddBox: () => void;
  onTransfer: () => void;
}) {
  const { data } = api;
  const active = data.cashboxes.filter((b) => b.is_active);
  const recentTransfers = [...data.transfers].sort((a, b) => b.transferred_at.localeCompare(a.transferred_at)).slice(0, 6);

  return (
    <div>
      <div className="filter-top" style={{ marginBottom: 12 }}>
        <p className="sub" style={{ flex: 1, margin: 0 }}>الرصيد يُحسب لحظياً: الافتتاحي + الوارد − المصروفات ± التحويلات.</p>
        <button type="button" className="btn btn-sm" onClick={onTransfer}><SwapIcon size={14} /> تحويل بين الصناديق</button>
        <button type="button" className="btn btn-gold btn-sm" onClick={onAddBox}>+ صندوق جديد</button>
      </div>

      {active.length === 0 && <EmptyState title="لا صناديق بعد" sub="أنشئ صندوقاً نقدياً أو حساب زين كاش حتى تُسجّل المدفوعات بأماكنها." />}
      <div className="stats-grid">
        {active.map((b) => {
          const Icon = boxIconOf(b.kind);
          const bal = boxBalanceOf(b, data);
          const inMonth = data.payments.filter((p) => p.cashbox_id === b.id && monthKey(p.paid_at) === monthKey(new Date())).reduce((a, p) => a + Number(p.amount || 0), 0);
          const outMonth = data.expenses.filter((e) => e.cashbox_id === b.id && monthKey(e.spent_at) === monthKey(new Date())).reduce((a, e) => a + Number(e.amount || 0), 0);
          return (
            <div key={b.id} className="stat-card stat-blue acc-box-card">
              <span className="stat-ico" aria-hidden><Icon size={24} /></span>
              <span className="stat-txt">
                <span className="lbl">{b.name} · {BOX_KIND_LABEL[b.kind] ?? b.kind}</span>
                <span className="num acc-box-balance">{fmtMoney(bal)}</span>
                <span className="lbl">هذا الشهر: وارد {fmtMoney(inMonth)} · مصروف {fmtMoney(outMonth)}</span>
              </span>
            </div>
          );
        })}
      </div>

      {recentTransfers.length > 0 && (
        <>
          <h4 className="section-title">أحدث التحويلات</h4>
          <div className="list-stack">
            {recentTransfers.map((t) => (
              <div key={t.id} className="mini-card row-between">
                <span><strong>{boxNameOf(data, t.from_box_id)}</strong> ← <strong>{boxNameOf(data, t.to_box_id)}</strong></span>
                <span className="sub">{fmtDate(t.transferred_at)} · {t.transferred_by_name}</span>
                <Badge tone="blue">{fmtMoney(Number(t.amount))}</Badge>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- statement tab ---------------- */

function StatementTab({ api, target, onTargetChange, onPrintStatement }: {
  api: Api;
  target: { kind: 'form' | 'employer'; id: string } | null;
  onTargetChange: (t: { kind: 'form' | 'employer'; id: string } | null) => void;
  onPrintStatement: (s: StatementPrintData) => void;
}) {
  const { data } = api;
  const [kind, setKind] = useState<'form' | 'employer'>(target?.kind ?? 'form');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (target) { setKind(target.kind); }
  }, [target]);

  const selectedId = target && target.kind === kind ? target.id : '';

  const options = useMemo(() => {
    if (kind === 'form') {
      return data.forms.filter((f) => !f.archived_at)
        .filter((f) => !q || includesQ(`${f.form_code} ${f.applicant_name} ${f.phone}`, q))
        .map((f) => ({ id: f.id, label: `${f.form_code} — ${f.applicant_name}` }));
    }
    return data.employers
      .filter((e) => !q || includesQ(`${e.name} ${e.phone}`, q))
      .map((e) => ({ id: e.id, label: e.name }));
  }, [data.forms, data.employers, kind, q]);

  const statement = useMemo((): { title: string; subtitle: string; rows: StatementRow[]; closing: number } | null => {
    if (!selectedId) return null;
    const raw: { date: string; label: string; amount: number; seq: number }[] = [];
    let seq = 0;
    if (kind === 'form') {
      const f = data.forms.find((x) => x.id === selectedId);
      if (!f) return null;
      const fb = formBalance(f, data.payments);
      if (fb.price > 0) raw.push({ date: f.created_at, label: `سعر الاستمارة — باقة ${f.package_type}`, amount: fb.price, seq: seq++ });
      data.payments.filter((p) => p.form_id === f.id).forEach((p) => {
        raw.push({ date: p.paid_at, label: `دفعة — وصل ${receiptLabel(p)} (${p.method})`, amount: -Number(p.amount), seq: seq++ });
      });
      raw.sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq);
      let bal = 0;
      const rows = raw.map((r) => { bal += r.amount; return { date: r.date, label: r.label, amount: r.amount, balance: bal }; });
      return { title: `${f.form_code} — ${f.applicant_name}`, subtitle: `كشف حساب استمارة · ${f.phone} · باقة ${f.package_type}`, rows, closing: bal };
    }
    const e = data.employers.find((x) => x.id === selectedId);
    if (!e) return null;
    data.charges.filter((c) => c.employer_id === e.id).forEach((c) => {
      const j = data.jobs.find((x) => x.id === c.job_id);
      raw.push({ date: c.charged_at, label: `${c.title}${j ? ` — ${j.job_code}` : ''}`, amount: Number(c.amount), seq: seq++ });
    });
    data.payments.filter((p) => p.employer_id === e.id).forEach((p) => {
      raw.push({ date: p.paid_at, label: `دفعة — وصل ${receiptLabel(p)} (${p.method})`, amount: -Number(p.amount), seq: seq++ });
    });
    raw.sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq);
    let bal = 0;
    const rows = raw.map((r) => { bal += r.amount; return { date: r.date, label: r.label, amount: r.amount, balance: bal }; });
    return { title: e.name, subtitle: `كشف حساب صاحب عمل · ${e.phone} · ${e.area || '—'}`, rows, closing: bal };
  }, [data, kind, selectedId]);

  return (
    <div>
      <div className="filter-top" style={{ marginBottom: 12 }}>
        <div className="acc-seg" role="tablist" aria-label="نوع الكشف">
          <button type="button" className={kind === 'form' ? 'active' : ''} onClick={() => { setKind('form'); onTargetChange(null); }}>استمارة</button>
          <button type="button" className={kind === 'employer' ? 'active' : ''} onClick={() => { setKind('employer'); onTargetChange(null); }}>صاحب عمل</button>
        </div>
        <div className="search-bar" style={{ flex: 1, minWidth: 180 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الكود أو الرقم..." aria-label="بحث الكشف" />
        </div>
        <select
          value={selectedId} aria-label="اختر الحساب" style={{ maxWidth: 320, flex: 1 }}
          onChange={(e) => onTargetChange(e.target.value ? { kind, id: e.target.value } : null)}
        >
          <option value="">— اختر {kind === 'form' ? 'استمارة' : 'صاحب عمل'} —</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </div>

      {!statement && <EmptyState title="اختر حساباً لعرض كشفه" sub="سيظهر كل رسم ودفعة بترتيب زمني مع الرصيد الجاري بعد كل حركة." />}
      {statement && (
        <>
          <section className="card">
            <div className="panel-head">
              <span className="panel-ico blue" aria-hidden><ScaleIcon size={20} /></span>
              <div>
                <h3>{statement.title}</h3>
                <span className="sub">{statement.subtitle}</span>
              </div>
              <span className="spacer" />
              <Badge tone={statement.closing > 0 ? 'red' : statement.closing < 0 ? 'green' : 'gray'}>
                الرصيد: {statement.closing > 0 ? `عليه ${fmtMoney(statement.closing)}` : statement.closing < 0 ? `له ${fmtMoney(-statement.closing)}` : 'مسدّد بالكامل'}
              </Badge>
              <button
                type="button" className="btn btn-gold btn-sm"
                onClick={() => onPrintStatement({ title: statement.title, subtitle: statement.subtitle, rows: statement.rows, closing: statement.closing })}
              >
                طباعة الكشف
              </button>
            </div>
            {statement.rows.length === 0 && <p className="sub">لا حركات مالية بعد لهذا الحساب.</p>}
            <div className="acc-stmt-list">
              {statement.rows.map((r, i) => (
                <div key={i} className="acc-stmt-row">
                  <span className="acc-stmt-date">{fmtDate(r.date)}</span>
                  <span className="acc-stmt-label">{r.label}</span>
                  <span className={r.amount >= 0 ? 'acc-amount-out' : 'acc-amount-in'}>
                    {r.amount >= 0 ? `+${fmtMoney(r.amount)}` : `−${fmtMoney(-r.amount)}`}
                  </span>
                  <span className="acc-stmt-bal">{fmtMoney(r.balance)}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/* ---------------- reports tab ---------------- */

function ReportsTab({ api, isManager, notify, onPrintReport }: {
  api: Api; isManager: boolean;
  notify: (m: string, ok?: boolean) => void;
  onPrintReport: (r: ReportPrintData) => void;
}) {
  const { data } = api;
  const [period, setPeriod] = useState<'week' | 'month' | 'prev' | 'all' | 'custom'>('month');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const range = useMemo(() => {
    const now = new Date();
    if (period === 'week') return { from: new Date(now.getTime() - 7 * 86400000).toISOString(), to: now.toISOString(), label: 'آخر 7 أيام' };
    if (period === 'month') return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: now.toISOString(), label: 'هذا الشهر' };
    if (period === 'prev') return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString(), to: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).toISOString(), label: 'الشهر الماضي' };
    if (period === 'all') return { from: '', to: '', label: 'كل الفترات' };
    return {
      from: fromDate ? new Date(fromDate).toISOString() : '',
      to: toDate ? new Date(`${toDate}T23:59:59`).toISOString() : '',
      label: `من ${fromDate || 'البداية'} إلى ${toDate || 'الآن'}`,
    };
  }, [period, fromDate, toDate]);

  const calc = useMemo(() => {
    const pays = data.payments.filter((p) => inRange(p.paid_at, range.from, range.to));
    const exps = data.expenses.filter((e) => inRange(e.spent_at, range.from, range.to));
    const income = pays.reduce((a, p) => a + Number(p.amount || 0), 0);
    const expense = exps.reduce((a, e) => a + Number(e.amount || 0), 0);
    const byMethod = new Map<string, number>();
    pays.forEach((p) => byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + Number(p.amount || 0)));
    const byCategory = new Map<string, number>();
    exps.forEach((e) => byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + Number(e.amount || 0)));
    const byBox = new Map<string, number>();
    pays.forEach((p) => byBox.set(p.cashbox_id ?? '', (byBox.get(p.cashbox_id ?? '') ?? 0) + Number(p.amount || 0)));
    const chargesNew = data.charges.filter((c) => inRange(c.charged_at, range.from, range.to)).reduce((a, c) => a + Number(c.amount || 0), 0);
    return { pays, exps, income, expense, net: income - expense, byMethod, byCategory, byBox, chargesNew };
  }, [data, range]);

  if (!isManager) {
    return (
      <section className="card acc-lock">
        <div className="panel-head">
          <span className="panel-ico amber" aria-hidden><AlertIcon size={20} /></span>
          <h3>التقارير للمدير</h3>
        </div>
        <p className="sub">تقارير المجاميع والطباعة المالية تظهر لحساب المدير فقط.</p>
      </section>
    );
  }

  const printLines = [
    { label: 'إجمالي الوارد', value: fmtMoney(calc.income), strong: true },
    ...[...calc.byMethod.entries()].map(([k, v]) => ({ label: `وارد — ${k}`, value: fmtMoney(v) })),
    { label: 'رسوم جديدة مُحمَّلة على أصحاب عمل', value: fmtMoney(calc.chargesNew) },
    { label: 'إجمالي المصروفات', value: fmtMoney(calc.expense), strong: true },
    ...[...calc.byCategory.entries()].map(([k, v]) => ({ label: `مصروف — ${k}`, value: fmtMoney(v) })),
    { label: 'الصافي (وارد − مصروفات)', value: fmtMoney(calc.net), strong: true },
    { label: 'عدد الوصولات', value: String(calc.pays.length) },
    { label: 'عدد المصروفات', value: String(calc.exps.length) },
  ];

  const exportCsv = () => {
    downloadCsv(`accounts-report-${dayKeyOf(nowIso())}.csv`, [
      { المؤشر: 'الفترة', القيمة: range.label },
      ...printLines.map((l) => ({ المؤشر: l.label, القيمة: l.value })),
    ]);
    notify('تم تصدير التقرير CSV');
  };

  const chip = (key: typeof period, label: string) => (
    <button key={key} type="button" className={`acc-chip${period === key ? ' active' : ''}`} onClick={() => setPeriod(key)}>{label}</button>
  );

  return (
    <div>
      <div className="acc-period-row">
        {chip('week', 'آخر 7 أيام')}
        {chip('month', 'هذا الشهر')}
        {chip('prev', 'الشهر الماضي')}
        {chip('all', 'الكل')}
        {chip('custom', 'مخصص')}
        {period === 'custom' && (
          <span className="acc-custom-range">
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="من تاريخ" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="إلى تاريخ" />
          </span>
        )}
        <span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={exportCsv}>تصدير CSV</button>
        <button type="button" className="btn btn-gold btn-sm" onClick={() => onPrintReport({ title: 'تقرير الحسابات', rangeLabel: range.label, lines: printLines })}>طباعة التقرير</button>
      </div>

      <section className="acc-hero acc-hero-sm">
        <div className="acc-hero-glow" aria-hidden />
        <div className="acc-hero-main">
          <span className="acc-hero-lbl">صافي {range.label}</span>
          <span className="acc-hero-num">{fmtMoney(calc.net)}</span>
          <span className="acc-hero-sub">الوارد {fmtMoney(calc.income)} · المصروفات {fmtMoney(calc.expense)}</span>
        </div>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="panel-head">
            <span className="panel-ico" aria-hidden><ReceiptIcon size={20} /></span>
            <h3>الوارد حسب الطريقة ({calc.pays.length} وصل)</h3>
          </div>
          {calc.byMethod.size === 0 && <p className="sub">لا وارد بهذه الفترة.</p>}
          <div className="list-stack">
            {[...calc.byMethod.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <div key={k} className="mini-card row-between">
                <Badge tone={METHOD_TONE[k] ?? 'gray'}>{k}</Badge>
                <strong className="acc-amount-in">{fmtMoney(v)}</strong>
              </div>
            ))}
          </div>
          {calc.chargesNew > 0 && (
            <p className="sub" style={{ marginTop: 10 }}>رسوم حُمّلت على أصحاب عمل بهذه الفترة: <strong>{fmtMoney(calc.chargesNew)}</strong> (تُدفع لاحقاً عبر الوصولات)</p>
          )}
        </section>

        <section className="card">
          <div className="panel-head">
            <span className="panel-ico red" aria-hidden><MoneyIcon size={20} /></span>
            <h3>المصروفات حسب التصنيف ({calc.exps.length})</h3>
          </div>
          {calc.byCategory.size === 0 && <p className="sub">لا مصروفات بهذه الفترة.</p>}
          <div className="list-stack">
            {[...calc.byCategory.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <div key={k} className="mini-card row-between">
                <Badge tone="gray">{k}</Badge>
                <strong className="acc-amount-out">{fmtMoney(v)}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ---------------- modals ---------------- */

function EntityPicker({ label, q, setQ, value, setValue, options, placeholder }: {
  label: string; q: string; setQ: (v: string) => void;
  value: string; setValue: (v: string) => void;
  options: { id: string; label: string }[]; placeholder: string;
}) {
  return (
    <>
      <Field label={label}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} />
      </Field>
      <Field label="اختيار">
        <select value={value} onChange={(e) => setValue(e.target.value)} required>
          <option value="">— اختر —</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </Field>
    </>
  );
}

function PaymentModal({ api, profile, preset, onClose, notify }: {
  api: Api; profile: Profile; preset: AccountPreset | null;
  onClose: () => void; notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const [kind, setKind] = useState<'form' | 'employer'>(preset?.kind ?? 'form');
  const [entityId, setEntityId] = useState(preset?.kind === 'employer' ? (preset.employerId ?? '') : (preset?.formId ?? ''));
  const [jobId, setJobId] = useState(preset?.jobId ?? '');
  const [q, setQ] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>('نقد');
  const [cashboxId, setCashboxId] = useState(() => data.cashboxes.find((b) => b.is_active)?.id ?? '');
  const [date, setDate] = useState(() => dayKeyOf(nowIso()));
  const [notes, setNotes] = useState('');

  const formOptions = useMemo(() => data.forms.filter((f) => !f.archived_at)
    .filter((f) => !q || includesQ(`${f.form_code} ${f.applicant_name} ${f.phone}`, q))
    .map((f) => ({ id: f.id, label: `${f.form_code} — ${f.applicant_name} (${f.package_type})` })),
  [data.forms, q]);
  const empOptions = useMemo(() => data.employers
    .filter((e) => !q || includesQ(`${e.name} ${e.phone}`, q))
    .map((e) => ({ id: e.id, label: e.name })),
  [data.employers, q]);
  const jobOptions = useMemo(() => data.jobs
    .filter((j) => j.employer_id === entityId && !j.archived_at)
    .map((j) => ({ id: j.id, label: `${j.job_code} — ${j.title}` })),
  [data.jobs, entityId]);

  const amt = Number(amount) || 0;
  const selForm = kind === 'form' ? data.forms.find((f) => f.id === entityId) : undefined;
  const fb = selForm ? formBalance(selForm, data.payments) : null;
  const selEmp = kind === 'employer' ? data.employers.find((e) => e.id === entityId) : undefined;
  const empT = selEmp ? employerTotals(selEmp.id, data.charges, data.payments) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityId) { notify(kind === 'form' ? 'اختر استمارة أولاً' : 'اختر صاحب عمل أولاً', false); return; }
    if (!(amt > 0)) { notify('أدخل مبلغاً صحيحاً أكبر من صفر', false); return; }
    const rec: PaymentRecord = {
      id: uid(), receipt_no: undefined as unknown as number, // DB sequence assigns on sync (cleanPayload strips undefined)
      kind, form_id: kind === 'form' ? entityId : null,
      employer_id: kind === 'employer' ? entityId : null,
      job_id: kind === 'employer' ? (jobId || null) : null,
      amount: amt, method, cashbox_id: cashboxId || null,
      paid_at: new Date(date ? `${date}T12:00:00` : nowIso()).toISOString(),
      received_by: actorId(profile), received_by_name: actorName(profile),
      notes: notes.trim(), created_at: nowIso(), updated_at: nowIso(),
    };
    api.upsertLocal('payments', rec, 'internal_payments');
    const payer = kind === 'form'
      ? `${selForm?.form_code} — ${selForm?.applicant_name}`
      : selEmp?.name;
    api.writeAudit(profile, 'create_payment', 'internal_payments', rec.id, `دفعة ${fmtMoney(amt)} — ${payer ?? ''}`, notes.trim());
    notify('تم تسجيل الدفعة بنجاح');
    onClose();
  };

  return (
    <Modal title="تسجيل دفعة جديدة" onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="payment-form">تسجيل الدفعة</button>
        </>
      )}>
      <form id="payment-form" onSubmit={submit}>
        <div className="acc-seg" style={{ marginBottom: 12 }}>
          <button type="button" className={kind === 'form' ? 'active' : ''} onClick={() => { setKind('form'); setEntityId(''); setQ(''); }}>على استمارة</button>
          <button type="button" className={kind === 'employer' ? 'active' : ''} onClick={() => { setKind('employer'); setEntityId(''); setQ(''); }}>من صاحب عمل</button>
        </div>
        <div className="form-grid">
          <EntityPicker
            label={kind === 'form' ? 'بحث برقم/اسم الاستمارة' : 'بحث باسم صاحب العمل'}
            q={q} setQ={setQ} value={entityId} setValue={setEntityId}
            options={kind === 'form' ? formOptions : empOptions}
            placeholder={kind === 'form' ? 'ابحث بالكود أو اسم الزبون...' : 'ابحث بالاسم أو الرقم...'}
          />
          {kind === 'employer' && entityId && (
            <Field label="الوظيفة (اختياري)">
              <select value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">— بدون وظيفة محددة —</option>
                {jobOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
          )}
          <Field label="المبلغ (د.ع) *">
            <input type="number" min={1} step="any" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="10,000" required />
          </Field>
          <Field label="طريقة الدفع">
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="الصندوق المستلم">
            <select value={cashboxId} onChange={(e) => setCashboxId(e.target.value)}>
              <option value="">— بدون صندوق —</option>
              {data.cashboxes.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="تاريخ الدفعة">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="full">
            <Field label="ملاحظات">
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أي تفاصيل إضافية..." />
            </Field>
          </div>
        </div>
        {fb && fb.price > 0 && (
          <p className="acc-hint">
            <Badge tone={fb.remaining <= 0 ? 'green' : fb.paid > 0 ? 'amber' : 'red'}>
              سعر الاستمارة {fmtMoney(fb.price)} · المدفوع {fmtMoney(fb.paid)} · المتبقي {fmtMoney(Math.max(0, fb.remaining))}
            </Badge>
          </p>
        )}
        {empT && empT.charged > 0 && (
          <p className="acc-hint">
            <Badge tone={empT.remaining <= 0 ? 'green' : empT.paid > 0 ? 'amber' : 'red'}>
              الرسوم {fmtMoney(empT.charged)} · المدفوع {fmtMoney(empT.paid)} · المتبقي {fmtMoney(Math.max(0, empT.remaining))}
            </Badge>
          </p>
        )}
        {amt > 0 && fb && fb.remaining > 0 && amt > fb.remaining && (
          <div className="alert alert-amber" role="alert">المبلغ أكبر من المتبقّي على الاستمارة — سيُسجَّل كدفعة كاملة ويظهر الزائد بكشف الحساب.</div>
        )}
        <p className="sub">سيحمل الوصل رقماً متسلسلاً تلقائياً بعد الحفظ والمزامنة.</p>
      </form>
    </Modal>
  );
}

function ExpenseModal({ api, profile, onClose, notify }: {
  api: Api; profile: Profile;
  onClose: () => void; notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('أخرى');
  const [amount, setAmount] = useState('');
  const [cashboxId, setCashboxId] = useState(() => data.cashboxes.find((b) => b.is_active)?.id ?? '');
  const [date, setDate] = useState(() => dayKeyOf(nowIso()));
  const [notes, setNotes] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    if (!title.trim()) { notify('أدخل عنوان المصروف', false); return; }
    if (!(amt > 0)) { notify('أدخل مبلغاً صحيحاً', false); return; }
    const rec = {
      id: uid(), title: title.trim(), category, amount: amt,
      cashbox_id: cashboxId || null,
      spent_at: new Date(date ? `${date}T12:00:00` : nowIso()).toISOString(),
      spent_by_name: actorName(profile), notes: notes.trim(),
      created_at: nowIso(), updated_at: nowIso(),
    };
    api.upsertLocal('expenses', rec, 'internal_expenses');
    api.writeAudit(profile, 'create_expense', 'internal_expenses', rec.id, `${title.trim()} — ${fmtMoney(amt)}`);
    notify('تم تسجيل المصروف');
    onClose();
  };

  return (
    <Modal title="تسجيل مصروف جديد" onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="expense-form">تسجيل المصروف</button>
        </>
      )}>
      <form id="expense-form" onSubmit={submit}>
        <div className="form-grid">
          <Field label="عنوان المصروف *">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="إيجار المكتب، حملة إعلان..." required />
          </Field>
          <Field label="التصنيف">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="المبلغ (د.ع) *">
            <input type="number" min={1} step="any" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <Field label="من صندوق">
            <select value={cashboxId} onChange={(e) => setCashboxId(e.target.value)}>
              <option value="">— بدون صندوق —</option>
              {data.cashboxes.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="التاريخ">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="ملاحظات">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function ChargeModal({ api, profile, preset, onClose, notify }: {
  api: Api; profile: Profile; preset: { employerId?: string; jobId?: string } | null;
  onClose: () => void; notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const [employerId, setEmployerId] = useState(preset?.employerId ?? '');
  const [jobId, setJobId] = useState(preset?.jobId ?? '');
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => dayKeyOf(nowIso()));
  const [notes, setNotes] = useState('');

  const empOptions = useMemo(() => data.employers
    .filter((e) => !q || includesQ(`${e.name} ${e.phone}`, q))
    .map((e) => ({ id: e.id, label: e.name })),
  [data.employers, q]);
  const jobOptions = useMemo(() => data.jobs
    .filter((j) => j.employer_id === employerId && !j.archived_at)
    .map((j) => ({ id: j.id, label: `${j.job_code} — ${j.title}` })),
  [data.jobs, employerId]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    if (!employerId) { notify('اختر صاحب عمل أولاً', false); return; }
    if (!title.trim()) { notify('أدخل عنوان الرسم', false); return; }
    if (!(amt > 0)) { notify('أدخل مبلغاً صحيحاً', false); return; }
    const emp = data.employers.find((x) => x.id === employerId);
    const rec: EmployerCharge = {
      id: uid(), employer_id: employerId, job_id: jobId || null,
      title: title.trim(), amount: amt,
      charged_at: new Date(date ? `${date}T12:00:00` : nowIso()).toISOString(),
      charged_by_name: actorName(profile), notes: notes.trim(),
      created_at: nowIso(), updated_at: nowIso(),
    };
    api.upsertLocal('charges', rec, 'internal_charges');
    api.writeAudit(profile, 'create_charge', 'internal_charges', rec.id, `${title.trim()} — ${fmtMoney(amt)} على ${emp?.name ?? ''}`);
    notify('تم تحميل الرسم على صاحب العمل');
    onClose();
  };

  return (
    <Modal title="إضافة رسم على صاحب عمل" onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="charge-form">تحميل الرسم</button>
        </>
      )}>
      <form id="charge-form" onSubmit={submit}>
        <div className="form-grid">
          <EntityPicker label="بحث باسم صاحب العمل" q={q} setQ={setQ} value={employerId} setValue={(v) => { setEmployerId(v); setJobId(''); }}
            options={empOptions} placeholder="ابحث بالاسم أو الرقم..." />
          {employerId && (
            <Field label="الوظيفة المعنية (اختياري)">
              <select value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">— رسم عام على صاحب العمل —</option>
                {jobOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
          )}
          <Field label="عنوان الرسم *">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: رسم توظيف ناجح" list="charge-presets" required />
            <datalist id="charge-presets">
              {CHARGE_PRESETS.map((c) => <option key={c} value={c} />)}
            </datalist>
          </Field>
          <Field label="المبلغ (د.ع) *">
            <input type="number" min={1} step="any" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <Field label="تاريخ التحميل">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="ملاحظات">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
        <p className="sub">سيظهر الرسم بمستحقات صاحب العمل وكشف حسابه حتى يُسدَّد بدفعة.</p>
      </form>
    </Modal>
  );
}

function BoxModal({ api, profile, onClose, notify }: {
  api: Api; profile: Profile;
  onClose: () => void; notify: (m: string, ok?: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('cash');
  const [opening, setOpening] = useState('');
  const [notes, setNotes] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { notify('أدخل اسم الصندوق', false); return; }
    const rec: Cashbox = {
      id: uid(), name: name.trim(), kind,
      opening_balance: Math.max(0, Number(opening) || 0),
      is_active: true, notes: notes.trim(),
      created_at: nowIso(), updated_at: nowIso(),
    };
    api.upsertLocal('cashboxes', rec, 'internal_cashboxes');
    api.writeAudit(profile, 'create_cashbox', 'internal_cashboxes', rec.id, name.trim());
    notify('تم إنشاء الصندوق');
    onClose();
  };

  return (
    <Modal title="إنشاء صندوق جديد" onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="box-form">إنشاء الصندوق</button>
        </>
      )}>
      <form id="box-form" onSubmit={submit}>
        <div className="form-grid">
          <Field label="اسم الصندوق *">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="الصندوق النقدي، زين كاش..." required />
          </Field>
          <Field label="النوع">
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="cash">نقدي</option>
              <option value="zaincash">زين كاش</option>
              <option value="bank">حساب مصرفي</option>
              <option value="other">أخرى</option>
            </select>
          </Field>
          <Field label="الرصيد الافتتاحي (د.ع)">
            <input type="number" min={0} step="any" inputMode="numeric" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
          </Field>
          <Field label="ملاحظات">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function TransferModal({ api, profile, onClose, notify }: {
  api: Api; profile: Profile;
  onClose: () => void; notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const boxes = data.cashboxes.filter((b) => b.is_active);
  const [fromId, setFromId] = useState(boxes[0]?.id ?? '');
  const [toId, setToId] = useState(boxes[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => dayKeyOf(nowIso()));
  const [notes, setNotes] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount) || 0;
    if (!fromId || !toId || fromId === toId) { notify('اختر صندوقين مختلفين للتحويل', false); return; }
    if (!(amt > 0)) { notify('أدخل مبلغاً صحيحاً', false); return; }
    const rec = {
      id: uid(), from_box_id: fromId, to_box_id: toId, amount: amt,
      transferred_at: new Date(date ? `${date}T12:00:00` : nowIso()).toISOString(),
      transferred_by_name: actorName(profile), notes: notes.trim(),
      created_at: nowIso(), updated_at: nowIso(),
    };
    api.upsertLocal('transfers', rec, 'internal_box_transfers');
    api.writeAudit(profile, 'box_transfer', 'internal_box_transfers', rec.id, `تحويل ${fmtMoney(amt)} بين الصناديق`);
    notify('تم تسجيل التحويل');
    onClose();
  };

  return (
    <Modal title="تحويل بين الصناديق" onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>إلغاء</button>
          <button className="btn btn-gold" type="submit" form="transfer-form">تسجيل التحويل</button>
        </>
      )}>
      <form id="transfer-form" onSubmit={submit}>
        <div className="form-grid">
          <Field label="من صندوق">
            <select value={fromId} onChange={(e) => setFromId(e.target.value)}>
              {boxes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="إلى صندوق">
            <select value={toId} onChange={(e) => setToId(e.target.value)}>
              {boxes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="المبلغ (د.ع) *">
            <input type="number" min={1} step="any" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <Field label="التاريخ">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="full">
            <Field label="ملاحظات">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </div>
      </form>
    </Modal>
  );
}
