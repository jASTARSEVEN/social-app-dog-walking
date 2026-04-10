import { Alert, Linking, Platform, Share } from 'react-native';
import { emitAppNotice } from './noticeBus';
import { runShareWorkflow } from './shareWorkflow';

function isWeb() {
  return Platform.OS === 'web';
}

export function showAppNotice(title: string, message: string) {
  if (isWeb()) {
    emitAppNotice(title, message);
    return;
  }

  Alert.alert(title, message);
}

export function confirmAppAction({
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = false,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}): Promise<boolean> {
  if (isWeb()) {
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') {
      return Promise.resolve(false);
    }

    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }

  return new Promise((resolve) => {
    Alert.alert(title, message, [
      {
        text: cancelLabel,
        style: 'cancel',
        onPress: () => resolve(false),
      },
      {
        text: confirmLabel,
        style: destructive ? 'destructive' : 'default',
        onPress: () => resolve(true),
      },
    ]);
  });
}

export async function copyTextToClipboard(text: string, label = 'Copied') {
  try {
    if (
      isWeb() &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText
    ) {
      await navigator.clipboard.writeText(text);
      showAppNotice(label, 'The content is now in your clipboard.');
      return;
    }

    showAppNotice(label, text);
  } catch {
    showAppNotice(label, text);
  }
}

export async function shareContent({
  title,
  message,
  fallbackTitle,
}: {
  title: string;
  message: string;
  fallbackTitle?: string;
},
deps: {
  share: (payload: { title: string; message: string }) => Promise<unknown>;
  copy: (text: string, label?: string) => Promise<void>;
} = {
  share: (payload) => Share.share(payload),
  copy: copyTextToClipboard,
}) {
  await runShareWorkflow(
    {
      title,
      message,
      fallbackTitle,
    },
    deps,
  );
}

export async function openMapDirections({
  label,
  lat,
  lng,
}: {
  label: string;
  lat: number;
  lng: number;
}) {
  const query = encodeURIComponent(`${label} ${lat},${lng}`);
  const url = `https://www.google.com/maps/search/?api=1&query=${query}`;

  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      showAppNotice(
        'Directions unavailable',
        `We could not open a maps app for ${label}.`,
      );
      return;
    }

    await Linking.openURL(url);
  } catch {
    showAppNotice(
      'Directions unavailable',
      `We could not open a maps app for ${label}.`,
    );
  }
}
