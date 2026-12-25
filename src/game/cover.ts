// Whether a point is under a fern or fallen leaf, and how much of the whole
// caterpillar is. Pure rules, like the rest of src/game.

import { OAK_OPENING_HALF_WIDTH, type ShelterInstance } from './worldLayout';

/** From this much of the body under cover, it looks hidden as well as being hidden. */
export const WELL_COVERED = 0.8;

export function isUnder(
  shelter: ShelterInstance,
  x: number,
  z: number,
  /** Extra reach past the rim. */
  grace = 0,
): boolean {
  const dx = x - shelter.x;
  const dz = z - shelter.z;
  if (Math.hypot(dx, dz) > shelter.coverRadius + grace) return false;
  if (shelter.kind !== 'oak_leaf') return true;
  // The closed ends block entry even when Hide grants extra reach.
  const across = dx * Math.cos(shelter.rotation) - dz * Math.sin(shelter.rotation);
  return Math.abs(across) <= OAK_OPENING_HALF_WIDTH + grace;
}

/** Share of the body under any one shelter, from 0 to 1. The points run from head to tail. */
export function coverOf(
  shelters: readonly ShelterInstance[],
  body: readonly { x: number; z: number }[],
): number {
  let best = 0;
  for (const shelter of shelters) {
    let under = 0;
    for (const point of body) if (isUnder(shelter, point.x, point.z)) under += 1;
    best = Math.max(best, under);
  }
  return body.length > 0 ? best / body.length : 0;
}
