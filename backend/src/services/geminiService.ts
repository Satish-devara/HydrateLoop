import type { AppConfig } from '../config/env.ts';

export interface DailyHabitStats {
  completedToday: number;
  targetCheckIns: number;
  consistencyPercent: number;
  snoozedToday: number;
  skippedToday: number;
  intervalMinutes: number;
  activeStartTime: string;
  activeEndTime: string;
  quietHoursEnabled: boolean;
}

export interface WeeklyDayStat {
  date: string; // YYYY-MM-DD
  completed: number;
  snoozed: number;
  skipped: number;
}

export interface WeeklyHabitStats {
  days: WeeklyDayStat[];
  targetCheckInsPerDay: number;
  intervalMinutes: number;
  activeStartTime: string;
  activeEndTime: string;
}

export interface AiTextResponse {
  text: string;
  provider: 'gemini' | 'local_fallback';
  model: string;
  disclaimer: string;
}

export const NON_MEDICAL_DISCLAIMER =
  'Habit coaching only — not medical advice, diagnosis, or fluid intake prescription.';

export const HYDRATION_SYSTEM_INSTRUCTION = [
  'You are the HydrateLoop habit assistant inside a personal Android reminder app.',
  'Focus strictly on routine consistency, reminder timing, friction reduction, and gentle encouragement.',
  'STRICT RULES:',
  '- Do NOT make medical diagnoses or speculate about health conditions.',
  '- Do NOT prescribe water volumes (no specific liters, milliliters, ounces, or medical hydration targets).',
  '- If asked medical or symptom questions, kindly suggest consulting a qualified healthcare professional.',
  '- Keep responses concise, practical, warm, and easy to scan on a phone screen (under 140 words unless asked for detail).',
].join('\n');

export interface GeminiService {
  dailySummary(stats: DailyHabitStats): Promise<AiTextResponse>;
  weeklyAnalysis(stats: WeeklyHabitStats): Promise<AiTextResponse>;
  reminderSuggestions(stats: DailyHabitStats & { recentSkipReasons: string[] }): Promise<AiTextResponse>;
  chat(message: string, context: DailyHabitStats): Promise<AiTextResponse>;
}

const GEMINI_TIMEOUT_MS = 10_000;

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

function buildFallbackDailySummary(stats: DailyHabitStats): string {
  const pct = stats.consistencyPercent;
  const tone =
    pct >= 80
      ? 'Strong rhythm today.'
      : pct >= 40
        ? 'Solid progress so far today.'
        : 'Light start today — one small check-in helps rebuild momentum.';

  return [
    `${tone} You logged ${stats.completedToday} of ${stats.targetCheckIns} planned check-ins (${pct}%).`,
    `Activity log: ${stats.snoozedToday} snoozed, ${stats.skippedToday} skipped.`,
    `Schedule: every ${stats.intervalMinutes} min from ${stats.activeStartTime} to ${stats.activeEndTime}.`,
  ].join(' ');
}

function buildFallbackWeeklyAnalysis(stats: WeeklyHabitStats): string {
  const totalCompleted = stats.days.reduce((sum, d) => sum + d.completed, 0);
  const totalSnoozed = stats.days.reduce((sum, d) => sum + d.snoozed, 0);
  const totalSkipped = stats.days.reduce((sum, d) => sum + d.skipped, 0);
  const activeDays = stats.days.filter((d) => d.completed > 0).length;
  const avgCompleted =
    stats.days.length > 0 ? (totalCompleted / stats.days.length).toFixed(1) : '0.0';

  return [
    `Over ${stats.days.length} days, you logged ${totalCompleted} check-ins (${avgCompleted}/day average) across ${activeDays} active days.`,
    `Snoozes: ${totalSnoozed} · Skips: ${totalSkipped}.`,
    'Tip: keeping a water bottle within arm’s reach during your usual busy block tends to cut snoozes cleanly.',
  ].join(' ');
}

