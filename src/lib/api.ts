/**
 * API client for DATASHIELD AI.
 * Keeps authentication bearer tokens strictly in JS memory (never localStorage/sessionStorage).
 */

let inMemoryToken: string | null = null;
let firebaseTokenResolver: (() => Promise<string | null>) | null = null;

export function setInMemoryAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function setFirebaseTokenResolver(resolver: (() => Promise<string | null>) | null) {
  firebaseTokenResolver = resolver;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryToken;
}

async function resolveBearerToken(): Promise<string | null> {
  if (inMemoryToken) return inMemoryToken;
  if (firebaseTokenResolver) {
    try {
      return await firebaseTokenResolver();
    } catch {
      return null;
    }
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.requireAuth !== false) {
    const token = await resolveBearerToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    let errMessage = `Request failed (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) errMessage = errData.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMessage);
  }

  return (await res.json()) as T;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const token = await resolveBearerToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(path, { headers });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
