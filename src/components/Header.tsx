import { useState } from 'react';
import type { Profile } from '../lib/types';
import type { SyncState } from '../hooks/useInternalData';

export type ViewKey = 'dashboard' | 'jobs' | 'employers' | 'forms' | 'calls' | 'audit' | 'team';

export const VIEW_LABELS: Record<ViewKey, string> = {
  dashboard: 'نظرة عامة',
  jobs: 'الوظائف',
  employers: 'أصحاب العمل',
  forms: 'الاستمارات',
  calls: 'سجل المكالمات',
  audit: 'سجل التدقيق',
  team: 'الفريق والأدوار',
};

const SYNC_LABEL: Record<SyncState, string> = {
  synced: 'متصل ومتزامن',
  offline: 'أوفلاين - محفوظ محلياً',
  syncing: 'جاري المزامنة...',
  demo: 'وضع تجريبي محلي',
};

export function Header({
  profile, view, setView, syncState, pendingCount, online, onSync, onLogout, onQrLookup, theme, toggleTheme, demoMode,
}: {
  profile: Profile;
  view: ViewKey;
  setView: (v: ViewKey) => void;
  syncState: SyncState;
  pendingCount: number;
  online: boolean;
  onSync: () => void;
  onLogout: () => void;
  onQrLookup: (code: string) => void;
  theme: string;
  toggleTheme: () => void;
  demoMode: boolean;
}) {
  const [lookup, setLookup] = useState('');
  const views = Object.keys(VIEW_LABELS) as ViewKey[];
  return (
    <>
      <header className="topbar no-print">
        <div className="brand">
          <span className="brand-mark" aria-hidden>م</span>
          <span>
            مكسب — الإدارة الداخلية
            <small>نظام إدارة شركة التوظيف</small>
          </span>
        </div>

        <form
          className="qr-lookup"
          onSubmit={(e) => { e.preventDefault(); if (lookup.trim()) onQrLookup(lookup.trim()); }}
        >
          <input
            value={lookup} onChange={(e) => setLookup(e.target.value)}
            placeholder="بحث بـ QR / Code: JOB-1001 أو FRM-2026-0001" aria-label="بحث سريع بالرمز"
            dir="ltr" style={{ textAlign: 'left' }}
          />
          <button className="btn" type="submit">بحث بالرمز</button>
        </form>

        <div className="topbar-actions">
          <span className={`sync-pill ${syncState === 'offline' ? 'off' : syncState === 'syncing' ? 'busy' : ''}`} title={online ? 'الاتصال متاح' : 'لا يوجد اتصال بالإنترنت'}>
            <span className="dot" aria-hidden />
            {SYNC_LABEL[syncState]}
            {pendingCount > 0 && !demoMode ? ` (${pendingCount})` : ''}
          </span>
          {!demoMode && (
            <button type="button" className="btn btn-sm" onClick={onSync} disabled={syncState === 'syncing'}>
              ↻ مزامنة الآن
            </button>
          )}
          <button type="button" className="icon-btn" onClick={toggleTheme} title="الوضع الليلي / النهاري" aria-label="تبديل المظهر">
            {theme === 'dark' ? '☀' : '🌙'}
          </button>
          <span className="badge badge-blue">{profile.full_name || profile.email}</span>
          <span className={`badge ${profile.role === 'manager' ? 'badge-violet' : 'badge-gray'}`}>
            {profile.role === 'manager' ? 'مدير' : 'موظف'}
          </span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onLogout}>تسجيل الخروج</button>
        </div>
      </header>

      <nav className="tabs no-print" aria-label="التنقل الرئيسي">
        {views.map((v) => (
          <button
            key={v} type="button"
            className={`tab ${view === v ? 'active' : ''}`}
            onClick={() => setView(v)}
          >
            {VIEW_LABELS[v]}
            {v === 'forms' ? '' : ''}
          </button>
        ))}
      </nav>
    </>
  );
}
