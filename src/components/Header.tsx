import { useState, type ComponentType } from 'react';
import type { Profile } from '../lib/types';
import type { SyncState } from '../hooks/useInternalData';
import {
  BriefcaseIcon, BuildingIcon, FileTextIcon, GridIcon, LogoutIcon, MoonIcon,
  PhoneIcon, RefreshIcon, ScrollTextIcon, SearchIcon, SunIcon, UsersIcon,
  type IconProps,
} from './icons';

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

const VIEW_ICONS: Record<ViewKey, ComponentType<IconProps>> = {
  dashboard: GridIcon,
  jobs: BriefcaseIcon,
  employers: BuildingIcon,
  forms: FileTextIcon,
  calls: PhoneIcon,
  audit: ScrollTextIcon,
  team: UsersIcon,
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
  const syncCls = syncState === 'offline' ? 'off' : syncState === 'syncing' ? 'busy' : '';
  const avatarLetter = (profile.full_name || profile.email || 'م').trim().charAt(0).toUpperCase();

  const lookupForm = (cls: string) => (
    <form
      className={cls}
      onSubmit={(e) => { e.preventDefault(); if (lookup.trim()) onQrLookup(lookup.trim()); }}
    >
      <input
        value={lookup} onChange={(e) => setLookup(e.target.value)}
        placeholder="بحث بـ QR / Code: JOB-1001" aria-label="بحث سريع بالرمز"
        dir="ltr" style={{ textAlign: 'left' }}
      />
      <button className="btn btn-gold btn-sm" type="submit" aria-label="بحث بالرمز">
        <SearchIcon size={16} />
      </button>
    </form>
  );

  return (
    <>
      {/* ---------- desktop / tablet sidebar ---------- */}
      <aside className="sidebar no-print">
        <div className="side-brand">
          <span className="brand-mark" aria-hidden>م</span>
          <span>
            <b>مكسب</b>
            <span>الإدارة الداخلية</span>
          </span>
        </div>

        {lookupForm('side-lookup')}

        <nav className="side-nav" aria-label="التنقل الرئيسي">
          {views.map((v) => {
            const Icon = VIEW_ICONS[v];
            return (
              <button
                key={v} type="button"
                className={`side-link ${view === v ? 'active' : ''}`}
                onClick={() => setView(v)}
                aria-current={view === v ? 'page' : undefined}
              >
                <Icon size={20} />
                {VIEW_LABELS[v]}
              </button>
            );
          })}
        </nav>

        <div className="side-foot">
          <div className="sync-card">
            <span
              className={`sync-pill ${syncCls}`}
              title={online ? 'الاتصال متاح' : 'لا يوجد اتصال بالإنترنت'}
            >
              <span className="dot" aria-hidden />
              {SYNC_LABEL[syncState]}
              {pendingCount > 0 && !demoMode ? ` (${pendingCount})` : ''}
            </span>
            {!demoMode && (
              <button
                type="button" className="btn btn-sm side-sync-btn" onClick={onSync}
                disabled={syncState === 'syncing'}
              >
                <RefreshIcon size={14} /> مزامنة الآن
              </button>
            )}
          </div>

          <div className="user-chip">
            <span className="avatar" aria-hidden>{avatarLetter}</span>
            <span className="u-meta">
              <b title={profile.full_name || profile.email}>{profile.full_name || profile.email}</b>
              <small>{profile.role === 'manager' ? 'مدير النظام' : 'موظف'}</small>
            </span>
            <button
              type="button" className="icon-btn-light" onClick={toggleTheme}
              title="الوضع الليلي / النهاري" aria-label="تبديل المظهر"
            >
              {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
            </button>
            <button
              type="button" className="icon-btn-light" onClick={onLogout}
              title="تسجيل الخروج" aria-label="تسجيل الخروج"
            >
              <LogoutIcon size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* ---------- mobile top bar ---------- */}
      <header className="mobile-topbar no-print">
        <span className="brand-mark" aria-hidden>م</span>
        <span className="mt-brand">
          <b>مكسب</b>
          <small>الإدارة الداخلية</small>
        </span>
        <span className="mt-spacer" />
        <span className={`sync-pill ${syncCls}`} aria-label={SYNC_LABEL[syncState]}>
          <span className="dot" aria-hidden />
        </span>
        <button
          type="button" className="icon-btn-light" onClick={toggleTheme}
          title="الوضع الليلي / النهاري" aria-label="تبديل المظهر"
        >
          {theme === 'dark' ? <SunIcon size={17} /> : <MoonIcon size={17} />}
        </button>
        <button
          type="button" className="icon-btn-light" onClick={onLogout}
          title="تسجيل الخروج" aria-label="تسجيل الخروج"
        >
          <LogoutIcon size={17} />
        </button>
      </header>

      {/* ---------- mobile bottom tab bar ---------- */}
      <nav className="tabbar no-print" aria-label="التنقل الرئيسي">
        {views.map((v) => {
          const Icon = VIEW_ICONS[v];
          return (
            <button
              key={v} type="button"
              className={`tab-item ${view === v ? 'active' : ''}`}
              onClick={() => setView(v)}
              aria-current={view === v ? 'page' : undefined}
            >
              <Icon size={21} />
              {VIEW_LABELS[v]}
            </button>
          );
        })}
      </nav>
    </>
  );
}
