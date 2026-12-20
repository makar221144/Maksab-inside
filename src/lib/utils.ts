export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;

export const nowIso = () => new Date().toISOString();

export const monthKey = (d: Date | string) => {
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export const isThisMonth = (iso?: string | null) =>
  Boolean(iso) && monthKey(iso as string) === monthKey(new Date());

export const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('ar-IQ', { year: 'numeric', month: '2-digit', day: '2-digit' });
};

export const fmtDateTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return (
    d.toLocaleDateString('ar-IQ', { year: 'numeric', month: '2-digit', day: '2-digit' }) +
    ' · ' +
    d.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })
  );
};

/** Inclusive date-range check against an ISO timestamp (yyyy-mm-dd bounds). */
export function inRange(iso: string | null | undefined, from?: string, to?: string): boolean {
  if (!iso) return !(from || to);
  const t = new Date(iso).getTime();
  if (from && t < new Date(from + 'T00:00:00').getTime()) return false;
  if (to && t > new Date(to + 'T23:59:59.999').getTime()) return false;
  return true;
}

export const phoneDigits = (s?: string | null) => (s ?? '').replace(/\D/g, '');

/** Iraqi mobile: 07xxxxxxxxx (11 digits) or international 9647xxxxxxxxx. */
export const isValidIqPhone = (p?: string | null): boolean => /^(07\d{9}|9647\d{9})$/.test(phoneDigits(p));

const AVATAR_CLASSES = ['av-gold', 'av-navy', 'av-blue', 'av-green', 'av-violet'];
export function avatarClsOf(name: string): string {
  let h = 0;
  for (let i = 0; i < (name ?? '').length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_CLASSES[h % AVATAR_CLASSES.length];
}

export const norm = (s?: string | null) => (s ?? '').toString().trim().toLowerCase();
export const includesQ = (hay: string, q: string) => norm(hay).includes(norm(q));

export function mapsUrl(job: { location_url?: string; latitude?: number | null; longitude?: number | null; address_text?: string; employer_name?: string }): string {
  if (job.location_url && job.location_url.trim()) return job.location_url.trim();
  if (job.latitude != null && job.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${job.latitude},${job.longitude}`;
  }
  const q = [job.employer_name, job.address_text].filter(Boolean).join(' ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/** Build a wa.me deep link from a local phone (07... -> 9647...). '' if invalid. */
export function whatsappUrl(phone?: string | null, text?: string): string {
  let d = (phone ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `964${d.slice(1)}`;
  else if (d.length === 10 && d.startsWith('7')) d = `964${d}`;
  if (!d || d.length < 10) return '';
  const q = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${d}${q}`;
}

export const hasLocation = (j: { location_url?: string; latitude?: number | null; longitude?: number | null }) =>
  Boolean((j.location_url && j.location_url.trim()) || (j.latitude != null && j.longitude != null));

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

export function downloadCsv(filename: string, rows: Record<string, string | number | null | undefined>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Random 9-character code: letters+digits, confusing chars (0/O/1/I) excluded. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCode(taken: Set<string>): string {
  const buf = new Uint8Array(9);
  let code = '';
  do {
    code = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    }
    for (let i = 0; i < buf.length; i++) code += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  } while (taken.has(code));
  return code;
}

export function nextFormCode(existing: { form_code: string }[]): string {
  return randomCode(new Set(existing.map((f) => f.form_code)));
}

export function nextJobCode(existing: { job_code: string }[]): string {
  return randomCode(new Set(existing.map((j) => j.job_code)));
}

/** Accurate counter: number of calls for an employer (or job) in the current calendar month. */
export function callsThisMonthFor(
  logs: { employer_id: string | null; job_id: string | null; contacted_at: string }[],
  key: 'employer_id' | 'job_id',
  id: string | null,
): number {
  const mk = monthKey(new Date());
  return logs.filter((l) => l[key] === id && monthKey(l.contacted_at) === mk).length;
}

export function remainingOf(f: { allowed_opportunities: number; used_opportunities: number }) {
  return Math.max(0, f.allowed_opportunities - f.used_opportunities);
}

export const fmtMoney = (n?: number | null): string =>
  `${new Intl.NumberFormat('en-US').format(Math.round(Number(n ?? 0) || 0))} د.ع`;

export const dayKeyOf = (iso?: string | null): string => (iso ?? '').slice(0, 10);

export const relAge = (iso?: string | null): string => {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'جديدة اليوم';
  if (days === 1) return 'قبل يوم';
  if (days === 2) return 'قبل يومين';
  if (days < 30) return `قبل ${days} أيام`;
  const months = Math.floor(days / 30);
  if (months === 1) return 'قبل شهر';
  if (months === 2) return 'قبل شهرين';
  return `قبل ${months} أشهر`;
};
