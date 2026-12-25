// Short vibrations for the moments that matter, on phones that allow it. iPhones
// do not offer this to web pages, so there the setting is not shown at all.

const PATTERNS = {
  bite: 14,
  /** Two beats, unlike anything else, so it reads as a warning. */
  wasp: [35, 70, 35],
  wind: 20,
  egg: [18, 60, 30],
} satisfies Record<string, number | number[]>;

export type Buzz = keyof typeof PATTERNS;

export interface Vibration {
  readonly available: boolean;
  isOn(): boolean;
  toggle(): void;
  play(buzz: Buzz): void;
}

const KEY = 'orange-tip.vibration';

export function createVibration(): Vibration {
  // Desktop browsers have the function too, but nothing to shake.
  const available =
    typeof navigator.vibrate === 'function' && window.matchMedia('(pointer: coarse)').matches;
  let on = readChoice() !== 'off';

  function play(buzz: Buzz) {
    if (available && on) navigator.vibrate(PATTERNS[buzz]);
  }

  return {
    available,
    isOn: () => on,
    toggle() {
      on = !on;
      try {
        window.localStorage.setItem(KEY, on ? 'on' : 'off');
      } catch {
        // Still switches now. It just won't be remembered.
      }
      play('wind');
    },
    play,
  };
}

function readChoice(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