function buildFallbackSuggestions(
  stats: DailyHabitStats & { recentSkipReasons: string[] },
): string {
  const tips: string[] = [];

  if (stats.snoozedToday >= 2) {
    tips.push(
      `• Try shifting your reminder interval from ${stats.intervalMinutes} min to ${Math.min(180, stats.intervalMinutes + 15)} min if reminders keep arriving while you are busy.`,
    );
  } else {
    tips.push(
      `• Your current ${stats.intervalMinutes}-min interval (${stats.activeStartTime}–${stats.activeEndTime}) looks balanced — anchor check-ins to natural transitions like finishing a task.`,
    );
  }

  if (stats.skippedToday >= 1) {
    tips.push(
      '• Keep a refillable bottle near your desk or bag to reduce "no water nearby" skips.',
    );
  }

  if (stats.recentSkipReasons.length > 0) {
    tips.push(
      `• Noticed recurring skip context ("${stats.recentSkipReasons[0]}"). Consider adjusting quiet/active hours around that window.`,
    );
  }

  tips.push('• Remember to use Pause during long meetings instead of piling up skipped alerts.');
  return tips.join('\n');
}

function buildFallbackChatReply(message: string, context: DailyHabitStats): string {
  const lower = message.toLowerCase();
  if (
    /\b(diagnos\w*|symptom\w*|headache\w*|dizz\w*|kidney\w*|doctor\w*|disease\w*|medical|liters?|litres?|ml|oz|ounces?)\b/.test(
      lower,
    )
  ) {
    return 'I can only help with reminder routines and consistency habits — not medical advice or fluid intake amounts. Please check with a healthcare professional for personal health questions.';
  }

  return `You are at ${context.completedToday}/${context.targetCheckIns} check-ins today (${context.consistencyPercent}%) with a ${context.intervalMinutes}-min interval. Adding a Gemini API key in backend/.env enables full conversational coaching; until then, focus on keeping your bottle handy and trimming snooze friction!`;
}

/**
 * Creates a backend-only Gemini REST service with strict non-medical guardrails
 * and a deterministic local fallback when `GEMINI_API_KEY` is not set.
 */
export function createGeminiService(
  config: AppConfig,
  fetchImpl: typeof fetch = fetch,
): GeminiService {
  const callGemini = async (prompt: string, fallbackText: string): Promise<AiTextResponse> => {
    if (!config.geminiApiKey) {
      return {
        text: fallbackText,
        provider: 'local_fallback',
        model: 'local-rules',
        disclaimer: NON_MEDICAL_DISCLAIMER,
      };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': config.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: HYDRATION_SYSTEM_INSTRUCTION }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 320,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gemini upstream returned status ${response.status}.`);
      }

      const data = (await response.json()) as GeminiApiResponse;
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? '')
          .join('')
          .trim() || '';

      if (!text) {
        throw new Error('Gemini returned an empty response.');
      }

      return {
        text,
        provider: 'gemini',
        model: config.geminiModel,
        disclaimer: NON_MEDICAL_DISCLAIMER,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  };

  return {
    dailySummary(stats) {
      const prompt = [
        'Write a brief, encouraging daily hydration habit summary using only these non-identifying habit stats:',
        JSON.stringify(stats),
        'Do not prescribe water amounts or give medical advice.',
      ].join('\n');
      return callGemini(prompt, buildFallbackDailySummary(stats));
    },

    weeklyAnalysis(stats) {
      const prompt = [
        'Analyze this 7-day hydration reminder consistency data (counts only, no volume/medical targets):',
        JSON.stringify(stats),
        'Highlight one positive pattern and one practical habit tweak.',
      ].join('\n');
      return callGemini(prompt, buildFallbackWeeklyAnalysis(stats));
    },

    reminderSuggestions(stats) {
      const prompt = [
        'Suggest 2 to 3 concise, practical schedule or friction-reduction tweaks for a hydration reminder routine based on these stats:',
        JSON.stringify(stats),
        'Keep suggestions non-medical and focused on timing, quiet hours, or bottle placement.',
      ].join('\n');
      return callGemini(prompt, buildFallbackSuggestions(stats));
    },

    chat(message, context) {
      const prompt = [
        'User question about their hydration reminder habit:',
        message,
        '',
        'Current non-identifying habit stats:',
        JSON.stringify(context),
      ].join('\n');
      return callGemini(prompt, buildFallbackChatReply(message, context));
    },
  };
}
