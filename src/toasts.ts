// Which short message is on the screen, and for how long. There is room for one
// at a time. A warning always goes straight up and stays long enough to be read.
// Anything it kept waiting, or cut short, comes after it. No page here, so that
// it can be tested.

export type ToastTone = 'info' | 'warn' | 'good';

export interface Toast {
  message: string;
  tone: ToastTone;
}

/** A warning stays up at least this long (ms). */
export const WARNING_HOLD = 2400;
/** A message taken down sooner than this has not been read. */
const READ_TIME = 2000;

export interface Toasts {
  show(message: string, tone?: ToastTone): void;
  dispose(): void;
}

/** `put` draws a message, or clears it with null. */
export function createToasts(put: (toast: Toast | null) => void): Toasts {
  let current: (Toast & { since: number }) | null = null;
  let waiting: Toast | null = null;
  let heldUntil = 0;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;

  function up(toast: Toast) {
    clearTimeout(hideTimer);
    clearTimeout(holdTimer);
    current = { ...toast, since: Date.now() };
    put(toast);
    if (toast.tone === 'warn') {
      heldUntil = Date.now() + WARNING_HOLD;
      holdTimer = setTimeout(() => {
        const next = waiting;
        waiting = null;
        if (next) up(next);
      }, WARNING_HOLD);
    }
    hideTimer = setTimeout(
      () => {
        current = null;
        put(null);
      },
      // Long notes need longer to read.
      Math.max(3400, toast.message.length * 55),
    );
  }

  return {
    show(message, tone = 'info') {
      const toast = { message, tone };
      if (tone !== 'warn' && Date.now() < heldUntil) {
        waiting = toast;
        return;
      }
      if (tone === 'warn' && current && current.tone !== 'warn' && Date.now() - current.since < READ_TIME) {
        waiting = { message: current.message, tone: current.tone };
      }
      up(toast);
    },
    dispose() {
      clearTimeout(hideTimer);
      clearTimeout(holdTimer);
    },
  };
}
