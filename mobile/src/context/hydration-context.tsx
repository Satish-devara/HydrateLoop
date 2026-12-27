import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { DEFAULT_SETTINGS, normalizeIntervalMinutes } from '@/constants/defaults';
import { getHydrationRepository } from '@/db/client';
import type { HydrationRepository } from '@/db/repository';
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
  isHydrated: boolean;
  storageReady: boolean;
  storageError: string | null;
  logCheckIn: (source?: CheckInSource) => void;
  snoozeReminder: (minutes: SnoozeMinutes) => void;
  skipReminder: (reason?: string) => void;
  togglePause: () => void;
  updateSettings: (patch: Partial<ReminderSettings>) => void;
  resetLocalData: () => Promise<void>;
}

const HydrationContext = createContext<HydrationContextValue | null>(null);

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function HydrationProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const repoRef = useRef<HydrationRepository | null>(null);

  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_SETTINGS);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [checkIns, setCheckIns] = useState<HydrationCheckIn[]>([]);
  const [events, setEvents] = useState<ReminderEvent[]>([]);
  const [snoozedUntilMs, setSnoozedUntilMs] = useState<number | null>(null);
  const [nextReminderAtMs, setNextReminderAtMs] = useState<number>(() =>
    computeNextReminderTime(Date.now(), DEFAULT_SETTINGS.intervalMinutes),
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  // Hydrate offline state from SQLite on startup
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const repo = await getHydrationRepository();
        if (!active) {
          return;
        }
        if (repo) {
          repoRef.current = repo;
          const persisted = await repo.loadState(Date.now());
          if (!active) {
            return;
          }
          setSettings(persisted.settings);
          setCheckIns(persisted.checkIns);
          setEvents(persisted.events);
          setNextReminderAtMs(persisted.nextReminderAtMs);
          setSnoozedUntilMs(persisted.snoozedUntilMs);
          setStorageReady(true);
        }
      } catch (err) {
        if (active) {
          setStorageError(err instanceof Error ? err.message : 'Unable to open local database.');
        }
      } finally {
        if (active) {
          setIsHydrated(true);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Tick every second so the dashboard countdown stays live
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const reportPersistError = useCallback((err: unknown) => {
    setStorageError(err instanceof Error ? err.message : 'Failed to save change locally.');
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
      const nextTs = computeNextReminderTime(ts, settings.intervalMinutes);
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
      setNextReminderAtMs(nextTs);
      setNowMs(ts);

      repoRef.current?.recordCheckIn(newCheckIn, newEvent, nextTs).catch(reportPersistError);
    },
    [settings.intervalMinutes, reportPersistError],
  );

  const snoozeReminder = useCallback(
    (minutes: SnoozeMinutes) => {
      const ts = Date.now();
      const nextTs = computeNextReminderTime(ts, minutes);
      const iso = new Date(ts).toISOString();
      const newEvent: ReminderEvent = {
        id: createId('ev'),
        type: 'snoozed',
        occurredAt: iso,
        snoozeMinutes: minutes,
      };

      setEvents((prev) => [newEvent, ...prev]);
      setSnoozedUntilMs(nextTs);
      setNextReminderAtMs(nextTs);
      setNowMs(ts);

      repoRef.current?.recordEvent(newEvent, nextTs, nextTs).catch(reportPersistError);
    },
    [reportPersistError],
  );

  const skipReminder = useCallback(
    (reason?: string) => {
      const ts = Date.now();
      const iso = new Date(ts).toISOString();
      const nextTs = computeNextReminderTime(ts, settings.intervalMinutes);
      const cleanReason = reason?.trim() || undefined;
      const newEvent: ReminderEvent = {
        id: createId('ev'),
        type: 'skipped',
        occurredAt: iso,
        reason: cleanReason,
      };

      setEvents((prev) => [newEvent, ...prev]);
      setSnoozedUntilMs(null);
      setNextReminderAtMs(nextTs);
      setNowMs(ts);

      repoRef.current?.recordEvent(newEvent, nextTs, null).catch(reportPersistError);
    },
    [settings.intervalMinutes, reportPersistError],
  );

  const togglePause = useCallback(() => {
    const ts = Date.now();
    const iso = new Date(ts).toISOString();

    setSettings((prev) => {
      const nextPaused = !prev.isPaused;
      const nextSettings: ReminderSettings = { ...prev, isPaused: nextPaused };
      const nextSnooze = nextPaused ? snoozedUntilMs : null;
      const nextTarget = nextPaused
        ? nextReminderAtMs
        : computeNextReminderTime(ts, prev.intervalMinutes);
      const newEvent: ReminderEvent = {
        id: createId('ev'),
        type: nextPaused ? 'paused' : 'resumed',
        occurredAt: iso,
      };

      setEvents((evPrev) => [newEvent, ...evPrev]);
      if (!nextPaused) {
        setSnoozedUntilMs(null);
        setNextReminderAtMs(nextTarget);
      }

      const repo = repoRef.current;
      if (repo) {
        repo
          .saveSettings(nextSettings, nextTarget, nextSnooze)
          .then(() => repo.recordEvent(newEvent, nextTarget, nextSnooze))
          .catch(reportPersistError);
      }

      return nextSettings;
    });
    setNowMs(ts);
  }, [nextReminderAtMs, snoozedUntilMs, reportPersistError]);

  const updateSettings = useCallback(
    (patch: Partial<ReminderSettings>) => {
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
        const shouldResetTimer = patch.intervalMinutes !== undefined && !next.isPaused;
        const nextTarget = shouldResetTimer
          ? computeNextReminderTime(ts, next.intervalMinutes)
          : nextReminderAtMs;
        const nextSnooze = shouldResetTimer ? null : snoozedUntilMs;

        if (shouldResetTimer) {
          setSnoozedUntilMs(null);
          setNextReminderAtMs(nextTarget);
        }

        repoRef.current?.saveSettings(next, nextTarget, nextSnooze).catch(reportPersistError);
        return next;
      });
      setNowMs(ts);
    },
    [nextReminderAtMs, snoozedUntilMs, reportPersistError],
  );

  const resetLocalData = useCallback(async () => {
    const ts = Date.now();
    const repo = repoRef.current;
    if (repo) {
      const fresh = await repo.clearAllData(ts);
      setSettings(fresh.settings);
      setCheckIns(fresh.checkIns);
      setEvents(fresh.events);
      setNextReminderAtMs(fresh.nextReminderAtMs);
      setSnoozedUntilMs(fresh.snoozedUntilMs);
      setStorageError(null);
    } else {
      setSettings(DEFAULT_SETTINGS);
      setCheckIns([]);
      setEvents([]);
      setNextReminderAtMs(computeNextReminderTime(ts, DEFAULT_SETTINGS.intervalMinutes));
      setSnoozedUntilMs(null);
    }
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
      isHydrated,
      storageReady,
      storageError,
      logCheckIn,
      snoozeReminder,
      skipReminder,
      togglePause,
      updateSettings,
      resetLocalData,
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
      isHydrated,
      storageReady,
      storageError,
      logCheckIn,
      snoozeReminder,
      skipReminder,
      togglePause,
      updateSettings,
      resetLocalData,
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
