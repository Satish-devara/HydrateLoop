import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { HydrationProvider, useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if already hidden during fast refresh
});

function RootNavigator() {
  const { resolvedColorScheme, isHydrated } = useHydration();
  const theme = useTheme();

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  const navigationTheme =
    resolvedColorScheme === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            background: theme.background,
            card: theme.tabBar,
            border: theme.borderSubtle,
            text: theme.text,
            primary: theme.accent,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: theme.background,
            card: theme.tabBar,
            border: theme.borderSubtle,
            text: theme.text,
            primary: theme.accent,
          },
        };

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={resolvedColorScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="check-in"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Hydration Check-In',
            headerStyle: { backgroundColor: theme.backgroundElement },
            headerTintColor: theme.text,
            headerShadowVisible: false,
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <HydrationProvider>
      <RootNavigator />
    </HydrationProvider>
  );
}
