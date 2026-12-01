import type { PageResult } from '../types';

const API_ROOT = '/api';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: HeadersInit;
}

export async function apiRequest<T>(token: string | null, path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (options.body && !headers.has('content-type')) headers.set('content-type', 'application/json');

  const response = await fetch(`${API_ROOT}${path}`, { ...options, headers, credentials: 'omit' });
  const isLogin = path === '/auth/login';
  if (token && !isLogin && (response.status === 401 || (path === '/auth/me' && response.status === 403))) {
    window.dispatchEvent(new Event('crm:session-expired'));
  }
  if (response.status === 403 && token && !isLogin && path !== '/auth/me') window.dispatchEvent(new Event('crm:permissions-changed'));

  const payload = await response.json().catch(() => null) as { error?: { message?: string }; message?: string; data?: T } | null;
  if (!response.ok) {
    throw new ApiError(payload?.error?.message ?? payload?.message ?? `Request failed (${response.status})`, response.status, payload);
  }
  if (payload && 'data' in payload) return payload.data as T;
  return payload as T;
}

export async function getPage<T>(token: string, path: string): Promise<PageResult<T[]>> {
  const response = await fetch(`${API_ROOT}${path}`, {
    headers: { authorization: `Bearer ${token}` },
    credentials: 'omit',
  });
  if (response.status === 401 || (path === '/auth/me' && response.status === 403)) window.dispatchEvent(new Event('crm:session-expired'));
  if (response.status === 403 && path !== '/auth/me') window.dispatchEvent(new Event('crm:permissions-changed'));
  const payload = await response.json().catch(() => null) as PageResult<T[]> | { error?: { message?: string } } | null;
  if (!response.ok) {
    const message = payload && 'error' in payload ? payload.error?.message : undefined;
    throw new ApiError(message ?? `Request failed (${response.status})`, response.status, payload);
  }
  return payload as PageResult<T[]>;
}

export async function downloadCsv(token: string, path: string): Promise<void> {
  const response = await fetch(`${API_ROOT}${path}`, { headers: { authorization: `Bearer ${token}` }, credentials: 'omit' });
  if (response.status === 401 || (path === '/auth/me' && response.status === 403)) window.dispatchEvent(new Event('crm:session-expired'));
  if (response.status === 403 && path !== '/auth/me') window.dispatchEvent(new Event('crm:permissions-changed'));
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new ApiError(payload?.error?.message ?? `Export failed (${response.status})`, response.status, payload);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'leads.csv';
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
