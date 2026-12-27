import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { DEFAULT_SETTINGS, normalizeIntervalMinutes } from '@/constants/defaults';
import type {
  CheckInSource,
  HydrationCheckIn,
  ReminderEvent,
  ReminderSettings,
  SnoozeMinutes,
} from '@/types/hydration';
import {
  calculateConsistencyPercent,
  calculateDailyTargetCheckIns,
  computeNextReminderTime,
  filterTodayCheckIns,
  filterTodayEvents,
  getReminderStatus,
  type ReminderStatus,
} from '@/utils/hydration';

interface HydrationContextValue {
  settings: ReminderSettings;
  checkIns: HydrationCheckIn[];
  events: ReminderEvent[];
  todayCheckIns: HydrationCheckIn[];
  todayEvents: ReminderEvent[];
  dailyTarget: number;
  consistencyPercent: number;
  status: ReminderStatus;
  resolvedColorScheme: 'light' | 'dark';
  nextReminderAtMs: number;
  snoozedUntilMs: number | null;
  nowMs: number;
  logCheckIn: (source?: CheckInSource) => void;
  snoozeReminder: (minutes: SnoozeMinutes) => void;
  skipReminder: (reason?: string) => void;
  togglePause: () => void;
  updateSettings: (patch: Partial<ReminderSettings>) => void;
}

const HydrationContext = createContext<HydrationContextValue | null>(null);

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Seeds a small, realistic Phase 2 session so the UI is immediately inspectable.
 * In Phase 3, this will be replaced by SQLite hydration from the local device DB.
 */
function buildInitialSession(nowMs: number): {
  checkIns: HydrationCheckIn[];
  events: ReminderEvent[];
} {
  const twoHoursAgo = new Date(nowMs - 120 * 60 * 1000).toISOString();
  const thirtyFiveMinAgo = new Date(nowMs - 35 * 60 * 1000).toISOString();

  return {
    checkIns: [
      { id: 'seed-ci-1', completedAt: twoHoursAgo, source: 'reminder' },
      { id: 'seed-ci-2', completedAt: thirtyFiveMinAgo, source: 'manual' },
    ],
    events: [
      { id: 'seed-ev-1', type: 'completed', occurredAt: twoHoursAgo },
      { id: 'seed-ev-2', type: 'completed', occurredAt: thirtyFiveMinAgo },
    ],
  };
}

