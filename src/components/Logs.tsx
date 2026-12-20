import { useEffect, useMemo, useState } from 'react';
import { CALL_OUTCOMES, type Employer, type FormRecord, type Job, type Profile } from '../lib/types';
import { avatarClsOf, dayKeyOf, downloadCsv, fmtDate, includesQ, inRange, isThisMonth, nowIso, relAge } from '../lib/utils';
import { Badge, EmptyState, Field, FilterBar } from './ui';
import { PhoneIcon } from './icons';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';

type Api = ReturnType<typeof useInternalData>;

const clockOf = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function relTimeLabel(iso: string): string {
  const today = dayKeyOf(nowIso());
  const d = dayKeyOf(iso);
  if (d === today) return `اليوم · ${clockOf(iso)}`;
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === dayKeyOf(y.toISOString())) return `أمس · ${clockOf(iso)}`;
  return `${relAge(iso)} · ${clockOf(iso)}`;
}
const isPositiveOutcome = (o: string) => o.includes('مهتم') || o === 'تواصل واتساب';

export function CallLogsView({ api, profile, openCall, onWhatsAppCall, onOpenEmployer, onOpenJob, onOpenForm, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  onWhatsAppCall: (t: CallTarget, text?: string, note?: string) => void;
  onOpenEmployer: (e: Employer) => void;
  onOpenJob: (j: Job) => void;
  onOpenForm: (f: FormRecord) => void;
  notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const [q, setQ] = useState('');
  const [employee, setEmployee] = useState('');
  const [employer, setEmployer] = useState('');
  const [outcome, setOutcome] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [quick, setQuick] = useState<'all' | 'today' | 'week' | 'month' | 'wa' | 'mine'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(30);
  useEffect(() => { setVisibleCount(30); }, [q, employee, employer, outcome, from, to, quick]);
  const advancedActive = [employee, employer, outcome, from, to].filter(Boolean).length + (quick !== 'all' ? 1 : 0) + (q ? 1 : 0);
  const myName = profile.full_name || profile.email;

  const baseRows = useMemo(() => data.callLogs.filter((c) => {
    const empProf = data.profiles.find((pr) => pr.id === employee);
    if (employee && c.caller_id !== employee && c.caller_name !== employee && c.caller_name !== (empProf ? (empProf.full_name || empProf.email) : '')) return false;
    if (employer && c.employer_id !== employer && c.job_id !== employer && c.form_id !== employer) return false;
    if (!inRange(c.contacted_at, from, to)) return false;
    if (q && !includesQ(`${c.notes} ${c.caller_name} ${c.outcome}`, q)) return false;
    return true;
  }), [data.callLogs, data.profiles, employee, employer, from, to, q]);

  const rows = useMemo(() => {
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    return baseRows.filter((c) => {
      if (outcome && c.outcome !== outcome) return false;
      if (quick === 'today' && dayKeyOf(c.contacted_at) !== dayKeyOf(nowIso())) return false;
      if (quick === 'week' && c.contacted_at < weekAgo) return false;
      if (quick === 'month' && !isThisMonth(c.contacted_at)) return false;
      if (quick === 'wa' && c.outcome !== 'تواصل واتساب') return false;
      if (quick === 'mine' && c.caller_id !== profile.id && c.caller_name !== myName) return false;
      return true;
    }).sort((a, b) => b.contacted_at.localeCompare(a.contacted_at));
  }, [baseRows, outcome, quick, profile.id, myName]);

  const empOf = (id: string | null) => data.employers.find((e) => e.id === id) ?? null;
  const jobOf = (id: string | null) => data.jobs.find((j) => j.id === id) ?? null;
  const formOf = (id: string | null) => data.forms.find((f) => f.id === id) ?? null;
  const empName = (id: string | null) => empOf(id)?.name ?? '—';
  const jobLabel = (id: string | null) => {
    const j = jobOf(id);
    return j ? `${j.job_code} — ${j.title}` : 'بدون وظيفة محددة';
  };

  const stats = useMemo(() => {
    const total = rows.length;
    const wa = rows.filter((c) => c.outcome === 'تواصل واتساب').length;
    const positive = rows.filter((c) => isPositiveOutcome(c.outcome)).length;
    const byCaller = new Map<string, number>();
    rows.forEach((c) => { if (c.caller_name) byCaller.set(c.caller_name, (byCaller.get(c.caller_name) ?? 0) + 1); });
    const top = [...byCaller.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const durs = rows.map((c) => c.duration_min ?? 0).filter((d) => d > 0);
    const avgDur = durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null;
    let frSum = 0; let frN = 0;
    data.jobs.forEach((j) => {
      const first = data.callLogs.filter((c) => c.job_id === j.id).sort((x, y) => x.contacted_at.localeCompare(y.contacted_at))[0];
      if (first) {
        const h = (new Date(first.contacted_at).getTime() - new Date(j.created_at).getTime()) / 3600000;
        if (h >= 0) { frSum += h; frN++; }
      }
    });
    const avgFirst = frN ? frSum / frN : null;
    return { total, wa, positivePct: total ? Math.round((positive / total) * 100) : 0, topName: top?.[0] ?? null, topCount: top?.[1] ?? 0, avgDur, avgFirst };
  }, [rows, data.jobs, data.callLogs]);

  const dist = useMemo(() => {
    const m = new Map<string, number>();
    baseRows.forEach((c) => m.set(c.outcome, (m.get(c.outcome) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [baseRows]);

  const exportCsv = () => downloadCsv(`calls-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((c) => {
    const f = formOf(c.form_id);
    return {
      'التاريخ': fmtDate(c.contacted_at), 'صاحب العمل': empName(c.employer_id),
      'الزبون': f ? `${f.form_code} — ${f.applicant_name}` : '',
      'الوظيفة': jobLabel(c.job_id), 'الموظف': c.caller_name, 'النتيجة': c.outcome,
      'المدة (دقيقة)': c.duration_min ?? '', 'ملاحظات': c.notes,
    };
  }));

  return (
    <div>
      <div className="toolbar">
        <h2>سجل المكالمات ({rows.length})</h2>
        <div className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}>تصدير CSV</button>
        <button type="button" className="btn btn-primary" onClick={() => openCall({})}>+ تسجيل مكالمة</button>
      </div>

      {rows.length > 0 && (
        <div className="logs-stats">
          <div className="log-stat-cell"><span className="dc-lbl">إجمالي المعروض</span><strong>{stats.total}</strong></div>
          <div className="log-stat-cell"><span className="dc-lbl">نسبة الرد الإيجابي</span><strong>{stats.positivePct}%</strong></div>
          <div className="log-stat-cell"><span className="dc-lbl">تواصل واتساب</span><strong>{stats.wa}</strong></div>
          {stats.topName && <div className="log-stat-cell"><span className="dc-lbl">الأكثر نشاطاً</span><strong>{stats.topName} · {stats.topCount}</strong></div>}
          {stats.avgDur != null && <div className="log-stat-cell"><span className="dc-lbl">متوسط مدة المكالمة</span><strong>{stats.avgDur} دقيقة</strong></div>}
          {stats.avgFirst != null && <div className="log-stat-cell"><span className="dc-lbl">متوسط أول تواصل بعد إنشاء الوظيفة</span><strong>{stats.avgFirst < 48 ? `${Math.round(stats.avgFirst)} ساعة` : `${Math.round(stats.avgFirst / 24)} يوم`}</strong></div>}
        </div>
      )}

      <FilterBar open={showFilters} onToggle={() => setShowFilters((v) => !v)} activeCount={advancedActive}
        search={(
          <Field label="بحث (ملاحظات / متصل / نتيجة)">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بنص الملاحظات..." />
          </Field>
        )}>
        <Field label="الموظف المتصل">
          <select value={employee} onChange={(e) => setEmployee(e.target.value)}>
            <option value="">كل الموظفين</option>
            {data.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
            {[...new Set(data.callLogs.map((c) => c.caller_name).filter(Boolean))]
              .filter((n) => !data.profiles.some((p) => (p.full_name || p.email) === n))
              .map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="صاحب العمل / الوظيفة">
          <select value={employer} onChange={(e) => setEmployer(e.target.value)}>
            <option value="">الكل</option>
            <optgroup label="أصحاب العمل">
              {data.employers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </optgroup>
            <optgroup label="الوظائف">
              {data.jobs.map((j) => <option key={j.id} value={j.id}>{j.job_code} — {j.title}</option>)}
            </optgroup>
          </select>
        </Field>
        <Field label="نتيجة المكالمة">
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
            <option value="">كل النتائج</option>
            {CALL_OUTCOMES.map((o) => <option key={o}>{o}</option>)}
          </select>
        </Field>
        <Field label="من تاريخ"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="إلى تاريخ"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </FilterBar>

      <div className="job-quick-row">
        <div className="job-chips" role="group" aria-label="فلاتر سريعة">
          {([['all', 'الكل'], ['today', 'اليوم'], ['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['wa', 'واتساب فقط'], ['mine', 'مكالماتي أنا']] as const).map(([k, lbl]) => (
            <button key={k} type="button" className={`job-chip${quick === k ? ' active' : ''}`} onClick={() => setQuick(k)} aria-pressed={quick === k}>{lbl}</button>
          ))}
        </div>
      </div>

      {dist.length > 0 && (
        <div className="outcome-dist" aria-label="توزيع النتائج">
          {dist.map(([label, n]) => {
            const pct = baseRows.length ? Math.round((n / baseRows.length) * 100) : 0;
            const active = outcome === label;
            return (
              <button key={label} type="button" className={`od-row${active ? ' active' : ''}`} onClick={() => setOutcome(active ? '' : label)} title={active ? 'إلغاء فلتر هذه النتيجة' : `عرض مكالمات «${label}» فقط`}>
                <span className="od-lbl">{label}</span>
                <span className="od-bar"><span className="od-fill" style={{ width: `${pct}%` }} /></span>
                <span className="od-n">{n} · {pct}%</span>
              </button>
            );
          })}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title="لا مكالمات مطابقة" sub="سجّل مكالمة وستظهر هنا." />
      ) : (
        <div className="hcard-list">
          {(() => {
            const visible = rows.slice(0, visibleCount);
            const groups: { day: string; items: typeof visible }[] = [];
            visible.forEach((c) => {
              const day = dayKeyOf(c.contacted_at);
              const last = groups[groups.length - 1];
              if (last && last.day === day) last.items.push(c);
              else groups.push({ day, items: [c] });
            });
            const today = dayKeyOf(nowIso());
            const y = new Date(); y.setDate(y.getDate() - 1);
            const yKey = dayKeyOf(y.toISOString());
            return groups.map((g) => (
              <div key={g.day}>
                <div className="day-group-head">{g.day === today ? 'اليوم' : g.day === yKey ? 'أمس' : fmtDate(g.day)} <span className="sub">({rows.filter((c) => dayKeyOf(c.contacted_at) === g.day).length} مكالمة)</span></div>
                {g.items.map((c) => {
                  const emp = empOf(c.employer_id);
                  const job = jobOf(c.job_id);
                  const frm = formOf(c.form_id);
                  const isWa = c.outcome === 'تواصل واتساب';
                  return (
                    <article key={c.id} className="hcard">
                      <div className="hcard-main">
                        <span className={`avatar-init avatar-init-lg ${avatarClsOf(c.caller_name || '')}`} aria-hidden>{(c.caller_name || '؟').trim().charAt(0)}</span>
                        <div className="hcard-info">
                          {frm ? (
                            <button type="button" className="log-nav-btn" title="فتح استمارة الزبون" onClick={() => onOpenForm(frm)}>{frm.applicant_name} <span className="mono sub" dir="ltr">{frm.form_code}</span></button>
                          ) : emp ? (
                            <button type="button" className="log-nav-btn" title="فتح تفاصيل صاحب العمل" onClick={() => onOpenEmployer(emp)}>{emp.name}</button>
                          ) : job ? (
                            <button type="button" className="log-nav-btn" title="فتح تفاصيل الوظيفة" onClick={() => onOpenJob(job)}>{job.title}</button>
                          ) : <strong>مكالمة مسجلة</strong>}
                          {job && (emp || frm) && (
                            <button type="button" className="sub log-nav-sub" title="فتح تفاصيل الوظيفة" onClick={() => onOpenJob(job)}>{jobLabel(job.id)}</button>
                          )}
                          <span className="sub">المتصل: {c.caller_name || '—'}</span>
                        </div>
                      </div>
                      <div className="hcard-meta">
                        <div className="hm"><span className="hm-l">النتيجة</span><Badge tone={c.outcome.includes('مهتم') || c.outcome === 'تواصل واتساب' ? 'green' : c.outcome === 'لا رد' || c.outcome === 'رقم خاطئ' ? 'red' : 'amber'}>{c.outcome}</Badge>
                          <span className={`channel-badge${isWa ? ' wa' : ''}`}>{isWa ? 'واتساب' : 'صوتية'}</span>
                          <select
                            className="outcome-select" aria-label="تعديل نتيجة المكالمة" value={c.outcome}
                            onChange={(e) => {
                              const v = e.target.value;
                              api.upsertLocal('callLogs', { ...c, outcome: v, updated_at: nowIso() }, 'internal_call_logs');
                              api.writeAudit(profile, 'update_call', 'internal_call_logs', c.id, `تحديث نتيجة المكالمة: ${v}`);
                              notify('تم تحديث نتيجة المكالمة');
                            }}
                          >
                            {CALL_OUTCOMES.map((o) => <option key={o}>{o}</option>)}
                            {!(CALL_OUTCOMES as readonly string[]).includes(c.outcome) && <option>{c.outcome}</option>}
                          </select>
                        </div>
                        <div className="hm"><span className="hm-l">الوقت</span><span>{relTimeLabel(c.contacted_at)}</span></div>
                        {!!c.duration_min && <div className="hm"><span className="hm-l">المدة</span><span>{c.duration_min} دقيقة</span></div>}
                        <div className="hm hm-grow"><span className="hm-l">الملاحظات</span><span>{c.notes || '—'}</span></div>
                      </div>
                      {(emp || frm) && (
                        <div className="hcard-actions">
                          <div className="hcard-actions-row">
                            <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => onWhatsAppCall(frm ? { form: frm, formId: frm.id } : { employerId: emp!.id, employer: emp })}><PhoneIcon size={13} /> إعادة اتصال واتساب</button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ));
          })()}
        </div>
      )}
      {rows.length > visibleCount && (
        <div className="logs-more">
          <button type="button" className="btn" onClick={() => setVisibleCount((v) => v + 30)}>عرض المزيد — المتبقي {rows.length - visibleCount} مكالمة</button>
        </div>
      )}
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  quota_override: 'تجاوز رصيد الفرص',
  assign_opportunity: 'إسناد فرصة',
  update_opportunity: 'تحديث فرصة',
  log_call: 'تسجيل مكالمة',
  role_change: 'تغيير دور',
  create_job: 'إنشاء وظيفة',
  create_form: 'إنشاء استمارة',
  create_employer: 'إنشاء صاحب عمل',
  create_promoter: 'إضافة مروج',
  update_promoter: 'تحديث مروج',
  delete_promoter: 'حذف مروج',
  promoter_commission: 'عمولة مروج',
  promoter_payout: 'صرف مستحقات مروج',
  promoter_adjustment: 'تسوية محفظة مروج',
  delete_job: 'حذف وظيفة',
  delete_form: 'حذف استمارة',
  delete_employer: 'حذف صاحب عمل',
  delete_charge: 'حذف رسم',
  delete_expense: 'حذف مصروف',
  delete_payment: 'حذف دفعة',
  create_payment: 'تسجيل دفعة',
  create_charge: 'إضافة رسم',
  create_expense: 'تسجيل مصروف',
  create_cashbox: 'إنشاء صندوق مالي',
  box_transfer: 'تحويل بين الصناديق',
  update_call: 'تحديث نتيجة مكالمة',
  update_setting: 'تحديث إعدادات',
  restore_backup: 'استعادة نسخة احتياطية',
};

const MONEY_ACTIONS = ['create_payment', 'create_charge', 'create_expense', 'create_cashbox', 'box_transfer', 'delete_payment', 'delete_charge', 'delete_expense'];

export function AuditLogsView({ api }: { api: Api }) {
  const { data } = api;
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [quick, setQuick] = useState<'all' | 'delete' | 'override' | 'role' | 'money'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const advancedActive = [action, actor, from, to].filter(Boolean).length + (quick !== 'all' ? 1 : 0) + (q ? 1 : 0);

  const actions = useMemo(() => [...new Set(data.auditLogs.map((a) => a.action))], [data.auditLogs]);
  const rows = useMemo(() => data.auditLogs.filter((a) => {
    if (action && a.action !== action) return false;
    if (quick === 'delete' && !a.action.startsWith('delete')) return false;
    if (quick === 'override' && a.action !== 'quota_override') return false;
    if (quick === 'role' && a.action !== 'role_change') return false;
    if (quick === 'money' && !MONEY_ACTIONS.includes(a.action)) return false;
    const actProf = data.profiles.find((pr) => pr.id === actor);
    if (actor && a.actor_id !== actor && a.actor_name !== actor && a.actor_name !== (actProf ? (actProf.full_name || actProf.email) : '')) return false;
    if (!inRange(a.created_at, from, to)) return false;
    if (q && !includesQ(`${a.entity_label} ${a.reason} ${a.actor_name} ${ACTION_LABELS[a.action] ?? a.action}`, q)) return false;
    return true;
  }), [data.auditLogs, data.profiles, action, actor, from, to, q, quick]);

  const exportCsv = () => downloadCsv(`audit-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((a) => ({
    'التاريخ': fmtDate(a.created_at), 'الإجراء': ACTION_LABELS[a.action] ?? a.action,
    'الكيان': a.entity_label || a.entity_id, 'النوع': a.entity_type,
    'المنفّذ': a.actor_name, 'الدور': a.actor_role, 'السبب / التفاصيل': a.reason || '',
  })));

  return (
    <div>
      <div className="toolbar">
        <h2>سجل التدقيق ({rows.length})</h2>
        <div className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}>تصدير CSV</button>
      </div>
      <div className="alert">سجل دائم لا يُعدَّل — يُوثّق الحذف والتجاوزات والأدوار.</div>
      <FilterBar open={showFilters} onToggle={() => setShowFilters((v) => !v)} activeCount={advancedActive}
        search={(
          <Field label="بحث (كيان / سبب / منفّذ)">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بأي نص بالسجل..." />
          </Field>
        )}>
        <Field label="نوع الإجراء">
          <select value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">كل الإجراءات</option>
            {actions.map((a) => <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>)}
          </select>
        </Field>
        <Field label="الموظف المنفّذ">
          <select value={actor} onChange={(e) => setActor(e.target.value)}>
            <option value="">كل المنفّذين</option>
            {data.profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
            {[...new Set(data.auditLogs.map((a) => a.actor_name).filter(Boolean))]
              .filter((n) => !data.profiles.some((p) => (p.full_name || p.email) === n))
              .map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="من تاريخ"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="إلى تاريخ"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </FilterBar>

      <div className="job-quick-row">
        <div className="job-chips" role="group" aria-label="فلاتر سريعة">
          {([['all', 'كل الإجراءات'], ['delete', 'عمليات حذف'], ['override', 'تجاوز رصيد'], ['role', 'تغيير أدوار'], ['money', 'عمليات مالية']] as const).map(([k, lbl]) => (
            <button key={k} type="button" className={`job-chip${quick === k ? ' active' : ''}`} onClick={() => setQuick(k)} aria-pressed={quick === k}>{lbl}</button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا إدخالات تدقيق مطابقة" sub="تظهر هنا الإجراءات الموثقة تلقائياً." />
      ) : (
        <div className="hcard-list">
          {rows.map((a) => (
            <article key={a.id} className="hcard">
              <div className="hcard-main">
                <div className="hcard-info">
                  <strong>{a.entity_label || a.entity_id}</strong>
                  <span className="sub">{a.entity_type}</span>
                </div>
              </div>
              <div className="hcard-meta">
                <div className="hm"><span className="hm-l">الإجراء</span><Badge tone={a.action === 'quota_override' ? 'red' : a.action.startsWith('delete') ? 'red' : a.action === 'role_change' ? 'violet' : 'blue'}>{ACTION_LABELS[a.action] ?? a.action}</Badge></div>
                <div className="hm"><span className="hm-l">المنفّذ</span><span>{a.actor_name}<span className="sub">{a.actor_role}</span></span></div>
                <div className="hm hm-grow"><span className="hm-l">السبب / التفاصيل</span><span>{a.reason || '—'}</span></div>
                <div className="hm"><span className="hm-l">التاريخ</span><span>{fmtDate(a.created_at)}</span></div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function TeamView({ api, profile, notify }: {
  api: Api; profile: Profile; notify: (m: string, ok?: boolean) => void;
}) {
  const { data } = api;
  const isManager = profile.role === 'manager';
  return (
    <div>
      <div className="toolbar"><h2>الفريق والأدوار</h2></div>
      {!isManager && <div className="alert">أنت مسجل كموظف — تغيير الأدوار للمدير فقط.</div>}
      {isManager && (
        <div className="alert alert-ok">كل تغيير دور يُسجَّل فوراً في سجل التدقيق.</div>
      )}
      {data.profiles.length === 0 ? (
        <EmptyState title="لا أعضاء بعد" sub="يُنشأ ملف الموظف تلقائياً عند أول دخول." />
      ) : (
        <div className="hcard-list">
          {data.profiles.map((p) => (
            <article key={p.id} className="hcard">
              <div className="hcard-main">
                <span className={`avatar-init avatar-init-lg ${avatarClsOf(p.full_name || p.email)}`} aria-hidden>{(p.full_name || p.email || '؟').trim().charAt(0)}</span>
                <div className="hcard-info">
                  <strong>{p.full_name || '—'}</strong>
                  <span className="sub mono" dir="ltr">{p.email}</span>
                </div>
              </div>
              <div className="hcard-meta">
                <div className="hm"><span className="hm-l">الدور الحالي</span><Badge tone={p.role === 'manager' ? 'violet' : 'blue'}>{p.role === 'manager' ? 'مدير' : 'موظف'}</Badge></div>
                <div className="hm"><span className="hm-l">الحالة</span>{p.is_active ? <Badge tone="green">مفعّل</Badge> : <Badge tone="red">معطّل</Badge>}</div>
                {(() => {
                  const nm = p.full_name || p.email;
                  const callsMonth = data.callLogs.filter((c) => (c.caller_id === p.id || c.caller_name === nm) && isThisMonth(c.contacted_at)).length;
                  const formsMade = data.forms.filter((f) => f.created_by === p.id || f.created_by_name === nm).length;
                  const lastAudit = data.auditLogs.filter((a) => a.actor_id === p.id || a.actor_name === nm).sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
                  const lastCall = data.callLogs.filter((c) => c.caller_id === p.id || c.caller_name === nm).sort((x, y) => y.contacted_at.localeCompare(x.contacted_at))[0];
                  const lastIso = [lastAudit?.created_at, lastCall?.contacted_at].filter(Boolean).sort().pop() as string | undefined;
                  return (<>
                    <div className="hm"><span className="hm-l">نشاط هذا الشهر</span><span>مكالمات: {callsMonth} · استمارات أنشأها: {formsMade}</span></div>
                    <div className="hm"><span className="hm-l">آخر نشاط</span><span>{lastIso ? relAge(lastIso) : 'لا نشاط مسجل'}</span></div>
                  </>);
                })()}
              </div>
              <div className="hcard-actions">
                {isManager && p.id !== profile.id ? (
                  p.role === 'manager' ? (
                    <button type="button" className="btn btn-sm" onClick={() => { api.changeRole(p, 'employee', profile); notify('تم التحويل إلى موظف'); }}>
                      تحويل إلى موظف
                    </button>
                  ) : (
                    <button type="button" className="btn btn-gold btn-sm" onClick={() => { api.changeRole(p, 'manager', profile); notify('تمت الترقية إلى مدير'); }}>
                      ترقية إلى مدير
                    </button>
                  )
                ) : <span className="sub">{p.id === profile.id ? 'أنت' : '—'}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function LogsView({ api, profile, openCall, onWhatsAppCall, onOpenEmployer, onOpenJob, onOpenForm, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
  onWhatsAppCall: (t: CallTarget, text?: string, note?: string) => void;
  onOpenEmployer: (e: Employer) => void;
  onOpenJob: (j: Job) => void;
  onOpenForm: (f: FormRecord) => void;
  notify: (m: string, ok?: boolean) => void;
}) {
  const [tab, setTab] = useState<'calls' | 'audit' | 'team'>('calls');
  const tabs = [
    { key: 'calls' as const, label: 'سجل المكالمات' },
    { key: 'audit' as const, label: 'سجل التدقيق' },
    { key: 'team' as const, label: 'الفريق والأدوار' },
  ];
  return (
    <div>
      <div className="logs-tabs" role="tablist" aria-label="أقسام السجلات">
        {tabs.map((t) => (
          <button
            key={t.key} type="button" role="tab" aria-selected={tab === t.key}
            className={`logs-tab ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'calls' && <CallLogsView api={api} profile={profile} notify={notify} openCall={openCall} onWhatsAppCall={onWhatsAppCall} onOpenEmployer={onOpenEmployer} onOpenJob={onOpenJob} onOpenForm={onOpenForm} />}
      {tab === 'audit' && <AuditLogsView api={api} />}
      {tab === 'team' && <TeamView api={api} profile={profile} notify={notify} />}
    </div>
  );
}
