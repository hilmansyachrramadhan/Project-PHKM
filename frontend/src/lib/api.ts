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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null,
  tenantIdOverride?: number | null,
): Promise<{ data: T; meta: Record<string, unknown> }> {
  const token = tokenOverride !== undefined ? tokenOverride : localStorage.getItem('wf360_token');
  const tenantId = tenantIdOverride !== undefined
    ? tenantIdOverride
    : Number(localStorage.getItem('wf360_tenant_id') || 0) || null;

  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (tenantId) {
    headers.set('X-Tenant-ID', String(tenantId));
  }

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

  return { data: json.data as T, meta: json.meta || {} };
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
