import type { DailyAiStatsPayload, WeeklyAiStatsPayload } from '@/utils/aiStats';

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

export interface AiTextResponse {
  text: string;
  provider: 'gemini' | 'local_fallback';
  model: string;
  disclaimer: string;
}

const REQUEST_TIMEOUT_MS = 10000;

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

export function fetchDailySummary(stats: DailyAiStatsPayload): Promise<ApiResult<AiTextResponse>> {
  return postJson<AiTextResponse>('/api/ai/daily-summary', stats);
}

export function fetchWeeklyAnalysis(
  stats: WeeklyAiStatsPayload,
): Promise<ApiResult<AiTextResponse>> {
  return postJson<AiTextResponse>('/api/ai/weekly-analysis', stats);
}

export function fetchReminderSuggestions(
  stats: DailyAiStatsPayload & { recentSkipReasons: string[] },
): Promise<ApiResult<AiTextResponse>> {
  return postJson<AiTextResponse>('/api/ai/suggestions', stats);
}

export function sendHabitChat(
  message: string,
  context: DailyAiStatsPayload,
): Promise<ApiResult<AiTextResponse>> {
  return postJson<AiTextResponse>('/api/ai/chat', { message, context });
}
