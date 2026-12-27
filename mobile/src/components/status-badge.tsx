import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ReminderStatus } from '@/utils/hydration';

interface StatusBadgeProps {
  status: ReminderStatus;
}

const LABELS: Record<ReminderStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  quiet_hours: 'Quiet Hours',
  snoozed: 'Snoozed',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const theme = useTheme();

  const palette = {
    active: { bg: theme.successSoft, fg: theme.success },
    paused: { bg: theme.backgroundSelected, fg: theme.textSecondary },
    quiet_hours: { bg: theme.accentSoft, fg: theme.accentText },
    snoozed: { bg: theme.warningSoft, fg: theme.warning },
  }[status];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <View style={[styles.dot, { backgroundColor: palette.fg }]} />
      <Text style={[styles.label, { color: palette.fg }]}>{LABELS[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: Radius.pill,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
