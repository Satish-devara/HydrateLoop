import { Router } from 'express';
import { z } from 'zod';

import { otpRequestLimiter, otpVerifyLimiter } from '../middleware/rateLimit.ts';
import type { EmailService } from '../services/emailService.ts';
import { OTP_LENGTH, OTP_TTL_MS, type OtpService } from '../services/otpService.ts';

const RequestOtpSchema = z.object({
  email: z.string().trim().email().max(254),
});

const VerifyOtpSchema = z.object({
  challengeId: z.string().uuid(),
  email: z.string().trim().email().max(254),
  code: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Code must be ${OTP_LENGTH} digits.`),
});

export function createOtpRouter(otpService: OtpService, emailService: EmailService): Router {
  const router = Router();

  router.post('/request', otpRequestLimiter, async (req, res, next) => {
    try {
      const parsed = RequestOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      const result = otpService.requestOtp(parsed.data.email);
      if (!result.ok) {
        res.status(429).json({
          error: `Please wait ${result.retryAfterSeconds}s before requesting another code.`,
          retryAfterSeconds: result.retryAfterSeconds,
        });
        return;
      }

      const delivery = await emailService.sendSkipOtp(
        parsed.data.email,
        result.codeForEmailDelivery,
        Math.round(OTP_TTL_MS / 60_000),
      );

      res.status(200).json({
        challengeId: result.challengeId,
        expiresAt: new Date(result.expiresAtMs).toISOString(),
        resendAvailableAt: new Date(result.resendAvailableAtMs).toISOString(),
        deliveryProvider: delivery.provider,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify', otpVerifyLimiter, (req, res) => {
    const parsed = VerifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid challenge ID, email, and 6-digit code.' });
      return;
    }

    const result = otpService.verifyOtp(
      parsed.data.challengeId,
      parsed.data.email,
      parsed.data.code,
    );

    if (!result.ok) {
      const status = result.reason === 'max_attempts' ? 429 : 400;
      const messages: Record<typeof result.reason, string> = {
        not_found: 'Verification session not found. Please request a new code.',
        expired: 'This code has expired. Please request a new code.',
        already_used: 'This code was already used. Please request a new code.',
        max_attempts: 'Maximum attempts reached. Please request a new code or skip offline.',
        invalid_code: 'Incorrect code. Please check your email and try again.',
      };

      res.status(status).json({
        verified: false,
        reason: result.reason,
        error: messages[result.reason],
        ...(result.attemptsRemaining !== undefined
          ? { attemptsRemaining: result.attemptsRemaining }
          : {}),
      });
      return;
    }

    res.status(200).json({
      verified: true,
      challengeId: result.challengeId,
      skipConfirmedAt: new Date().toISOString(),
    });
  });

  return router;
}
