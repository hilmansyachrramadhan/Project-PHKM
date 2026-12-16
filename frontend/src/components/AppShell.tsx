import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { subscribeApiActivity } from '../lib/api';
import { AccessDeniedState, LoadingSpinner } from './UiPrimitives';

export function RequirePermission({ permission, children }: { permission?: string; children: ReactNode }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    return <AccessDeniedState permission={permission} />;
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, tenants, activeTenant, context, menus, logout, switchTenant, switchToAllTenants, hasPermission, isPlatformSuperadmin, allTenantsMode } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [switchingTenant, setSwitchingTenant] = useState(false);
  const [pendingRequests, setPendingRequests] = useState(0);

  useEffect(() => subscribeApiActivity(setPendingRequests), []);

  const canUseAllTenants = isPlatformSuperadmin && tenants.length > 1;
  const isGlobalLoading = switchingTenant || pendingRequests > 0;

  const visibleNav = menus.filter((item) => hasPermission(item.permission));
  const groups = Array.from(new Set(visibleNav.map((item) => item.group)));

  const handleTenantChange = async (tenantId: number) => {
    setTenantError(null);
    setSwitchingTenant(true);
    try {
      await switchTenant(tenantId);
    } catch (e) {
      setTenantError(e instanceof Error ? e.message : 'Gagal berpindah tenant.');
    } finally {
      setSwitchingTenant(false);
    }
  };

  const handleAllTenantsChange = async () => {
    setTenantError(null);
    setSwitchingTenant(true);
    try {
      await switchToAllTenants();
    } catch (e) {
      setTenantError(e instanceof Error ? e.message : 'Gagal mengaktifkan mode Semua PT.');
    } finally {
      setSwitchingTenant(false);
    }
  };

  const scopeLabel = canUseAllTenants && allTenantsMode
    ? `Semua PT (${tenants.length} PT)`
    : context?.data_scopes?.length
      ? context.data_scopes.map((s) => (s.scope_type === 'tenant' ? 'Semua Cabang' : `${s.scope_type}#${s.scope_id}`)).join(', ')
      : 'No Scope';

  return (
    <div className="min-h-screen flex bg-light-background text-light-on-background">
      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-light-primary-container text-white flex flex-col border-r border-light-primary transition-all duration-150 shrink-0 ${
          collapsed ? 'w-[72px]' : 'w-[264px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <NavLink to="/" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded bg-light-secondary flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">hub</span>
            </div>
            {!collapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold tracking-tight truncate">Workforce 360</span>
                <span className="text-xs text-light-inverse-primary truncate">Enterprise RBAC</span>
              </div>
            )}
          </NavLink>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="Ciutkan bilah sisi"
            className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded text-light-inverse-primary hover:bg-white/10 hover:text-white"
          >
            <span className="material-symbols-outlined text-[18px]">{collapsed ? 'dock_to_right' : 'dock_to_left'}</span>
          </button>
        </div>

        <nav aria-label="Navigasi Utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groups.map((group) => (
            <div key={group} className="space-y-1">
              {!collapsed && (
                <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-light-inverse-primary">
                  {group}
                </div>
              )}
              {visibleNav
                .filter((i) => i.group === group)
                .map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-light-secondary text-white'
                          : 'text-light-inverse-on-surface hover:bg-white/10'
                      }`
                    }
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0">{item.icon}</span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="relative h-16 bg-light-surface-container-lowest border-b border-light-outline-variant px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden w-9 h-9 rounded border border-light-outline-variant inline-flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="tenant-switcher" className="sr-only">Perusahaan Aktif</label>
              <select
                id="tenant-switcher"
                disabled={switchingTenant}
                value={canUseAllTenants && allTenantsMode ? 'all' : activeTenant?.id || ''}
                onChange={(e) => {
                  if (e.target.value === 'all') {
                    handleAllTenantsChange();
                  } else {
                    handleTenantChange(Number(e.target.value));
                  }
                }}
                className="text-sm font-medium bg-light-surface-container-low border border-light-outline-variant rounded-md px-3 py-1.5 disabled:opacity-60"
              >
                {canUseAllTenants && (
                  <option value="all">Semua PT ({tenants.length} PT)</option>
                )}
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {isGlobalLoading && (
              <div
                aria-live="polite"
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-secondary/30 text-xs font-medium text-light-secondary"
              >
                <LoadingSpinner size="xs" />
                <span className="hidden sm:inline">{switchingTenant ? 'Berpindah PT...' : 'Memuat data...'}</span>
              </div>
            )}

            {tenantError && <span className="text-xs text-light-error">{tenantError}</span>}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex flex-col items-end text-right">
              <div className="text-xs font-semibold text-light-on-surface">{user?.name}</div>
              <div className="text-[11px] text-light-on-surface-variant">
                Role: <span className="font-semibold text-light-secondary">{context?.role?.name || '-'}</span> · Scope: {scopeLabel}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low"
            >
              Keluar
            </button>
          </div>

          {isGlobalLoading && (
            <div className="absolute left-0 right-0 bottom-0 h-[3px] overflow-hidden bg-light-surface-container">
              <div className="h-full bg-light-secondary wf-progress-bar rounded-r-full" />
            </div>
          )}
        </header>

        <main className="relative flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {switchingTenant && (
            <div className="fixed inset-0 z-30 bg-light-background/60 backdrop-blur-[1px] flex items-center justify-center p-4">
              <div className="inline-flex items-center gap-3 px-5 py-3.5 rounded-xl bg-light-surface-container-lowest border border-light-secondary/40 shadow-lg text-sm font-semibold text-light-primary">
                <LoadingSpinner size="sm" />
                <span>Mengalihkan perusahaan &amp; memuat ulang data...</span>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
