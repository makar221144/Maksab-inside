import { useMemo, useRef, useState } from 'react';
import type { InternalData, Profile } from '../lib/types';
import { fmtDateTime, fmtMoney, nowIso } from '../lib/utils';
import { Badge, Field, Modal } from './ui';
import { DownloadIcon, ShieldIcon, UploadIcon } from './icons';
import { boxBalanceOf } from './Accounts';
import type { ViewKey } from './Header';
import type { useInternalData } from '../hooks/useInternalData';

type Api = ReturnType<typeof useInternalData>;

interface BackupFile {
  app: string;
  version: number;
  exportedAt: string;
  exportedBy?: string;
  data: Partial<InternalData>;
  settings: Record<string, unknown>;
}

const BOX_KIND_LABEL: Record<string, string> = {
  cash: 'نقدي',
  zaincash: 'زين كاش',
  bank: 'مصرفي',
};

export function SettingsView({ api, profile, go, notify }: {
  api: Api; profile: Profile;
  go: (v: ViewKey) => void;
  notify: (msg: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const [price, setPrice] = useState<string>(String(Number(data.settings.default_form_price ?? 10000) || 0));
  const [pendingRestore, setPendingRestore] = useState<BackupFile | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => ([
    ['أصحاب العمل', data.employers.length],
    ['الوظائف', data.jobs.length],
    ['الاستمارات', data.forms.length],
    ['الفرص المسندة', data.opportunities.length],
    ['المكالمات', data.callLogs.length],
    ['المدفوعات', data.payments.length],
    ['الرسوم', data.charges.length],
    ['المصروفات', data.expenses.length],
    ['المروجون', data.promoters.length],
    ['حركات محافظ المروجين', data.promoterLedger.length],
    ['سجلات التدقيق', data.auditLogs.length],
  ] as const), [data]);

  const savePrice = () => {
    const val = Math.max(0, Number(price) || 0);
    api.saveSetting('default_form_price', val);
    notify(`تم حفظ السعر الافتراضي للاستمارة: ${fmtMoney(val)}`);
  };

  const downloadBackup = () => {
    const backup: BackupFile = {
      app: 'maksab-inside-backup',
      version: 1,
      exportedAt: nowIso(),
      exportedBy: profile.full_name || profile.email,
      data: {
        employers: data.employers,
        jobs: data.jobs,
        forms: data.forms,
        opportunities: data.opportunities,
        callLogs: data.callLogs,
        payments: data.payments,
        charges: data.charges,
        expenses: data.expenses,
        cashboxes: data.cashboxes,
        transfers: data.transfers,
        promoters: data.promoters,
        promoterLedger: data.promoterLedger,
        auditLogs: data.auditLogs,
      },
      settings: { ...data.settings },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maksab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('تم تنزيل النسخة الاحتياطية — احفظها في مكان آمن');
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as BackupFile;
      if (parsed?.app !== 'maksab-inside-backup' || !parsed.data || !Array.isArray(parsed.data.jobs) || !Array.isArray(parsed.data.forms)) {
        notify('الملف ليس نسخة احتياطية صالحة من نظام مكسب', false);
        return;
      }
      setPendingRestore(parsed);
    } catch {
      notify('تعذّرت قراءة الملف — تأكد أنه ملف JSON للنسخ الاحتياطي', false);
    }
  };

  const doRestore = () => {
    if (!pendingRestore) return;
    const d = pendingRestore.data;
    let n = 0;
    (d.employers ?? []).forEach((r) => { api.upsertLocal('employers', r, 'internal_employers'); n++; });
    (d.jobs ?? []).forEach((r) => { api.upsertLocal('jobs', r, 'internal_jobs'); n++; });
    (d.promoters ?? []).forEach((r) => { api.upsertLocal('promoters', r, 'internal_promoters'); n++; });
    (d.forms ?? []).forEach((r) => { api.upsertLocal('forms', r, 'internal_forms'); n++; });
    (d.opportunities ?? []).forEach((r) => { api.upsertLocal('opportunities', r, 'internal_form_opportunities'); n++; });
    (d.callLogs ?? []).forEach((r) => { api.upsertLocal('callLogs', r, 'internal_call_logs'); n++; });
    (d.payments ?? []).forEach((r) => { api.upsertLocal('payments', r, 'internal_payments'); n++; });
    (d.charges ?? []).forEach((r) => { api.upsertLocal('charges', r, 'internal_charges'); n++; });
    (d.expenses ?? []).forEach((r) => { api.upsertLocal('expenses', r, 'internal_expenses'); n++; });
    (d.cashboxes ?? []).forEach((r) => { api.upsertLocal('cashboxes', r, 'internal_cashboxes'); n++; });
    (d.transfers ?? []).forEach((r) => { api.upsertLocal('transfers', r, 'internal_box_transfers'); n++; });
    (d.promoterLedger ?? []).forEach((r) => { api.upsertLocal('promoterLedger', r, 'internal_promoter_ledger'); n++; });
    Object.entries(pendingRestore.settings ?? {}).forEach(([k, v]) => api.saveSetting(k, v));
    api.writeAudit(profile, 'restore_backup', 'internal_app_settings', 'backup', `استعادة نسخة احتياطية (${pendingRestore.exportedAt}) — ${n} سجل`);
    setPendingRestore(null);
    notify(`تمت استعادة ${n} سجل من النسخة الاحتياطية — ستتم مزامنتها الآن`);
  };

  const restoreCounts = pendingRestore ? [
    ['أصحاب عمل', pendingRestore.data.employers?.length ?? 0],
    ['وظائف', pendingRestore.data.jobs?.length ?? 0],
    ['استمارات', pendingRestore.data.forms?.length ?? 0],
    ['فرص', pendingRestore.data.opportunities?.length ?? 0],
    ['مكالمات', pendingRestore.data.callLogs?.length ?? 0],
    ['مدفوعات', pendingRestore.data.payments?.length ?? 0],
  ] as const : [];

  return (
    <div>
      <div className="toolbar">
        <h2>الإعدادات</h2>
        <div className="spacer" />
        {api.demoMode && <Badge tone="amber">وضع تجريبي محلي</Badge>}
        <Badge tone={isManager ? 'violet' : 'blue'}>{isManager ? 'مدير النظام' : 'موظف'}</Badge>
      </div>

      <section className="card">
        <div className="panel-head">
          <span className="panel-ico gold" aria-hidden><ShieldIcon size={20} /></span>
          <h3>النسخ الاحتياطي والاستعادة</h3>
        </div>
        {!isManager && (
          <div className="alert">النسخ الاحتياطي والاستعادة متاحان للمدير فقط — حمايةً لبيانات المكتب.</div>
        )}
        <p className="sub">
          نزّل نسخة كاملة (أصحاب عمل، وظائف، استمارات، فرص، مكالمات، حسابات، سجلات تدقيق) بملف واحد واحفظها بمكان آمن.
          عند الاستيراد تُحدَّث السجلات الموجودة وتُضاف الناقصة — لا تُحذف السجلات الحالية غير الموجودة بالنسخة.
        </p>
        <div className="form-actions" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-lapis" onClick={downloadBackup} disabled={!isManager}>
            <DownloadIcon size={16} /> تنزيل نسخة احتياطية (JSON)
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()} disabled={!isManager}>
            <UploadIcon size={16} /> استيراد نسخة احتياطية
          </button>
          <input
            ref={fileRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void onFile(f); }}
          />
        </div>
        <p className="sub">آخر نسخة تُنزَّل الآن تشمل <strong>{counts.reduce((a, [, n]) => a + n, 0)}</strong> سجلاً عبر كل الجداول.</p>
      </section>

      <section className="card">
        <div className="panel-head">
          <h3>أسعار وإعدادات التشغيل</h3>
        </div>
        <div className="form-grid">
          <Field label="السعر الافتراضي للاستمارة (د.ع)" hint="يُقترح تلقائياً عند إنشاء استمارة جديدة ويمكن تغييره لكل استمارة">
            <input
              type="number" min={0} step="any" inputMode="numeric"
              value={price} disabled={!isManager}
              onChange={(e) => setPrice(e.target.value)}
            />
          </Field>
        </div>
        <div className="form-actions" style={{ marginTop: 10 }}>
          <button type="button" className="btn btn-gold" onClick={savePrice} disabled={!isManager}>حفظ السعر الافتراضي</button>
          {!isManager && <span className="sub">التعديل للمدير فقط — السعر الحالي يُعرض للاطّلاع.</span>}
        </div>
      </section>

      <section className="card">
        <div className="panel-head">
          <h3>الصناديق المالية</h3>
          <span className="spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => go('accounts')}>إدارتها من قسم الحسابات</button>
        </div>
        {data.cashboxes.length === 0 ? (
          <p className="sub">لا صناديق بعد — أضفها من قسم الحسابات.</p>
        ) : (
          <div className="list-stack">
            {data.cashboxes.map((b) => (
              <div key={b.id} className="mini-card row-between">
                <div>
                  <strong>{b.name}</strong>
                  <span className="sub">{BOX_KIND_LABEL[b.kind] ?? b.kind} · الرصيد الحالي {fmtMoney(boxBalanceOf(b, data))}</span>
                </div>
                <Badge tone={b.is_active ? 'green' : 'gray'}>{b.is_active ? 'مفعّل' : 'معطّل'}</Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="panel-head">
          <h3>بيانات النظام الحالية</h3>
        </div>
        <dl className="kv">
          {counts.map(([label, n]) => (
            <div key={label} style={{ display: 'contents' }}>
              <dt>{label}</dt><dd>{n}</dd>
            </div>
          ))}
          <dt>المستخدم الحالي</dt><dd>{profile.full_name || profile.email} ({isManager ? 'مدير' : 'موظف'})</dd>
          <dt>وضع التشغيل</dt><dd>{api.demoMode ? 'تجريبي محلي — البيانات على هذا الجهاز فقط' : 'حي — متزامن مع السحابة'}</dd>
        </dl>
      </section>

      {pendingRestore && (
        <Modal title="تأكيد استعادة نسخة احتياطية" onClose={() => setPendingRestore(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setPendingRestore(null)}>إلغاء</button>
              <button type="button" className="btn btn-gold" onClick={doRestore}>استعادة الآن</button>
            </>
          )}>
          <p>
            النسخة المختارة: <strong>{fmtDateTime(pendingRestore.exportedAt)}</strong>
            {pendingRestore.exportedBy && <> بواسطة <strong>{pendingRestore.exportedBy}</strong></>}
          </p>
          <p className="sub">
            تحتوي: {restoreCounts.map(([l, n]) => `${l}: ${n}`).join(' · ')}
          </p>
          <p className="sub">
            الاستعادة تُحدِّث السجلات ذات نفس المعرّف وتضيف الناقص عبر طابور المزامنة — السجلات الحالية غير الموجودة بالنسخة
            <strong> لن تُحذف</strong>. يُنصح بتنزيل نسخة حالية قبل الاستعادة.
          </p>
        </Modal>
      )}
    </div>
  );
}
