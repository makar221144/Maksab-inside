import { useMemo, useState } from 'react';
import { CALL_OUTCOMES, type Profile } from '../lib/types';
import { downloadCsv, fmtDate, inRange, nowIso } from '../lib/utils';
import { Badge, EmptyState, Field, FilterBar } from './ui';
import type { useInternalData } from '../hooks/useInternalData';
import type { CallTarget } from './CallModal';

type Api = ReturnType<typeof useInternalData>;

export function CallLogsView({ api, profile, notify, openCall }: { api: Api; profile: Profile; notify: (m: string, ok?: boolean) => void; openCall: (t: CallTarget) => void }) {
  const { data } = api;
  const [employee, setEmployee] = useState('');
  const [employer, setEmployer] = useState('');
  const [outcome, setOutcome] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const advancedActive = [employee, employer, outcome, from, to].filter(Boolean).length;

  const rows = useMemo(() => data.callLogs.filter((c) => {
    const empProf = data.profiles.find((pr) => pr.id === employee);
    if (employee && c.caller_id !== employee && c.caller_name !== employee && c.caller_name !== (empProf ? (empProf.full_name || empProf.email) : '')) return false;
    if (employer && c.employer_id !== employer && c.job_id !== employer) return false;
    if (outcome && c.outcome !== outcome) return false;
    if (!inRange(c.contacted_at, from, to)) return false;
    return true;
  }), [data.callLogs, employee, employer, outcome, from, to]);

  const empName = (id: string | null) => data.employers.find((e) => e.id === id)?.name ?? '—';
  const jobLabel = (id: string | null) => {
    const j = data.jobs.find((x) => x.id === id);
    return j ? `${j.job_code} — ${j.title}` : 'بدون وظيفة محددة';
  };

  const exportCsv = () => downloadCsv(`calls-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((c) => ({
    'التاريخ': fmtDate(c.contacted_at), 'صاحب العمل': empName(c.employer_id), 'الوظيفة': jobLabel(c.job_id),
    'الموظف': c.caller_name, 'النتيجة': c.outcome, 'ملاحظات': c.notes,
  })));

  return (
    <div>
      <div className="toolbar">
        <h2>سجل المكالمات ({rows.length})</h2>
        <div className="spacer" />
        <button type="button" className="btn" onClick={exportCsv} disabled={!rows.length}>تصدير CSV</button>
        <button type="button" className="btn btn-primary" onClick={() => openCall({})}>+ تسجيل مكالمة</button>
      </div>
      <FilterBar open={showFilters} onToggle={() => setShowFilters((v) => !v)} activeCount={advancedActive}>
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

      {rows.length === 0 ? (
        <EmptyState title="لا مكالمات مطابقة" sub="سجّل مكالمة وستظهر هنا." />
      ) : (
        <div className="hcard-list">
          {rows.map((c) => (
            <article key={c.id} className="hcard">
              <div className="hcard-main">
                <span className="avatar-init avatar-init-lg" aria-hidden>{(c.caller_name || '؟').trim().charAt(0)}</span>
                <div className="hcard-info">
                  <strong>{empName(c.employer_id)}</strong>
                  <span className="sub">{jobLabel(c.job_id)}</span>
                  <span className="sub">المتصل: {c.caller_name || '—'}</span>
                </div>
              </div>
              <div className="hcard-meta">
                <div className="hm"><span className="hm-l">النتيجة</span><Badge tone={c.outcome.includes('مهتم') || c.outcome === 'تواصل واتساب' ? 'green' : c.outcome === 'لا رد' || c.outcome === 'رقم خاطئ' ? 'red' : 'amber'}>{c.outcome}</Badge>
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
                <div className="hm"><span className="hm-l">التاريخ</span><span>{fmtDate(c.contacted_at)}</span></div>
                <div className="hm hm-grow"><span className="hm-l">الملاحظات</span><span>{c.notes || '—'}</span></div>
              </div>
            </article>
          ))}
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
  delete_job: 'حذف وظيفة',
  delete_form: 'حذف استمارة',
  delete_employer: 'حذف صاحب عمل',
};

export function AuditLogsView({ api }: { api: Api }) {
  const { data } = api;
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const advancedActive = [action, actor, from, to].filter(Boolean).length;

  const actions = useMemo(() => [...new Set(data.auditLogs.map((a) => a.action))], [data.auditLogs]);
  const rows = useMemo(() => data.auditLogs.filter((a) => {
    if (action && a.action !== action) return false;
    const actProf = data.profiles.find((pr) => pr.id === actor);
    if (actor && a.actor_id !== actor && a.actor_name !== actor && a.actor_name !== (actProf ? (actProf.full_name || actProf.email) : '')) return false;
    if (!inRange(a.created_at, from, to)) return false;
    return true;
  }), [data.auditLogs, action, actor, from, to]);

  return (
    <div>
      <div className="toolbar"><h2>سجل التدقيق ({rows.length})</h2></div>
      <div className="alert">سجل دائم لا يُعدَّل — يُوثّق الحذف والتجاوزات والأدوار.</div>
      <FilterBar open={showFilters} onToggle={() => setShowFilters((v) => !v)} activeCount={advancedActive}>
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
                <span className="avatar-init avatar-init-lg" aria-hidden>{(p.full_name || p.email || '؟').trim().charAt(0)}</span>
                <div className="hcard-info">
                  <strong>{p.full_name || '—'}</strong>
                  <span className="sub mono" dir="ltr">{p.email}</span>
                </div>
              </div>
              <div className="hcard-meta">
                <div className="hm"><span className="hm-l">الدور الحالي</span><Badge tone={p.role === 'manager' ? 'violet' : 'blue'}>{p.role === 'manager' ? 'مدير' : 'موظف'}</Badge></div>
                <div className="hm"><span className="hm-l">الحالة</span>{p.is_active ? <Badge tone="green">مفعّل</Badge> : <Badge tone="red">معطّل</Badge>}</div>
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

export function LogsView({ api, profile, openCall, notify }: {
  api: Api; profile: Profile;
  openCall: (t: CallTarget) => void;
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
      {tab === 'calls' && <CallLogsView api={api} profile={profile} notify={notify} openCall={openCall} />}
      {tab === 'audit' && <AuditLogsView api={api} />}
      {tab === 'team' && <TeamView api={api} profile={profile} notify={notify} />}
    </div>
  );
}
