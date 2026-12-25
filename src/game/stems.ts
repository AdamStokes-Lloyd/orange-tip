// The tall grass that can be climbed: how each stem stands and bends, the leaves
// up it, and where a caterpillar holding on to it is. The drawing uses the same
// numbers, so the body never leaves the stem. Pure rules: no Three.js, no page.

import type { NightRules } from '../data/species';
import { mulberry32, type WorldLayout } from './worldLayout';

export interface StemLeaf {
  /** How far up the stem it grows. */
  height: number;
  /** Which side it grows on: radians from +X towards +Z. */
  side: number;
  length: number;
  bitesTotal: number;
  bitesLeft: number;
}

export interface GrassStem {
  /** The tuft it grows from. */
  plantId: string;
  x: number;
  z: number;
  height: number;
  leaves: StemLeaf[];
  /** How far its tip has leaned over. */
  bendX: number;
  bendZ: number;
  /** The lean it always comes back to. */
  restX: number;
  restZ: number;
  swayX: number;
  swayZ: number;
  phase: number;
}

/** A hold on a stem. */
export interface Grip {
  stem: number;
  height: number;
  /** Which side of the stem it is on: radians from +X towards +Z. */
  side: number;
  /** How far its feet are from the middle of the stem: more as it swings round. */
  out: number;
}

export interface Point {
  x: number;
  y: number;
  z: number;
}

export const STEM_RADIUS = 0.055;
/** The flower head. There is nothing to hold on to above its foot. */
export const HEAD_LENGTH = 0.75;
const SPRING = 26;
const DAMPING = 3.4;
/** How far a full-grown caterpillar at the very top pulls the tip over. */
const SAG = 0.62;

export function growStems(layout: WorldLayout, rules: NightRules): GrassStem[] {
  const rand = mulberry32(layout.seed ^ 0x57e3);
  return layout.plants
    .filter((plant) => plant.isHost)
    .map((plant, i) => {
      const [least, most] = rules.stemHeight;
      // The first one is short, so that the first climb is quick.
      const height = i === 0 ? least : least + (most - least) * rand();
      const lean = rand() * Math.PI * 2;
      const far = 0.12 + 0.24 * rand();
      const turn = rand() * Math.PI * 2;
      const first = height * 0.46;
      const last = height - HEAD_LENGTH - 0.25;
      const restX = Math.cos(lean) * far;
      const restZ = Math.sin(lean) * far;
      return {
        plantId: plant.id,
        x: plant.x,
        z: plant.z,
        height,
        leaves: Array.from({ length: rules.leaves }, (_, j) => ({
          height: first + ((last - first) * j) / Math.max(1, rules.leaves - 1),
          // Grass leaves grow on either side by turns.
          side: turn + j * Math.PI + (rand() - 0.5) * 0.7,
          length: 0.95 + 0.3 * rand(),
          bitesTotal: rules.leafBites,
          bitesLeft: rules.leafBites,
        })),
        bendX: restX,
        bendZ: restZ,
        restX,
        restZ,
        swayX: 0,
        swayZ: 0,
        phase: rand() * Math.PI * 2,
      };
    });
}

/** Moves every stem in the breeze, and lets a climber pull its own one over. */
export function swayStems(
  stems: readonly GrassStem[],
  dt: number,
  time: number,
  climber: { grip: Readonly<Grip>; scale: number } | null,
) {
  stems.forEach((stem, i) => {
    // A slow gust crosses the whole down, and each stem has a tremble of its own.
    const gust = 0.5 + 0.5 * Math.sin(time * 0.43 + stem.x * 0.11 + stem.z * 0.07);
    const breeze = 0.1 + 0.16 * gust;
    let goalX = stem.restX + breeze * Math.sin(time * 1.3 + stem.phase);
    let goalZ = stem.restZ + 0.6 * breeze * Math.sin(time * 1.7 + stem.phase * 1.7);
    if (climber && climber.grip.stem === i) {
      const pull = SAG * climber.scale * (climber.grip.height / stem.height) ** 2;
      goalX += Math.cos(climber.grip.side) * pull;
      goalZ += Math.sin(climber.grip.side) * pull;
    }
    stem.swayX += ((goalX - stem.bendX) * SPRING - stem.swayX * DAMPING) * dt;
    stem.swayZ += ((goalZ - stem.bendZ) * SPRING - stem.swayZ * DAMPING) * dt;
    stem.bendX += stem.swayX * dt;
    stem.bendZ += stem.swayZ * dt;
  });
}

/** The middle of the stem this far up it. */
export function alongStem(stem: Readonly<GrassStem>, height: number, out: Point): Point {
  const u = height / stem.height;
  const bend = u * u;
  out.x = stem.x + stem.bendX * bend;
  out.z = stem.z + stem.bendZ * bend;
  // A stem that leans over does not grow longer.
  const lean = (stem.bendX ** 2 + stem.bendZ ** 2) / stem.height;
  out.y = height - (2 / 3) * lean * u * u * u;
  return out;
}

/** Where its feet are, and in `normal` the way its back is facing. */
export function placeOnStem(stem: Readonly<GrassStem>, grip: Readonly<Grip>, at: Point, normal: Point) {
  alongStem(stem, grip.height, at);
  normal.x = Math.cos(grip.side);
  normal.y = 0;
  normal.z = Math.sin(grip.side);
  // Square to the stem where it leans.
  const slope = (2 * grip.height) / stem.height ** 2;
  normal.y = -(normal.x * stem.bendX + normal.z * stem.bendZ) * slope;
  const long = Math.hypot(normal.x, normal.y, normal.z);
  normal.x /= long;
  normal.y /= long;
  normal.z /= long;
  at.x += normal.x * grip.out;
  at.y += normal.y * grip.out;
  at.z += normal.z * grip.out;
}
