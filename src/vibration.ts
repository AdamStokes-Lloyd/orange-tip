// Short vibrations for the moments that matter, on phones that allow it. iPhones
// do not offer this to web pages, so there the setting is not shown at all.

// Under about 30 ms, the motor in many phones has hardly begun to turn.
const PATTERNS = {
  bite: [35],
  grown: [40, 60, 40],
  /** Two strong beats, unlike anything else, so it reads as a warning. */
  wasp: [110, 80, 110],
  hit: [220],
  /** Not this plant. */
  refused: [35, 90, 35],
  wind: [45],
  /** An egg laid, or a female found. */
  egg: [40, 70, 90],
} satisfies Record<string, number[]>;

export type Buzz = keyof typeof PATTERNS;

/**
 * Android counts anything up to a second long as touch feedback, and drops it
 * where the player has that turned off for the whole phone. `strong` starts a
 * longer one and cuts it short, which gets through. It has to be asked for.
 */
export const VIBRATION_LEVELS = ['off', 'on', 'strong'] as const;
export type VibrationLevel = (typeof VIBRATION_LEVELS)[number];

export interface Vibration {
  readonly available: boolean;
  level(): VibrationLevel;
  /** Also plays the strongest buzz, to show what to expect. */
  setLevel(level: VibrationLevel): void;
  play(buzz: Buzz): void;
}

const KEY = 'orange-tip.vibration';
const LONGER_THAN_TOUCH = 1100;

export function createVibration(): Vibration {
  // Desktop browsers have the function too, but nothing to shake.
  const available =
    typeof navigator.vibrate === 'function' && window.matchMedia('(pointer: coarse)').matches;
  let level = readChoice();
  let next: ReturnType<typeof setTimeout> | undefined;

  /** Beats and gaps by turns, starting with a beat. */
  function playStrong(pattern: readonly number[], at = 0) {
    if (at >= pattern.length) return;
    const beat = at % 2 === 0;
    if (beat) navigator.vibrate(LONGER_THAN_TOUCH);
    next = setTimeout(() => {
      if (beat) navigator.vibrate(0);
      playStrong(pattern, at + 1);
    }, pattern[at]);
  }

  function play(buzz: Buzz) {
    if (!available || level === 'off') return;
    clearTimeout(next);
    if (level === 'strong') playStrong(PATTERNS[buzz]);
    else navigator.vibrate(PATTERNS[buzz]);
  }

  return {
    available,
    level: () => level,
    setLevel(chosen) {
      level = chosen;
      try {
        window.localStorage.setItem(KEY, level);
      } catch {
        // Still switches now. It just won't be remembered.
      }
      play('wasp');
    },
    play,
  };
}

function readChoice(): VibrationLevel {
  try {
    const saved = window.localStorage.getItem(KEY);
    return VIBRATION_LEVELS.find((level) => level === saved) ?? 'on';
  } catch {
    return 'on';
  }
}
