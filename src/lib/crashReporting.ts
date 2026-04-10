import Constants from 'expo-constants';

type Extra = {
  sentryDsn?: string;
};

type SentryLike = {
  init?: (options: Record<string, unknown>) => void;
  wrap?: <T>(component: T) => T;
  captureException?: (error: unknown) => void;
};

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;
const sentryDsn =
  process.env.EXPO_PUBLIC_SENTRY_DSN ?? extra.sentryDsn ?? '';

let cached: SentryLike | null | undefined;
let initialized = false;

function loadSentry(): SentryLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('sentry-expo') as SentryLike;
  } catch {
    // ignore
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('@sentry/react-native') as SentryLike;
  } catch {
    // ignore
  }

  return null;
}

export function initCrashReporting(): SentryLike | null {
  if (initialized) return cached ?? null;
  initialized = true;

  if (!sentryDsn) {
    cached = null;
    return null;
  }

  const sentry = loadSentry();
  cached = sentry;

  if (!sentry?.init) {
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.warn(
        'EXPO_PUBLIC_SENTRY_DSN is set, but no Sentry SDK is installed. Add `sentry-expo` (Expo) or `@sentry/react-native` (bare) to enable crash reporting.',
      );
    }
    return null;
  }

  try {
    sentry.init({
      dsn: sentryDsn,
      enableInExpoDevelopment: false,
    });
  } catch (error) {
    if (__DEV__) {
      // eslint-disable-next-line no-console
      console.warn('Could not initialize crash reporting.', error);
    }
    cached = null;
    return null;
  }

  return sentry;
}

export function wrapRootComponent<T>(component: T): T {
  const sentry = initCrashReporting();
  if (sentry?.wrap) {
    return sentry.wrap(component);
  }
  return component;
}

export function captureException(error: unknown): void {
  const sentry = initCrashReporting();
  if (sentry?.captureException) {
    sentry.captureException(error);
  }
}

