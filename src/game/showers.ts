// Rain that comes and goes: when each shower starts, how hard it falls, and how
// long everything stays wet. Pure rules: no Three.js and no page.

import { ramp } from './seasons';
import { mulberry32 } from './worldLayout';

/** Seconds, each as the shortest and longest it can be. */
export interface ShowerRules {
  /** Before the first shower. */
  first: readonly [number, number];
  /** Between the end of one shower and the start of the next. */
  dry: readonly [number, number];
  /** From the first drop to the last. */
  length: readonly [number, number];
}

export interface ShowerState {
  /** How hard it is raining, from 0 to 1. */
  rain: number;
  /** How wet the plants are. They dry off slowly after the rain. */
  wet: number;
  /** The sky darkens a little before the rain, and clears a little before it ends. */
  cloud: number;
  /** Rain and sun at once, just as a shower passes: the moment for a rainbow. From 0 to 1. */
  rainbow: number;
  /** Seconds until the next shower starts, or 0 while one is falling. */
  untilRain: number;
}

export interface Showers {
  readonly state: Readonly<ShowerState>;
  /** Tells of a shower that starts or stops in this step. */
  step(dt: number): 'rain_starts' | 'rain_stops' | null;
}

/** The first and last drops come slowly. */
const BUILD = 2.2;
const EASE_OFF = 3;
/** The cloud comes over this long before the rain, and goes this long before it stops. */
const CLOUD_LEADS = 5;
const DRYING = 26;
const RAINBOW = 12;

export function createShowers(rules: ShowerRules, seed: number): Showers {
  const rand = mulberry32(seed ^ 0x4a11);
  const between = ([least, most]: readonly [number, number]) => least + rand() * (most - least);
  let start = between(rules.first);
  let end = start + between(rules.length);
  let time = 0;
  let dryFor = Infinity;
  const state: ShowerState = { rain: 0, wet: 0, cloud: 0, rainbow: 0, untilRain: start };

  function look() {
    state.rain = ramp(time, start, start + BUILD) * (1 - ramp(time, end - EASE_OFF, end));
    const over = 1 - ramp(time, end - CLOUD_LEADS, end - 0.5);
    state.cloud = ramp(time, start - CLOUD_LEADS, start) * over;
    state.untilRain = Math.max(0, start - time);
    // It fades in as the sun comes back through the last of the rain.
    const sunBack = ramp(time, end - EASE_OFF, end);
    const fading = 1 - ramp(dryFor, RAINBOW * 0.55, RAINBOW);
    state.rainbow = time < start ? fading : sunBack;
  }

  return {
    state,
    step(dt) {
      const before = time;
      time += dt;
      dryFor += dt;
      let news: 'rain_starts' | 'rain_stops' | null = null;
      if (before < start && time >= start) news = 'rain_starts';
      if (time >= end) {
        news = 'rain_stops';
        dryFor = time - end;
        start = end + between(rules.dry);
        end = start + between(rules.length);
      }
      look();
      state.wet =
        state.rain > 0
          ? Math.min(1, state.wet + state.rain * dt * 0.4)
          : Math.max(0, state.wet - dt / DRYING);
      return news;
    },
  };
}
