// Things worth saying, but not at this moment: that it is fully grown while something
// hunts it, or that the wasp has gone while the wasp is still in the picture.
// No page here, so that it can be tested.

import type { ToastTone } from './toasts';

export interface HeldWords {
  /** `ready` is asked every frame: false is not yet, and null is never mind. */
  keep(text: string, tone: ToastTone, ready: (waited: number) => boolean | null): void;
  step(dt: number): void;
  forget(): void;
}

export function createHeldWords(say: (text: string, tone: ToastTone) => void): HeldWords {
  let held: { text: string; tone: ToastTone; waited: number; ready: (waited: number) => boolean | null }[] = [];
  return {
    keep(text, tone, ready) {
      held.push({ text, tone, ready, waited: 0 });
    },
    step(dt) {
      held = held.filter((words) => {
        words.waited += dt;
        const ready = words.ready(words.waited);
        if (ready) say(words.text, words.tone);
        return ready === false;
      });
    },
    forget() {
      held = [];
    },
  };
}
