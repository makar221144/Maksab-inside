import { useEffect, useMemo, useState } from 'react';
import type { FormRecord, Profile, Promoter, PromoterLedgerKind } from '../lib/types';
import { avatarClsOf, copyText, downloadCsv, fmtDate, fmtMoney, isThisMonth, nowIso, uid } from '../lib/utils';
import { Badge, Field, Modal } from './ui';
import { DownloadIcon, PlusIcon, WalletIcon } from './icons';
import { nextPromoterCode, promoterBalance } from '../lib/promoters';
import type { useInternalData } from '../hooks/useInternalData';

type Api = ReturnType<typeof useInternalData>;

const KIND_LABEL: Record<PromoterLedgerKind, string> = {
  commission: 'عمولة استمارة',
  payout: 'صرف مستحقات',
  adjustment: 'تسوية يدوية',
};

const KIND_TONE: Record<PromoterLedgerKind, 'green' | 'red' | 'blue'> = {
  commission: 'green',
  payout: 'red',
  adjustment: 'blue',
};

const blankPromoter = (code: string, profile: Profile): Promoter => ({
  id: uid(), code, name: '', phone: '', phone2: '', notes: '',
  commission_type: 'fixed', commission_value: 2000, is_active: true,
  created_by: profile.id.startsWith('demo-') ? null : profile.id,
  created_at: nowIso(), updated_at: nowIso(),
});

function commissionLabel(p: Promoter): string {
  return p.commission_type === 'percent'
    ? `${p.commission_value}% من سعر الاستمارة`
    : `${fmtMoney(p.commission_value)} لكل استمارة`;
}

