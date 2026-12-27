import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';

import { createApp } from '../app.ts';
import type { AppConfig } from '../config/env.ts';
import { maskEmail, type EmailService } from '../services/emailService.ts';
import {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  OtpService,
  generateOtpCode,
  hashOtpCode,
  hashesMatch,
} from '../services/otpService.ts';

const TEST_SECRET = 'test-only-hmac-secret-at-least-32-chars!!';

describe('OtpService security guarantees', () => {
  it('generates 6-digit numeric OTP codes and masks emails safely', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateOtpCode();
      assert.match(code, /^\d{6}$/);
    }
    assert.equal(maskEmail('satish.dev@example.com'), 'sa***@example.com');
    assert.equal(maskEmail('invalid'), '***');
  });

  it('stores salted HMAC hashes only and compares in constant time', () => {
    const h1 = hashOtpCode('123456', 'salt-a', TEST_SECRET);
    const h2 = hashOtpCode('123456', 'salt-b', TEST_SECRET);
    assert.notEqual(h1, h2);
    assert.equal(h1.includes('123456'), false);
    assert.equal(hashesMatch(h1, h1), true);
    assert.equal(hashesMatch(h1, h2), false);
    assert.equal(hashesMatch(h1, 'short'), false);
  });

  it('verifies a valid code once and rejects reuse', () => {
    const service = new OtpService(TEST_SECRET);
    const now = 1_700_000_000_000;

    const req = service.requestOtp('User@Example.com', now);
    assert.equal(req.ok, true);
    if (!req.ok) return;

    const first = service.verifyOtp(req.challengeId, 'user@example.com', req.codeForEmailDelivery, now + 5000);
    assert.equal(first.ok, true);

    const replay = service.verifyOtp(req.challengeId, 'user@example.com', req.codeForEmailDelivery, now + 6000);
    assert.equal(replay.ok, false);
  });

  it('enforces 5-minute TTL expiration', () => {
    const service = new OtpService(TEST_SECRET);
    const now = 1_700_000_000_000;

    const req = service.requestOtp('user@example.com', now);
    assert.equal(req.ok, true);
    if (!req.ok) return;

    const expired = service.verifyOtp(
      req.challengeId,
      'user@example.com',
      req.codeForEmailDelivery,
      now + OTP_TTL_MS + 1,
    );
    assert.deepEqual(expired, { ok: false, reason: 'expired' });
  });

  it('enforces 60-second resend cooldown and supersedes older challenges', () => {
    const service = new OtpService(TEST_SECRET);
    const now = 1_700_000_000_000;

    const first = service.requestOtp('user@example.com', now);
    assert.equal(first.ok, true);
    if (!first.ok) return;

    const blocked = service.requestOtp('user@example.com', now + 15_000);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.reason, 'cooldown');
      assert.equal(blocked.retryAfterSeconds, 45);
    }

    const second = service.requestOtp('user@example.com', now + OTP_RESEND_COOLDOWN_MS + 1);
    assert.equal(second.ok, true);
    if (!second.ok) return;

    // Old challenge must no longer work
    const oldAttempt = service.verifyOtp(
      first.challengeId,
      'user@example.com',
      first.codeForEmailDelivery,
      now + OTP_RESEND_COOLDOWN_MS + 5,
    );
    assert.deepEqual(oldAttempt, { ok: false, reason: 'not_found' });
  });

  it('locks challenge after maximum failed verification attempts', () => {
    const service = new OtpService(TEST_SECRET);
    const now = 1_700_000_000_000;

    const req = service.requestOtp('user@example.com', now);
    assert.equal(req.ok, true);
    if (!req.ok) return;

    const wrongCode = req.codeForEmailDelivery === '000000' ? '111111' : '000000';

    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
      const attempt = service.verifyOtp(req.challengeId, 'user@example.com', wrongCode, now + i * 1000);
      assert.equal(attempt.ok, false);
      if (!attempt.ok) {
        assert.equal(attempt.reason, 'invalid_code');
        assert.equal(attempt.attemptsRemaining, OTP_MAX_ATTEMPTS - i);
      }
    }

    const finalAttempt = service.verifyOtp(
      req.challengeId,
      'user@example.com',
      wrongCode,
      now + 10_000,
    );
    assert.deepEqual(finalAttempt, { ok: false, reason: 'max_attempts', attemptsRemaining: 0 });
  });
});

describe('Express OTP HTTP routes', () => {
  it('supports /health, /api/otp/request validation, and /api/otp/verify flow', async () => {
    let lastDeliveredCode = '';
    const fakeEmail: EmailService = {
      async sendSkipOtp(_to, code) {
        lastDeliveredCode = code;
        return { delivered: true, provider: 'dev_console' };
      },
    };

    const config: AppConfig = {
      port: 0,
      nodeEnv: 'test',
      otpHmacSecret: TEST_SECRET,
      allowedOrigins: ['http://localhost:8081'],
      resendApiKey: null,
      emailFrom: 'HydrateLoop <test@example.com>',
      geminiApiKey: null,
    };

    const app = createApp({ config, emailService: fakeEmail });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      // Health check
      const healthRes = await fetch(`${baseUrl}/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = (await healthRes.json()) as { status: string };
      assert.equal(healthJson.status, 'ok');

      // Invalid email returns 400
      const badReqRes = await fetch(`${baseUrl}/api/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email' }),
      });
      assert.equal(badReqRes.status, 400);

      // Valid request returns challenge without leaking OTP code
      const reqRes = await fetch(`${baseUrl}/api/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'satish@example.com' }),
      });
      assert.equal(reqRes.status, 200);
      const reqJson = (await reqRes.json()) as Record<string, unknown>;
      assert.equal(typeof reqJson.challengeId, 'string');
      assert.equal('code' in reqJson, false);
      assert.equal('otp' in reqJson, false);
      assert.match(lastDeliveredCode, /^\d{6}$/);

      // Cooldown returns 429
      const cooldownRes = await fetch(`${baseUrl}/api/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'satish@example.com' }),
      });
      assert.equal(cooldownRes.status, 429);

      // Wrong code fails cleanly with remaining attempts
      const wrong = lastDeliveredCode === '999999' ? '888888' : '999999';
      const badVerifyRes = await fetch(`${baseUrl}/api/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: reqJson.challengeId,
          email: 'satish@example.com',
          code: wrong,
        }),
      });
      assert.equal(badVerifyRes.status, 400);
      const badVerifyJson = (await badVerifyRes.json()) as { verified: boolean; attemptsRemaining: number };
      assert.equal(badVerifyJson.verified, false);
      assert.equal(badVerifyJson.attemptsRemaining, OTP_MAX_ATTEMPTS - 1);

      // Right code verifies cleanly
      const verifyRes = await fetch(`${baseUrl}/api/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: reqJson.challengeId,
          email: 'satish@example.com',
          code: lastDeliveredCode,
        }),
      });
      assert.equal(verifyRes.status, 200);
      const verifyJson = (await verifyRes.json()) as { verified: boolean };
      assert.equal(verifyJson.verified, true);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });
});
