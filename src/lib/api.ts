import { auth } from './firebase.ts';

let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null) {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export async function getActiveAuthHeader(): Promise<string | null> {
  if (memorySessionToken) {
    return `Bearer ${memorySessionToken}`;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (user) {
    const idToken = await user.getIdToken();
    return `Bearer ${idToken}`;
  }
  return null;
}

export async function apiFetch<T = unknown>(
  url: string,
  init: RequestInit = {},
  _requireAuth = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (_requireAuth) {
    const authHeader = await getActiveAuthHeader();
    if (authHeader) {
      headers.set('Authorization', authHeader);
    }
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  if (!res.ok) {
    let errorMsg = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errorMsg = data.error;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }
  return res.json() as Promise<T>;
}

export async function apiDownloadBlob(
  url: string,
  filename: string,
  init: RequestInit = {},
  _requireAuth = true,
): Promise<void> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (_requireAuth) {
    const authHeader = await getActiveAuthHeader();
    if (authHeader) {
      headers.set('Authorization', authHeader);
    }
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  if (!res.ok) {
    let errorMsg = `Download failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) errorMsg = data.error;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