export function PromotersView({ api, profile, notify, onOpenForm, focusPromoterId, onFocusConsumed, createNonce, onCreateConsumed }: {
  api: Api;
  profile: Profile;
  notify: (msg: string, ok?: boolean) => void;
  onOpenForm: (f: FormRecord) => void;
  focusPromoterId: string | null;
  onFocusConsumed: () => void;
  createNonce: number;
  onCreateConsumed: () => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  const actorName = profile.full_name || profile.email;

  const [q, setQ] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Promoter | null>(null);
  const [payoutFor, setPayoutFor] = useState<Promoter | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Promoter | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState('نقد');
  const [payBox, setPayBox] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [adjustAmt, setAdjustAmt] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');

  useEffect(() => {
    if (!focusPromoterId) return;
    setDetailId(focusPromoterId);
    onFocusConsumed();
  }, [focusPromoterId, onFocusConsumed]);

  useEffect(() => {
    if (!createNonce) return;
    if (!isManager) {
      notify('إضافة المروجين للمدير فقط', false);
    } else {
      setEditing(blankPromoter(nextPromoterCode(data.promoters), profile));
    }
    onCreateConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createNonce]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.promoters
      .map((p) => {
        const balance = promoterBalance(p.id, data.promoterLedger);
        const formsCount = data.forms.filter((f) => f.promoter_id === p.id).length;
        const earned = data.promoterLedger.filter((e) => e.promoter_id === p.id && e.amount > 0).reduce((a, e) => a + Number(e.amount || 0), 0);
        return { p, balance, formsCount, earned };
      })
      .filter(({ p }) => !needle || p.name.toLowerCase().includes(needle) || p.code.toLowerCase().includes(needle) || (p.phone || '').includes(needle))
      .sort((a, b) => Number(b.p.is_active) - Number(a.p.is_active) || b.balance - a.balance);
  }, [data.promoters, data.promoterLedger, data.forms, q]);

  const pendingTotal = rows.reduce((a, r) => a + (r.balance > 0 ? r.balance : 0), 0);
  const commissionsMonth = data.promoterLedger
    .filter((e) => e.kind === 'commission' && isThisMonth(e.created_at))
    .reduce((a, e) => a + Number(e.amount || 0), 0);
  const payoutsMonth = data.promoterLedger
    .filter((e) => e.kind === 'payout' && isThisMonth(e.created_at))
    .reduce((a, e) => a + Math.abs(Number(e.amount || 0)), 0);
  const activeCount = data.promoters.filter((p) => p.is_active).length;

  const detail = detailId ? data.promoters.find((p) => p.id === detailId) ?? null : null;
  const detailBalance = detail ? promoterBalance(detail.id, data.promoterLedger) : 0;
  const promoterLink = `${window.location.origin}${window.location.pathname}#promoter`;
  const detailLedger = detail
    ? data.promoterLedger.filter((e) => e.promoter_id === detail.id).slice().sort((a, b) => b.created_at.localeCompare(a.created_at))
    : [];
  const detailForms = detail
    ? data.forms.filter((f) => f.promoter_id === detail.id).slice().sort((a, b) => b.created_at.localeCompare(a.created_at))
    : [];

  const savePromoter = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) { notify('اسم المروج مطلوب', false); return; }
    const code = editing.code.trim().toUpperCase() || nextPromoterCode(data.promoters);
    const clash = data.promoters.find((p) => p.id !== editing.id && p.code.toUpperCase() === code);
    if (clash) { notify(`الكود ${code} مستخدم من قبل مروج آخر (${clash.name})`, false); return; }
    const isNew = !data.promoters.some((p) => p.id === editing.id);
    const saved: Promoter = {
      ...editing,
      name: editing.name.trim(),
      code,
      commission_value: Math.max(0, Number(editing.commission_value) || 0),
      updated_at: nowIso(),
    };
    api.upsertLocal('promoters', saved, 'internal_promoters');
    api.writeAudit(profile, isNew ? 'create_promoter' : 'update_promoter', 'internal_promoters', saved.id, `${saved.code} — ${saved.name}`);
    notify(isNew ? 'تمت إضافة المروج بنجاح' : 'تم حفظ بيانات المروج');
    setEditing(null);
  };

  const openPayout = (p: Promoter) => {
    setPayAmt(String(Math.max(0, promoterBalance(p.id, data.promoterLedger))));
    setPayMethod('نقد');
    setPayBox(data.cashboxes.find((b) => b.is_active)?.id ?? '');
    setPayNotes('');
    setPayoutFor(p);
  };

  const doPayout = () => {
    if (!payoutFor) return;
    const bal = promoterBalance(payoutFor.id, data.promoterLedger);
    const amt = Number(payAmt);
    if (!amt || amt <= 0) { notify('أدخل مبلغاً صحيحاً للصرف', false); return; }
    if (amt > bal) { notify(`المبلغ أكبر من رصيد المروج الحالي (${fmtMoney(bal)})`, false); return; }
    const ts = nowIso();
    api.upsertLocal('promoterLedger', {
      id: uid(), promoter_id: payoutFor.id, kind: 'payout', amount: -amt,
      form_id: null, cashbox_id: payBox || null, method: payMethod,
      notes: payNotes.trim() || 'صرف مستحقات',
      created_by_name: actorName, created_at: ts, updated_at: ts,
    }, 'internal_promoter_ledger');
    if (payBox) {
      api.upsertLocal('expenses', {
        id: uid(), title: `مستحقات المروج ${payoutFor.name} (${payoutFor.code})`, category: 'عمولات المروجين',
        amount: amt, cashbox_id: payBox, spent_at: ts, spent_by_name: actorName,
        notes: payNotes.trim(), created_at: ts, updated_at: ts,
      }, 'internal_expenses');
    }
    api.writeAudit(profile, 'promoter_payout', 'internal_promoter_ledger', payoutFor.id, `${payoutFor.code} — ${payoutFor.name}`, `صرف ${fmtMoney(amt)}${payBox ? ' من صندوق' : ' (دفع خارجي)'}`);
    notify(`تم صرف ${fmtMoney(amt)} للمروج ${payoutFor.name}`);
    setPayoutFor(null);
  };

  const doAdjust = () => {
    if (!detail) return;
    const amt = Number(adjustAmt);
    if (!amt) { notify('أدخل مبلغ التسوية (يمكن أن يكون سالباً)', false); return; }
    const ts = nowIso();
    api.upsertLocal('promoterLedger', {
      id: uid(), promoter_id: detail.id, kind: 'adjustment', amount: amt,
      form_id: null, cashbox_id: null, method: '', notes: adjustNotes.trim() || 'تسوية يدوية',
      created_by_name: actorName, created_at: ts, updated_at: ts,
    }, 'internal_promoter_ledger');
    api.writeAudit(profile, 'promoter_adjustment', 'internal_promoter_ledger', detail.id, `${detail.code} — ${detail.name}`, `تسوية ${fmtMoney(amt)}`);
    notify('تمت إضافة التسوية لمحفظة المروج');
    setAdjustAmt('');
    setAdjustNotes('');
  };

  const doDelete = () => {
    if (!confirmDelete) return;
    if (data.promoterLedger.some((e) => e.promoter_id === confirmDelete.id)) {
      notify('لا يمكن حذف مروج له حركات بالمحفظة — عطّله بدلاً من حذفه', false);
      setConfirmDelete(null);
      return;
    }
    api.deleteLocal('promoters', confirmDelete.id, 'internal_promoters');
    api.writeAudit(profile, 'delete_promoter', 'internal_promoters', confirmDelete.id, `${confirmDelete.code} — ${confirmDelete.name}`);
    notify('تم حذف المروج');
    setConfirmDelete(null);
    setEditing(null);
  };

  const toggleActive = (p: Promoter) => {
    api.upsertLocal('promoters', { ...p, is_active: !p.is_active, updated_at: nowIso() }, 'internal_promoters');
    api.writeAudit(profile, 'update_promoter', 'internal_promoters', p.id, `${p.code} — ${p.name}`, p.is_active ? 'تم تعطيل المروج' : 'تم تفعيل المروج');
    notify(p.is_active ? `تم تعطيل ${p.name}` : `تم تفعيل ${p.name}`);
  };

  const exportStatement = (p: Promoter) => {
    downloadCsv(`promoter-${p.code}-statement.csv`, detailLedger.map((e) => ({
      'التاريخ': fmtDate(e.created_at),
      'النوع': KIND_LABEL[e.kind],
      'المبلغ': Number(e.amount || 0),
      'الطريقة': e.method || '—',
      'ملاحظات': e.notes || '',
      'بواسطة': e.created_by_name || '',
    })));
    notify(`تم تنزيل كشف حساب ${p.code}`);
  };

  const editingIsNew = editing ? !data.promoters.some((p) => p.id === editing.id) : false;

  return (
    <div>
      <div className="toolbar">
        <h2>المروجون</h2>
        <Badge tone="violet">{activeCount} نشط</Badge>
        <div className="spacer" />
        <input
          className="search-input" value={q} placeholder="بحث بالاسم أو الكود أو الهاتف…"
          onChange={(e) => setQ(e.target.value)} aria-label="بحث المروجين"
        />
        {isManager && (
          <button type="button" className="btn btn-gold" onClick={() => setEditing(blankPromoter(nextPromoterCode(data.promoters), profile))}>
            <PlusIcon size={16} /> مروج جديد
          </button>
        )}
      </div>

      {!isManager && (
        <div className="alert">إضافة المروجين وصرف المستحقات للمدير فقط — يمكنك الاطّلاع على الأرصدة وربط المروج عند إنشاء الاستمارة.</div>
      )}

      <div className="logs-stats promo-stats">
        <div className="log-stat-cell"><span className="dc-lbl">مروجون نشطون</span><strong>{activeCount}</strong></div>
        <div className="log-stat-cell"><span className="dc-lbl">مستحقات معلّقة (بالمحافظ)</span><strong className="acc-amount-out">{fmtMoney(pendingTotal)}</strong></div>
        <div className="log-stat-cell"><span className="dc-lbl">عمولات هذا الشهر</span><strong className="acc-amount-in">{fmtMoney(commissionsMonth)}</strong></div>
        <div className="log-stat-cell"><span className="dc-lbl">مصروف للمروجين هذا الشهر</span><strong>{fmtMoney(payoutsMonth)}</strong></div>
      </div>

      {rows.length === 0 ? (
        <section className="card">
          <p className="sub" style={{ textAlign: 'center', padding: '18px 0' }}>
            {q.trim() ? 'لا نتائج مطابقة لبحثك.' : 'لا مروجون بعد — أضف أول مروج من زر «مروج جديد».'}
          </p>
        </section>
      ) : (
        <div className="promoter-grid">
          {rows.map(({ p, balance, formsCount, earned }) => (
            <section key={p.id} className={`card promoter-card${p.is_active ? '' : ' inactive'}`}>
              <div className="prom-top">
                <span className={`avatar-init ${avatarClsOf(p.name)}`} aria-hidden>{(p.name || '؟').trim().charAt(0)}</span>
                <div className="prom-id">
                  <strong>{p.name}</strong>
                  <span className="mono sub">{p.code}</span>
                </div>
                <Badge tone={p.is_active ? 'green' : 'gray'}>{p.is_active ? 'نشط' : 'معطّل'}</Badge>
              </div>
              <div className="prom-meta">
                <span dir="ltr">{p.phone || '—'}</span>
                <span>{commissionLabel(p)}</span>
              </div>
              <div className="prom-balance">
                <span className="sub">رصيد المحفظة</span>
                <strong className={balance > 0 ? 'acc-amount-in' : ''}>{fmtMoney(balance)}</strong>
                <span className="sub">من {formsCount} استمارة · كسب {fmtMoney(earned)} إجمالاً</span>
              </div>
              <div className="form-actions prom-actions">
                <button type="button" className="btn btn-sm" onClick={() => setDetailId(p.id)}>التفاصيل والمحفظة</button>
                {isManager && balance > 0 && (
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => openPayout(p)}>
                    <WalletIcon size={14} /> صرف مستحقات
                  </button>
                )}
                {isManager && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...p })}>تعديل</button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {detail && (
        <Modal
          title={`${detail.code} — ${detail.name}`}
          onClose={() => setDetailId(null)} wide
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => exportStatement(detail)}>
                <DownloadIcon size={15} /> تنزيل كشف المحفظة
              </button>
              {isManager && detailBalance > 0 && (
                <button type="button" className="btn btn-gold" onClick={() => openPayout(detail)}>
                  <WalletIcon size={15} /> صرف مستحقات
                </button>
              )}
              {isManager && (
                <button type="button" className="btn btn-outline" onClick={() => setEditing({ ...detail })}>تعديل البيانات</button>
              )}
              {isManager && (
                <button type="button" className="btn btn-outline" onClick={() => toggleActive(detail)}>{detail.is_active ? 'تعطيل المروج' : 'تفعيل المروج'}</button>
              )}
              <button type="button" className="btn btn-outline" onClick={() => setDetailId(null)}>إغلاق</button>
            </>
          )}
        >
          <dl className="kv">
            <dt>الكود</dt><dd className="mono">{detail.code}</dd>
            <dt>الهاتف</dt><dd dir="ltr" style={{ textAlign: 'left' }}>{detail.phone || '—'}{detail.phone2 ? ` · ${detail.phone2}` : ''}</dd>
            <dt>العمولة</dt><dd>{commissionLabel(detail)} ({detail.commission_type === 'percent' ? 'نسبة' : 'ثابت'})</dd>
            <dt>الحالة</dt><dd>{detail.is_active ? 'نشط' : 'معطّل'}</dd>
            <dt>عدد الاستمارات</dt><dd>{detailForms.length}</dd>
            <dt>رصيد المحفظة</dt><dd><strong className={detailBalance > 0 ? 'acc-amount-in' : ''}>{fmtMoney(detailBalance)}</strong></dd>
            {detail.notes && (<><dt>ملاحظات</dt><dd>{detail.notes}</dd></>)}
            {isManager && (
              <>
                <dt>صفحة المروج</dt>
                <dd>
                  <span className="mono sub" dir="ltr">{promoterLink}</span>{' '}
                  <button type="button" className="btn btn-sm" onClick={() => { void copyText(promoterLink).then((ok) => notify(ok ? 'تم نسخ رابط صفحة المروج — أرسله له عبر واتساب' : 'تعذّر النسخ — انسخ الرابط يدوياً', ok)); }}>نسخ الرابط</button>
                </dd>
              </>
            )}
          </dl>

          <h4 className="section-title">سجل المحفظة ({detailLedger.length})</h4>
          {detailLedger.length === 0 ? (
            <p className="sub">لا حركات بعد — أول استمارة تُربط بهذا المروج ستضيف عمولته هنا.</p>
          ) : (
            <div className="list-stack">
              {detailLedger.map((e) => {
                const frm = e.form_id ? data.forms.find((f) => f.id === e.form_id) ?? null : null;
                return (
                  <div key={e.id} className="mini-card row-between led-row">
                    <div className="led-main">
                      <Badge tone={KIND_TONE[e.kind]}>{KIND_LABEL[e.kind]}</Badge>
                      <span className="sub">{fmtDate(e.created_at)}{e.method ? ` · ${e.method}` : ''}{e.created_by_name ? ` · بواسطة ${e.created_by_name}` : ''}</span>
                      {e.notes && <span className="sub led-notes">{e.notes}</span>}
                    </div>
                    <strong className={Number(e.amount) >= 0 ? 'acc-amount-in led-amt' : 'acc-amount-out led-amt'}>
                      {Number(e.amount) >= 0 ? '+' : ''}{fmtMoney(e.amount)}
                    </strong>
                    {frm && (
                      <button type="button" className="btn btn-sm" onClick={() => { setDetailId(null); onOpenForm(frm); }}>
                        <span className="mono">{frm.form_code}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <h4 className="section-title">الاستمارات التي جلبها ({detailForms.length})</h4>
          {detailForms.length === 0 ? (
            <p className="sub">لا استمارات مرتبطة به بعد.</p>
          ) : (
            <div className="list-stack">
              {detailForms.map((f) => (
                <button key={f.id} type="button" className="mini-card row-between gs-row" style={{ textAlign: 'start' }} onClick={() => { setDetailId(null); onOpenForm(f); }}>
                  <span><span className="mono">{f.form_code}</span> — <strong>{f.applicant_name}</strong> · متبقي {f.remaining_opportunities}</span>
                  <Badge tone="blue">{f.status}</Badge>
                </button>
              ))}
            </div>
          )}

          {isManager && (
            <div className="adjust-box">
              <h4 className="section-title">تسوية يدوية على المحفظة</h4>
              <p className="sub">لتصحيح رصيد (إضافة أو خصم) مع سبب واضح — تُسجّل بالتدقيق.</p>
              <div className="adjust-row">
                <input type="number" step="any" value={adjustAmt} placeholder="المبلغ (سالب للخصم)" onChange={(e) => setAdjustAmt(e.target.value)} aria-label="مبلغ التسوية" />
                <input value={adjustNotes} placeholder="سبب التسوية" onChange={(e) => setAdjustNotes(e.target.value)} aria-label="سبب التسوية" />
                <button type="button" className="btn btn-sm" onClick={doAdjust}>إضافة تسوية</button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {editing && (
        <Modal
          title={editingIsNew ? 'مروج جديد' : `تعديل مروج — ${editing.code}`}
          onClose={() => setEditing(null)}
          footer={(
            <>
              {!editingIsNew && isManager && (
                <button type="button" className="btn btn-outline danger-txt" onClick={() => setConfirmDelete({ ...editing })}>حذف المروج</button>
              )}
              <span className="spacer" />
              <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>إلغاء</button>
              <button type="submit" form="promoter-form" className="btn btn-gold">حفظ المروج</button>
            </>
          )}
        >
          <form id="promoter-form" onSubmit={savePromoter}>
            <div className="form-grid">
              <Field label="الاسم الكامل *">
                <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="اسم المروج" />
              </Field>
              <Field label="الكود الخاص" hint="يُولّد تلقائياً إن تركته فارغاً — يجب أن يكون فريداً">
                <input value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })} placeholder="9 أحرف وأرقام عشوائية" dir="ltr" style={{ textAlign: 'left' }} />
              </Field>
              <Field label="رقم الهاتف">
                <input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} inputMode="tel" />
              </Field>
              <Field label="هاتف ثانٍ (اختياري)">
                <input value={editing.phone2} onChange={(e) => setEditing({ ...editing, phone2: e.target.value })} dir="ltr" style={{ textAlign: 'left' }} inputMode="tel" />
              </Field>
              <Field label="طريقة العمولة">
                <select value={editing.commission_type} onChange={(e) => setEditing({ ...editing, commission_type: e.target.value as Promoter['commission_type'] })}>
                  <option value="fixed">مبلغ ثابت لكل استمارة</option>
                  <option value="percent">نسبة من سعر الاستمارة</option>
                </select>
              </Field>
              <Field label={editing.commission_type === 'percent' ? 'النسبة (%)' : 'المبلغ الثابت (د.ع)'}>
                <input type="number" min={0} step="any" value={editing.commission_value} onChange={(e) => setEditing({ ...editing, commission_value: Number(e.target.value) || 0 })} inputMode="numeric" />
              </Field>
              <label className="check-row">
                <input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} />
                <span>مروج نشط (يظهر بقائمة اختيار المروج بالاستمارات)</span>
              </label>
              <div className="full">
                <Field label="ملاحظات">
                  <textarea value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
                </Field>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {payoutFor && (
        <Modal
          title={`صرف مستحقات — ${payoutFor.code} ${payoutFor.name}`}
          onClose={() => setPayoutFor(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setPayoutFor(null)}>إلغاء</button>
              <button type="button" className="btn btn-gold" onClick={doPayout}>تأكيد الصرف</button>
            </>
          )}
        >
          <p className="sub">
            الرصيد الحالي للمروج: <strong>{fmtMoney(promoterBalance(payoutFor.id, data.promoterLedger))}</strong> — الصرف يُخصم من محفظته فوراً، وإذا اخترت صندوقاً يُسجّل مصروفاً بحسابات المكتب.
          </p>
          <div className="form-grid">
            <Field label="المبلغ المصروف (د.ع) *">
              <input type="number" min={0} step="any" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} inputMode="numeric" />
            </Field>
            <Field label="طريقة الدفع">
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                <option>نقد</option>
                <option>زين كاش</option>
                <option>تحويل مصرفي</option>
              </select>
            </Field>
            <Field label="الصندوق (اختياري)" hint="اختر صندوقاً لتسجيل العملية بمصروفات الحسابات">
              <select value={payBox} onChange={(e) => setPayBox(e.target.value)}>
                <option value="">بدون صندوق — دفع خارجي</option>
                {data.cashboxes.filter((b) => b.is_active).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
            <Field label="ملاحظات">
              <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="سبب الصرف (اختياري)" />
            </Field>
          </div>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="تأكيد حذف المروج" onClose={() => setConfirmDelete(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setConfirmDelete(null)}>إلغاء</button>
              <button type="button" className="btn btn-danger" onClick={doDelete}>حذف نهائي</button>
            </>
          )}>
          <p>
            سيُحذف المروج <strong>{confirmDelete.code} — {confirmDelete.name}</strong> نهائياً.
            {data.promoterLedger.some((e) => e.promoter_id === confirmDelete.id)
              ? ' تنبيه: لهذا المروج حركات بالمحفظة — الحذف مرفوض، عطّله من زر التعديل بدلاً من ذلك.'
              : ' ليس له حركات بالمحفظة، يمكن حذفه بأمان.'}
          </p>
        </Modal>
      )}
    </div>
  );
}

