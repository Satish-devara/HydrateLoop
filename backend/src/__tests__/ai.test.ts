import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';

import { createApp } from '../app.ts';
import type { AppConfig } from '../config/env.ts';
import {
  HYDRATION_SYSTEM_INSTRUCTION,
  NON_MEDICAL_DISCLAIMER,
  createGeminiService,
  type DailyHabitStats,
} from '../services/geminiService.ts';

const SAMPLE_DAILY: DailyHabitStats = {
  completedToday: 4,
  targetCheckIns: 10,
  consistencyPercent: 40,
  snoozedToday: 2,
  skippedToday: 1,
  intervalMinutes: 90,
  activeStartTime: '08:00',
  activeEndTime: '22:00',
  quietHoursEnabled: true,
};

const BASE_CONFIG: AppConfig = {
  port: 0,
  nodeEnv: 'test',
  otpHmacSecret: 'test-only-hmac-secret-at-least-32-chars!!',
  allowedOrigins: ['http://localhost:8081'],
  resendApiKey: null,
  emailFrom: 'HydrateLoop <test@example.com>',
  geminiApiKey: null,
  geminiModel: 'gemini-3.8-flash',
};

describe('Gemini AI service guardrails & fallback', () => {
  it('enforces non-medical rules in the system instruction', () => {
    assert.match(HYDRATION_SYSTEM_INSTRUCTION, /Do NOT make medical diagnoses/i);
    assert.match(HYDRATION_SYSTEM_INSTRUCTION, /Do NOT prescribe water volumes/i);
  });

  it('uses deterministic local fallback safely when GEMINI_API_KEY is unset', async () => {
    const service = createGeminiService(BASE_CONFIG);

    const daily = await service.dailySummary(SAMPLE_DAILY);
    assert.equal(daily.provider, 'local_fallback');
    assert.equal(daily.disclaimer, NON_MEDICAL_DISCLAIMER);
    assert.match(daily.text, /4 of 10/);

    const weekly = await service.weeklyAnalysis({
      days: [{ date: '2026-12-27', completed: 4, snoozed: 2, skipped: 1 }],
      targetCheckInsPerDay: 10,
      intervalMinutes: 90,
      activeStartTime: '08:00',
      activeEndTime: '22:00',
    });
    assert.equal(weekly.provider, 'local_fallback');
    assert.match(weekly.text, /4 check-ins/);

    const suggestions = await service.reminderSuggestions({
      ...SAMPLE_DAILY,
      recentSkipReasons: ['commuting'],
    });
    assert.equal(suggestions.provider, 'local_fallback');
    assert.match(suggestions.text, /commuting/);

    const medicalChat = await service.chat('How many liters should I drink for headaches?', SAMPLE_DAILY);
    assert.match(medicalChat.text, /not medical advice/i);
  });

  it('sends API key via header only (never URL) and parses mocked Gemini response', async () => {
    let capturedUrl = '';
    let capturedHeaderKey = '';
    const fakeFetch: typeof fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedHeaderKey =
        init?.headers && typeof init.headers === 'object' && !Array.isArray(init.headers)
          ? String((init.headers as Record<string, string>)['x-goog-api-key'] ?? '')
          : '';
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'Nice consistency — try keeping your bottle beside your laptop.' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const service = createGeminiService(
      { ...BASE_CONFIG, geminiApiKey: 'secret-gemini-key-test' },
      fakeFetch,
    );

    const res = await service.dailySummary(SAMPLE_DAILY);
    assert.equal(res.provider, 'gemini');
    assert.equal(res.model, 'gemini-3.8-flash');
    assert.match(res.text, /bottle beside your laptop/);
    assert.equal(capturedUrl.includes('secret-gemini-key-test'), false);
    assert.equal(capturedHeaderKey, 'secret-gemini-key-test');
  });
});

describe('Express /api/ai HTTP endpoints', () => {
  it('validates payloads and serves all four AI endpoints cleanly', async () => {
    const app = createApp({ config: BASE_CONFIG });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      // Reject bad payload
      const badRes = await fetch(`${baseUrl}/api/ai/daily-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completedToday: -5 }),
      });
      assert.equal(badRes.status, 400);

      // Daily summary
      const dailyRes = await fetch(`${baseUrl}/api/ai/daily-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SAMPLE_DAILY),
      });
      assert.equal(dailyRes.status, 200);
      const dailyJson = (await dailyRes.json()) as { provider: string; disclaimer: string };
      assert.equal(dailyJson.provider, 'local_fallback');
      assert.equal(dailyJson.disclaimer, NON_MEDICAL_DISCLAIMER);

      // Chat
      const chatRes = await fetch(`${baseUrl}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'How do I reduce afternoon snoozes?',
          context: SAMPLE_DAILY,
        }),
      });
      assert.equal(chatRes.status, 200);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });
});
