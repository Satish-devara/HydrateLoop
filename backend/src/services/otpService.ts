import crypto from 'node:crypto';

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;

interface StoredOtpRecord {
  challengeId: string;
  emailNormalized: string;
  salt: string;
  codeHashHex: string;
  createdAtMs: number;
  expiresAtMs: number;
  attemptsUsed: number;
  maxAttempts: number;
  used: boolean;
}

export type RequestOtpResult =
  | {
      ok: true;
      challengeId: string;
      codeForEmailDelivery: string;
      expiresAtMs: number;
      resendAvailableAtMs: number;
    }
  | {
      ok: false;
      reason: 'cooldown';
      retryAfterSeconds: number;
    };

export type VerifyOtpResult =
  | { ok: true; challengeId: string }
  | {
      ok: false;
      reason: 'not_found' | 'expired' | 'already_used' | 'max_attempts' | 'invalid_code';
      attemptsRemaining?: number;
    };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Generates a cryptographically strong 6-digit numeric OTP using CSPRNG (`crypto.randomInt`).
 * Never uses `Math.random()`.
 */
export function generateOtpCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(OTP_LENGTH, '0');
}

/**
 * Computes a salted HMAC-SHA256 digest so plaintext OTPs are never stored in memory or logs.
 */
export function hashOtpCode(code: string, salt: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${salt}:${code}`)
    .digest('hex');
}

/**
 * Constant-time hash comparison to prevent timing side-channel leaks.
 */
export function hashesMatch(expectedHex: string, actualHex: string): boolean {
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(actualHex, 'hex');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * In-memory OTP challenge store for personal single-instance deployment.
 * Security guarantees:
 * - Salted HMAC-SHA256 hashes only (never plaintext OTPs stored).
 * - 5-minute TTL expiry.
 * - 60-second resend cooldown per email.
 * - Max 5 verification attempts per challenge.
 * - Single-use invalidation upon successful verification or superseding resend.
 */
export class OtpService {
  private readonly secret: string;
  private readonly records = new Map<string, StoredOtpRecord>();
  private readonly lastSentByEmail = new Map<string, number>();

  constructor(secret: string) {
    if (!secret || secret.length < 16) {
      throw new Error('OtpService requires a secret of at least 16 characters.');
    }
    this.secret = secret;
  }

  private pruneExpired(nowMs: number): void {
    for (const [id, record] of this.records.entries()) {
      if (record.expiresAtMs <= nowMs || record.used) {
        this.records.delete(id);
      }
    }
  }

  requestOtp(email: string, nowMs: number = Date.now()): RequestOtpResult {
    this.pruneExpired(nowMs);
    const emailNormalized = normalizeEmail(email);

    const lastSent = this.lastSentByEmail.get(emailNormalized);
    if (lastSent !== undefined && nowMs - lastSent < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - lastSent)) / 1000),
      );
      return { ok: false, reason: 'cooldown', retryAfterSeconds };
    }

    // Invalidate any prior active challenge for this email so only the newest OTP works
    for (const [id, existing] of this.records.entries()) {
      if (existing.emailNormalized === emailNormalized) {
        this.records.delete(id);
      }
    }

    const challengeId = crypto.randomUUID();
    const code = generateOtpCode();
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHashHex = hashOtpCode(code, salt, this.secret);
    const expiresAtMs = nowMs + OTP_TTL_MS;

    this.records.set(challengeId, {
      challengeId,
      emailNormalized,
      salt,
      codeHashHex,
      createdAtMs: nowMs,
      expiresAtMs,
      attemptsUsed: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      used: false,
    });
    this.lastSentByEmail.set(emailNormalized, nowMs);

    return {
      ok: true,
      challengeId,
      codeForEmailDelivery: code,
      expiresAtMs,
      resendAvailableAtMs: nowMs + OTP_RESEND_COOLDOWN_MS,
    };
  }

  verifyOtp(
    challengeId: string,
    email: string,
    submittedCode: string,
    nowMs: number = Date.now(),
  ): VerifyOtpResult {
    const record = this.records.get(challengeId);
    if (!record) {
      return { ok: false, reason: 'not_found' };
    }

    if (record.emailNormalized !== normalizeEmail(email)) {
      return { ok: false, reason: 'not_found' };
    }

    if (record.used) {
      this.records.delete(challengeId);
      return { ok: false, reason: 'already_used' };
    }

    if (nowMs >= record.expiresAtMs) {
      this.records.delete(challengeId);
      return { ok: false, reason: 'expired' };
    }

    if (record.attemptsUsed >= record.maxAttempts) {
      this.records.delete(challengeId);
      return { ok: false, reason: 'max_attempts', attemptsRemaining: 0 };
    }

    record.attemptsUsed += 1;
    const candidateHash = hashOtpCode(submittedCode.trim(), record.salt, this.secret);

    if (!hashesMatch(record.codeHashHex, candidateHash)) {
      const remaining = Math.max(0, record.maxAttempts - record.attemptsUsed);
      if (remaining === 0) {
        this.records.delete(challengeId);
        return { ok: false, reason: 'max_attempts', attemptsRemaining: 0 };
      }
      return { ok: false, reason: 'invalid_code', attemptsRemaining: remaining };
    }

    // Mark used and delete immediately (single-use)
    record.used = true;
    this.records.delete(challengeId);
    return { ok: true, challengeId };
  }
}
