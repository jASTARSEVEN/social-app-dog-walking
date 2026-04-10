import { Platform, ViewStyle } from 'react-native';

export const fonts = {
  display: Platform.select({
    ios: 'New York',
    android: 'serif',
    web: 'ui-serif',
    default: 'serif',
  }),
  body: Platform.select({
    ios: 'Avenir Next',
    android: 'sans-serif',
    web: 'ui-sans-serif',
    default: 'sans-serif',
  }),
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    web: 'ui-monospace',
    default: 'monospace',
  }),
} as const;

export const colors = {
  primary: '#3457D5',
  primaryDark: '#2A47B0',
  primarySoft: 'rgba(52, 87, 213, 0.12)',
  primaryBorder: 'rgba(52, 87, 213, 0.2)',
  /** Warm coral accent — community, matches, “heart” moments */
  accentWarm: '#E07A5F',
  accentWarmSoft: 'rgba(224, 122, 95, 0.14)',
  /** Rewards / streaks / points */
  accentAmber: '#F59E0B',
  accentAmberSoft: 'rgba(245, 158, 11, 0.16)',
  secondary: '#F2F5FF',
  /** Slightly warmer canvas — less clinical, more “home with pets” */
  background: '#FAFAF8',
  backgroundAlt: '#EEF3FF',
  /** Cream tint for hero sections & nav */
  cream: '#FFFBF7',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAFC',
  border: '#E8E4DF',
  /** Cards: subtle blue-warm blend */
  cardBorder: 'rgba(52, 87, 213, 0.11)',
  borderStrong: '#D6DCE8',
  text: '#0F172A',
  textMuted: '#6B7280',
  textSoft: '#8C96A8',
  white: '#FFFFFF',
  black: '#000000',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  blueSoft: '#DBEAFE',
  greenSoft: '#DCFCE7',
  purpleSoft: '#F3E8FF',
  orangeSoft: '#FFEDD5',
  gray100: '#F3F4F6',
  gray200: '#E5E7EB',
  gray300: '#D1D5DB',
  gray400: '#9CA3AF',
  gray500: '#6B7280',
  gray600: '#4B5563',
  gray700: '#374151',
  gray900: '#111827',
};

/** LinearGradient color stops — warm, joyful shell aligned with Pawchio’s purpose */
export const gradients = {
  appShell: ['#FFFBF7', '#EEF4FF', '#FFFFFF'] as const,
  heroSoft: ['#FFF8F3', '#EEF3FF'] as const,
  primaryBold: ['#3457D5', '#5B7FE8'] as const,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const layout = {
  frameMaxWidth: 430,
  bottomNavHeight: 68,
  // Shared bottom breathing room above the tab bar for scroll screens.
  // Keep only a small gap so content sits close to the footer on all tabs.
  contentBottomInset: 16,
};

export const shadows = {
  card: {
    shadowColor: '#1E293B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    elevation: 4,
  } satisfies ViewStyle,
  /** Lifted swipe / feature cards */
  elevated: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 22,
    elevation: 6,
  } satisfies ViewStyle,
  nav: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 10,
  } satisfies ViewStyle,
  modal: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
  } satisfies ViewStyle,
};

export const typography = {
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.6,
  } as const,
  h1: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.3,
  } as const,
  h2: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.25,
  } as const,
  h3: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.15,
  } as const,
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
    letterSpacing: 0.08,
  } as const,
  bodyStrong: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: 0.08,
  } as const,
  caption: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '400',
    letterSpacing: 0.12,
  } as const,
  captionStrong: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: 0.12,
  } as const,
};

export const platform = {
  isWeb: Platform.OS === 'web',
};
