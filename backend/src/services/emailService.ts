import type { AppConfig } from '../config/env.ts';

export interface EmailSendResult {
  delivered: boolean;
  provider: 'resend' | 'dev_console';
}

export interface EmailService {
  sendSkipOtp(toEmail: string, code: string, expiresInMinutes: number): Promise<EmailSendResult>;
}

/**
 * Masks an email address for safe logging (e.g. "sa***@example.com").
 */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.trim().split('@');
  if (!local || !domain) {
    return '***';
  }
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

/**
 * Creates a transactional email sender using Resend's REST API via Node 24 native `fetch`.
 * Falls back to a safe local-dev notice when RESEND_API_KEY is not configured.
 *
 * Credentials remain strictly on the backend — never exposed to the mobile app.
 */
export function createEmailService(config: AppConfig): EmailService {
  return {
    async sendSkipOtp(toEmail: string, code: string, expiresInMinutes: number): Promise<EmailSendResult> {
      if (!config.resendApiKey) {
        if (config.nodeEnv === 'development') {
          // Local developer convenience only — NEVER logs plaintext OTP in production or test!
          console.info(
            `[HydrateLoop Dev Email] RESEND_API_KEY not set. Skip OTP for ${maskEmail(toEmail)}: ${code} (expires in ${expiresInMinutes} min)`,
          );
        }
        return { delivered: true, provider: 'dev_console' };
      }

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.emailFrom,
          to: [toEmail],
          subject: 'HydrateLoop — Your Skip Confirmation Code',
          text: [
            `Your HydrateLoop one-time verification code is: ${code}`,
            '',
            `This code expires in ${expiresInMinutes} minutes and can only be used once.`,
            'If you did not request to skip a hydration reminder, you can safely ignore this email.',
          ].join('\n'),
        }),
      });

      if (!response.ok) {
        const status = response.status;
        throw new Error(`Email delivery failed with provider status ${status}.`);
      }

      return { delivered: true, provider: 'resend' };
    },
  };
}
