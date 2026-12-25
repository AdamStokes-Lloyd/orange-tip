// Short vibrations for the moments that matter, on phones that allow it. iPhones
// do not offer this to web pages, so there the setting is not shown at all.

// Under about 30 ms, the motor in many phones has hardly begun to turn.
const PATTERNS = {
  bite: 35,
  grown: [40, 60, 40],
  /** Two strong beats, unlike anything else, so it reads as a warning. */
  wasp: [110, 80, 110],
  hit: 220,
  wind: 45,
  /** An egg laid, or a female found. */
  egg: [40, 70, 90],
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
      // The strongest one, to show that it works.
      play('wasp');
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
