import { useState } from 'react';
import type { Profile } from '../lib/types';
import { Field } from './ui';

export function LoginScreen({ demoMode, onSupabaseLogin, onDemoLogin, busy }: {
  demoMode: boolean;
  onSupabaseLogin: (email: string, password: string) => Promise<string>;
  onDemoLogin: (role: 'manager' | 'employee') => void;
  busy: boolean;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const err = await onSupabaseLogin(email.trim(), password);
    if (err) setError(err);
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand">
          <span className="brand-mark" aria-hidden>م</span>
          <span>مكسب — الإدارة الداخلية<small>نظام إدارة شركة التوظيف</small></span>
        </div>
        <p style={{ textAlign: 'center', color: 'var(--muted)', marginBottom: 18 }}>
          سجّل الدخول للوصول إلى الوظائف والاستمارات وسجل المكالمات
        </p>

        {demoMode ? (
          <div>
            <div className="alert alert-ok" style={{ textAlign: 'center' }}>
              وضع تجريبي محلي — لم يتم ضبط متغيرات Supabase بعد.
              ادخل بأي دور لاستكشاف النظام ببيانات تجريبية على هذا الجهاز.
            </div>
            <div className="list-stack">
              <button type="button" className="btn btn-primary" onClick={() => onDemoLogin('manager')} disabled={busy}>
                دخول تجريبي كمدير (صلاحيات كاملة + تجاوز رصيد)
              </button>
              <button type="button" className="btn" onClick={() => onDemoLogin('employee')} disabled={busy}>
                دخول تجريبي كموظف
              </button>
            </div>
            <p className="sub" style={{ textAlign: 'center', marginTop: 12 }}>
              للربط الحقيقي: أضف VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY في .env.local — راجع README.
            </p>
          </div>
        ) : (
          <form onSubmit={submit}>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <div className="list-stack">
              <Field label="البريد الإلكتروني">
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@agency.com" dir="ltr" style={{ textAlign: 'left' }} autoComplete="email" />
              </Field>
              <Field label="كلمة المرور">
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" style={{ textAlign: 'left' }} autoComplete="current-password" />
              </Field>
              <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'جاري الدخول...' : 'تسجيل الدخول'}</button>
            </div>
            <p className="sub" style={{ textAlign: 'center', marginTop: 12 }}>
              يُنشئ المدير حسابات الفريق من لوحة Supabase ← Authentication ← Users.
              أول دخول ينشئ لك ملف «موظف» تلقائياً؛ رقّي المدير الأول من SQL Editor (README).
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
