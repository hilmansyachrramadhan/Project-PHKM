import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { NAV_ITEMS, type NavRouteItem } from '../config/navigation';
import { apiRequest, clearApiCache } from '../lib/api';

export interface TenantItem {
  id: number;
  code: string;
  name: string;
  industry: string;
}

export interface UserContextInfo {
  tenant_id: number;
  role: { id: number; name: string; display_name: string } | null;
  permissions: string[];
  data_scopes: { scope_type: string; scope_id: number | null }[];
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  status: string;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  tenants: TenantItem[];
  activeTenant: TenantItem | null;
  context: UserContextInfo | null;
  menus: NavRouteItem[];
  loading: boolean;
  isPlatformSuperadmin: boolean;
  allTenantsMode: boolean;
  scopeKey: string | number;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: number) => Promise<void>;
  switchToAllTenants: () => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshMenus: () => Promise<void>;
  hasPermission: (perm?: string) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('wf360_token'));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [activeTenant, setActiveTenant] = useState<TenantItem | null>(null);
  const [context, setContext] = useState<UserContextInfo | null>(null);
  const [menus, setMenus] = useState<NavRouteItem[]>(NAV_ITEMS);
  const [loading, setLoading] = useState<boolean>(Boolean(localStorage.getItem('wf360_token')));
  const [allTenantsMode, setAllTenantsMode] = useState<boolean>(() => localStorage.getItem('wf360_all_tenants') === '1');
  const isPlatformSuperadmin = context?.role?.name === 'platform_superadmin';
  const scopeKey: string | number = isPlatformSuperadmin && allTenantsMode ? 'all' : (activeTenant?.id ?? 'none');

  const refreshMenus = useCallback(async (overrideToken?: string, overrideTenantId?: number) => {
    const tk = overrideToken ?? localStorage.getItem('wf360_token');
    if (!tk) return;
    try {
      const tid = overrideTenantId ?? (localStorage.getItem('wf360_tenant_id') ? Number(localStorage.getItem('wf360_tenant_id')) : null);
      const res = await apiRequest<any[]>('/master-data/menus', {}, tk, tid);
      if (Array.isArray(res.data) && res.data.length > 0) {
        setMenus(
          res.data.map((m) => ({
            path: m.path,
            label: m.label,
            group: m.group_name,
            icon: m.icon || 'dataset',
            stitchSlug: m.path,
            permission: m.permission || undefined,
          }))
        );
      }
    } catch {
      // Keep static NAV_ITEMS fallback if menu sync fails
    }
  }, []);

  const clearSession = useCallback(() => {
    clearApiCache();
    localStorage.removeItem('wf360_token');
    localStorage.removeItem('wf360_tenant_id');
    localStorage.removeItem('wf360_all_tenants');
    setToken(null);
    setUser(null);
    setTenants([]);
    setActiveTenant(null);
    setContext(null);
    setAllTenantsMode(false);
    setMenus(NAV_ITEMS);
  }, []);

  const refreshMe = useCallback(async () => {
    const stored = localStorage.getItem('wf360_token');
    if (!stored) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{
        user: AuthUser;
        tenants: TenantItem[];
        active_tenant: TenantItem;
        context: UserContextInfo;
      }>('/me', {}, stored);
      setUser(res.data.user);
      setTenants(res.data.tenants);
      setActiveTenant(res.data.active_tenant);
      setContext(res.data.context);
      if (res.data.context?.role?.name !== 'platform_superadmin') {
        localStorage.removeItem('wf360_all_tenants');
        setAllTenantsMode(false);
      }
      if (res.data.active_tenant?.id) {
        localStorage.setItem('wf360_tenant_id', String(res.data.active_tenant.id));
      }
      await refreshMenus(stored, res.data.active_tenant?.id);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{
      token: string;
      user: AuthUser;
      tenants: TenantItem[];
      active_tenant: TenantItem | null;
      context: UserContextInfo | null;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }, null, null);

    localStorage.setItem('wf360_token', res.data.token);
    if (res.data.active_tenant?.id) {
      localStorage.setItem('wf360_tenant_id', String(res.data.active_tenant.id));
    }
    setToken(res.data.token);
    setUser(res.data.user);
    setTenants(res.data.tenants);
    setActiveTenant(res.data.active_tenant);
    setContext(res.data.context);
    if (res.data.context?.role?.name !== 'platform_superadmin') {
      localStorage.removeItem('wf360_all_tenants');
      setAllTenantsMode(false);
    }
    await refreshMenus(res.data.token, res.data.active_tenant?.id);
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network failures
    }
    clearSession();
  };

  const switchTenant = async (tenantId: number) => {
    clearApiCache();
    localStorage.removeItem('wf360_all_tenants');
    setAllTenantsMode(false);
    const res = await apiRequest<{
      active_tenant: TenantItem;
      context: UserContextInfo;
    }>('/tenants/active', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: tenantId }),
    });
    localStorage.setItem('wf360_tenant_id', String(res.data.active_tenant.id));
    setActiveTenant(res.data.active_tenant);
    setContext(res.data.context);
    await refreshMenus(undefined, res.data.active_tenant.id);
  };

  const switchToAllTenants = async () => {
    if (!isPlatformSuperadmin) return;
    clearApiCache();
    localStorage.setItem('wf360_all_tenants', '1');
    setAllTenantsMode(true);
    await refreshMenus();
  };

  const hasPermission = useCallback(
    (perm?: string) => {
      if (!perm) return true;
      return Boolean(context?.permissions?.includes(perm));
    },
    [context]
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        tenants,
        activeTenant,
        context,
        menus,
        loading,
        isPlatformSuperadmin,
        allTenantsMode: isPlatformSuperadmin && allTenantsMode,
        scopeKey,
        login,
        logout,
        switchTenant,
        switchToAllTenants,
        refreshMe,
        refreshMenus,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