export function HydrationProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_SETTINGS);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [initialSeed] = useState(() => buildInitialSession(Date.now()));
  const [checkIns, setCheckIns] = useState<HydrationCheckIn[]>(initialSeed.checkIns);
  const [events, setEvents] = useState<ReminderEvent[]>(initialSeed.events);
  const [snoozedUntilMs, setSnoozedUntilMs] = useState<number | null>(null);
  const [nextReminderAtMs, setNextReminderAtMs] = useState<number>(() =>
    computeNextReminderTime(Date.now(), DEFAULT_SETTINGS.intervalMinutes),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const resolvedColorScheme: 'light' | 'dark' =
    settings.themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : settings.themePreference;

  const logCheckIn = useCallback(
    (source: CheckInSource = 'manual') => {
      const ts = Date.now();
      const iso = new Date(ts).toISOString();
      const newCheckIn: HydrationCheckIn = {
        id: createId('ci'),
        completedAt: iso,
        source,
      };
      const newEvent: ReminderEvent = {
        id: createId('ev'),
        type: 'completed',
        occurredAt: iso,
      };

      setCheckIns((prev) => [newCheckIn, ...prev]);
      setEvents((prev) => [newEvent, ...prev]);
      setSnoozedUntilMs(null);
      setNextReminderAtMs(computeNextReminderTime(ts, settings.intervalMinutes));
      setNowMs(ts);
    },
    [settings.intervalMinutes],
  );

  const snoozeReminder = useCallback((minutes: SnoozeMinutes) => {
    const ts = Date.now();
    const nextTs = computeNextReminderTime(ts, minutes);
    const iso = new Date(ts).toISOString();

    setEvents((prev) => [
      { id: createId('ev'), type: 'snoozed', occurredAt: iso, snoozeMinutes: minutes },
      ...prev,
    ]);
    setSnoozedUntilMs(nextTs);
    setNextReminderAtMs(nextTs);
    setNowMs(ts);
  }, []);

  const skipReminder = useCallback(
    (reason?: string) => {
      const ts = Date.now();
      const iso = new Date(ts).toISOString();
      const cleanReason = reason?.trim() || undefined;

      setEvents((prev) => [
        { id: createId('ev'), type: 'skipped', occurredAt: iso, reason: cleanReason },
        ...prev,
      ]);
      setSnoozedUntilMs(null);
      setNextReminderAtMs(computeNextReminderTime(ts, settings.intervalMinutes));
      setNowMs(ts);
    },
    [settings.intervalMinutes],
  );

  const togglePause = useCallback(() => {
    const ts = Date.now();
    const iso = new Date(ts).toISOString();

    setSettings((prev) => {
      const nextPaused = !prev.isPaused;
      setEvents((evPrev) => [
        { id: createId('ev'), type: nextPaused ? 'paused' : 'resumed', occurredAt: iso },
        ...evPrev,
      ]);
      if (!nextPaused) {
        setSnoozedUntilMs(null);
        setNextReminderAtMs(computeNextReminderTime(ts, prev.intervalMinutes));
      }
      return { ...prev, isPaused: nextPaused };
    });
    setNowMs(ts);
  }, []);

  const updateSettings = useCallback((patch: Partial<ReminderSettings>) => {
    const ts = Date.now();
    setSettings((prev) => {
      const next: ReminderSettings = {
        ...prev,
        ...patch,
        intervalMinutes:
          patch.intervalMinutes !== undefined
            ? normalizeIntervalMinutes(patch.intervalMinutes)
            : prev.intervalMinutes,
      };
      if (patch.intervalMinutes !== undefined && !next.isPaused) {
        setSnoozedUntilMs(null);
        setNextReminderAtMs(computeNextReminderTime(ts, next.intervalMinutes));
      }
      return next;
    });
    setNowMs(ts);
  }, []);

  const today = useMemo(() => new Date(nowMs), [nowMs]);
  const todayCheckIns = useMemo(() => filterTodayCheckIns(checkIns, today), [checkIns, today]);
  const todayEvents = useMemo(() => filterTodayEvents(events, today), [events, today]);
  const dailyTarget = useMemo(() => calculateDailyTargetCheckIns(settings), [settings]);
  const consistencyPercent = useMemo(
    () => calculateConsistencyPercent(todayCheckIns.length, dailyTarget),
    [todayCheckIns.length, dailyTarget],
  );
  const status = useMemo(
    () => getReminderStatus(today, settings, snoozedUntilMs),
    [today, settings, snoozedUntilMs],
  );

  const value = useMemo<HydrationContextValue>(
    () => ({
      settings,
      checkIns,
      events,
      todayCheckIns,
      todayEvents,
      dailyTarget,
      consistencyPercent,
      status,
      resolvedColorScheme,
      nextReminderAtMs,
      snoozedUntilMs,
      nowMs,
      logCheckIn,
      snoozeReminder,
      skipReminder,
      togglePause,
      updateSettings,
    }),
    [
      settings,
      checkIns,
      events,
      todayCheckIns,
      todayEvents,
      dailyTarget,
      consistencyPercent,
      status,
      resolvedColorScheme,
      nextReminderAtMs,
      snoozedUntilMs,
      nowMs,
      logCheckIn,
      snoozeReminder,
      skipReminder,
      togglePause,
      updateSettings,
    ],
  );

  return <HydrationContext.Provider value={value}>{children}</HydrationContext.Provider>;
}

export function useHydration(): HydrationContextValue {
  const ctx = useContext(HydrationContext);
  if (!ctx) {
    throw new Error('useHydration must be used inside <HydrationProvider>.');
  }
  return ctx;
}

/**
 * Safe variant used by theme hooks so components outside HydrationProvider
 * still resolve a valid color scheme.
 */
export function useOptionalThemePreference(): 'light' | 'dark' | null {
  const ctx = useContext(HydrationContext);
  return ctx ? ctx.resolvedColorScheme : null;
}
