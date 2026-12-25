// The caterpillar's last walk: from wherever it reached the stem, up the side it
// arrived at, in one curve with no corner in it. The body follows the head's
// path, so any corner here would show as a crease.
// Pure rules: no Three.js and no page.

import type { PupationStem } from './worldLayout';

export interface ClimbPoint {
  x: number;
  y: number;
  z: number;
  /** Heading, by the same rule as the caterpillar's: 0 faces -Z. */
  yaw: number;
}

export interface Climb {
  /** Which side of the stem it goes up: radians from +X towards +Z. */
  readonly side: number;
  readonly length: number;
  /** Writes the point this far along the path. */
  at(distance: number, out: ClimbPoint): void;
}

/** Height at which the curve off the ground has become the straight climb. */
export const UPRIGHT_AT = 0.7;
/** A twig grows from the -X side, low enough to be in the way. */
const TWIG_SIDE = Math.PI;
const TWIG_ROOM = 0.8;
/** How far round it slides when it met the stem at a glancing angle. */
const GLANCE = 0.7;
const STEPS = 48;

export function planClimb(
  stem: Readonly<Pick<PupationStem, 'x' | 'z' | 'solidRadius'>>,
  start: Readonly<{ x: number; z: number; yaw: number }>,
  top: number,
  /** The woody stem has a twig in the way on one side. A grass stem has none. */
  hasTwig = true,
): Climb {
  // The start may be the caterpillar itself, which the climb goes on to move.
  const startYaw = start.yaw;
  const arrived = Math.atan2(start.z - stem.z, start.x - stem.x);
  const headingX = Math.sin(startYaw);
  const headingZ = -Math.cos(startYaw);
  // Carry on round the way it was already going, rather than turn on the spot.
  const glance = headingX * -Math.sin(arrived) + headingZ * Math.cos(arrived);
  let side = arrived + glance * GLANCE;
  const fromTwig = wrap(side - TWIG_SIDE);
  if (hasTwig && Math.abs(fromTwig) < TWIG_ROOM) {
    side = TWIG_SIDE + (fromTwig < 0 ? -TWIG_ROOM : TWIG_ROOM);
  }
  side = wrap(side);

  const footX = stem.x + Math.cos(side) * stem.solidRadius;
  const footZ = stem.z + Math.sin(side) * stem.solidRadius;
  const inward = Math.atan2(-Math.cos(side), Math.sin(side));
  const turn = wrap(inward - startYaw);
  // Leaves along its own heading, and arrives going straight up the bark.
  const reach = 0.55 * Math.hypot(start.x - footX, start.z - footZ);
  const leaveX = start.x + headingX * reach;
  const leaveZ = start.z + headingZ * reach;

  const points: { x: number; y: number; z: number; s: number }[] = [];
  let length = 0;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    const x = a * start.x + b * leaveX + (c + d) * footX;
    const z = a * start.z + b * leaveZ + (c + d) * footZ;
    const y = c * UPRIGHT_AT * 0.25 + d * UPRIGHT_AT;
    const last = points[points.length - 1];
    if (last) length += Math.hypot(x - last.x, y - last.y, z - last.z);
    points.push({ x, y, z, s: length });
  }
  const curve = length;

  return {
    side,
    length: curve + top - UPRIGHT_AT,
    at(distance, out) {
      const s = Math.max(0, distance);
      const share = Math.min(1, s / curve);
      out.yaw = startYaw + turn * share * share * (3 - 2 * share);
      if (s >= curve) {
        out.x = footX;
        out.y = Math.min(top, UPRIGHT_AT + s - curve);
        out.z = footZ;
        return;
      }
      let i = 1;
      while (points[i].s < s) i++;
      const from = points[i - 1];
      const to = points[i];
      const t = (s - from.s) / Math.max(1e-6, to.s - from.s);
      out.x = from.x + (to.x - from.x) * t;
      out.y = from.y + (to.y - from.y) * t;
      out.z = from.z + (to.z - from.z) * t;
    },
  };
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
