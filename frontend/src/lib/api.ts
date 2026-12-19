import { useCallback, useEffect, useState } from 'react';

export interface ApiErrorShape {
  code: string;
  message: string;
  request_id?: string;
  details?: Record<string, string[]>;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, string[]>;

  constructor(status: number, err: ApiErrorShape) {
    super(err.message);
    this.status = status;
    this.code = err.code;
    this.details = err.details;
  }
}

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '');
const GET_CACHE_TTL_MS = 60_000;

interface CacheEntry {
  expiresAt: number;
  payload: { data: unknown; meta: Record<string, unknown> };
}

const getCache = new Map<string, CacheEntry>();
const inFlightGets = new Map<string, Promise<{ data: unknown; meta: Record<string, unknown> }>>();

export function clearApiCache(): void {
  getCache.clear();
  inFlightGets.clear();
}

let activeRequests = 0;
const activityListeners = new Set<(count: number) => void>();

function notifyActivity() {
  activityListeners.forEach((listener) => listener(activeRequests));
}

export function getPendingApiCount(): number {
  return activeRequests;
}

export function subscribeApiActivity(listener: (count: number) => void): () => void {
  activityListeners.add(listener);
  listener(activeRequests);
  return () => {
    activityListeners.delete(listener);
  };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null,
  tenantIdOverride?: number | null,
  bypassCache = false,
): Promise<{ data: T; meta: Record<string, unknown> }> {
  const token = tokenOverride !== undefined ? tokenOverride : localStorage.getItem('wf360_token');
  const tenantId = tenantIdOverride !== undefined
    ? tenantIdOverride
    : Number(localStorage.getItem('wf360_tenant_id') || 0) || null;
  const method = (options.method || 'GET').toUpperCase();
  const useAllTenants =
    localStorage.getItem('wf360_all_tenants') === '1'
    && tenantIdOverride === undefined
    && !path.startsWith('/auth/')
    && path !== '/me'
    && path !== '/tenants/active';

  const cacheKey = `${token ? token.slice(-16) : 'anon'}|${tenantId ?? 'default'}|${useAllTenants ? 'all' : 'single'}|${path}`;

  if (method === 'GET' && !bypassCache) {
    const cached = getCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload as { data: T; meta: Record<string, unknown> };
    }
    const pending = inFlightGets.get(cacheKey);
    if (pending) {
      return pending as Promise<{ data: T; meta: Record<string, unknown> }>;
    }
  } else if (method !== 'GET' && path !== '/ai/ask') {
    getCache.clear();
  }

  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (tenantId) {
    headers.set('X-Tenant-ID', String(tenantId));
  }
  if (useAllTenants) {
    headers.set('X-Tenant-Scope', 'all');
  }

  const execute = (async () => {
    activeRequests += 1;
    notifyActivity();
    try {
      const res = await fetch(`${API_BASE}/api/v1${path}`, { ...options, headers });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new ApiError(res.status || 502, {
          code: 'API_UNREACHABLE',
          message: `Server API Laravel belum terhubung (${res.status}). Atur VITE_API_BASE_URL di Vercel ke URL backend Laravel publik.`,
        });
      }

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        const err: ApiErrorShape = json.error || {
          code: res.status === 403 ? 'FORBIDDEN' : 'REQUEST_FAILED',
          message: json.message || `Request gagal (${res.status})`,
        };
        throw new ApiError(res.status, err);
      }

      const payload = { data: json.data as T, meta: json.meta || {} };
      if (method === 'GET') {
        getCache.set(cacheKey, { expiresAt: Date.now() + GET_CACHE_TTL_MS, payload });
      }
      return payload;
    } finally {
      activeRequests = Math.max(0, activeRequests - 1);
      notifyActivity();
    }
  })();

  if (method === 'GET') {
    inFlightGets.set(cacheKey, execute);
    try {
      return await execute;
    } finally {
      inFlightGets.delete(cacheKey);
    }
  }

  return execute;
}

export async function fetchAuthenticatedBlob(
  path: string,
  fallbackFilename: string,
): Promise<{ blob: Blob; filename: string; mime: string }> {
  const token = localStorage.getItem('wf360_token');
  const tenantId = Number(localStorage.getItem('wf360_tenant_id') || 0) || null;
  const useAllTenants = localStorage.getItem('wf360_all_tenants') === '1';

  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (tenantId) headers.set('X-Tenant-ID', String(tenantId));
  if (useAllTenants) headers.set('X-Tenant-Scope', 'all');

  const res = await fetch(`${API_BASE}/api/v1${path}`, { method: 'GET', headers });
  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json().catch(() => ({}));
      const err: ApiErrorShape = json.error || { code: 'DOWNLOAD_FAILED', message: json.message || `Unduh gagal (${res.status})` };
      throw new ApiError(res.status, err);
    }
    throw new Error(`Unduh gagal (${res.status})`);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] || fallbackFilename;
  const blob = await res.blob();

  return { blob, filename, mime: res.headers.get('content-type') || blob.type || 'application/octet-stream' };
}

export async function downloadAuthenticatedFile(path: string, fallbackFilename: string): Promise<void> {
  const { blob, filename } = await fetchAuthenticatedBlob(path, fallbackFilename);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatIdr(value: string | number): string {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (Number.isNaN(num)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

/** Fetches an API path with cancellation, cache, loading state, and tenant-change reload support. */
export function useApiQuery<T = any>(path: string | null, reloadKey?: string | number) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiRequest<T>(path, {}, undefined, undefined, nonce > 0)
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Gagal memuat data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [path, reloadKey, nonce]);

  return { data, loading, error, reload, setData, setError };
}
