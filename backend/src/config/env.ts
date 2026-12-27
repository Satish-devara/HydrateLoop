import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  OTP_HMAC_SECRET: z.string().min(16).optional(),
  ALLOWED_ORIGINS: z.string().default('http://localhost:8081,http://localhost:19006'),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('HydrateLoop <onboarding@resend.dev>'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.8-flash'),
});

export interface AppConfig {
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
  otpHmacSecret: string;
  allowedOrigins: string[];
  resendApiKey: string | null;
  emailFrom: string;
  geminiApiKey: string | null;
  geminiModel: string;
}

export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }

  const data = parsed.data;

  // Production must explicitly supply OTP_HMAC_SECRET
  if (data.NODE_ENV === 'production' && !data.OTP_HMAC_SECRET) {
    throw new Error('OTP_HMAC_SECRET is required in production (at least 16 characters).');
  }

  // Safe ephemeral secret for local dev/test so the server starts without hardcoded keys
  const otpHmacSecret =
    data.OTP_HMAC_SECRET ?? crypto.randomBytes(32).toString('hex');

  const allowedOrigins = data.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: data.PORT,
    nodeEnv: data.NODE_ENV,
    otpHmacSecret,
    allowedOrigins,
    resendApiKey: data.RESEND_API_KEY?.trim() || null,
    emailFrom: data.EMAIL_FROM,
    geminiApiKey: data.GEMINI_API_KEY?.trim() || null,
    geminiModel: data.GEMINI_MODEL,
  };
}
