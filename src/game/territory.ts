// A male Wall Brown's day. While it is cool he basks on sunlit rocks, and flies up
// to see off every other male who comes by. Then the cloud clears, the ground
// grows hot, and he goes fast and low over it to find a female. Pure rules, used
// by flight.ts: no Three.js and no page.

import type { TerritoryRules } from '../data/species';
import type { ButterflyState } from './flight';
import { ramp } from './seasons';
import { createSunlight, type Sunlight } from './sunlight';
import { mulberry32, type Rock, type WorldLayout } from './worldLayout';

export interface RivalState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  turnRate: number;
  part: 'about' | 'sparring' | 'leaving';
}

export interface TerritoryState {
  readonly act: 'cool' | 'hot';
  /** 0 too cold to do much, 100 as warm as can be. */
  readonly warmth: number;
  readonly sun: number;
  readonly light: Sunlight;
  /** From a cool morning (0) to the heat of the day (1). */
  readonly heat: number;
  /** The other male who is here now, if there is one. */
  readonly rival: Readonly<RivalState> | null;
  readonly seenOff: number;
  /** Where she sits in the grass, once it is hot. */
  readonly her: Readonly<{ x: number; z: number; yaw: number }> | null;
  /** She opens her wings now and then, and the orange shows: 0 to 1. */
  readonly glint: number;
  /** Seconds since the search for her began. */
  readonly searching: number;
  readonly sparring: boolean;
}

export type TerritoryNews =
  | { type: 'rival_near' }
  /** He met the other male, but his wings were too cold to keep up. */
  | { type: 'outflown' }
  | { type: 'sparring' }
  | { type: 'seen_off'; left: number }
  | { type: 'heat' }
  | { type: 'chilled' }
  | { type: 'bumped' };

export interface Territory {
  readonly state: TerritoryState;
  /** How fast he can fly, beside his usual speed. */
  readonly pace: number;
  /** How high he flies, beside his usual height. */
  readonly height: number;
  /** Moves the pair of them while they spiral up. True while it lasts. */
  spar(dt: number, him: ButterflyState, tell: (news: TerritoryNews) => void): boolean;
  /** `rock` is the one he is resting on, if any. */
  step(
    dt: number,
    him: ButterflyState,
    resting: { rock: boolean } | null,
    tell: (news: TerritoryNews) => void,
  ): void;
}

/** Below this he is stiff and slow. */
export const COLD = 30;
/** Below this he cannot keep up with another male. */
export const FIT = 45;
/** Warm enough to go after the next one. */
export const READY = 62;
const MEET = 1.75;
const SPAR_TIME = 2.9;
const SPAR_RISE = 5.2;
const LEAVE_TIME = 4;
const HEAT_TIME = 6;
const GLINT_EVERY = 3;
const GLINT = 1.3;
const CLOUD_TIME = 6;
const DASH = 2.6;

