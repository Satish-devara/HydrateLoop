import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/card';
import { SNOOZE_OPTIONS_MINUTES } from '@/constants/defaults';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';
import type { SnoozeMinutes } from '@/types/hydration';

export default function CheckInScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { settings, logCheckIn, snoozeReminder, skipReminder } = useHydration();

  const [showUnavailableOptions, setShowUnavailableOptions] = useState(false);
  const [skipReason, setSkipReason] = useState('');

  const handleConfirmDrink = () => {
    logCheckIn(settings.cameraPreviewEnabled ? 'camera_preview_confirmed' : 'reminder');
    router.back();
  };

  const handleSnooze = (minutes: SnoozeMinutes) => {
    snoozeReminder(minutes);
    router.back();
  };

  const handleSkip = () => {
    skipReminder(skipReason);
    router.back();
  };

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

        {/* Camera preview slot — wired to live Expo Camera in Phase 5 */}
        <Card
          style={[
            styles.cameraPlaceholder,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          <View style={[styles.cameraBadge, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.cameraBadgeText, { color: theme.accentText }]}>
              {settings.cameraPreviewEnabled ? 'Camera Preview Ready (Phase 5)' : 'Camera Preview Off'}
            </Text>
          </View>
          <Text style={[styles.cameraText, { color: theme.textSecondary }]}>
            {settings.cameraPreviewEnabled
              ? 'Live camera preview will mount here in Phase 5 and stop immediately when this screen closes or backgrounds.'
              : 'Optional live preview is turned off. Enable it in Settings if you want a mirror-style check-in.'}
          </Text>
          <Text style={[styles.cameraPrivacy, { color: theme.textMuted }]}>
            Privacy note: Camera footage cannot verify swallowing. No photos, videos, or audio are
            recorded, saved, or uploaded.
          </Text>
        </Card>

        {/* Primary Confirm CTA */}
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

              {settings.skipOtpEnabled && (
                <Text style={[styles.otpNote, { color: theme.accentText }]}>
                  Email OTP confirmation for skips will be connected in Phase 6. Local offline skip
                  remains available right now.
                </Text>
              )}

              <Pressable
                onPress={handleSkip}
                style={({ pressed }) => [
                  styles.skipBtn,
                  {
                    backgroundColor: pressed ? theme.backgroundSelected : theme.dangerSoft,
                  },
                ]}>
                <Text style={[styles.skipBtnText, { color: theme.danger }]}>
                  Skip This Reminder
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
  cameraPlaceholder: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    gap: Spacing.two,
    alignItems: 'center',
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.three,
  },
  cameraBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  cameraBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cameraText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  cameraPrivacy: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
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
  otpNote: {
    fontSize: 12,
    lineHeight: 17,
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
