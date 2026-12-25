// Eggs let fall into the grass. She does not stick them to a plant: each one
// drops from where she is, keeps some of her speed and drifts on the breeze. It
// counts if it lands in a patch of the right grass that still has room for one.
// Pure rules, like flight.ts.

import type { ScatterRules } from '../data/species';
import type { Place } from './scent';

/** A patch of the right grass. */
export interface GrassPatch extends Place {
  id: string;
  radius: number;
}

export interface PatchState extends GrassPatch {
  /** Eggs that have landed here and count. */
  eggs: number;
}

export interface FallingEgg extends Place {
  id: number;
  y: number;
  /** 0 as it leaves her, 1 as it lands. */
  fallen: number;
  lands: Readonly<Place>;
}

export interface ScatterState {
  readonly patches: readonly Readonly<PatchState>[];
  readonly falling: readonly Readonly<FallingEgg>[];
  /** Where an egg let go now would land. */
  readonly aim: Readonly<Place>;
  /** The patch it would land in, if that patch still needs one. */
  readonly over: Readonly<PatchState> | null;
  /** The breeze over the grass, in units per second. */
  readonly breeze: Readonly<Place>;
  /** Eggs wanted from any one patch. */
  readonly perPatch: number;
}

export interface LandedEgg extends Place {
  /** `sown` is a patch that already had its share. */
  where: 'counted' | 'sown' | 'lost';
  /** How many more this patch needs. */
  left: number;
}

/** What it needs to know of her to tell where an egg will land. */
export type EggLayer = Readonly<Place & { y: number; yaw: number; speed: number }>;

export interface Scatter {
  readonly state: ScatterState;
  /** Lets one egg go. False if she has only just let go of the last. */
  drop(from: EggLayer): boolean;
  /** Moves the air and the eggs on, and tells of any that land. */
  update(dt: number, from: EggLayer): LandedEgg[];
  /** The nearest patch that still needs an egg. */
  nearest(from: Readonly<Place>): Readonly<PatchState> | null;
}

/** Slower than a real fall, so that the eye can follow it, but always under a second. */
const PULL = 8.3;
/** One at a time, as she does. */
const NEXT_EGG = 0.3;
const BREEZE = 1.3;

export function createScatter(
  { perPatch }: ScatterRules,
  spots: readonly Readonly<GrassPatch>[],
  rand: () => number,
): Scatter {
  const patches: PatchState[] = spots.map((spot) => ({ ...spot, eggs: 0 }));
  const falling: (FallingEgg & { from: Place & { y: number }; time: number })[] = [];
  const aim: Place = { x: 0, z: 0 };
  const breeze: Place = { x: 0, z: 0 };
  let over: PatchState | null = null;
  let wait = 0;
  let count = 0;
  let clock = 0;
  const blowsTo = rand() * Math.PI * 2;
  const turn = rand() * Math.PI * 2;

  function blow() {
    // It swings slowly from side to side, and swells and dies.
    const angle = blowsTo + 0.6 * Math.sin(clock * 0.07 + turn);
    const strength = BREEZE * (1 + 0.3 * Math.sin(clock * 0.23 + 2 * turn));
    breeze.x = Math.cos(angle) * strength;
    breeze.z = Math.sin(angle) * strength;
  }
  blow();

  const fallTime = (height: number) => Math.sqrt((2 * Math.max(0.1, height)) / PULL);

  function landing(from: EggLayer, out: Place): Place {
    const time = fallTime(from.y);
    out.x = from.x + (Math.sin(from.yaw) * from.speed + breeze.x) * time;
    out.z = from.z + (-Math.cos(from.yaw) * from.speed + breeze.z) * time;
    return out;
  }

  const patchAt = (place: Readonly<Place>) =>
    patches.find((patch) => between(patch, place) <= patch.radius) ?? null;

  /** Eggs on their way down count already, or she would be told to waste one. */
  function wanted(patch: PatchState) {
    const coming = falling.filter((egg) => between(patch, egg.lands) <= patch.radius).length;
    return Math.max(0, perPatch - patch.eggs - coming);
  }

  function look(from: EggLayer) {
    const patch = patchAt(landing(from, aim));
    over = patch && wanted(patch) > 0 ? patch : null;
  }

  return {
    state: {
      patches,
      falling,
      aim,
      breeze,
      perPatch,
      get over() {
        return over;
      },
    },
    drop(from) {
      if (wait > 0) return false;
      wait = NEXT_EGG;
      const { x, y, z } = from;
      falling.push({
        id: count++,
        x,
        y,
        z,
        fallen: 0,
        from: { x, y, z },
        time: fallTime(y),
        lands: landing(from, { x: 0, z: 0 }),
      });
      look(from);
      return true;
    },
    update(dt, from) {
      clock += dt;
      wait = Math.max(0, wait - dt);
      blow();
      const landed: LandedEgg[] = [];
      for (const egg of falling) {
        egg.fallen = Math.min(1, egg.fallen + dt / egg.time);
        egg.x = egg.from.x + (egg.lands.x - egg.from.x) * egg.fallen;
        egg.z = egg.from.z + (egg.lands.z - egg.from.z) * egg.fallen;
        egg.y = egg.from.y * (1 - egg.fallen ** 2);
        if (egg.fallen < 1) continue;
        const patch = patchAt(egg.lands);
        const counted = patch !== null && patch.eggs < perPatch;
        if (counted) patch.eggs += 1;
        landed.push({
          ...egg.lands,
          where: counted ? 'counted' : patch ? 'sown' : 'lost',
          left: patch ? perPatch - patch.eggs : 0,
        });
      }
      for (let i = falling.length - 1; i >= 0; i--) if (falling[i].fallen >= 1) falling.splice(i, 1);
      look(from);
      return landed;
    },
    nearest(from) {
      let best: PatchState | null = null;
      for (const patch of patches) {
        if (wanted(patch) === 0) continue;
        if (!best || between(patch, from) < between(best, from)) best = patch;
      }
      return best;
    },
  };
}

function between(a: Readonly<Place>, b: Readonly<Place>): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