export function createTerritory(rules: TerritoryRules, layout: WorldLayout, seed: number): Territory {
  const rand = mulberry32(seed ^ 0x3a11);
  const light = createSunlight(rules.sunlight, layout.gladeRadius, seed ^ 0x51);
  const reach = layout.gladeRadius - 5;
  let act: 'cool' | 'hot' = 'cool';
  let warmth = rules.start;
  let sun = 0;
  let heat = 0;
  let rival: RivalState | null = null;
  let round: Rock | null = null;
  let phase = 0;
  let clock = 0;
  let nextRival = 2;
  let seenOff = 0;
  let her: { x: number; z: number; yaw: number } | null = null;
  let searching = 0;
  /** The clouds only come over once he has taken off. */
  let age = 0;
  let warned = false;
  let sinceBump = 9;
  /** Seconds left of a rival's dash away from cold wings. */
  let dash = 0;
  let centre = { x: 0, y: 0, z: 0 };
  let turn = 0;
  light.step(0, rules.size, 0, 1);

  const state: TerritoryState = {
    get act() {
      return act;
    },
    get warmth() {
      return warmth;
    },
    get sun() {
      return sun;
    },
    light,
    get heat() {
      return heat;
    },
    get rival() {
      return rival;
    },
    get seenOff() {
      return seenOff;
    },
    get her() {
      return her;
    },
    get glint() {
      const t = searching % GLINT_EVERY;
      return her ? ramp(t, 0, 0.25) * (1 - ramp(t, GLINT - 0.3, GLINT)) : 0;
    },
    get searching() {
      return searching;
    },
    get sparring() {
      return rival?.part === 'sparring';
    },
  };

  /** Somewhere with a rock to sit on, neither beside him nor across the whole cliff. */
  function arrive(him: ButterflyState) {
    const gap = (rock: Rock) => Math.abs(away(rock, him) - 17);
    const choice = [...layout.rocks].sort((a, b) => gap(a) - gap(b)).slice(0, 3);
    round = choice[Math.floor(rand() * choice.length)] ?? null;
    const at = round ?? { x: 0, z: 0 };
    const bearing = Math.atan2(at.z - him.z, at.x - him.x);
    phase = bearing;
    rival = {
      x: at.x + Math.cos(bearing) * 9,
      y: 3,
      z: at.z + Math.sin(bearing) * 9,
      yaw: 0,
      turnRate: 0,
      part: 'about',
    };
    clock = 0;
    dash = 0;
  }

  /** He flies round and round his chosen rock, never quite straight. */
  function patrol(dt: number) {
    if (!rival || !round) return;
    dash = Math.max(0, dash - dt);
    const speed = rules.rivalSpeed * (dash > 0 ? 2 : 1);
    phase += (speed / 3.6) * dt;
    const wide = 3.4 + 1.1 * Math.sin(phase * 1.7);
    const goalX = round.x + Math.cos(phase + 0.5) * wide;
    const goalZ = round.z + Math.sin(phase + 0.5) * wide;
    const bearing = Math.atan2(goalX - rival.x, rival.z - goalZ);
    const off = Math.atan2(Math.sin(bearing - rival.yaw), Math.cos(bearing - rival.yaw));
    const wander = 1.1 * Math.sin(clock * 3.1) + 0.7 * Math.sin(clock * 5.3);
    const wish = Math.max(-1, Math.min(1, off * 1.8)) * 3 + wander;
    rival.turnRate += (wish - rival.turnRate) * (1 - Math.exp(-6 * dt));
    rival.yaw += rival.turnRate * dt;
    rival.x += Math.sin(rival.yaw) * speed * dt;
    rival.z -= Math.cos(rival.yaw) * speed * dt;
    rival.y += (2.5 + 0.35 * Math.sin(clock * 2.2) - rival.y) * (1 - Math.exp(-1.6 * dt));
  }

  function leave(dt: number) {
    if (!rival) return;
    rival.turnRate = 0;
    rival.x += Math.sin(rival.yaw) * 6.5 * dt;
    rival.z -= Math.cos(rival.yaw) * 6.5 * dt;
    rival.y += 0.9 * dt;
    if (clock < LEAVE_TIME) return;
    rival = null;
    nextRival = rules.between;
  }

  /** Far enough off to be a search, and never against a rock. */
  function hideHer(him: ButterflyState) {
    let best = { x: 0, z: 0 };
    let bestScore = -Infinity;
    for (let i = 0; i < 40; i++) {
      const angle = rand() * Math.PI * 2;
      const out = Math.sqrt(rand()) * reach;
      const at = { x: Math.cos(angle) * out, z: Math.sin(angle) * out };
      const clear = Math.min(...layout.rocks.map((rock) => away(rock, at) - rock.radius), 9);
      const score = -Math.abs(away(at, him) - rules.search) + 4 * Math.min(0, clear - 2.6);
      if (score <= bestScore) continue;
      best = at;
      bestScore = score;
    }
    her = { ...best, yaw: rand() * Math.PI * 2 };
    searching = 0;
  }

  function bump(him: ButterflyState, tell: (news: TerritoryNews) => void) {
    for (const rock of layout.rocks) {
      const gap = away(rock, him);
      const least = rock.radius + 0.35;
      if (gap >= least || him.y > rock.height) continue;
      const nx = (him.x - rock.x) / Math.max(0.01, gap);
      const nz = (him.z - rock.z) / Math.max(0.01, gap);
      him.x = rock.x + nx * least;
      him.z = rock.z + nz * least;
      // Only a real knock counts. Sliding along the side of one does not.
      const into = -(Math.sin(him.yaw) * nx - Math.cos(him.yaw) * nz);
      if (into < 0.45 || him.speed < 2.5 || sinceBump < 0.9) continue;
      sinceBump = 0;
      him.speed *= 0.3;
      him.glide = 0;
      him.wobble = Math.cos(him.yaw) * nx + Math.sin(him.yaw) * nz > 0 ? 1 : -1;
      him.energy = Math.max(0, him.energy - rules.bumpCost);
      tell({ type: 'bumped' });
    }
  }

  return {
    state,
    get pace() {
      const stiff = rules.slowest + (1 - rules.slowest) * ramp(warmth, 6, 55);
      return stiff * (1 + (rules.hotPace - 1) * heat);
    },
    get height() {
      return 1 + (rules.hotHeight - 1) * heat;
    },
    spar(dt, him, tell) {
      if (rival?.part !== 'sparring') return false;
      clock += dt;
      const t = Math.min(1, clock / SPAR_TIME);
      turn += (5 + 5 * Math.sin(Math.PI * t)) * dt;
      const wide = 0.85 - 0.3 * Math.sin(Math.PI * t);
      const up = SPAR_RISE * Math.sin((Math.PI * Math.min(1, t * 1.06)) / 2) * (1 - ramp(t, 0.74, 1));
      him.x = centre.x + Math.cos(turn) * wide;
      him.z = centre.z + Math.sin(turn) * wide;
      him.y = centre.y + up;
      rival.x = centre.x - Math.cos(turn) * wide;
      rival.z = centre.z - Math.sin(turn) * wide;
      rival.y = him.y + 0.25;
      rival.yaw = turn;
      rival.turnRate = 3;
      him.speed = 2;
      if (t < 1) return true;
      rival.part = 'leaving';
      rival.yaw = Math.atan2(-Math.cos(turn), Math.sin(turn));
      clock = 0;
      seenOff += 1;
      warmth = Math.max(0, warmth - rules.sparCost);
      tell({ type: 'seen_off', left: rules.rivals - seenOff });
      return true;
    },
    step(dt, him, resting, tell) {
      sinceBump += dt;
      // The rest of the cloud goes once the last of them has gone.
      if (act === 'hot') heat = Math.min(1, heat + dt / HEAT_TIME);
      age += dt;
      light.step(dt, rules.size, 0, Math.max(ramp(heat, 0, 0.7), 1 - ramp(age, 0, CLOUD_TIME)));
      sun = light.at(him.x, him.z);
      if (act === 'hot') {
        warmth = Math.min(100, warmth + 14 * dt);
      } else if (resting) {
        const rate = resting.rock ? rules.bask : rules.bask * 0.4;
        warmth += (rate * sun - (resting.rock ? 0.5 : 1.5) * (1 - sun)) * dt;
      } else warmth -= (rules.airSun + (rules.airShade - rules.airSun) * (1 - sun)) * dt;
      warmth = Math.max(0, Math.min(100, warmth));
      if (warmth > COLD + 12) warned = false;
      else if (act === 'cool' && warmth < COLD && !warned && !resting) {
        warned = true;
        tell({ type: 'chilled' });
      }

      if (rival?.part !== 'sparring') clock += dt;
      if (act === 'hot') {
        if (rival) leave(dt);
        if (!her) hideHer(him);
        searching += dt;
        if (him.mode === 'flying') bump(him, tell);
        return;
      }
      if (rival?.part === 'leaving') {
        leave(dt);
        if (seenOff >= rules.rivals) {
          act = 'hot';
          tell({ type: 'heat' });
        }
        return;
      }
      if (!rival) {
        // He gets a chance to warm up before the next one comes, but not for ever.
        nextRival -= dt * (warmth > READY ? 2.5 : resting ? 0.35 : 0.8);
        if (nextRival > 0) return;
        arrive(him);
        tell({ type: 'rival_near' });
        return;
      }
      patrol(dt);
      if (resting || dash > 0 || away(rival, him) > MEET) return;
      if (warmth < FIT) {
        dash = DASH;
        tell({ type: 'outflown' });
        return;
      }
      rival.part = 'sparring';
      clock = 0;
      centre = { x: (him.x + rival.x) / 2, y: him.y, z: (him.z + rival.z) / 2 };
      turn = Math.atan2(him.z - centre.z, him.x - centre.x);
      him.glide = 0;
      him.glideBank = 0;
      him.turnRate = 0;
      tell({ type: 'sparring' });
    },
  };
}

function away(a: Readonly<{ x: number; z: number }>, b: Readonly<{ x: number; z: number }>): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
