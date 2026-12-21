import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { enqueue, loadCache, loadQueue, saveCache, saveQueue } from '../lib/offline';
import { seedDemoData } from '../lib/seed';
import type {
  AuditLog, CallLog, Employer, FormOpportunity, FormRecord, InternalData, Job, Profile, SyncOp,
} from '../lib/types';
import { emptyData } from '../lib/types';
import { callsThisMonthFor, monthKey, nowIso, uid } from '../lib/utils';

export type SyncState = 'synced' | 'offline' | 'syncing' | 'demo';
type ArrayDataKey = 'profiles' | 'employers' | 'jobs' | 'forms' | 'opportunities' | 'callLogs' | 'auditLogs' | 'payments' | 'charges' | 'expenses' | 'cashboxes' | 'transfers' | 'promoters' | 'promoterLedger';
const CACHE_VERSION_KEY = 'maksab.internal.cacheVersion';
const CACHE_VERSION = '1';

const TABLES: { key: keyof InternalData; table: SyncOp['table'] }[] = [
  { key: 'profiles', table: 'internal_profiles' },
  { key: 'employers', table: 'internal_employers' },
  { key: 'jobs', table: 'internal_jobs' },
  { key: 'forms', table: 'internal_forms' },
  { key: 'opportunities', table: 'internal_form_opportunities' },
  { key: 'callLogs', table: 'internal_call_logs' },
  { key: 'auditLogs', table: 'internal_audit_logs' },
  { key: 'payments', table: 'internal_payments' },
  { key: 'charges', table: 'internal_charges' },
  { key: 'expenses', table: 'internal_expenses' },
  { key: 'cashboxes', table: 'internal_cashboxes' },
  { key: 'transfers', table: 'internal_box_transfers' },
  { key: 'promoters', table: 'internal_promoters' },
  { key: 'promoterLedger', table: 'internal_promoter_ledger' },
];

const CRITICAL_KEYS: (keyof InternalData)[] = ['profiles', 'employers', 'jobs', 'forms'];
const LOAD_ERROR_TEXT = 'تعذّر الاتصال بالسيرفر. تعمل حالياً بالبيانات المحفوظة على هذا الجهاز — يمكنك إعادة المحاولة لاحقاً.';

function syncErrorInfo(e: unknown): { msg: string; code: string } {
  if (e instanceof Error) return { msg: e.message, code: '' };
  if (e && typeof e === 'object') {
    const o = e as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    const base = typeof o.message === 'string' && o.message ? o.message : 'sync error';
    const extra = [o.details, o.hint].filter((x) => typeof x === 'string' && x).join(' — ');
    return { msg: extra ? `${base} (${extra})` : base, code: typeof o.code === 'string' ? o.code : '' };
  }
  return { msg: 'sync error', code: '' };
}

const PERMANENT_SYNC_CODES = new Set(['23503', '23502', '23514', '23505', '22P02', '42703', '42P01', 'PGRST205', 'PGRST204']);

function deadReasonFor(code: string): string {
  switch (code) {
    case '23503': return 'البيانات مرتبطة بسجل غير موجود على السيرفر';
    case '23502': return 'حقل مطلوب ناقص بالبيانات';
    case '23514': return 'قيمة مخالفة لقاعدة تحقق بالسيرفر';
    case '23505': return 'يوجد سجل مكرر على السيرفر بنفس البيانات';
    case '22P02': return 'قيمة غير صالحة (رقم/معرّف)';
    case '42703': case 'PGRST204': return 'عمود غير موجود على السيرفر — حدّث التطبيق';
    case '42P01': case 'PGRST205': return 'الجدول غير موجود على السيرفر';
    default: return 'تجاوزت عدد المحاولات المسموح';
  }
}

function cleanPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(payload).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

