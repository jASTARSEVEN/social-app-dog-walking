export type AppNoticePayload = {
  id: string;
  title: string;
  message: string;
};

type NoticeListener = (payload: AppNoticePayload) => void;

const listeners = new Set<NoticeListener>();

export function emitAppNotice(title: string, message: string) {
  const payload: AppNoticePayload = {
    id: `notice-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title,
    message,
  };

  for (const listener of listeners) {
    listener(payload);
  }
}

export function subscribeAppNotice(listener: NoticeListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

