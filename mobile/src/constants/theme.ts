import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    background: '#F1F5F9',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E2E8F0',
    border: '#CBD5E1',
    borderSubtle: '#E2E8F0',
    accent: '#0284C7',
    accentPressed: '#0369A1',
    accentSoft: '#E0F2FE',
    accentText: '#0369A1',
    onAccent: '#FFFFFF',
    success: '#059669',
    successSoft: '#D1FAE5',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    tabBar: '#FFFFFF',
  },
  dark: {
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    background: '#0B1120',
    backgroundElement: '#151E31',
    backgroundSelected: '#222F4A',
    border: '#334155',
    borderSubtle: '#1E293B',
    accent: '#38BDF8',
    accentPressed: '#0EA5E9',
    accentSoft: '#0C2D48',
    accentText: '#7DD3FC',
    onAccent: '#082F49',
    success: '#34D399',
    successSoft: '#063B2C',
    warning: '#FBBF24',
    warningSoft: '#3D2B06',
    danger: '#F87171',
    dangerSoft: '#451212',
    tabBar: '#0F172A',
  },
} as const;

export type ThemePalette = (typeof Colors)[keyof typeof Colors];
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 720;
