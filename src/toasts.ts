// Which short message is on the screen, and for how long. There is room for one
// at a time. A warning always goes straight up and stays long enough to be read.
// Anything it kept waiting, or cut short, comes after it. No page here, so that
// it can be tested.

export type ToastTone = 'info' | 'warn' | 'good';

export interface Toast {
  message: string;
  tone: ToastTone;
  /** A few words over the view, near the animal, for what matters this moment. Facts go to the edge. */
  near?: boolean;
  /** How long it stays (ms), and how much of that nothing but a warning may cut short. */
  stay?: number;
  hold?: number;
}

/** "Not buttercup! Find *Cuckooflower*" is a bold first sentence, the rest, and a word to pick out. */
export function captionParts(words: string) {
  const [, title, rest] = /^(.+?[.!?])\s+(.+)$/.exec(words) ?? [null, '', words];
  const text = rest.split('*').map((part, i) => ({ part, picked: i % 2 === 1 }));
  return { title, text: text.filter(({ part }) => part) };
}

/** A warning stays up at least this long (ms). */
export const WARNING_HOLD = 2400;
/** A message taken down sooner than this has not been read. */
const READ_TIME = 2000;

export interface Toasts {
  show(message: string, tone?: ToastTone, how?: Pick<Toast, 'near' | 'stay' | 'hold'>): void;
  /**
   * Takes down, or never shows, whatever has done its work. `age` is how long it has
   * been up (ms), and has no end for one that is only waiting to come back.
   */
  drop(done: (toast: Readonly<Toast>, age: number) => boolean): void;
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
    const hold = toast.hold ?? (toast.tone === 'warn' ? WARNING_HOLD : 0);
    if (hold) {
      heldUntil = Date.now() + hold;
      holdTimer = setTimeout(() => {
        const next = waiting;
        waiting = null;
        if (next) up(next);
      }, hold);
    }
    hideTimer = setTimeout(
      () => {
        current = null;
        put(null);
      },
      // Long notes need longer to read.
      toast.stay ?? Math.max(3400, toast.message.length * 55),
    );
  }

  return {
    show(message, tone = 'info', how = {}) {
      const toast = { message, tone, ...how };
      // A real warning stays until it has been read. A word about plants can wait for the next one.
      if (how.near && current?.tone === 'warn' && !current.near && Date.now() < heldUntil) return;
      if (tone !== 'warn' && Date.now() < heldUntil) {
        waiting = toast;
        return;
      }
      if (tone === 'warn' && current && current.tone !== 'warn' && Date.now() - current.since < READ_TIME) {
        const { since: _, ...cut } = current;
        waiting = cut;
      }
      up(toast);
    },
    drop(done) {
      if (waiting && done(waiting, Infinity)) waiting = null;
      if (!current || !done(current, Date.now() - current.since)) return;
      clearTimeout(hideTimer);
      clearTimeout(holdTimer);
      const next = waiting;
      current = waiting = null;
      heldUntil = 0;
      if (next) up(next);
      else put(null);
    },
    dispose() {
      clearTimeout(hideTimer);
      clearTimeout(holdTimer);
    },
  };
}
