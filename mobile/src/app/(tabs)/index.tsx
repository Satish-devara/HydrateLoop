import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { ProgressBar } from '@/components/progress-bar';
import { StatusBadge } from '@/components/status-badge';
import { APP_NAME, formatIntervalLabel } from '@/constants/defaults';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';
import { formatCountdown, formatLocalTime } from '@/utils/hydration';

export default function DashboardScreen() {
  const router = useRouter();
  const theme = useTheme();
  const {
    settings,
    todayCheckIns,
    dailyTarget,
    consistencyPercent,
    status,
    nextReminderAtMs,
    nowMs,
    logCheckIn,
    togglePause,
  } = useHydration();

  const [quickMessage, setQuickMessage] = useState<string | null>(null);

  const countdownLabel =
    status === 'paused'
      ? 'Paused'
      : status === 'quiet_hours'
        ? 'Quiet Hours'
        : formatCountdown(nextReminderAtMs, nowMs);

  const lastCheckIn = todayCheckIns[0] ?? null;

  const handleQuickCheckIn = () => {
    logCheckIn('manual');
    setQuickMessage('Logged! Next reminder timer reset.');
    setTimeout(() => setQuickMessage(null), 2600);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.appName, { color: theme.text }]}>{APP_NAME}</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {formatIntervalLabel(settings.intervalMinutes)} · {settings.activeStartTime}–
                {settings.activeEndTime}
              </Text>
            </View>
            <StatusBadge status={status} />
          </View>

          {/* Countdown Hero */}
          <Card style={styles.heroCard}>
            <Text style={[styles.heroEyebrow, { color: theme.textSecondary }]}>
              {status === 'snoozed' ? 'Snoozed Reminder In' : 'Next Reminder In'}
            </Text>
            <Text
              style={[
                styles.countdown,
                { color: status === 'active' || status === 'snoozed' ? theme.accent : theme.textMuted },
              ]}>
              {countdownLabel}
            </Text>
            <Text style={[styles.heroMeta, { color: theme.textMuted }]}>
              {status === 'paused'
                ? 'Reminders are paused until you resume.'
                : status === 'quiet_hours'
                  ? `Quiet hours active (${settings.quietStartTime}–${settings.quietEndTime}).`
                  : `Target check-in around ${formatLocalTime(new Date(nextReminderAtMs).toISOString())}`}
            </Text>

            <View style={styles.heroActions}>
              <Pressable
                onPress={handleQuickCheckIn}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: pressed ? theme.accentPressed : theme.accent },
                ]}>
                <Text style={[styles.primaryBtnText, { color: theme.onAccent }]}>
                  I Drank Water
                </Text>
              </Pressable>

              <View style={styles.secondaryRow}>
                <Pressable
                  onPress={() => router.push('/check-in')}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: pressed ? theme.backgroundSelected : theme.accentSoft,
                      borderColor: theme.borderSubtle,
                    },
                  ]}>
                  <Text style={[styles.secondaryBtnText, { color: theme.accentText }]}>
                    Open Check-In
                  </Text>
                </Pressable>

                <Pressable
                  onPress={togglePause}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    {
                      backgroundColor: pressed ? theme.backgroundSelected : theme.background,
                      borderColor: theme.border,
                    },
                  ]}>
                  <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                    {settings.isPaused ? 'Resume' : 'Pause'}
                  </Text>
                </Pressable>
              </View>

              {quickMessage && (
                <View style={[styles.toast, { backgroundColor: theme.successSoft }]}>
                  <Text style={[styles.toastText, { color: theme.success }]}>{quickMessage}</Text>
                </View>
              )}
            </View>
          </Card>

          {/* Metrics Row */}
          <View style={styles.metricsRow}>
            <Card style={styles.metricCard}>
              <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Today</Text>
              <Text style={[styles.metricValue, { color: theme.text }]}>
                {todayCheckIns.length}
                <Text style={[styles.metricUnit, { color: theme.textMuted }]}> / {dailyTarget}</Text>
              </Text>
              <Text style={[styles.metricHint, { color: theme.textMuted }]}>Completed check-ins</Text>
            </Card>

            <Card style={styles.metricCard}>
              <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Consistency</Text>
              <Text style={[styles.metricValue, { color: theme.accent }]}>{consistencyPercent}%</Text>
              <Text style={[styles.metricHint, { color: theme.textMuted }]}>
                {lastCheckIn ? `Last at ${formatLocalTime(lastCheckIn.completedAt)}` : 'None yet today'}
              </Text>
            </Card>
          </View>

          {/* Progress Card */}
          <Card style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Daily Progress</Text>
              <Text style={[styles.progressPct, { color: theme.textSecondary }]}>
                {todayCheckIns.length} of {dailyTarget}
              </Text>
            </View>
            <ProgressBar percent={consistencyPercent} height={12} />
            <Text style={[styles.progressFootnote, { color: theme.textMuted }]}>
              No water nearby? Open Check-In to snooze (10/20/30 min) or skip freely.
            </Text>
          </Card>

          {/* Privacy Assurance Strip */}
          <Card style={[styles.privacyCard, { backgroundColor: theme.accentSoft, borderColor: 'transparent' }]}>
            <Text style={[styles.privacyTitle, { color: theme.accentText }]}>
              Privacy-First · Offline Ready
            </Text>
            <Text style={[styles.privacyText, { color: theme.textSecondary }]}>
              Only timestamps and preferences stay on your device. No photos, videos, audio, or GPS
              history are ever stored.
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.one,
  },
  appName: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  heroEyebrow: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  countdown: {
    fontSize: 48,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
    marginVertical: 2,
  },
  heroMeta: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  heroActions: {
    width: '100%',
    gap: Spacing.two + 4,
    marginTop: Spacing.one,
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 15,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: Spacing.two + 4,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  toast: {
    borderRadius: Radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  toastText: {
    fontSize: 13,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  metricCard: {
    flex: 1,
    gap: 4,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: '800',
  },
  metricUnit: {
    fontSize: 18,
    fontWeight: '600',
  },
  metricHint: {
    fontSize: 12,
  },
  progressCard: {
    gap: Spacing.two + 4,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  progressPct: {
    fontSize: 13,
    fontWeight: '600',
  },
  progressFootnote: {
    fontSize: 12,
    lineHeight: 17,
  },
  privacyCard: {
    gap: 4,
  },
  privacyTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  privacyText: {
    fontSize: 12,
    lineHeight: 18,
  },
});
