// The night shift: how long the dark lasts, when the sky starts to lighten, and
// what the light is like at any moment. Pure rules: no Three.js and no page.

import type { NightRules } from '../data/species';
import { PLAY_HOUR, ramp } from './seasons';

/** The light for one moment of a level that is played by night. */
export interface SkyLook {
  /** 0 in the dead of night, 1 in full daylight. */
  light: number;
  /** The warm band of light low in the sky, strongest just before sunrise and after sunset. */
  glow: number;
  /** Where the sun is: 0 at sunrise, 1 at sunset. A little before and after those, it is dark. */
  hour: number;
  /** How far the moon has crossed the sky, from 0 at dusk to 1 at sunrise. */
  moon: number;
}

/** Dark and safe from birds, light and dangerous, asleep while the day goes by, or done with it all. */
export type NightPart = 'night' | 'day' | 'asleep' | 'over';

export interface NightClock {
  readonly part: NightPart;
  /** How many nights have begun, from 1. */
  readonly nights: number;
  /** Seconds until the sun comes up, or 0 once it has. */
  readonly untilSunrise: number;
  /** The share of the night that has gone. */
  readonly passed: number;
  /** The sky is getting lighter, or it is day. */
  readonly dawning: boolean;
  /** Seconds since the sun came up. */
  readonly sunUpFor: number;
  readonly sky: Readonly<SkyLook>;
  step(dt: number): NightChange | null;
  /** Hidden and still, it lets the day go by. */
  sleep(): void;
  /** For the end of the crawl: full morning in this many seconds, whatever the hour was. */
  breakDay(seconds: number): void;
  reset(): void;
}

export type NightChange = 'first_light' | 'sunrise' | 'nightfall';

/** The day goes by in this many seconds while it sleeps. */
export const SLEEP_TIME = 6;
/** The first part of that, while the sky it fell asleep under gives way to the hurrying day. */
const DOZE = 1.3;
/** Dusk is still in the sky for this long. */
const DUSK = 7;
const FIRST_DUSK_LIGHT = 0.42;
/** The sky is this light when the sun comes up. */
const SUNRISE_LIGHT = 0.5;
const MORNING = 4;
/** The sun is this far across the sky when the day is spent out in the open. */
const MORNING_HOUR = 0.14;

export function createNightClock(rules: NightRules): NightClock {
  let part: NightPart = 'night';
  let time = 0;
  let nights = 1;
  let sleptFrom = 0;
  let morningIn = 1;
  let before: SkyLook | null = null;
  const sky: SkyLook = { light: 0, glow: 0, hour: 0, moon: 0 };
  look();

  function look() {
    if (part === 'night') {
      const dusk = 1 - ramp(time, 0, DUSK);
      const dawn = ramp(time, rules.length - rules.firstLight, rules.length);
      sky.light = Math.max(FIRST_DUSK_LIGHT * dusk, SUNRISE_LIGHT * dawn ** 1.6);
      sky.glow = Math.max(0.8 * dusk, dawn);
      sky.hour = time < rules.length / 2 ? 1 + 0.13 * (1 - dusk) : -0.13 * (1 - dawn);
      sky.moon = Math.min(1, time / rules.length);
      return;
    }
    if (part === 'day') {
      const up = ramp(time, 0, MORNING);
      sky.light = SUNRISE_LIGHT + (1 - SUNRISE_LIGHT) * up;
      sky.glow = 1 - 0.75 * up;
      sky.hour = MORNING_HOUR * up;
      sky.moon = 1;
      return;
    }
    if (part === 'over') {
      const t = ramp(time, 0, morningIn);
      // The sun comes up from below, and not back from where it set.
      const from = before!.hour > 0.5 ? -0.13 : before!.hour;
      sky.light = before!.light + (1 - before!.light) * t;
      sky.glow = before!.glow * (1 - t) + 1.2 * t * (1 - t);
      sky.hour = from + (PLAY_HOUR - from) * t;
      sky.moon = before!.moon + (1 - before!.moon) * t;
      return;
    }
    // The whole day in a few seconds. It eases off again as evening comes.
    const gone = ramp(time, 0, SLEEP_TIME);
    sky.hour = sleptFrom + (1 - sleptFrom) * gone;
    const morning = Math.min(1, sky.hour / 0.2);
    const evening = Math.min(1, (1 - sky.hour) / 0.25);
    sky.light = Math.min(
      SUNRISE_LIGHT + (1 - SUNRISE_LIGHT) * morning,
      FIRST_DUSK_LIGHT + (1 - FIRST_DUSK_LIGHT) * evening,
    );
    sky.glow = Math.max(1 - morning, 0.8 * (1 - evening));
    sky.moon = 1 - gone;
    // It may have dropped off before sunrise, or long after. Either way that sky comes first.
    const settled = ramp(time, 0, DOZE);
    for (const key of ['light', 'glow', 'hour', 'moon'] as const) {
      sky[key] = before![key] + (sky[key] - before![key]) * settled;
    }
  }

  return {
    get part() {
      return part;
    },
    get nights() {
      return nights;
    },
    get untilSunrise() {
      return part === 'night' ? Math.max(0, rules.length - time) : 0;
    },
    get passed() {
      return part === 'night' ? Math.min(1, time / rules.length) : 1;
    },
    get dawning() {
      return part === 'day' || (part === 'night' && time >= rules.length - rules.firstLight);
    },
    get sunUpFor() {
      return part === 'day' ? time : 0;
    },
    sky,
    step(dt) {
      const last = time;
      time += dt;
      let change: NightChange | null = null;
      if (part === 'night') {
        const lightens = rules.length - rules.firstLight;
        if (last < lightens && time >= lightens) change = 'first_light';
        if (time >= rules.length) {
          part = 'day';
          time = 0;
          change = 'sunrise';
        }
      } else if (part === 'asleep' && time >= SLEEP_TIME) {
        part = 'night';
        time = 0;
        nights += 1;
        change = 'nightfall';
      }
      look();
      return change;
    },
    sleep() {
      before = { ...sky };
      sleptFrom = part === 'day' ? sky.hour : 0;
      part = 'asleep';
      time = 0;
    },
    breakDay(seconds) {
      before = { ...sky };
      morningIn = seconds;
      part = 'over';
      time = 0;
    },
    reset() {
      part = 'night';
      time = 0;
      nights = 1;
      look();
    },
  };
}
