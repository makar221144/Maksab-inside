import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { InboxIcon } from './icons';

export function Modal({
  title, subtitle, footer, onClose, children, wide,
}: {
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    document.body.classList.add('modal-open');
    return () => {
      window.removeEventListener('keydown', h);
      document.body.classList.remove('modal-open');
    };
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop no-print" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p className="modal-sub">{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function Badge({ tone = 'gray', children }: { tone?: 'green' | 'red' | 'amber' | 'blue' | 'gray' | 'violet'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function jobStatusTone(s: string): 'green' | 'red' | 'amber' {
  if (s === 'متاحة') return 'green';
  if (s === 'مشغولة') return 'red';
  return 'amber';
}

export function formQuotaTone(remaining: number): 'red' | 'amber' | 'green' {
  if (remaining <= 0) return 'red';
  if (remaining === 1) return 'amber';
  return 'green';
}

export function QuotaBar({ used, allowed }: { used: number; allowed: number }) {
  const pct = allowed > 0 ? Math.min(100, Math.round((used / allowed) * 100)) : 100;
  const remaining = Math.max(0, allowed - used);
  return (
    <div className="quota">
      <div className="quota-text">
        {remaining <= 0
          ? <Badge tone="red">مكتملة {used}/{allowed}</Badge>
          : <span>المتبقي: <strong>{remaining}</strong> من {allowed} فرص</span>}
      </div>
      <div className="quota-track" aria-hidden>
        <div className={`quota-fill ${remaining <= 0 ? 'fill-red' : remaining === 1 ? 'fill-amber' : 'fill-green'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint ? <small className="hint">{hint}</small> : null}
    </label>
  );
}

export function FilterBar({
  search, activeCount = 0, open, onToggle, children,
}: {
  search?: ReactNode;
  activeCount?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="filters-card">
      <div className="filter-top">
        {search}
        <button type="button" className="btn btn-outline btn-sm filter-toggle" onClick={onToggle} aria-expanded={open}>
          الفلاتر
          {activeCount > 0 && <span className="filter-count">{activeCount}</span>}
          <span aria-hidden="true">{open ? '▲' : '▼'}</span>
        </button>
      </div>
      <div className={`filters${open ? ' open' : ''}`}>{children}</div>
    </div>
  );
}

export function EmptyState({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden><InboxIcon size={30} /></div>
      <strong>{title}</strong>
      {sub ? <p>{sub}</p> : null}
      {action}
    </div>
  );
}

export function CallMonthBadge({ count }: { count: number }) {
  if (count > 0) return <Badge tone="amber">تم الاتصال به هذا الشهر - {count} مرات</Badge>;
  return <Badge tone="red">لم يُتصل بعد هذا الشهر</Badge>;
}

export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return createPortal(
    <div className="drawer-backdrop no-print" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="modal-head sticky-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

/**
 * Button that fires only on a deliberate long-press (~0.6s) — protects
 * destructive actions (delete/archive) from accidental taps.
 * Keyboard: Enter/Space while focused triggers it too.
 */
export function HoldButton({ children, className = '', onHold, title, ariaLabel }: {
  children: ReactNode;
  className?: string;
  onHold: () => void;
  title?: string;
  ariaLabel?: string;
}) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const [holding, setHolding] = useState(false);
  const clear = () => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    setHolding(false);
  };
  return (
    <button
      type="button"
      className={`btn-hold${holding ? ' holding' : ''}${className ? ` ${className}` : ''}`}
      title={title ?? 'اضغط مطولاً للتأكيد'}
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        fired.current = false;
        setHolding(true);
        timer.current = window.setTimeout(() => {
          timer.current = null;
          setHolding(false);
          fired.current = true;
          try { navigator.vibrate?.(45); } catch { /* ignore */ }
          onHold();
        }, 620);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (fired.current) { e.preventDefault(); fired.current = false; } }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onHold(); }
      }}
    >
      {children}
    </button>
  );
}
