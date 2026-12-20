import type { InternalData } from './types';
import { dayKeyOf, fmtMoney, nowIso, relAge } from './utils';

export interface TodayTask {
  id: string;
  /** 1 = فوري/متأخر، 2 = مهم اليوم، 3 = للمتابعة */
  priority: number;
  tone: 'red' | 'amber' | 'blue' | 'green';
  title: string;
  sub: string;
  employerId?: string | null;
  jobId?: string | null;
  formId?: string | null;
  whatsappEmployerId?: string | null;
}

/**
 * Unified "today's tasks" shortlist shared by the Dashboard section and the
 * header alerts bell: overdue/due follow-ups, stuck forms, idle employees,
 * unassigned fresh forms, and top employer debts.
 */
export function buildTodayTasks(data: InternalData): TodayTask[] {
  const tasks: TodayTask[] = [];
  const today = dayKeyOf(nowIso());
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const formOf = (id: string | null) => data.forms.find((f) => f.id === id) ?? null;
  const jobOf = (id: string | null) => data.jobs.find((j) => j.id === id) ?? null;

  for (const o of data.opportunities) {
    if (o.status !== 'مُسندة' || !o.next_follow_up_at) continue;
    const day = o.next_follow_up_at.slice(0, 10);
    if (day > today) continue;
    const f = formOf(o.form_id);
    const j = jobOf(o.job_id);
    const overdue = day < today;
    tasks.push({
      id: `follow-${o.id}`,
      priority: 1,
      tone: overdue ? 'red' : 'amber',
      title: f ? `${f.form_code} — ${f.applicant_name}` : 'متابعة فرصة',
      sub: `${overdue ? 'متابعة متأخرة' : 'متابعة اليوم'}${j ? `: ${j.job_code} — ${j.title}` : ''}${overdue ? ` · ${relAge(o.next_follow_up_at)}` : ''}`,
      formId: o.form_id,
      jobId: o.job_id,
      whatsappEmployerId: o.employer_id ?? j?.employer_id ?? null,
    });
  }

  const stuck = data.forms
    .filter((f) => !f.archived_at && (f.status === 'جديدة' || f.status === 'قيد المتابعة') && f.created_at < sevenDaysAgo && !data.opportunities.some((o) => o.form_id === f.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  stuck.forEach((f) => tasks.push({
    id: `stuck-${f.id}`, priority: 2, tone: 'amber',
    title: `${f.form_code} — ${f.applicant_name}`,
    sub: `استمارة عالقة بلا إسناد منذ ${relAge(f.created_at)}`,
    formId: f.id,
  }));

  for (const pr of data.profiles) {
    if (pr.is_active === false) continue;
    if ((pr.created_at ?? '') >= sevenDaysAgo) continue;
    const nm = pr.full_name || pr.email;
    const last = data.callLogs
      .filter((c) => c.caller_id === pr.id || c.caller_name === nm)
      .sort((x, y) => y.contacted_at.localeCompare(x.contacted_at))[0];
    if (last && last.contacted_at >= sevenDaysAgo) continue;
    tasks.push({
      id: `idle-${pr.id}`, priority: 2, tone: 'red',
      title: nm,
      sub: last ? `موظف بلا مكالمات منذ ${relAge(last.contacted_at)}` : 'موظف بلا أي مكالمة مسجلة',
    });
  }

  for (const f of data.forms) {
    if (!f.archived_at && f.status === 'جديدة' && !f.assigned_employee_id && f.created_at >= sevenDaysAgo) {
      tasks.push({
        id: `unassigned-${f.id}`, priority: 3, tone: 'blue',
        title: `${f.form_code} — ${f.applicant_name}`,
        sub: `استمارة ${relAge(f.created_at)} بلا موظف مسؤول`,
        formId: f.id,
      });
    }
  }

  const debts = data.employers
    .map((e) => {
      const charged = data.charges.filter((c) => c.employer_id === e.id).reduce((a, c) => a + Number(c.amount || 0), 0);
      const paid = data.payments.filter((p) => p.employer_id === e.id).reduce((a, p) => a + Number(p.amount || 0), 0);
      return { e, remaining: charged - paid };
    })
    .filter((x) => x.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 3);
  debts.forEach(({ e, remaining }) => tasks.push({
    id: `debt-${e.id}`, priority: 3, tone: 'amber',
    title: e.name,
    sub: `عليه مستحقات ${fmtMoney(remaining)}`,
    employerId: e.id,
    whatsappEmployerId: e.id,
  }));

  return tasks.sort((a, b) => a.priority - b.priority).slice(0, 12);
}
