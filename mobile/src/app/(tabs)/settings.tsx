import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import {
  MAX_REMINDER_INTERVAL_MINUTES,
  MIN_REMINDER_INTERVAL_MINUTES,
  formatIntervalLabel,
  isValidClockTime,
} from '@/constants/defaults';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';
import type { ThemePreference } from '@/types/hydration';
import { isValidEmail } from '@/utils/hydration';

const INTERVAL_PRESETS = [30, 45, 60, 90, 120, 180] as const;
const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const theme = useTheme();
  const {
    settings,
    updateSettings,
    togglePause,
    isHydrated,
    storageReady,
    storageError,
    notificationPermission,
    scheduledNotificationCount,
    enableNotifications,
    triggerTestNotification,
    resetLocalData,
  } = useHydration();

  const [activeStart, setActiveStart] = useState(settings.activeStartTime);
  const [activeEnd, setActiveEnd] = useState(settings.activeEndTime);
  const [quietStart, setQuietStart] = useState(settings.quietStartTime);
  const [quietEnd, setQuietEnd] = useState(settings.quietEndTime);
  const [emailInput, setEmailInput] = useState(settings.otpEmail ?? '');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    setActiveStart(settings.activeStartTime);
    setActiveEnd(settings.activeEndTime);
    setQuietStart(settings.quietStartTime);
    setQuietEnd(settings.quietEndTime);
    setEmailInput(settings.otpEmail ?? '');
  }, [
    isHydrated,
    settings.activeStartTime,
    settings.activeEndTime,
    settings.quietStartTime,
    settings.quietEndTime,
    settings.otpEmail,
  ]);

  const showFeedback = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => setFeedback(null), 2800);
  };

  const handleSaveSchedule = () => {
    if (
      !isValidClockTime(activeStart) ||
      !isValidClockTime(activeEnd) ||
      !isValidClockTime(quietStart) ||
      !isValidClockTime(quietEnd)
    ) {
      showFeedback('Use 24-hour HH:MM format (e.g. 08:00, 22:30).', true);
      return;
    }

    updateSettings({
      activeStartTime: activeStart,
      activeEndTime: activeEnd,
      quietStartTime: quietStart,
      quietEndTime: quietEnd,
    });
    showFeedback('Schedule updated.');
  };

  const handleSaveEmail = () => {
    const trimmed = emailInput.trim();
    if (!trimmed) {
      updateSettings({ otpEmail: null, skipOtpEnabled: false });
      showFeedback('OTP email cleared.');
      return;
    }
    if (!isValidEmail(trimmed)) {
      showFeedback('Enter a valid email address.', true);
      return;
    }
    updateSettings({ otpEmail: trimmed });
    showFeedback('Email saved locally for Phase 6 OTP.');
  };

  const stepInterval = (delta: number) => {
    updateSettings({ intervalMinutes: settings.intervalMinutes + delta });
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>Settings</Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              Customize reminders, theme, and privacy controls
            </Text>
          </View>

          {feedback && (
            <View
              style={[
                styles.banner,
                { backgroundColor: feedback.isError ? theme.dangerSoft : theme.successSoft },
              ]}>
              <Text
                style={[
                  styles.bannerText,
                  { color: feedback.isError ? theme.danger : theme.success },
                ]}>
                {feedback.text}
              </Text>
            </View>
          )}

          {/* Appearance */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Appearance</Text>
            <View style={styles.pillRow}>
              {THEME_OPTIONS.map((opt) => {
                const selected = settings.themePreference === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => updateSettings({ themePreference: opt.value })}
                    style={[
                      styles.choicePill,
                      {
                        backgroundColor: selected ? theme.accent : theme.background,
                        borderColor: selected ? theme.accent : theme.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.choicePillText,
                        { color: selected ? theme.onAccent : theme.text },
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {/* Reminder Interval */}
          <Card style={styles.card}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Reminder Interval</Text>
                <Text style={[styles.helper, { color: theme.textSecondary }]}>
                  {formatIntervalLabel(settings.intervalMinutes)} (range:{' '}
                  {MIN_REMINDER_INTERVAL_MINUTES}–{MAX_REMINDER_INTERVAL_MINUTES} min)
                </Text>
              </View>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => stepInterval(-5)}
                  style={[styles.stepBtn, { borderColor: theme.border, backgroundColor: theme.background }]}>
                  <Text style={[styles.stepBtnText, { color: theme.text }]}>−5</Text>
                </Pressable>
                <Pressable
                  onPress={() => stepInterval(5)}
                  style={[styles.stepBtn, { borderColor: theme.border, backgroundColor: theme.background }]}>
                  <Text style={[styles.stepBtnText, { color: theme.text }]}>+5</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.presetGrid}>
              {INTERVAL_PRESETS.map((minutes) => {
                const selected = settings.intervalMinutes === minutes;
                return (
                  <Pressable
                    key={minutes}
                    onPress={() => updateSettings({ intervalMinutes: minutes })}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: selected ? theme.accent : theme.background,
                        borderColor: selected ? theme.accent : theme.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.choicePillText,
                        { color: selected ? theme.onAccent : theme.text },
                      ]}>
                      {minutes}m
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

            <View style={styles.switchRow}>
              <View style={styles.switchTextCol}>
                <Text style={[styles.rowLabel, { color: theme.text }]}>Pause Reminders</Text>
                <Text style={[styles.helper, { color: theme.textMuted }]}>
                  Temporarily silence your hydration cycle
                </Text>
              </View>
              <Switch
                value={settings.isPaused}
                onValueChange={togglePause}
                trackColor={{ false: theme.border, true: theme.accent }}
              />
            </View>
          </Card>

          {/* Active & Quiet Hours */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Active &amp; Quiet Hours</Text>
            <View style={styles.inputRow}>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Active Start</Text>
                <TextInput
                  value={activeStart}
                  onChangeText={setActiveStart}
                  placeholder="08:00"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  maxLength={5}
                  style={[
                    styles.input,
                    { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                  ]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Active End</Text>
                <TextInput
                  value={activeEnd}
                  onChangeText={setActiveEnd}
                  placeholder="22:00"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  maxLength={5}
                  style={[
                    styles.input,
                    { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                  ]}
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchTextCol}>
                <Text style={[styles.rowLabel, { color: theme.text }]}>Quiet Hours</Text>
                <Text style={[styles.helper, { color: theme.textMuted }]}>
                  Suppress reminders overnight
                </Text>
              </View>
              <Switch
                value={settings.quietHoursEnabled}
                onValueChange={(value) => updateSettings({ quietHoursEnabled: value })}
                trackColor={{ false: theme.border, true: theme.accent }}
              />
            </View>

            {settings.quietHoursEnabled && (
              <View style={styles.inputRow}>
                <View style={styles.inputCol}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Quiet Start</Text>
                  <TextInput
                    value={quietStart}
                    onChangeText={setQuietStart}
                    placeholder="22:00"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
                    maxLength={5}
                    style={[
                      styles.input,
                      { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                    ]}
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Quiet End</Text>
                  <TextInput
                    value={quietEnd}
                    onChangeText={setQuietEnd}
                    placeholder="08:00"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
                    maxLength={5}
                    style={[
                      styles.input,
                      { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                    ]}
                  />
                </View>
              </View>
            )}

            <Pressable
              onPress={handleSaveSchedule}
              style={[styles.saveBtn, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.saveBtnText, { color: theme.accentText }]}>Save Hours</Text>
            </Pressable>
          </Card>

          {/* Optional Accountability */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Optional Accountability
            </Text>

            <View style={styles.switchRow}>
              <View style={styles.switchTextCol}>
                <Text style={[styles.rowLabel, { color: theme.text }]}>Camera Check-In Preview</Text>
                <Text style={[styles.helper, { color: theme.textMuted }]}>
                  Optional live mirror preview on Check-In — never records, saves, or uploads media
                </Text>
              </View>
              <Switch
                value={settings.cameraPreviewEnabled}
                onValueChange={(value) => updateSettings({ cameraPreviewEnabled: value })}
                trackColor={{ false: theme.border, true: theme.accent }}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

            <View style={styles.switchRow}>
              <View style={styles.switchTextCol}>
                <Text style={[styles.rowLabel, { color: theme.text }]}>Email OTP for Skips</Text>
                <Text style={[styles.helper, { color: theme.textMuted }]}>
                  Optional confirmation in Phase 6 — offline skip always stays available
                </Text>
              </View>
              <Switch
                value={settings.skipOtpEnabled}
                onValueChange={(value) => updateSettings({ skipOtpEnabled: value })}
                trackColor={{ false: theme.border, true: theme.accent }}
              />
            </View>

            <View style={styles.inputRow}>
              <TextInput
                value={emailInput}
                onChangeText={setEmailInput}
                placeholder="you@example.com"
                placeholderTextColor={theme.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[
                  styles.input,
                  styles.emailInput,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                ]}
              />
              <Pressable
                onPress={handleSaveEmail}
                style={[styles.inlineBtn, { backgroundColor: theme.accent }]}>
                <Text style={[styles.inlineBtnText, { color: theme.onAccent }]}>Save</Text>
              </Pressable>
            </View>
          </Card>

          {/* Notifications & Android Reliability */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Notifications</Text>
            <Text style={[styles.helper, { color: theme.textSecondary }]}>
              Permission:{' '}
              {notificationPermission === 'granted'
                ? 'Enabled'
                : notificationPermission === 'denied'
                  ? 'Blocked in Android Settings'
                  : notificationPermission === 'unavailable'
                    ? 'Unavailable in this environment'
                    : 'Not requested yet'}{' '}
              · {scheduledNotificationCount} upcoming reminder
              {scheduledNotificationCount === 1 ? '' : 's'}
            </Text>

            {notificationPermission !== 'granted' && notificationPermission !== 'unavailable' && (
              <Pressable
                onPress={() => {
                  enableNotifications()
                    .then((state) => {
                      if (state === 'granted') {
                        showFeedback('Notifications enabled and schedule synced.');
                      } else {
                        showFeedback('Allow notifications in Android Settings to receive reminders.', true);
                      }
                    })
                    .catch(() => showFeedback('Could not request notification permission.', true));
                }}
                style={[styles.inlineActionBtn, { backgroundColor: theme.accent }]}>
                <Text style={[styles.inlineBtnText, { color: theme.onAccent }]}>
                  Enable Notifications
                </Text>
              </Pressable>
            )}

            {notificationPermission === 'granted' && (
              <Pressable
                onPress={() => {
                  triggerTestNotification()
                    .then((ok) =>
                      showFeedback(
                        ok
                          ? 'Test reminder scheduled — arrives in 3 seconds.'
                          : 'Could not schedule test reminder.',
                        !ok,
                      ),
                    )
                    .catch(() => showFeedback('Could not schedule test reminder.', true));
                }}
                style={[styles.saveBtn, { backgroundColor: theme.accentSoft }]}>
                <Text style={[styles.saveBtnText, { color: theme.accentText }]}>
                  Send Test Notification (3s)
                </Text>
              </Pressable>
            )}

            <Text style={[styles.helper, { color: theme.textMuted }]}>
              OnePlus 11 tip: if OxygenOS delays reminders, set Battery usage to Unrestricted under
              Settings → Apps → HydrateLoop (or Expo Go).
            </Text>
          </Card>

          {/* Local Offline Storage */}
          <Card style={styles.card}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Local Offline Storage</Text>
            <Text style={[styles.helper, { color: storageError ? theme.danger : theme.textSecondary }]}>
              {storageError
                ? `Storage warning: ${storageError}`
                : storageReady
                  ? 'SQLite database active on device. Check-ins, snoozes, skips, and settings persist offline.'
                  : 'Native SQLite unavailable in this environment (session memory only).'}
            </Text>
            <Pressable
              onPress={() =>
                Alert.alert(
                  'Reset Local Data?',
                  'This removes all saved check-ins, snoozes, skips, and restores default settings on this device.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Reset',
                      style: 'destructive',
                      onPress: () => {
                        resetLocalData()
                          .then(() => showFeedback('Local data reset to defaults.'))
                          .catch(() => showFeedback('Could not reset local data.', true));
                      },
                    },
                  ],
                )
              }
              style={[styles.resetBtn, { backgroundColor: theme.dangerSoft }]}>
              <Text style={[styles.resetBtnText, { color: theme.danger }]}>Reset Local Data</Text>
            </Pressable>
          </Card>

          <Card style={[styles.card, { backgroundColor: theme.accentSoft, borderColor: 'transparent' }]}>
            <Text style={[styles.rowLabel, { color: theme.accentText }]}>Device Control Promise</Text>
            <Text style={[styles.helper, { color: theme.textSecondary }]}>
              HydrateLoop never locks your phone, blocks other apps, requests location or microphone
              access, or prevents you from dismissing a reminder.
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
  banner: {
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: Spacing.three,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    gap: Spacing.two + 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  helper: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  pillRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  choicePill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  presetChip: {
    minWidth: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
  },
  choicePillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  stepper: {
    flexDirection: 'row',
    gap: 6,
  },
  stepBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  stepBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    width: '100%',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  switchTextCol: {
    flex: 1,
  },
  inputRow: {
    flexDirection: 'row',
    gap: Spacing.two + 4,
    alignItems: 'flex-end',
  },
  inputCol: {
    flex: 1,
    gap: 4,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  emailInput: {
    flex: 1,
  },
  inlineBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    paddingVertical: 11,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  inlineActionBtn: {
    paddingVertical: 11,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  resetBtn: {
    paddingVertical: 11,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