export function useInternalData() {
  const [data, setData] = useState<InternalData>(() => emptyData());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState<SyncOp[]>([]);
  const syncingRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  const demoMode = !supabaseConfigured;

  /* ---------------- initial load: cache first (offline boot), then remote --- */
  const loadFromCacheOrSeed = useCallback((): InternalData => {
    try {
      if (localStorage.getItem(CACHE_VERSION_KEY) === CACHE_VERSION) {
        const cached = loadCache<InternalData>();
        if (cached && (cached.jobs?.length || cached.forms?.length || cached.employers?.length)) {
          return { ...emptyData(), ...cached };
        }
      }
    } catch { /* ignore */ }
    return demoMode ? seedDemoData() : emptyData();
  }, [demoMode]);

  const loadFromRemote = useCallback(async (): Promise<{ data: InternalData; failed: (keyof InternalData)[] } | null> => {
    if (!supabase) return null;
    const results = await Promise.all(
      TABLES.map(({ table }) =>
        supabase!
          .from(table)
          .select('*')
          .order(table === 'internal_audit_logs' || table === 'internal_call_logs' ? 'created_at' : 'updated_at', { ascending: false })
          .limit(2000),
      ),
    );
    const out = emptyData();
    const failed: (keyof InternalData)[] = [];
    TABLES.forEach(({ key }, i) => {
      if (results[i].error) {
        failed.push(key);
        console.warn('[maksab] table load failed', key, results[i].error?.message);
        return;
      }
      // Supabase typings are generic here; rows are plain records.
      (out[key] as unknown[]) = (results[i].data ?? []) as unknown[];
    });
    if (failed.length >= TABLES.length) throw new Error('remote load failed for all tables');
    try {
      const sRes = await supabase!.from('internal_app_settings').select('*');
      if (!sRes.error && sRes.data) {
        const rec: Record<string, unknown> = {};
        (sRes.data as { key: string; value: unknown }[]).forEach((r) => { rec[r.key] = r.value; });
        out.settings = rec;
      }
    } catch { /* settings are optional (demo / older DB) */ }
    return { data: out, failed };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = loadFromCacheOrSeed();
      if (!cancelled) { setData(local); setLoading(false); }
      if (supabase && navigator.onLine) {
        let loaded: { data: InternalData; failed: (keyof InternalData)[] } | null = null;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3 && !cancelled; attempt++) {
          try {
            loaded = await loadFromRemote();
            lastError = null;
            if (loaded && !loaded.failed.some((k) => CRITICAL_KEYS.includes(k))) break;
          } catch (e) {
            lastError = e;
            loaded = null;
          }
          if (attempt < 2) await new Promise((r) => setTimeout(r, 1200));
        }
        if (!cancelled) {
          if (loaded) {
            const q = await loadQueue();
            if (!cancelled) setPending(q);
            const { data: remote, failed } = loaded;
            setData((prev) => {
              const patched = { ...remote } as InternalData;
              failed.forEach((k) => { (patched as unknown as Record<string, unknown>)[k as string] = prev[k]; });
              return mergeRemoteWithPending(patched, prev, q);
            });
            if (failed.some((k) => CRITICAL_KEYS.includes(k))) setLoadError(LOAD_ERROR_TEXT);
          } else if (lastError) {
            setLoadError(LOAD_ERROR_TEXT);
            console.warn('[maksab] remote load failed', lastError);
          }
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- persistence + online/offline ---------------- */
  useEffect(() => {
    saveCache(data);
    try { localStorage.setItem(CACHE_VERSION_KEY, CACHE_VERSION); } catch { /* ignore */ }
  }, [data]);

  useEffect(() => {
    loadQueue().then(setPending).catch(() => undefined);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  /* ---------------- sync engine ---------------- */
  const syncNow = useCallback(async () => {
    if (!supabase || syncingRef.current) return;
    if (!navigator.onLine) return;
    const queue = await loadQueue();
    if (!queue.length) { setPending([]); return; }
    syncingRef.current = true;
    setSyncing(true);
    const remaining: SyncOp[] = [];
    let needReload = false;
    for (const op of queue) {
      if (op.dead) { remaining.push(op); continue; }
      try {
        if (op.kind === 'delete') {
          const { error } = await supabase.from(op.table).delete().eq('id', String(op.payload.id));
          if (error) throw error;
        } else {
          const payload = cleanPayload(op.payload);
          // updated_at conflict guard: if the server row changed after our
          // offline edit was made, keep the server version (avoid data loss
          // in the other direction) and reload instead of overwriting.
          if (op.table !== 'internal_audit_logs' && payload.id && payload.updated_at) {
            const { data: remote } = await supabase
              .from(op.table).select('updated_at').eq('id', String(payload.id)).maybeSingle();
            const remoteAt = (remote as { updated_at?: string } | null)?.updated_at;
            if (remoteAt && remoteAt > String(payload.updated_at)) {
              needReload = true;
              continue; // drop our stale op; reload below
            }
          }
          const conflictKey = op.table === 'internal_app_settings' ? 'key' : 'id';
          const { error } = await supabase.from(op.table).upsert(payload, { onConflict: conflictKey });
          if (error) throw error;
        }
      } catch (e) {
        const { msg, code } = syncErrorInfo(e);
        const isNetwork = /fetch|network/i.test(msg) || code === 'PGRST000';
        const attempts = op.attempts + 1;
        const permanent = !isNetwork && (PERMANENT_SYNC_CODES.has(code) || attempts >= 12);
        remaining.push({
          ...op, attempts, lastError: msg,
          ...(permanent ? { dead: true, deadReason: deadReasonFor(code) } : {}),
        });
      }
    }
    await saveQueue(remaining);
    setPending(remaining);
    syncingRef.current = false;
    setSyncing(false);
    if (needReload && navigator.onLine) {
      try {
        const loaded = await loadFromRemote();
        if (loaded) setData((prev) => {
          const patched = { ...loaded.data } as InternalData;
          loaded.failed.forEach((k) => { (patched as unknown as Record<string, unknown>)[k as string] = prev[k]; });
          return mergeRemoteWithPending(patched, prev, remaining);
        });
      } catch { /* keep local */ }
    }
  }, [loadFromRemote]);

  const retrySyncOp = useCallback(async (opId: string) => {
    try {
      const q = await loadQueue();
      const next = q.map((o) => (o.opId === opId ? { ...o, dead: false, deadReason: undefined, lastError: undefined, attempts: 0 } : o));
      await saveQueue(next);
      setPending(next);
    } catch { /* ignore */ }
    void syncNow();
  }, [syncNow]);

  const discardSyncOp = useCallback(async (opId: string) => {
    try {
      const q = await loadQueue();
      const next = q.filter((o) => o.opId !== opId);
      await saveQueue(next);
      setPending(next);
    } catch { /* ignore */ }
  }, []);

  // Auto-sync when connectivity returns or the queue changes while online.
  useEffect(() => {
    if (online && pending.length && !syncing) {
      const t = setTimeout(() => { void syncNow(); }, 350);
      return () => clearTimeout(t);
    }
  }, [online, pending.length, syncing, syncNow]);

  const queueOp = useCallback(async (op: SyncOp) => {
    if (demoMode || !supabase) return;
    const next = await enqueue(op);
    setPending(next);
  }, [demoMode]);

  /* ---------------- generic local mutations ---------------- */
  const upsertLocal = useCallback(
    <K extends ArrayDataKey>(key: K, record: InternalData[K][number], table: SyncOp['table']) => {
      const rec = record as unknown as Record<string, unknown>;
      setData((prev) => {
        const list = [...(prev[key] as unknown[])];
        const idx = list.findIndex((x) => (x as { id: string }).id === rec.id);
        if (idx >= 0) list[idx] = record; else list.unshift(record);
        return { ...prev, [key]: list };
      });
      void queueOp({
        opId: uid(), table, kind: 'upsert', payload: rec, queuedAt: nowIso(), attempts: 0,
      });
    },
    [queueOp],
  );

  const deleteLocal = useCallback(
    <K extends ArrayDataKey>(key: K, id: string, table: SyncOp['table']) => {
      setData((prev) => ({
        ...prev,
        [key]: (prev[key] as unknown[]).filter((x) => (x as { id: string }).id !== id),
      }));
      void queueOp({ opId: uid(), table, kind: 'delete', payload: { id }, queuedAt: nowIso(), attempts: 0 });
    },
    [queueOp],
  );

  /* ---------------- business helpers ---------------- */
  const writeAudit = useCallback(
    (actor: Profile, action: string, entityType: string, entityId: string, entityLabel: string, reason = '', details: Record<string, unknown> = {}) => {
      const entry: AuditLog = {
        id: uid(), actor_id: actor.id.startsWith('demo-') ? null : actor.id,
        actor_name: actor.full_name || actor.email, actor_role: actor.role,
        action, entity_type: entityType, entity_id: entityId, entity_label: entityLabel,
        details, reason, created_at: nowIso(),
      };
      setData((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs] }));
      void queueOp({
        opId: uid(), table: 'internal_audit_logs', kind: 'upsert',
        payload: entry as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
      });
      return entry;
    },
    [queueOp],
  );

  const saveEmployer = useCallback((e: Employer, actor: Profile, isNew: boolean) => {
    upsertLocal('employers', e, 'internal_employers');
    if (isNew) writeAudit(actor, 'create_employer', 'internal_employers', e.id, e.name);
  }, [upsertLocal, writeAudit]);

  const saveJob = useCallback((j: Job, actor: Profile, isNew: boolean) => {
    upsertLocal('jobs', j, 'internal_jobs');
    if (isNew) writeAudit(actor, 'create_job', 'internal_jobs', j.id, `${j.job_code} — ${j.title}`);
  }, [upsertLocal, writeAudit]);

  const saveForm = useCallback((f: FormRecord, actor: Profile, isNew: boolean) => {
    upsertLocal('forms', f, 'internal_forms');
    if (isNew) writeAudit(actor, 'create_form', 'internal_forms', f.id, `${f.form_code} — ${f.applicant_name}`);
  }, [upsertLocal, writeAudit]);

  const recomputeFormQuota = (forms: FormRecord[], opps: FormOpportunity[], formId: string): FormRecord[] =>
    forms.map((f) => {
      if (f.id !== formId) return f;
      const used = opps.filter((o) => o.form_id === formId && o.counts_toward_quota && o.status !== 'ملغاة').length;
      return { ...f, used_opportunities: used, remaining_opportunities: Math.max(0, f.allowed_opportunities - used) };
    });

  const addOpportunity = useCallback(
    (opp: FormOpportunity, actor: Profile) => {
      setData((prev) => {
        const opps = [opp, ...prev.opportunities];
        const forms = recomputeFormQuota(prev.forms, opps, opp.form_id);
        const changed = forms.find((f) => f.id === opp.form_id);
        if (changed) {
          void queueOp({
            opId: uid(), table: 'internal_forms', kind: 'upsert',
            payload: changed as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
          });
        }
        return { ...prev, opportunities: opps, forms };
      });
      void queueOp({
        opId: uid(), table: 'internal_form_opportunities', kind: 'upsert',
        payload: opp as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
      });
      if (opp.is_quota_override) {
        writeAudit(actor, 'quota_override', 'internal_forms', opp.form_id, `تجاوز رصيد الفرص`, opp.override_reason, {
          opportunity_id: opp.id, job_id: opp.job_id,
        });
      } else {
        writeAudit(actor, 'assign_opportunity', 'internal_form_opportunities', opp.id, 'إسناد فرصة لمرشح', '', { form_id: opp.form_id, job_id: opp.job_id });
      }
    },
    [queueOp, writeAudit],
  );

  const updateOpportunity = useCallback((opp: FormOpportunity, actor: Profile) => {
    setData((prev) => {
      const opps = prev.opportunities.map((o) => (o.id === opp.id ? opp : o));
      const forms = recomputeFormQuota(prev.forms, opps, opp.form_id);
      const changed = forms.find((f) => f.id === opp.form_id);
      if (changed) {
        void queueOp({
          opId: uid(), table: 'internal_forms', kind: 'upsert',
          payload: changed as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
        });
      }
      return { ...prev, opportunities: opps, forms };
    });
    void queueOp({
      opId: uid(), table: 'internal_form_opportunities', kind: 'upsert',
      payload: opp as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
    });
    writeAudit(actor, 'update_opportunity', 'internal_form_opportunities', opp.id, `حالة الفرصة: ${opp.status}`);
  }, [queueOp, writeAudit]);

  const addCallLog = useCallback(
    (call: CallLog, actor: Profile) => {
      setData((prev) => {
        const logs = [call, ...prev.callLogs];
        const mk = monthKey(new Date());
        const employers = prev.employers.map((e) => {
          if (e.id !== call.employer_id) return e;
          const updated: Employer = {
            ...e,
            last_contacted_at: call.contacted_at,
            calls_this_month: callsThisMonthFor(logs, 'employer_id', e.id),
            calls_month_key: mk,
            updated_at: nowIso(),
          };
          void queueOp({
            opId: uid(), table: 'internal_employers', kind: 'upsert',
            payload: updated as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
          });
          return updated;
        });
        const jobs = prev.jobs.map((j) => {
          if (j.id !== call.job_id) {
            // keep employer-linked job counters in sync when only employer was targeted
            if (call.employer_id && j.employer_id === call.employer_id) {
              const updated: Job = {
                ...j,
                last_contacted_at: call.contacted_at,
                calls_this_month: callsThisMonthFor(logs, 'job_id', j.id) || j.calls_this_month,
                updated_at: j.updated_at,
              };
              return updated;
            }
            return j;
          }
          const updated: Job = {
            ...j,
            last_contacted_at: call.contacted_at,
            calls_this_month: callsThisMonthFor(logs, 'job_id', j.id),
            calls_month_key: mk,
            updated_at: nowIso(),
          };
          void queueOp({
            opId: uid(), table: 'internal_jobs', kind: 'upsert',
            payload: updated as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
          });
          return updated;
        });
        return { ...prev, callLogs: logs, employers, jobs };
      });
      void queueOp({
        opId: uid(), table: 'internal_call_logs', kind: 'upsert',
        payload: call as unknown as Record<string, unknown>, queuedAt: nowIso(), attempts: 0,
      });
      writeAudit(actor, 'log_call', 'internal_call_logs', call.id, `مكالمة: ${call.outcome}`, call.notes);
    },
    [queueOp, writeAudit],
  );

  const deleteWithAudit = useCallback(
    <K extends ArrayDataKey>(
      key: K, id: string, table: SyncOp['table'], entityType: string, label: string, actor: Profile,
    ) => {
      deleteLocal(key, id, table);
      writeAudit(actor, `delete_${entityType}`, table, id, label);
    },
    [deleteLocal, writeAudit],
  );

  const saveSetting = useCallback((key: string, value: unknown) => {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, [key]: value } }));
    if (supabase && !demoMode) {
      void supabase
        .from('internal_app_settings')
        .upsert({ key, value, updated_at: nowIso() }, { onConflict: 'key' })
        .then(() => undefined, () => undefined);
    }
  }, [demoMode]);

  const changeRole = useCallback(
    (target: Profile, role: Profile['role'], actor: Profile) => {
      const updated: Profile = { ...target, role, updated_at: nowIso() };
      upsertLocal('profiles', updated, 'internal_profiles');
      writeAudit(actor, 'role_change', 'internal_profiles', target.id, target.email, `تغيير الدور إلى ${role}`);
    },
    [upsertLocal, writeAudit],
  );

  const reload = useCallback(async () => {
    setLoadError('');
    if (!supabase) return;
    try {
      const loaded = await loadFromRemote();
      if (loaded) {
        const q = await loadQueue();
        const { data: remote, failed } = loaded;
        setData((prev) => {
          const patched = { ...remote } as InternalData;
          failed.forEach((k) => { (patched as unknown as Record<string, unknown>)[k as string] = prev[k]; });
          return mergeRemoteWithPending(patched, prev, q);
        });
        if (failed.some((k) => CRITICAL_KEYS.includes(k))) setLoadError(LOAD_ERROR_TEXT);
      }
    } catch (e) {
      setLoadError(LOAD_ERROR_TEXT);
      console.warn('[maksab] reload failed', e);
    }
  }, [loadFromRemote]);

  const syncState: SyncState = demoMode
    ? 'demo'
    : syncing
      ? 'syncing'
      : !online || pending.length > 0
        ? 'offline'
        : 'synced';

  return {
    data, setData, loading, loadError, demoMode,
    online, syncing, pendingCount: pending.length, pending, syncState, syncNow, reload,
    upsertLocal, deleteLocal, writeAudit,
    saveEmployer, saveJob, saveForm,
    addOpportunity, updateOpportunity, addCallLog,
    deleteWithAudit, changeRole, saveSetting, discardSyncOp, retrySyncOp,
  };
}

