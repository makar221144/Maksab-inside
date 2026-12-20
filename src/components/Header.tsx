import { Fragment, useState, type ComponentType } from 'react';
import type { Profile } from '../lib/types';
import type { SyncState } from '../hooks/useInternalData';
import {
  BellIcon, BriefcaseIcon, BuildingIcon, FileTextIcon, GridIcon, LogoutIcon, MoonIcon,
  PhoneIcon, PlusIcon, RefreshIcon, ScrollTextIcon, SearchIcon, SlidersIcon, SunIcon, WalletIcon,
  type IconProps,
} from './icons';
import type { TodayTask } from '../lib/tasks';

export type QuickAddKind = 'job' | 'form' | 'employer' | 'call';

export type ViewKey = 'dashboard' | 'jobs' | 'employers' | 'forms' | 'accounts' | 'logs' | 'settings';

export const VIEW_LABELS: Record<ViewKey, string> = {
  dashboard: 'نظرة عامة',
  jobs: 'الوظائف',
  employers: 'أصحاب العمل',
  forms: 'الاستمارات',
  accounts: 'الحسابات',
  logs: 'السجلات',
  settings: 'الإعدادات',
};

const VIEW_ICONS: Record<ViewKey, ComponentType<IconProps>> = {
  dashboard: GridIcon,
  jobs: BriefcaseIcon,
  employers: BuildingIcon,
  forms: FileTextIcon,
  accounts: WalletIcon,
  logs: ScrollTextIcon,
  settings: SlidersIcon,
};

const SYNC_LABEL: Record<SyncState, string> = {
  synced: 'متصل ومتزامن',
  offline: 'أوفلاين - محفوظ محلياً',
  syncing: 'جاري المزامنة...',
  demo: 'وضع تجريبي محلي',
};

export function Header({
  profile, view, setView, syncState, pendingCount, online, onSync, onLogout, onQrLookup, theme, toggleTheme, demoMode,
  alerts = [], onOpenTask, onQuickAdd,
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
  alerts?: TodayTask[];
  onOpenTask?: (t: TodayTask) => void;
  onQuickAdd?: (kind: QuickAddKind) => void;
}) {
  const [lookup, setLookup] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const alertCount = alerts.length;
  const closePops = () => { setAlertsOpen(false); setQuickOpen(false); };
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
        placeholder="بحث برقم / اسم / كود…" aria-label="بحث شامل"
        dir="ltr" style={{ textAlign: 'left' }}
      />
      <button className="btn btn-gold btn-sm" type="submit" aria-label="بحث بالرمز">
        <SearchIcon size={16} />
      </button>
    </form>
  );

  const renderAlertsPanel = (cls: string) => (alertsOpen ? (
    <div className={`alerts-panel ${cls}`} role="menu" aria-label="المهام المستحقة اليوم">
      <div className="ap-head"><strong>مهام اليوم</strong><span className="sub">{alertCount} مستحقة</span></div>
      {alerts.length === 0 ? (
        <p className="sub ap-empty">لا مهام مستحقة اليوم — كل شي تمام.</p>
      ) : (<>
        {alerts.slice(0, 6).map((t) => (
          <button key={t.id} type="button" className="ap-item" onClick={() => { onOpenTask?.(t); closePops(); }}>
            <span className={`ap-dot tone-${t.tone}`} aria-hidden />
            <span className="ap-txt"><strong>{t.title}</strong><span className="sub">{t.sub}</span></span>
          </button>
        ))}
        <button type="button" className="btn btn-sm ap-foot" onClick={() => { setView('dashboard'); closePops(); }}>عرض لوحة المهام كاملة</button>
      </>)}
    </div>
  ) : null);

  const renderBell = (panelCls: string) => (
    <span className="bell-wrap">
      <button
        type="button" className="icon-btn-light bell-btn" aria-label={`المهام المستحقة اليوم: ${alertCount}`}
        title="مهام اليوم" aria-expanded={alertsOpen}
        onClick={() => { setAlertsOpen((o) => !o); setQuickOpen(false); }}
      >
        <BellIcon size={17} />
        {alertCount > 0 && <span className="bell-badge">{alertCount > 9 ? '9+' : alertCount}</span>}
      </button>
      {renderAlertsPanel(panelCls)}
    </span>
  );

  const QUICK_ITEMS: [QuickAddKind, string, ComponentType<IconProps>][] = [
    ['job', 'وظيفة جديدة', BriefcaseIcon],
    ['form', 'استمارة جديدة', FileTextIcon],
    ['employer', 'صاحب عمل جديد', BuildingIcon],
    ['call', 'تسجيل مكالمة', PhoneIcon],
  ];
  const renderQuickMenu = (cls: string) => (quickOpen ? (
    <div className={`quick-menu ${cls}`} role="menu" aria-label="إضافة سريعة">
      {QUICK_ITEMS.map(([kind, label, Icon]) => (
        <button key={kind} type="button" className="qm-item" onClick={() => { onQuickAdd?.(kind); closePops(); }}>
          <Icon size={18} /><span>{label}</span>
        </button>
      ))}
    </div>
  ) : null);

  return (
    <>
      {(alertsOpen || quickOpen) && (
        <button type="button" className="pop-backdrop no-print" aria-label="إغلاق" onClick={closePops} />
      )}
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

        <div className="quick-wrap">
          <button
            type="button" className="btn btn-gold quick-add-btn" aria-expanded={quickOpen}
            onClick={() => { setQuickOpen((o) => !o); setAlertsOpen(false); }}
          >
            <PlusIcon size={16} /> إضافة سريعة
          </button>
          {renderQuickMenu('quick-menu-side')}
        </div>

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
            {renderBell('ap-side')}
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
        {renderBell('ap-mobile')}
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
        {lookupForm('mt-lookup')}
      </header>

      {/* ---------- mobile bottom tab bar ---------- */}
      <nav className="tabbar no-print" aria-label="التنقّل الرئيسي">
        {views.map((v, i) => {
          const Icon = VIEW_ICONS[v];
          return (
            <Fragment key={v}>
              <button
                type="button"
                className={`tab-item ${view === v ? 'active' : ''}`}
                onClick={() => setView(v)}
                aria-current={view === v ? 'page' : undefined}
              >
                <Icon size={21} />
                {VIEW_LABELS[v]}
              </button>
              {i === 2 && (
                <button
                  type="button" className="tab-add-btn" aria-label="إضافة سريعة" aria-expanded={quickOpen}
                  onClick={() => { setQuickOpen((o) => !o); setAlertsOpen(false); }}
                >
                  <PlusIcon size={22} />
                </button>
              )}
            </Fragment>
          );
        })}
        {renderQuickMenu('quick-menu-mob')}
      </nav>
    </>
  );
}
