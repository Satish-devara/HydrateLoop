import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { HydrationProvider, useHydration } from '@/context/hydration-context';
import { useTheme } from '@/hooks/use-theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if already hidden during fast refresh
});

function RootNavigator() {
  const router = useRouter();
  const { resolvedColorScheme, isHydrated } = useHydration();
  const theme = useTheme();

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  const handledNotificationIdsRef = useRef<Set<string>>(new Set());

  // Route notification taps (warm and cold starts) straight to the voluntary Check-In modal
  useEffect(() => {
    if (Platform.OS === 'web' || !isHydrated) {
      return;
    }

    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) {
        return;
      }
      const id = response.notification.request.identifier;
      if (handledNotificationIdsRef.current.has(id)) {
        return;
      }
      const route = response.notification.request.content.data?.route;
      if (route === '/check-in') {
        handledNotificationIdsRef.current.add(id);
        router.push('/check-in');
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => {});

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => subscription.remove();
  }, [isHydrated, router]);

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
