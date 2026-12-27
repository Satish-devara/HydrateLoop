import { Colors } from '@/constants/theme';
import { useOptionalThemePreference } from '@/context/hydration-context';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useTheme() {
  const overrideScheme = useOptionalThemePreference();
  const systemScheme = useColorScheme();
  const theme = overrideScheme ?? (systemScheme === 'dark' ? 'dark' : 'light');

  return Colors[theme];
}
