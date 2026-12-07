import { supabase } from './supabase';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

export class ApiClientError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Calls the Express backend API (/api/v1/*), automatically attaching the
 * current Supabase session Bearer token when authenticated.
 */
export async function apiRequest(path, { method = 'GET', body, headers = {}, signal } = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  if (supabase && !reqHeaders.Authorization) {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }
  }

  const response = await fetch(url, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || payload?.ok === false) {
    const errInfo = payload?.error || {};
    throw new ApiClientError(
      errInfo.message || `API request failed with status ${response.status}.`,
      {
        status: response.status,
        code: errInfo.code || 'API_ERROR',
        details: errInfo.details || null,
      }
    );
  }

  return payload?.data ?? payload;
}
