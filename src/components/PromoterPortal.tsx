import { useState } from 'react';
import type { InternalData } from '../lib/types';
import { supabase } from '../lib/supabase';
import { fmtDate, fmtMoney } from '../lib/utils';
import { promoterBalance } from '../lib/promoters';
import { Badge } from './ui';
import { MegaphoneIcon, WalletIcon } from './icons';

interface PortalMovement {
  created_at: string;
  kind: string;
  amount: number;
  notes: string;
  method: string;
  form_code: string | null;
}

interface PortalForm {
  form_code: string;
  applicant_name: string;
  status: string;
  created_at: string;
}

interface PortalResult {
  promoter: {
    code: string;
    name: string;
    is_active: boolean;
    commission_type: string;
    commission_value: number;
  };
  balance: number;
  earned: number;
  paid_out: number;
  commissions_count: number;
  forms_count: number;
  movements: PortalMovement[];
  forms: PortalForm[];
}

const KIND_LABEL: Record<string, string> = {
  commission: 'عمولة استمارة',
  payout: 'صرف مستحقات',
  adjustment: 'تسوية',
};

const KIND_TONE: Record<string, 'green' | 'red' | 'blue'> = {
  commission: 'green',
  payout: 'red',
  adjustment: 'blue',
};

const digitsOf = (s: string) => (s || '').replace(/\D/g, '');

const phoneMatches = (stored: string, entered: string) => {
  const a = digitsOf(stored);
  const b = digitsOf(entered);
  if (!a || !b) return false;
  return a === b || a.slice(-10) === b.slice(-10);
};

const readSaved = (key: string): string => {
  try { return sessionStorage.getItem(key) ?? ''; } catch { return ''; }
};

/**
 * Public self-service page for promoters (no login): enter your code + phone
 * to see your wallet. Live data comes from the get_promoter_statement RPC
 * which validates the match server-side; in demo mode it falls back to the
 * locally loaded data.
 */
