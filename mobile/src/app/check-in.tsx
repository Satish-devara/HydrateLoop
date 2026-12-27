import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Card } from '@/components/card';
import { VoluntaryCameraPreview } from '@/components/voluntary-camera-preview';
import { SNOOZE_OPTIONS_MINUTES } from '@/constants/defaults';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';
import { requestSkipOtp, verifySkipOtp } from '@/services/api';
import type { SnoozeMinutes } from '@/types/hydration';

export default function CheckInScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { settings, logCheckIn, snoozeReminder, skipReminder } = useHydration();

  const [showUnavailableOptions, setShowUnavailableOptions] = useState(false);
  const [skipReason, setSkipReason] = useState('');
  const [previewOpened, setPreviewOpened] = useState(false);

  // Optional Email OTP state (never blocks offline skip or closing the app!)
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const handlePreviewOpened = useCallback(() => {
    setPreviewOpened(true);
  }, []);

  const handleConfirmDrink = () => {
    logCheckIn(previewOpened ? 'camera_preview_confirmed' : 'reminder');
    router.back();
  };

  const handleSnooze = (minutes: SnoozeMinutes) => {
    snoozeReminder(minutes);
    router.back();
  };

  const handleLocalSkip = (suffix?: string) => {
    const base = skipReason.trim();
    const combined = suffix ? (base ? `${base} (${suffix})` : suffix) : base || undefined;
    skipReminder(combined);
    router.back();
  };

  const handleRequestOtp = async () => {
    if (!settings.otpEmail) {
      setOtpMessage({
        text: 'Add your email in Settings → Optional Accountability first, or skip offline below.',
        isError: true,
      });
      return;
    }

    setOtpBusy(true);
    setOtpMessage(null);
    const result = await requestSkipOtp(settings.otpEmail);
    setOtpBusy(false);

    if (!result.ok) {
      setOtpMessage({ text: result.error, isError: true });
      return;
    }

    setOtpChallengeId(result.data.challengeId);
    setOtpCode('');
    setOtpMessage({
      text:
        result.data.deliveryProvider === 'dev_console'
          ? 'Code generated in backend dev console (expires in 5 min).'
          : `6-digit code sent to ${settings.otpEmail} (expires in 5 min).`,
      isError: false,
    });
  };

  const handleVerifyOtpAndSkip = async () => {
    if (!otpChallengeId || !settings.otpEmail) {
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpMessage({ text: 'Enter the 6-digit verification code.', isError: true });
      return;
    }

    setOtpBusy(true);
    setOtpMessage(null);
    const result = await verifySkipOtp(otpChallengeId, settings.otpEmail, otpCode.trim());
    setOtpBusy(false);

    if (!result.ok) {
      const remainingNote =
        result.attemptsRemaining !== undefined
          ? ` (${result.attemptsRemaining} attempts left)`
          : '';
      setOtpMessage({ text: `${result.error}${remainingNote}`, isError: true });
      return;
    }

    handleLocalSkip('OTP verified');
  };

  const otpReady = settings.skipOtpEnabled && Boolean(settings.otpEmail);

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      <View style={styles.inner}>
        <Card style={styles.heroCard}>
          <Text style={[styles.eyebrow, { color: theme.accent }]}>Voluntary Accountability</Text>
          <Text style={[styles.heading, { color: theme.text }]}>Time for a glass of water</Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            Take a quick sip, then confirm below. You can dismiss or skip this screen at any time.
          </Text>
        </Card>

        {/* Optional live camera preview (auto-opens when enabled in Settings; never records) */}
        <VoluntaryCameraPreview
          settingEnabled={settings.cameraPreviewEnabled}
          autoOpen
          onPreviewOpened={handlePreviewOpened}
        />

        {/* Primary Confirm CTA — always unlocked */}
        <Pressable
          onPress={handleConfirmDrink}
          style={({ pressed }) => [
            styles.primaryBtn,
            { backgroundColor: pressed ? theme.accentPressed : theme.accent },
          ]}>
          <Text style={[styles.primaryBtnText, { color: theme.onAccent }]}>I Drank Water</Text>
        </Pressable>

        {/* Water Unavailable Workflow */}
        <Card style={styles.unavailableCard}>
          <Pressable
            onPress={() => setShowUnavailableOptions((prev) => !prev)}
            style={styles.unavailableToggle}>
            <Text style={[styles.unavailableTitle, { color: theme.text }]}>
              I don&apos;t have water nearby.
            </Text>
            <Text style={[styles.chevron, { color: theme.accent }]}>
              {showUnavailableOptions ? 'Hide' : 'Options'}
            </Text>
          </Pressable>

          {showUnavailableOptions && (
            <View style={styles.optionsPanel}>
              <Text style={[styles.optionsLabel, { color: theme.textSecondary }]}>
                Snooze reminder
              </Text>
              <View style={styles.snoozeRow}>
                {SNOOZE_OPTIONS_MINUTES.map((minutes) => (
                  <Pressable
                    key={minutes}
                    onPress={() => handleSnooze(minutes)}
                    style={({ pressed }) => [
                      styles.snoozeBtn,
                      {
                        backgroundColor: pressed ? theme.backgroundSelected : theme.warningSoft,
                      },
                    ]}>
                    <Text style={[styles.snoozeBtnText, { color: theme.warning }]}>
                      {minutes} min
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

              <Text style={[styles.optionsLabel, { color: theme.textSecondary }]}>
                Skip this reminder
              </Text>
              <TextInput
                value={skipReason}
                onChangeText={setSkipReason}
                placeholder="Optional reason (e.g., commuting, meeting)"
                placeholderTextColor={theme.textMuted}
                maxLength={100}
                style={[
                  styles.reasonInput,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                ]}
              />

              {otpReady && (
                <View style={styles.otpBox}>
                  <Text style={[styles.otpNote, { color: theme.accentText }]}>
                    Optional Email OTP enabled ({settings.otpEmail}). Offline skip stays available
                    below.
                  </Text>

                  {otpMessage && (
                    <Text
                      style={[
                        styles.otpFeedback,
                        { color: otpMessage.isError ? theme.danger : theme.success },
                      ]}>
                      {otpMessage.text}
                    </Text>
                  )}

                  {!otpChallengeId ? (
                    <Pressable
                      disabled={otpBusy}
                      onPress={handleRequestOtp}
                      style={[styles.otpBtn, { backgroundColor: theme.accentSoft }]}>
                      {otpBusy ? (
                        <ActivityIndicator size="small" color={theme.accent} />
                      ) : (
                        <Text style={[styles.otpBtnText, { color: theme.accentText }]}>
                          Send Skip OTP Code
                        </Text>
                      )}
                    </Pressable>
                  ) : (
                    <View style={styles.otpVerifyCol}>
                      <TextInput
                        value={otpCode}
                        onChangeText={setOtpCode}
                        placeholder="Enter 6-digit code"
                        placeholderTextColor={theme.textMuted}
                        keyboardType="number-pad"
                        maxLength={6}
                        style={[
                          styles.reasonInput,
                          {
                            color: theme.text,
                            borderColor: theme.border,
                            backgroundColor: theme.background,
                          },
                        ]}
                      />
                      <View style={styles.snoozeRow}>
                        <Pressable
                          disabled={otpBusy}
                          onPress={handleVerifyOtpAndSkip}
                          style={[styles.otpVerifyBtn, { backgroundColor: theme.accent }]}>
                          {otpBusy ? (
                            <ActivityIndicator size="small" color={theme.onAccent} />
                          ) : (
                            <Text style={[styles.primaryBtnText, { color: theme.onAccent, fontSize: 14 }]}>
                              Verify &amp; Skip
                            </Text>
                          )}
                        </Pressable>
                        <Pressable
                          disabled={otpBusy}
                          onPress={handleRequestOtp}
                          style={[styles.resendBtn, { borderColor: theme.border }]}>
                          <Text style={[styles.otpBtnText, { color: theme.textSecondary }]}>
                            Resend
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              )}

              {settings.skipOtpEnabled && !settings.otpEmail && (
                <Text style={[styles.otpNote, { color: theme.warning }]}>
                  Save an email address in Settings to send skip OTP codes. Local skip works anytime.
                </Text>
              )}

              <Pressable
                onPress={() => handleLocalSkip()}
                style={({ pressed }) => [
                  styles.skipBtn,
                  {
                    backgroundColor: pressed ? theme.backgroundSelected : theme.dangerSoft,
                  },
                ]}>
                <Text style={[styles.skipBtnText, { color: theme.danger }]}>
                  {otpReady ? 'Skip Offline (No Internet)' : 'Skip This Reminder'}
                </Text>
              </Pressable>
            </View>
          )}
        </Card>

        <Pressable onPress={() => router.back()} style={styles.dismissLink}>
          <Text style={[styles.dismissText, { color: theme.textMuted }]}>Close without logging</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  heroCard: {
    gap: Spacing.two,
    alignItems: 'center',
    paddingVertical: Spacing.four,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heading: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  primaryBtn: {
    paddingVertical: 16,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  unavailableCard: {
    gap: Spacing.two,
  },
  unavailableToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  unavailableTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  chevron: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionsPanel: {
    gap: Spacing.two + 4,
    paddingTop: Spacing.two,
  },
  optionsLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  snoozeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  snoozeBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  snoozeBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    width: '100%',
  },
  reasonInput: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  otpBox: {
    gap: Spacing.two,
  },
  otpNote: {
    fontSize: 12,
    lineHeight: 17,
  },
  otpFeedback: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  otpBtn: {
    paddingVertical: 11,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  otpBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  otpVerifyCol: {
    gap: Spacing.two,
  },
  otpVerifyBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtn: {
    paddingVertical: 13,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dismissLink: {
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  dismissText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
