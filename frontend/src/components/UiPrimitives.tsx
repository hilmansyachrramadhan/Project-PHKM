import type { ReactNode } from 'react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-semibold text-light-on-surface tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-light-on-surface-variant mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'success' | 'warning' | 'error' | 'cyan';
}) {
  const accent = {
    default: 'text-light-on-surface',
    success: 'text-light-success',
    warning: 'text-light-warning',
    error: 'text-light-error',
    cyan: 'text-light-cyan',
  }[tone];

  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-4">
      <div className="text-xs font-medium text-light-on-surface-variant uppercase tracking-wide">{label}</div>
      <div className={`text-2xl font-bold mt-1.5 tabular-nums ${accent}`}>{value}</div>
      {hint && <div className="text-xs text-light-on-surface-variant mt-1">{hint}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let cls = 'bg-light-surface-container text-light-on-surface';
  if (['active', 'approved', 'paid', 'sent', 'connected', 'committed', 'published', 'present', 'rendah', 'positif', 'optimal', 'sehat', 'normal', 'hired'].includes(normalized)) {
    cls = 'bg-light-success-container text-light-success';
  } else if (['submitted', 'under_review', 'prepared', 'calculated', 'validated', 'warning', 'late', 'draft', 'sedang', 'waspada', 'perlu perhatian', 'perlu intervensi', 'pantau', 'pantauan', 'hr interview', 'technical test', 'user interview', 'approval'].includes(normalized)) {
    cls = 'bg-light-warning-container text-light-warning';
  } else if (['rejected', 'inactive', 'error', 'disconnected', 'absent', 'kritis', 'tinggi'].includes(normalized)) {
    cls = 'bg-light-error-container text-light-error';
  }

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>
      {status}
    </span>
  );
}

export function SlideDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <aside
        className="w-full max-w-lg max-h-[90vh] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-light-outline-variant flex items-start justify-between gap-3 shrink-0">
          <div>
            {subtitle && <div className="text-xs font-semibold text-light-cyan uppercase tracking-wider">{subtitle}</div>}
            <h3 className="text-lg font-semibold text-light-on-surface mt-0.5">{title}</h3>
          </div>
          <IconButton
            icon="close"
            label="Tutup pop-up"
            tooltipPosition="left"
            onClick={onClose}
            className="border-light-outline-variant text-light-on-surface-variant"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">{children}</div>

        {footer && (
          <div className="px-6 py-4 border-t border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

export function AccessDeniedState({ permission }: { permission?: string }) {
  return (
    <div className="max-w-lg mx-auto mt-16 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-8 text-center">
      <div className="w-12 h-12 rounded-full bg-light-error-container text-light-error mx-auto flex items-center justify-center mb-4">
        <span className="material-symbols-outlined text-[24px]">lock</span>
      </div>
      <h2 className="text-xl font-semibold text-light-on-surface">Akses Tidak Diizinkan</h2>
      <p className="text-sm text-light-on-surface-variant mt-2">
        Role dan cakupan akses Anda saat ini tidak memiliki izin untuk membuka halaman atau data ini.
      </p>
      {permission && (
        <div className="mt-4 inline-block px-3 py-1 rounded bg-light-surface-container-low text-xs font-mono text-light-on-surface">
          Diperlukan: {permission}
        </div>
      )}
    </div>
  );
}

/** Circular animated loading spinner using Tailwind border spin. */
export function LoadingSpinner({
  size = 'md',
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dims = {
    xs: 'w-3.5 h-3.5 border-2',
    sm: 'w-4 h-4 border-2',
    md: 'w-6 h-6 border-[2.5px]',
    lg: 'w-9 h-9 border-[3px]',
  }[size];

  return (
    <span
      role="status"
      aria-label="Memuat"
      className={`inline-block rounded-full border-light-secondary/25 border-t-light-secondary animate-spin shrink-0 ${dims} ${className}`}
    />
  );
}

/** Initial loading card with spinner and shimmer skeleton rows. */
export function LoadingPanel({
  label = 'Memuat data...',
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 space-y-5">
      <div className="flex items-center gap-3 text-sm font-medium text-light-on-surface">
        <LoadingSpinner size="md" />
        <span>{label}</span>
      </div>
      <div className="grid sm:grid-cols-3 gap-3 animate-pulse">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="h-20 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 p-3.5 space-y-2.5">
            <div className="h-2.5 w-24 rounded bg-light-surface-container" />
            <div className="h-5 w-32 rounded bg-light-surface-container" />
          </div>
        ))}
      </div>
      <div className="space-y-2.5 animate-pulse">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-10 rounded-lg bg-light-surface-container-low" />
        ))}
      </div>
    </div>
  );
}

/** Wraps active content with a subtle fade and sticky spinner pill while data refreshes. */
export function LoadingOverlay({
  active,
  label = 'Memperbarui data...',
  children,
}: {
  active: boolean;
  label?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      {active && (
        <div className="sticky top-20 z-10 flex justify-center pointer-events-none h-0 overflow-visible">
          <div className="mt-2 inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-light-surface-container-lowest/95 backdrop-blur border border-light-secondary/40 shadow-md text-xs font-semibold text-light-primary">
            <LoadingSpinner size="sm" />
            <span>{label}</span>
          </div>
        </div>
      )}
      <div className={`transition-opacity duration-150 ${active ? 'opacity-55 pointer-events-none' : 'opacity-100'}`}>
        {children}
      </div>
    </div>
  );
}

/** Icon-only action button with an instant hover/focus tooltip label. */
export function IconButton({
  icon,
  label,
  onClick,
  disabled = false,
  tooltipPosition = 'top',
  className = '',
  iconSize = 17,
}: {
  icon: string;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  tooltipPosition?: 'top' | 'bottom' | 'left';
  className?: string;
  iconSize?: number;
}) {
  const posCls = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-1.5',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  }[tooltipPosition];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`group relative w-8 h-8 rounded border bg-white inline-flex items-center justify-center hover:bg-light-surface-container-low disabled:opacity-40 ${className}`}
    >
      <span className="material-symbols-outlined" style={{ fontSize: `${iconSize}px` }}>{icon}</span>
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-30 px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-md opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-100 ${posCls}`}
      >
        {label}
      </span>
    </button>
  );
}

/** Handles both initial skeleton loading and non-destructive refresh overlay. */
export function DataLoadFrame({
  loading,
  hasData,
  loadingLabel = 'Memuat data...',
  refreshLabel = 'Memperbarui data...',
  children,
}: {
  loading: boolean;
  hasData: boolean;
  loadingLabel?: string;
  refreshLabel?: string;
  children: ReactNode;
}) {
  if (loading && !hasData) {
    return <LoadingPanel label={loadingLabel} />;
  }
  if (!hasData) {
    return null;
  }
  return (
    <LoadingOverlay active={loading} label={refreshLabel}>
      {children}
    </LoadingOverlay>
  );
}