function mergeRemoteWithPending(remote: InternalData, local: InternalData, queue: SyncOp[]): InternalData {
  const queuedIds = new Set(queue.map((o) => `${o.table}:${String(o.payload.id ?? '')}`));
  const queuedDeletes = new Set(queue.filter((o) => o.kind === 'delete').map((o) => `${o.table}:${String(o.payload.id ?? '')}`));
  const merge = <T extends { id: string }>(remoteList: T[], localList: T[], table: string): T[] => {
    const byId = new Map(remoteList.map((r) => [r.id, r]));
    localList.forEach((l) => {
      if (queuedIds.has(`${table}:${l.id}`) && !queuedDeletes.has(`${table}:${l.id}`)) byId.set(l.id, l);
    });
    queuedDeletes.forEach((k) => {
      if (k.startsWith(`${table}:`)) byId.delete(k.slice(table.length + 1));
    });
    return [...byId.values()];
  };
  return {
    profiles: merge(remote.profiles, local.profiles, 'internal_profiles'),
    employers: merge(remote.employers, local.employers, 'internal_employers'),
    jobs: merge(remote.jobs, local.jobs, 'internal_jobs'),
    forms: merge(remote.forms, local.forms, 'internal_forms'),
    opportunities: merge(remote.opportunities, local.opportunities, 'internal_form_opportunities'),
    callLogs: merge(remote.callLogs, local.callLogs, 'internal_call_logs'),
    auditLogs: merge(remote.auditLogs, local.auditLogs, 'internal_audit_logs'),
    payments: merge(remote.payments, local.payments, 'internal_payments'),
    charges: merge(remote.charges, local.charges, 'internal_charges'),
    expenses: merge(remote.expenses, local.expenses, 'internal_expenses'),
    cashboxes: merge(remote.cashboxes, local.cashboxes, 'internal_cashboxes'),
    transfers: merge(remote.transfers, local.transfers, 'internal_box_transfers'),
    promoters: merge(remote.promoters, local.promoters, 'internal_promoters'),
    promoterLedger: merge(remote.promoterLedger, local.promoterLedger, 'internal_promoter_ledger'),
    settings: { ...remote.settings, ...local.settings },
  };
}
