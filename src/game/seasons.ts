// The ten months in the chrysalis, told in under half a minute: when the sun
// crosses, leaves fall, snow settles and the plants grow back.
// Pure timing, like the rest of src/game: no Three.js and no page.

export type SeasonName = 'summer' | 'autumn' | 'winter' | 'spring';

/** Where each season's caption begins (seconds). */
export const SEASON_STARTS: Readonly<Record<SeasonName, number>> = {
  summer: 0,
  autumn: 4.6,
  winter: 9.8,
  spring: 15,
};
/** The plants have died right back and snow lies: the time to swap in next year's. */
export const REGROW_AT = 12.4;
export const EMERGE_AT = 17.6;
export const SEASONS_LENGTH = 24.4;

const DAYS_BEGIN = 0.3;
const DAYS_END = 18.4;
/** Seconds the days take to get up to speed, and to slow again. */
const DAYS_EASE = 2.4;
const DAY_COUNT = 13;
/** For anyone who has asked their device for less movement. */
const CALM_DAY_COUNT = 3;
/** The time of day the clearing is always played at, from dawn (0) to dusk (1). */
export const PLAY_HOUR = 0.2;

export interface SeasonLook {
  season: SeasonName;
  /** 0 at sunrise, 1 at sunset. The night falls either side of the join. */
  hour: number;
  /** 0 in the night, 1 in full daylight. */
  light: number;
  /** How far the greens have turned to rust. */
  autumn: number;
  /** Bare, grey and cold. */
  cold: number;
  /** Flakes in the air. */
  snowfall: number;
  /** Snow lying. */
  snow: number;
  /** 0 when the flowers have died back, 1 when they stand full height. */
  growth: number;
  /** A new chrysalis is green, and turns brown before winter. */
  brown: number;
  /** 0 until the case first stirs, 1 when the butterfly is ready to fly. */
  emerging: number;
}

export function seasonsAt(time: number, calm = false): SeasonLook {
  const t = Math.max(0, Math.min(SEASONS_LENGTH, time));
  const hour = (PLAY_HOUR + daysPassed(t, calm ? CALM_DAY_COUNT : DAY_COUNT)) % 1;
  return {
    season:
      t < SEASON_STARTS.autumn
        ? 'summer'
        : t < SEASON_STARTS.winter
          ? 'autumn'
          : t < SEASON_STARTS.spring
            ? 'winter'
            : 'spring',
    hour,
    light: ramp(hour, 0, 0.16) * (1 - ramp(hour, 0.84, 1)),
    autumn: ramp(t, 3.6, 6.4) * (1 - ramp(t, 14.4, 17.2)),
    cold: ramp(t, 8.8, 11) * (1 - ramp(t, 14, 16)),
    snowfall: ramp(t, 9.2, 10.6) * (1 - ramp(t, 13.2, 14.6)),
    snow: ramp(t, 9.6, 12.2) * (1 - ramp(t, 14.2, 16.8)),
    growth: 1 - ramp(t, 8, 11) + ramp(t, 15, 18.6),
    brown: ramp(t, 1.5, 7),
    emerging: Math.max(0, (t - EMERGE_AT) / (SEASONS_LENGTH - EMERGE_AT)),
  };
}

/** Speeds up from now, races, then slows to stop on a whole number of days. */
function daysPassed(t: number, count: number): number {
  const s = Math.max(0, Math.min(DAYS_END, t) - DAYS_BEGIN);
  const length = DAYS_END - DAYS_BEGIN;
  const speed = count / (length - DAYS_EASE);
  if (s < DAYS_EASE) return (speed * s * s) / (2 * DAYS_EASE);
  if (s <= length - DAYS_EASE) return speed * (s - DAYS_EASE / 2);
  const left = length - s;
  return count - (speed * left * left) / (2 * DAYS_EASE);
}

/** 0 before `from`, 1 after `to`, easing in between. */
export function ramp(value: number, from: number, to: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
