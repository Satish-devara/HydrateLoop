import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';
import type { ReminderEvent } from '@/types/hydration';
import { formatLocalTime } from '@/utils/hydration';

function getEventMeta(event: ReminderEvent): { label: string; detail: string } {
  switch (event.type) {
    case 'completed':
      return { label: 'Water Check-In', detail: 'Completed' };
    case 'snoozed':
      return {
        label: 'Reminder Snoozed',
        detail: event.snoozeMinutes ? `Delayed ${event.snoozeMinutes} min` : 'Snoozed',
      };
    case 'skipped':
      return {
        label: 'Reminder Skipped',
        detail: event.reason ? event.reason : 'Intentional skip',
      };
    case 'paused':
      return { label: 'Reminders Paused', detail: 'User paused schedule' };
    case 'resumed':
      return { label: 'Reminders Resumed', detail: 'Schedule active again' };
  }
}

export default function HistoryScreen() {
  const theme = useTheme();
  const { todayEvents, storageReady } = useHydration();

  const completedCount = todayEvents.filter((e) => e.type === 'completed').length;
  const snoozedCount = todayEvents.filter((e) => e.type === 'snoozed').length;
  const skippedCount = todayEvents.filter((e) => e.type === 'skipped').length;

  const badgeColors = (type: ReminderEvent['type']) => {
    switch (type) {
      case 'completed':
        return { bg: theme.successSoft, fg: theme.success };
      case 'snoozed':
        return { bg: theme.warningSoft, fg: theme.warning };
      case 'skipped':
        return { bg: theme.dangerSoft, fg: theme.danger };
      default:
        return { bg: theme.accentSoft, fg: theme.accentText };
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>History</Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              Today&apos;s hydration accountability log
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <Card style={styles.summaryCard}>
              <Text style={[styles.summaryValue, { color: theme.success }]}>{completedCount}</Text>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Completed</Text>
            </Card>
            <Card style={styles.summaryCard}>
              <Text style={[styles.summaryValue, { color: theme.warning }]}>{snoozedCount}</Text>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Snoozed</Text>
            </Card>
            <Card style={styles.summaryCard}>
              <Text style={[styles.summaryValue, { color: theme.danger }]}>{skippedCount}</Text>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Skipped</Text>
            </Card>
          </View>

          <Card style={styles.listCard}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Today&apos;s Timeline</Text>
            {todayEvents.length === 0 ? (
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                No events yet today. Complete a check-in from the Dashboard to see it here.
              </Text>
            ) : (
              <View style={styles.timeline}>
                {todayEvents.map((event, idx) => {
                  const meta = getEventMeta(event);
                  const colors = badgeColors(event.type);
                  const isLast = idx === todayEvents.length - 1;
                  return (
                    <View
                      key={event.id}
                      style={[
                        styles.eventRow,
                        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.borderSubtle },
                      ]}>
                      <View style={[styles.eventDot, { backgroundColor: colors.fg }]} />
                      <View style={styles.eventContent}>
                        <Text style={[styles.eventLabel, { color: theme.text }]}>{meta.label}</Text>
                        <Text style={[styles.eventDetail, { color: theme.textSecondary }]}>
                          {meta.detail}
                        </Text>
                      </View>
                      <View style={[styles.timePill, { backgroundColor: colors.bg }]}>
                        <Text style={[styles.timeText, { color: colors.fg }]}>
                          {formatLocalTime(event.occurredAt)}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </Card>

          <Card style={[styles.noteCard, { backgroundColor: theme.backgroundElement }]}>
            <Text style={[styles.noteText, { color: theme.textMuted }]}>
              {storageReady
                ? 'Stored offline in local SQLite on your device. Only timestamps and event types are saved.'
                : 'Running without native SQLite (e.g., web preview). Changes stay in memory for this session.'}
            </Text>
          </Card>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.three,
    paddingBottom: Spacing.five,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  header: {
    paddingVertical: Spacing.one,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.two + 4,
  },
  summaryCard: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: Spacing.three,
  },
  summaryValue: {
    fontSize: 26,
    fontWeight: '800',
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  listCard: {
    gap: Spacing.two,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 14,
    paddingVertical: Spacing.three,
    textAlign: 'center',
    lineHeight: 20,
  },
  timeline: {
    marginTop: Spacing.one,
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 4,
    paddingVertical: Spacing.two + 4,
  },
  eventDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
  },
  eventContent: {
    flex: 1,
  },
  eventLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  eventDetail: {
    fontSize: 12,
    marginTop: 2,
  },
  timePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  timeText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  noteCard: {
    paddingVertical: Spacing.two + 4,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 18,
  },
});
