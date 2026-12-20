import type { FormRecord, InternalData, Profile, Promoter, PromoterLedgerEntry } from './types';
import { nowIso, uid } from './utils';

/** Current wallet balance of a promoter (signed sum of ledger entries). */
export function promoterBalance(promoterId: string, ledger: PromoterLedgerEntry[]): number {
  return ledger
    .filter((e) => e.promoter_id === promoterId)
    .reduce((a, e) => a + Number(e.amount || 0), 0);
}

/** Commission owed for one form under a promoter's own rate. */
export function commissionFor(p: Promoter, formPrice: number): number {
  if (p.commission_type === 'percent') {
    return Math.round(Math.max(0, Number(formPrice) || 0) * (Number(p.commission_value) || 0) / 100);
  }
  return Math.max(0, Number(p.commission_value) || 0);
}

/** Next auto code like PRM-0001 from the existing promoters. */
export function nextPromoterCode(promoters: Promoter[]): string {
  let max = 0;
  for (const p of promoters) {
    const m = /^PRM-(\d+)$/.exec(p.code || '');
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `PRM-${String(max + 1).padStart(4, '0')}`;
}

/**
 * Reconcile the wallet credits attached to a form so that exactly the
 * current promoter is credited `commissionFor(promoter, formPrice)` —
 * creating the commission on first link, reversing it when the promoter
 * is removed/changed, and correcting it when the form price changes.
 * Returns the ledger entries to persist (usually empty — no-op when
 * nothing changed).
 */
export function syncFormCommission(data: InternalData, form: FormRecord, profile: Profile): PromoterLedgerEntry[] {
  const price = Number(form.form_price ?? data.settings.default_form_price ?? 10000) || 0;
  const byPromoter = new Map<string, number>();
  for (const e of data.promoterLedger) {
    if (e.form_id === form.id) {
      byPromoter.set(e.promoter_id, (byPromoter.get(e.promoter_id) ?? 0) + Number(e.amount || 0));
    }
  }
  const target = new Map<string, number>();
  if (form.promoter_id) {
    const p = data.promoters.find((x) => x.id === form.promoter_id);
    if (p) target.set(p.id, commissionFor(p, price));
  }
  const out: PromoterLedgerEntry[] = [];
  const ids = new Set<string>([...byPromoter.keys(), ...target.keys()]);
  for (const pid of ids) {
    const diff = (target.get(pid) ?? 0) - (byPromoter.get(pid) ?? 0);
    if (!diff) continue;
    const credit = diff > 0;
    out.push({
      id: uid(),
      promoter_id: pid,
      kind: credit ? 'commission' : 'adjustment',
      amount: diff,
      form_id: form.id,
      cashbox_id: null,
      method: '',
      notes: credit
        ? `عمولة استمارة ${form.form_code}`
        : `تصحيح عمولة استمارة ${form.form_code} — تغيّر المروج أو السعر`,
      created_by_name: profile.full_name || profile.email,
      created_at: nowIso(),
      updated_at: nowIso(),
    });
  }
  return out;
}
