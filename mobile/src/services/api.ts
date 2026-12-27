export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  offline: boolean;
  status?: number;
  error: string;
  attemptsRemaining?: number;
  retryAfterSeconds?: number;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export interface OtpRequestResponse {
  challengeId: string;
  expiresAt: string;
  resendAvailableAt: string;
  deliveryProvider: 'resend' | 'dev_console';
}

export interface OtpVerifyResponse {
  verified: boolean;
  challengeId: string;
  skipConfirmedAt: string;
}

const REQUEST_TIMEOUT_MS = 6000;

/**
 * Returns the configured optional backend base URL without trailing slash.
 * No email or AI provider credentials ever live in the mobile app.
 */
export function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim();
  return (raw || 'http://localhost:4000').replace(/\/+$/, '');
}

async function postJson<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    if (!response.ok) {
      return {
        ok: false,
        offline: false,
        status: response.status,
        error:
          typeof json.error === 'string'
            ? json.error
            : 'Backend request failed. You can still skip offline.',
        attemptsRemaining:
          typeof json.attemptsRemaining === 'number' ? json.attemptsRemaining : undefined,
        retryAfterSeconds:
          typeof json.retryAfterSeconds === 'number' ? json.retryAfterSeconds : undefined,
      };
    }

    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      offline: true,
      error: 'Cannot reach backend (offline or server not running). You can skip locally instead.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function requestSkipOtp(email: string): Promise<ApiResult<OtpRequestResponse>> {
  return postJson<OtpRequestResponse>('/api/otp/request', { email });
}

export function verifySkipOtp(
  challengeId: string,
  email: string,
  code: string,
): Promise<ApiResult<OtpVerifyResponse>> {
  return postJson<OtpVerifyResponse>('/api/otp/verify', { challengeId, email, code });
}
