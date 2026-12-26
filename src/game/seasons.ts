// The time in the chrysalis, told in under half a minute: when the sun
// crosses, leaves fall, snow settles and the plants grow back. For most it is
// ten months. For a few it is only weeks, and never leaves the summer.
// Pure timing, like the rest of src/game: no Three.js and no page.

export type SeasonName = 'summer' | 'autumn' | 'winter' | 'spring';

/** The time of day the clearing is always played at, from sunrise (0) to sunset (1). */
export const PLAY_HOUR = 0.2;
/** The sun sets this long after 1, and rises this long before 0, all in the dark. */
const HALF_NIGHT = 0.15;
const DAY = 1 + 2 * HALF_NIGHT;

/**
 * One night for each change of season: dusk falls on the old one, and dawn
 * breaks on the new. More days than this, and faster, look like flashing.
 */
const NIGHTS = 3;
const HOURS_PER_SECOND = 0.25;
/** Seconds the sun takes to get moving, and to slow to a stop again. */
const SUN_EASE = 2.4;
const sunStops = (nights: number) => (nights * DAY) / HOURS_PER_SECOND + SUN_EASE;

/** The darkest moment of each night (seconds). */
function midnight(night: number): number {
  return SUN_EASE / 2 + (1 - PLAY_HOUR + HALF_NIGHT + night * DAY) / HOURS_PER_SECOND;
}

/** Where each season's caption begins (seconds). */
export const SEASON_STARTS: Readonly<Record<SeasonName, number>> = {
  summer: 0,
  autumn: midnight(0),
  winter: midnight(1),
  spring: midnight(2),
};
/** The dead of the second night, with the plants died right back: the time to swap in next year's. */
export const REGROW_AT = SEASON_STARTS.winter + 0.1;
export const EMERGE_AT = 17.8;
export const SEASONS_LENGTH = 24.6;

export interface SeasonLook {
  season: SeasonName;
  /** 0 at sunrise, 1 at sunset. A little before and after those, it is dark. */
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
  /** How far a winter flood has risen, where there is one: from none (0) to the most (1). */
  flood: number;
  /** 0 when the flowers have died back, 1 when they stand full height. */
  growth: number;
  /** A new chrysalis is green, and turns brown before winter. */
  brown: number;
  /** 0 until the case first stirs, 1 when the butterfly is ready to fly. */
  emerging: number;
}

export function seasonsAt(time: number): SeasonLook {
  const t = Math.max(0, Math.min(SEASONS_LENGTH, time));
  const hour = hourAt(t, NIGHTS);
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
    light: lightAt(hour),
    autumn: ramp(t, 3.6, 6.4) * (1 - ramp(t, 14.4, 17.2)),
    cold: ramp(t, 9.2, 11.2) * (1 - ramp(t, 14.4, 16.4)),
    snowfall: ramp(t, 9.4, 10.8) * (1 - ramp(t, 13.2, 14.6)),
    snow: ramp(t, 9.8, 12.6) * (1 - ramp(t, 14.2, 16.8)),
    flood: ramp(t, 7, 11.4) * (1 - ramp(t, 13.5, 16.8)),
    growth: 1 - ramp(t, 7.4, 10.2) + ramp(t, 15.2, 18.8),
    brown: ramp(t, 1.5, 7),
    emerging: Math.max(0, (t - EMERGE_AT) / (SEASONS_LENGTH - EMERGE_AT)),
  };
}

/** How the time in the chrysalis is told. */
export interface Wait {
  /** Seconds from the end of the crawl to the start of the flight. */
  readonly length: number;
  /** When the case first stirs. */
  readonly emergeAt: number;
  /** A dark moment, in which to swap in the plants of the flight. */
  readonly regrowAt: number;
  look(time: number): SeasonLook;
  title(time: number): string;
  /** Falling leaves, and then snow. */
  readonly weather: boolean;
}

export const YEAR: Wait = {
  length: SEASONS_LENGTH,
  emergeAt: EMERGE_AT,
  regrowAt: REGROW_AT,
  look: seasonsAt,
  weather: true,
  title(time) {
    const { season } = seasonsAt(time);
    return season[0].toUpperCase() + season.slice(1);
  },
};

/** Only a few weeks, from one month to the next: one night stands for all of them. */
const EMERGE_IN_JULY = 7.4;
export const weeks = ([from, to]: readonly [string, string], season: SeasonName): Wait => ({
  length: EMERGE_IN_JULY + (SEASONS_LENGTH - EMERGE_AT),
  emergeAt: EMERGE_IN_JULY,
  regrowAt: midnight(0) + 0.1,
  weather: false,
  look(time) {
    const t = Math.max(0, Math.min(this.length, time));
    const hour = hourAt(t, 1);
    return {
      season,
      hour,
      light: lightAt(hour),
      autumn: 0,
      cold: 0,
      snowfall: 0,
      snow: 0,
      flood: 0,
      growth: 1,
      brown: ramp(t, 1.5, 7),
      emerging: Math.max(0, (t - EMERGE_IN_JULY) / (this.length - EMERGE_IN_JULY)),
    };
  },
  title: (time) => (time < midnight(0) ? from : to),
});
export const WEEKS = weeks(['June', 'July'], 'summer');

const lightAt = (hour: number) => ramp(hour, -0.1, 0.19) * (1 - ramp(hour, 0.66, 1.1));

const hourAt = (t: number, nights: number) =>
  ((PLAY_HOUR + HALF_NIGHT + hoursPassed(t, nights)) % DAY) - HALF_NIGHT;

/** Hours the sun has moved on. Eases in and out, and stops back at the same time of day. */
function hoursPassed(t: number, nights: number): number {
  const stops = sunStops(nights);
  const s = Math.max(0, Math.min(stops, t));
  if (s < SUN_EASE) return (HOURS_PER_SECOND * s * s) / (2 * SUN_EASE);
  if (s <= stops - SUN_EASE) return HOURS_PER_SECOND * (s - SUN_EASE / 2);
  const left = stops - s;
  return nights * DAY - (HOURS_PER_SECOND * left * left) / (2 * SUN_EASE);
}

/** 0 before `from`, 1 after `to`, easing in between. */
export function ramp(value: number, from: number, to: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
