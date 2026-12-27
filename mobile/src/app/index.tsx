import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  APP_NAME,
  DEFAULT_SETTINGS,
  formatIntervalLabel,
} from '@/constants/defaults';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';

export default function HomeScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.hero}>
          <ThemedText type="title" style={styles.title}>
            {APP_NAME}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
            Privacy-first hydration accountability for Android.
          </ThemedText>
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">Phase 1 Foundation Ready</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Default interval: {formatIntervalLabel(DEFAULT_SETTINGS.intervalMinutes)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Active hours: {DEFAULT_SETTINGS.activeStartTime} – {DEFAULT_SETTINGS.activeEndTime}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Data mode: Offline-first · No media, audio, or location stored
          </ThemedText>
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    justifyContent: 'center',
    gap: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
  },
  card: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
});
