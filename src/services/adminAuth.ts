export type AdminAuthMode = 'env' | 'stored' | 'unconfigured';

export interface AdminAuthStatus {
  configured: boolean;
  mode: AdminAuthMode;
  authenticated: boolean;
  minLength: number;
}

export interface AdminAuthMutationResult {
  ok: boolean;
  configured: boolean;
  mode: AdminAuthMode;
  error?: string;
}

// Held strictly in JS module memory (never written to localStorage/sessionStorage).
let inMemoryAdminToken: string | null = null;

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    ...(extra || {}),
  };
  if (inMemoryAdminToken) {
    headers.Authorization = `Bearer ${inMemoryAdminToken}`;
  }
  return headers;
}

export function hasInMemoryAdminToken(): boolean {
  return Boolean(inMemoryAdminToken);
}

export function logoutAdminSession(): void {
  inMemoryAdminToken = null;
}

export async function getAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/auth', {
    method: 'GET',
    headers: authHeaders({ 'Cache-Control': 'no-cache' }),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Falha ao verificar autenticação do administrador.');
  }
  const data = (await res.json()) as Partial<AdminAuthStatus>;
  const authenticated = Boolean(data.authenticated);
  if (!authenticated && inMemoryAdminToken) {
    inMemoryAdminToken = null;
  }
  return {
    configured: Boolean(data.configured),
    mode:
      data.mode === 'env' || data.mode === 'stored' || data.mode === 'unconfigured'
        ? data.mode
        : 'unconfigured',
    authenticated,
    minLength: typeof data.minLength === 'number' ? data.minLength : 6,
  };
}

async function postAuthAction(payload: Record<string, unknown>): Promise<AdminAuthMutationResult> {
  const res = await fetch('/api/admin/auth', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    cache: 'no-store',
    body: JSON.stringify(payload),
  });
  let data: {
    ok?: unknown;
    configured?: unknown;
    mode?: unknown;
    token?: unknown;
    error?: unknown;
  } = {};
  try {
    data = (await res.json()) as typeof data;
  } catch {
    data = {};
  }

  if (!res.ok || !data.ok) {
    return {
      ok: false,
      configured: Boolean(data.configured),
      mode:
        data.mode === 'env' || data.mode === 'stored' || data.mode === 'unconfigured'
          ? data.mode
          : 'unconfigured',
      error: typeof data.error === 'string' && data.error ? data.error : 'Falha na autenticação.',
    };
  }

  if (typeof data.token === 'string' && data.token) {
    inMemoryAdminToken = data.token;
  }

  return {
    ok: true,
    configured: Boolean(data.configured),
    mode:
      data.mode === 'env' || data.mode === 'stored' || data.mode === 'unconfigured'
        ? data.mode
        : 'stored',
  };
}

export async function setupAdminPassword(password: string): Promise<AdminAuthMutationResult> {
  return postAuthAction({ action: 'setup', password });
}

export async function loginAdminPassword(password: string): Promise<AdminAuthMutationResult> {
  return postAuthAction({ action: 'login', password });
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<AdminAuthMutationResult> {
  return postAuthAction({
    action: 'change',
    currentPassword,
    newPassword,
  });
}
