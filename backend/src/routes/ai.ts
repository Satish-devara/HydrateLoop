import { Router } from 'express';
import { z } from 'zod';

import { aiLimiter } from '../middleware/rateLimit.ts';
import type { GeminiService } from '../services/geminiService.ts';

const ClockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);

const DailyStatsSchema = z.object({
  completedToday: z.number().int().min(0).max(100),
  targetCheckIns: z.number().int().min(1).max(100),
  consistencyPercent: z.number().int().min(0).max(100),
  snoozedToday: z.number().int().min(0).max(100),
  skippedToday: z.number().int().min(0).max(100),
  intervalMinutes: z.number().int().min(15).max(240),
  activeStartTime: ClockTimeSchema,
  activeEndTime: ClockTimeSchema,
  quietHoursEnabled: z.boolean(),
});

const WeeklyStatsSchema = z.object({
  days: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        completed: z.number().int().min(0).max(100),
        snoozed: z.number().int().min(0).max(100),
        skipped: z.number().int().min(0).max(100),
      }),
    )
    .min(1)
    .max(14),
  targetCheckInsPerDay: z.number().int().min(1).max(100),
  intervalMinutes: z.number().int().min(15).max(240),
  activeStartTime: ClockTimeSchema,
  activeEndTime: ClockTimeSchema,
});

const SuggestionsSchema = DailyStatsSchema.extend({
  recentSkipReasons: z.array(z.string().trim().max(80)).max(5).default([]),
});

const ChatSchema = z.object({
  message: z.string().trim().min(1).max(400),
  context: DailyStatsSchema,
});

export function createAiRouter(geminiService: GeminiService): Router {
  const router = Router();
  router.use(aiLimiter);

  router.post('/daily-summary', async (req, res, next) => {
    try {
      const parsed = DailyStatsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid daily habit statistics payload.' });
        return;
      }
      const result = await geminiService.dailySummary(parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/weekly-analysis', async (req, res, next) => {
    try {
      const parsed = WeeklyStatsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid weekly habit statistics payload.' });
        return;
      }
      const result = await geminiService.weeklyAnalysis(parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/suggestions', async (req, res, next) => {
    try {
      const parsed = SuggestionsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid suggestions request payload.' });
        return;
      }
      const result = await geminiService.reminderSuggestions(parsed.data);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/chat', async (req, res, next) => {
    try {
      const parsed = ChatSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide a short message (1–400 chars) and valid context.' });
        return;
      }
      const result = await geminiService.chat(parsed.data.message, parsed.data.context);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
