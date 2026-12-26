// Pools of sunlight that drift over the ground on a cloudy day. The rules and the
// picture read the same few circles, so what looks sunny is sunny. Pure rules: no
// Three.js and no page.

import { mulberry32 } from './worldLayout';

export interface SunPool {
  x: number;
  z: number;
  /** Nothing at all while it is 0. */
  radius: number;
}

export interface SunlightRules {
  /** How many are always there, and how many more there can be while the weather is kind. */
  pools: number;
  extra: number;
  /** World units per second. */
  drift: number;
}

export interface Sunlight {
  readonly pools: readonly Readonly<SunPool>[];
  /** From broken cloud (0) to a clear sky (1). */
  readonly clear: number;
  /** How much sun falls here, from none (0) to all of it (1). */
  at(x: number, z: number): number;
  /** The way to the nearest pool, a little inside its edge. Null under a clear sky. */
  nearest(x: number, z: number): { x: number; z: number } | null;
  /** `size` is the radius of the main ones, and `more` that of the extra ones. */
  step(dt: number, size: number, more: number, clear: number): void;
}

/** The most the picture can draw. */
export const MOST_POOLS = 10;
/** The edge is soft for this far on either side. */
export const SOFT_IN = 0.9;
export const SOFT_OUT = 0.4;

/** `reach` is how far the ground goes in every direction from the middle. */
export function createSunlight(rules: SunlightRules, reach: number, seed: number): Sunlight {
  const rand = mulberry32(seed ^ 0x50b1);
  const count = Math.min(MOST_POOLS, rules.pools + rules.extra);
  const bearing = rand() * Math.PI * 2;
  const windX = Math.cos(bearing);
  const windZ = Math.sin(bearing);
  /** Far enough out to be gone from the ground before it comes round again. */
  const end = reach + 7;
  let clear = 0;

  const tracks = Array.from({ length: count }, (_, i) => {
    const extra = i >= rules.pools;
    const group = extra ? rules.extra : rules.pools;
    const place = extra ? i - rules.pools + 0.5 : i;
    return {
      extra,
      // Evenly along the wind, so that one is never far behind another. The first begins in the middle.
      along: wrap((place / group) * 2 * end),
      across: i === 0 ? 0 : (rand() - 0.5) * 2 * reach * 0.62,
      pool: { x: 0, z: 0, radius: 0 } as SunPool,
    };
  });

  function wrap(along: number) {
    return along > end ? along - 2 * end : along;
  }

  function place() {
    for (const { along, across, pool } of tracks) {
      pool.x = windX * along - windZ * across;
      pool.z = windZ * along + windX * across;
    }
  }
  place();

  return {
    pools: tracks.map(({ pool }) => pool),
    get clear() {
      return clear;
    },
    at(x, z) {
      let sun = clear;
      for (const { pool } of tracks) {
        if (pool.radius <= 0) continue;
        const from = pool.radius - SOFT_IN;
        const t = (Math.hypot(x - pool.x, z - pool.z) - from) / (SOFT_IN + SOFT_OUT);
        const soft = Math.max(0, Math.min(1, t));
        sun = Math.max(sun, 1 - soft * soft * (3 - 2 * soft));
      }
      return sun;
    },
    nearest(x, z) {
      if (clear > 0.5) return null;
      let best: { x: number; z: number } | null = null;
      let least = Infinity;
      for (const { pool } of tracks) {
        const away = Math.hypot(pool.x - x, pool.z - z);
        // One that is leaving is no use to anybody.
        if (pool.radius < 1.5 || Math.hypot(pool.x, pool.z) > reach) continue;
        const gap = away - pool.radius;
        if (gap >= least) continue;
        least = gap;
        const inside = Math.max(0, Math.min(1, (pool.radius - 1.5) / Math.max(0.01, away)));
        best = { x: pool.x + (x - pool.x) * inside, z: pool.z + (z - pool.z) * inside };
      }
      return best;
    },
    step(dt, size, more, nextClear) {
      clear = nextClear;
      for (const track of tracks) {
        track.along += rules.drift * dt;
        if (track.along > end) {
          track.along -= 2 * end;
          // Another way across each time.
          track.across = (rand() - 0.5) * 2 * reach * 0.62;
        }
        // They come and go at the edges, and never all at once.
        const near = Math.min(1, (end - Math.abs(track.along)) / 5);
        track.pool.radius = (track.extra ? more : size) * near;
      }
      place();
    },
  };
}
