import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';

import type { AppConfig } from './config/env.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { createAiRouter } from './routes/ai.ts';
import { createHealthRouter } from './routes/health.ts';
import { createOtpRouter } from './routes/otp.ts';
import { createEmailService, type EmailService } from './services/emailService.ts';
import { createGeminiService, type GeminiService } from './services/geminiService.ts';
import { OtpService } from './services/otpService.ts';

export interface CreateAppOptions {
  config: AppConfig;
  emailService?: EmailService;
  otpService?: OtpService;
  geminiService?: GeminiService;
}

export function createApp(options: CreateAppOptions): Express {
  const { config } = options;
  const app = express();

  const otpService = options.otpService ?? new OtpService(config.otpHmacSecret);
  const emailService = options.emailService ?? createEmailService(config);
  const geminiService = options.geminiService ?? createGeminiService(config);

  // Security headers & compact JSON limit
  app.use(helmet());
  app.use(express.json({ limit: '16kb' }));
  app.use(
    cors({
      origin: (origin, callback) => {
        // Native mobile apps send no Origin header
        if (!origin || config.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
    }),
  );

  app.use('/health', createHealthRouter());
  app.use('/api/otp', createOtpRouter(otpService, emailService));
  app.use('/api/ai', createAiRouter(geminiService));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  app.use(errorHandler);
  return app;
}
