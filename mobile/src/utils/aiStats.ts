import type {
  HydrationCheckIn,
  ReminderEvent,
  ReminderSettings,
} from '../types/hydration.ts';
import {
  calculateConsistencyPercent,
  calculateDailyTargetCheckIns,
  filterTodayCheckIns,
  filterTodayEvents,
} from './hydration.ts';

export interface DailyAiStatsPayload {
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

export interface WeeklyAiDayPayload {
  date: string;
  completed: number;
  snoozed: number;
  skipped: number;
}

export interface WeeklyAiStatsPayload {
  days: WeeklyAiDayPayload[];
  targetCheckInsPerDay: number;
  intervalMinutes: number;
  activeStartTime: string;
  activeEndTime: string;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Builds anonymized daily habit counts for the optional backend AI endpoints.
 * Intentionally excludes email addresses, record IDs, and any personal identifiers.
 */
export function buildDailyAiStats(
  checkIns: readonly HydrationCheckIn[],
  events: readonly ReminderEvent[],
  settings: ReminderSettings,
  referenceDate: Date = new Date(),
): DailyAiStatsPayload {
  const todayCheckIns = filterTodayCheckIns(checkIns, referenceDate);
  const todayEvents = filterTodayEvents(events, referenceDate);
  const targetCheckIns = calculateDailyTargetCheckIns(settings);

  return {
    completedToday: todayCheckIns.length,
    targetCheckIns,
    consistencyPercent: calculateConsistencyPercent(todayCheckIns.length, targetCheckIns),
    snoozedToday: todayEvents.filter((e) => e.type === 'snoozed').length,
    skippedToday: todayEvents.filter((e) => e.type === 'skipped').length,
    intervalMinutes: settings.intervalMinutes,
    activeStartTime: settings.activeStartTime,
    activeEndTime: settings.activeEndTime,
    quietHoursEnabled: settings.quietHoursEnabled,
  };
}

/**
 * Builds a 7-day rolling summary bucket array ending on `referenceDate`.
 */
export function buildWeeklyAiStats(
  checkIns: readonly HydrationCheckIn[],
  events: readonly ReminderEvent[],
  settings: ReminderSettings,
  referenceDate: Date = new Date(),
): WeeklyAiStatsPayload {
  const buckets = new Map<string, WeeklyAiDayPayload>();
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(referenceDate);
    day.setDate(referenceDate.getDate() - offset);
    const key = toLocalDateKey(day);
    buckets.set(key, { date: key, completed: 0, snoozed: 0, skipped: 0 });
  }

  for (const ci of checkIns) {
    const key = toLocalDateKey(new Date(ci.completedAt));
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.completed += 1;
    }
  }

  for (const ev of events) {
    const key = toLocalDateKey(new Date(ev.occurredAt));
    const bucket = buckets.get(key);
    if (!bucket) continue;
    if (ev.type === 'snoozed') bucket.snoozed += 1;
    if (ev.type === 'skipped') bucket.skipped += 1;
  }

  return {
    days: Array.from(buckets.values()),
    targetCheckInsPerDay: calculateDailyTargetCheckIns(settings),
    intervalMinutes: settings.intervalMinutes,
    activeStartTime: settings.activeStartTime,
    activeEndTime: settings.activeEndTime,
  };
}

/**
 * Extracts up to 5 short, unique skip reasons without exposing emails or IDs.
 */
export function extractRecentSkipReasons(events: readonly ReminderEvent[]): string[] {
  const seen = new Set<string>();
  const reasons: string[] = [];

  for (const ev of events) {
    if (ev.type !== 'skipped' || !ev.reason) continue;
    const cleaned = ev.reason.trim().slice(0, 80);
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    reasons.push(cleaned);
    if (reasons.length >= 5) break;
  }

  return reasons;
}