export function PromoterPortal({ data }: { data: InternalData }) {
  const [code, setCode] = useState(() => readSaved('promoter-portal-code'));
  const [phone, setPhone] = useState(() => readSaved('promoter-portal-phone'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PortalResult | null>(null);

  const lookupLocal = (): PortalResult | null => {
    const p = data.promoters.find((x) => x.code.toUpperCase() === code.trim().toUpperCase());
    if (!p) return null;
    if (!phoneMatches(p.phone, phone) && !phoneMatches(p.phone2 ?? '', phone)) return null;
    const ledger = data.promoterLedger
      .filter((e) => e.promoter_id === p.id)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const forms = data.forms
      .filter((f) => f.promoter_id === p.id)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      promoter: {
        code: p.code, name: p.name, is_active: p.is_active,
        commission_type: p.commission_type, commission_value: p.commission_value,
      },
      balance: promoterBalance(p.id, data.promoterLedger),
      earned: ledger.filter((e) => Number(e.amount) > 0).reduce((a, e) => a + Number(e.amount || 0), 0),
      paid_out: ledger.filter((e) => e.kind === 'payout').reduce((a, e) => a + Math.abs(Number(e.amount || 0)), 0),
      commissions_count: ledger.filter((e) => e.kind === 'commission').length,
      forms_count: forms.length,
      movements: ledger.slice(0, 60).map((e) => ({
        created_at: e.created_at, kind: e.kind, amount: Number(e.amount || 0),
        notes: e.notes, method: e.method,
        form_code: e.form_id ? data.forms.find((f) => f.id === e.form_id)?.form_code ?? null : null,
      })),
      forms: forms.slice(0, 30).map((f) => ({
        form_code: f.form_code, applicant_name: f.applicant_name, status: f.status, created_at: f.created_at,
      })),
    };
  };

  const lookup = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    setError('');
    setResult(null);
    if (!code.trim() || !phone.trim()) {
      setError('أدخل الكود الخاص بك ورقم هاتفك المسجل بالمكتب.');
      return;
    }
    setLoading(true);
    try {
      let res: PortalResult | null = null;
      if (supabase) {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_promoter_statement', {
          p_code: code.trim(), p_phone: phone.trim(),
        });
        if (!rpcErr && rpcData) res = rpcData as PortalResult;
      }
      if (!res) res = lookupLocal();
      if (!res) {
        setError('لا توجد بيانات مطابقة — تأكد من الكود ورقم الهاتف كما أعطاك إياه المكتب.');
        return;
      }
      try {
        sessionStorage.setItem('promoter-portal-code', code.trim());
        sessionStorage.setItem('promoter-portal-phone', phone.trim());
      } catch { /* private mode — ignore */ }
      setResult(res);
    } catch {
      setError('حدث خطأ أثناء البحث — تحقق من الاتصال وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setResult(null);
    setError('');
  };

  return (
    <div className="portal-wrap">
      <div className="portal-card">
        <div className="portal-head">
          <span className="brand-mark" aria-hidden>م</span>
          <div>
            <h1>حساب المروج</h1>
            <p>مكسب — الإدارة الداخلية</p>
          </div>
          <span className="spacer" />
          <MegaphoneIcon size={26} />
        </div>

        <p className="portal-hint">
          أدخل الكود الخاص بك ورقم هاتفك المسجل بالمكتب لعرض رصيد محفظتك وآخر الحركات.
        </p>

        <form onSubmit={lookup} className="portal-form">
          <label>
            كود المروج
            <input
              value={code} dir="ltr" placeholder="مثال: K7X2P9QMA" autoComplete="off"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </label>
          <label>
            رقم الهاتف
            <input
              value={phone} dir="ltr" placeholder="07xxxxxxxxx" inputMode="tel" autoComplete="tel"
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-gold portal-submit" disabled={loading}>
            {loading ? 'جاري البحث…' : 'عرض حسابي'}
          </button>
        </form>

        {error && <div className="alert portal-alert" role="alert">{error}</div>}

        {result && (
          <div className="portal-result">
            <div className="portal-who">
              <span className="avatar" aria-hidden>{(result.promoter.name || '؟').trim().charAt(0)}</span>
              <div>
                <strong>{result.promoter.name}</strong>
                <span className="sub mono" dir="ltr">{result.promoter.code}</span>
              </div>
              <Badge tone={result.promoter.is_active ? 'green' : 'gray'}>
                {result.promoter.is_active ? 'نشط' : 'معطّل'}
              </Badge>
            </div>

            <div className="portal-balance">
              <span className="pb-l">رصيد محفظتك الحالي</span>
              <span className="pb-v">{fmtMoney(result.balance)}</span>
              <span className="pb-s">
                {result.promoter.commission_type === 'percent'
                  ? `عمولتك: ${result.promoter.commission_value}% من سعر كل استمارة تجلبها`
                  : `عمولتك: ${fmtMoney(result.promoter.commission_value)} عن كل استمارة تجلبها`}
              </span>
            </div>

            <div className="portal-stats">
              <div className="portal-stat"><strong>{result.forms_count}</strong><span className="sub">استمارة جلبتها</span></div>
              <div className="portal-stat"><strong>{result.commissions_count}</strong><span className="sub">عمولة مستلمة</span></div>
              <div className="portal-stat"><strong>{fmtMoney(result.paid_out)}</strong><span className="sub">مجموع ما استلمته نقداً</span></div>
            </div>

            <h4 className="section-title"><WalletIcon size={16} /> آخر حركات المحفظة</h4>
            {result.movements.length === 0 ? (
              <p className="sub">لا حركات بعد — أول استمارة تُربط بك ستظهر عمولتها هنا.</p>
            ) : (
              <div className="list-stack">
                {result.movements.map((m, i) => (
                  <div key={`${m.created_at}-${i}`} className="mini-card row-between led-row">
                    <div className="led-main">
                      <Badge tone={KIND_TONE[m.kind] ?? 'blue'}>{KIND_LABEL[m.kind] ?? m.kind}</Badge>
                      <span className="sub">{fmtDate(m.created_at)}{m.method ? ` · ${m.method}` : ''}</span>
                      {(m.notes || m.form_code) && (
                        <span className="sub led-notes">{m.form_code ? `${m.form_code} — ` : ''}{m.notes}</span>
                      )}
                    </div>
                    <strong className={m.amount >= 0 ? 'acc-amount-in led-amt' : 'acc-amount-out led-amt'}>
                      {m.amount >= 0 ? '+' : ''}{fmtMoney(m.amount)}
                    </strong>
                  </div>
                ))}
              </div>
            )}

            {result.forms.length > 0 && (
              <>
                <h4 className="section-title">استماراتك الأخيرة</h4>
                <div className="list-stack">
                  {result.forms.map((f) => (
                    <div key={f.form_code} className="mini-card row-between">
                      <span><span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong></span>
                      <span className="sub">{f.status} · {fmtDate(f.created_at)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="form-actions" style={{ marginTop: 16 }}>
              <button type="button" className="btn btn-outline" onClick={reset}>بحث آخر</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
