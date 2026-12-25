// The last walk of a caterpillar that pupates loose on the ground: a smooth
// curve into the moss beside a stem, ending side on to it. Pure rules.

import type { ClimbPoint } from './climb';
import type { PupationStem } from './worldLayout';

/** How far from the middle of the stem the chrysalis lies. */
export const MOSS_OUT = 0.62;
/** Half the length of the chrysalis. The head comes to rest this far past its middle. */
export const CASE_HALF = 0.47;
const STEPS = 32;

export interface Burrow {
  /** Which side of the stem it lies on: radians from +X towards +Z. */
  readonly side: number;
  /** Which way round the stem its head points: 1 from +X towards +Z, or -1. */
  readonly turn: 1 | -1;
  readonly length: number;
  at(distance: number, out: ClimbPoint): void;
}

export function planBurrow(
  stem: Readonly<PupationStem>,
  start: Readonly<{ x: number; z: number; yaw: number }>,
): Burrow {
  // The start may be the caterpillar itself, which the walk goes on to move.
  const from = { x: start.x, z: start.z };
  const side = Math.atan2(start.z - stem.z, start.x - stem.x);
  const headX = Math.sin(start.yaw);
  const headZ = -Math.cos(start.yaw);
  const turn = headX * -Math.sin(side) + headZ * Math.cos(side) < 0 ? -1 : 1;
  const alongX = -Math.sin(side) * turn;
  const alongZ = Math.cos(side) * turn;
  const endX = stem.x + Math.cos(side) * MOSS_OUT + alongX * CASE_HALF;
  const endZ = stem.z + Math.sin(side) * MOSS_OUT + alongZ * CASE_HALF;
  const gap = Math.hypot(endX - from.x, endZ - from.z);
  const reach = 0.5 * gap;
  // It comes round in a wide sweep, for its body to follow without a kink.
  const sweep = Math.max(0.75, 0.9 * gap);

  const points: { x: number; z: number; s: number }[] = [];
  let length = 0;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    const x = a * from.x + b * (from.x + headX * reach) + c * (endX - alongX * sweep) + d * endX;
    const z = a * from.z + b * (from.z + headZ * reach) + c * (endZ - alongZ * sweep) + d * endZ;
    const last = points[points.length - 1];
    if (last) length += Math.hypot(x - last.x, z - last.z);
    points.push({ x, z, s: length });
  }

  return {
    side,
    turn,
    length,
    at(distance, out) {
      const s = Math.max(0, Math.min(length, distance));
      let i = 1;
      while (i < STEPS && points[i].s < s) i++;
      const a = points[i - 1];
      const b = points[i];
      const t = (s - a.s) / Math.max(1e-6, b.s - a.s);
      out.x = a.x + (b.x - a.x) * t;
      out.y = 0;
      out.z = a.z + (b.z - a.z) * t;
      out.yaw = Math.atan2(b.x - a.x, -(b.z - a.z));
    },
  };
}
