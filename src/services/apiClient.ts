import type {
  AiQuotaInfo,
  AssistantParseOutput,
  AuthUser,
  DailyContextSnapshot,
} from '../domain/types';

const TOKEN_STORAGE_KEY = 'fastfitness_auth_token_v1';

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<{ ok: boolean; status: number; data?: T; error?: string; raw?: Record<string, unknown> }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  const activeToken = token !== undefined ? token : getStoredAuthToken();
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }

  try {
    const resp = await fetch(path, { ...options, headers });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        error: typeof json.error === 'string' ? json.error : `HTTP ${resp.status}`,
        raw: json,
      };
    }
    return { ok: true, status: resp.status, data: json as T, raw: json };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Нет соединения с сервером',
    };
  }
}

export async function apiFetchQuota(clientDate?: string): Promise<AiQuotaInfo | null> {
  const query = clientDate ? `?date=${encodeURIComponent(clientDate)}` : '';
  const res = await apiFetch<AiQuotaInfo>(`/api/ai/quota${query}`, { method: 'GET' });
  if (!res.ok || !res.data) return null;
  return res.data;
}

export async function apiRegister(email: string, password: string, name: string) {
  return apiFetch<{
    requiresVerification: boolean;
    email: string;
    smtpConfigured: boolean;
    devCode?: string;
  }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    },
    null,
  );
}

export async function apiVerifyEmail(email: string, code: string) {
  return apiFetch<{ user: AuthUser; token: string }>(
    '/api/auth/verify-email',
    {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    },
    null,
  );
}

export async function apiResendVerificationCode(email: string) {
  return apiFetch<{
    ok: boolean;
    email: string;
    smtpConfigured: boolean;
    devCode?: string;
  }>(
    '/api/auth/resend-code',
    {
      method: 'POST',
      body: JSON.stringify({ email }),
    },
    null,
  );
}

export async function apiLogin(email: string, password: string) {
  return apiFetch<{ user: AuthUser; token: string }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    null,
  );
}

export async function apiLogout() {
  return apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function apiFetchMe() {
  return apiFetch<{ user: AuthUser }>('/api/auth/me', { method: 'GET' });
}

export async function apiStartProCheckout(paymentType: 'AC' | 'PC' = 'AC') {
  return apiFetch<{
    ok: boolean;
    alreadyPro?: boolean;
    mode?: 'yookassa' | 'yoomoney' | 'external_url';
    paymentId?: string;
    orderId?: string;
    confirmationUrl?: string;
    user?: AuthUser;
  }>('/api/pro/checkout', {
    method: 'POST',
    body: JSON.stringify({ paymentType }),
  });
}

export async function apiVerifyProPayment() {
  return apiFetch<{ ok: boolean; paid: boolean; status?: string; user?: AuthUser }>(
    '/api/pro/verify-payment',
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export async function apiRedeemProPromo(promoCode: string) {
  return apiFetch<{ ok: boolean; user: AuthUser }>('/api/pro/redeem-promo', {
    method: 'POST',
    body: JSON.stringify({ promoCode }),
  });
}

export async function apiLoadState<T>() {
  return apiFetch<{ found: boolean; state: T | null; updatedAt: string | null }>('/api/state', {
    method: 'GET',
  });
}

export async function apiSaveState<T>(state: T) {
  return apiFetch<{ ok: boolean; updatedAt: string }>('/api/state', {
    method: 'PUT',
    body: JSON.stringify({ state }),
  });
}

export async function apiParseWithServer(payload: {
  text: string;
  catalogHints: string[];
  restrictions: string[];
  dailyContext?: DailyContextSnapshot;
  clientDate?: string;
}) {
  return apiFetch<{
    usedLlm: boolean;
    limitReached: boolean;
    quota: AiQuotaInfo;
    result: AssistantParseOutput | null;
  }>('/api/ai/parse', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
