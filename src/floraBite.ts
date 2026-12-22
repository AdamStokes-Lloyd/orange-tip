// Shared bite-point layout for host plants. Flora builds the bowed fruiting
// stems from these offsets, and the caterpillar pose aims at the same tips.
// Kept free of Three.js so layout and reach can be checked in unit tests.

import type { PlantInstance } from './game/worldLayout';

export interface BitePoint {
  x: number;
  y: number;
  z: number;
}

/**
 * Local tips of the three low fruiting stems, in plant space before
 * `plant.rotation`. Heights sit at hatchling mouth reach after a modest
 * front-segment lift; reaches hang the pods into the feeding ring so the
 * first bite can meet a pod without a body-length stretch.
 */
export const HOST_FRUIT_STEMS = [
  { angle: 0.42, reach: 0.7, height: 0.38 },
  { angle: 0.42 + (Math.PI * 2) / 3, reach: 0.68, height: 0.36 },
  { angle: 0.42 + (Math.PI * 4) / 3, reach: 0.72, height: 0.39 },
] as const;

const LOCAL_TIP: BitePoint = { x: 0, y: 0, z: 0 };
const WORLD_SCRATCH: BitePoint = { x: 0, y: 0, z: 0 };

export function hostFruitLocalTip(index: number): BitePoint {
  const stem = HOST_FRUIT_STEMS[index] ?? HOST_FRUIT_STEMS[0];
  LOCAL_TIP.x = Math.cos(stem.angle) * stem.reach;
  LOCAL_TIP.y = stem.height;
  LOCAL_TIP.z = Math.sin(stem.angle) * stem.reach;
  return LOCAL_TIP;
}

/** Three.js Y-rotation: local (x, z) into world XZ around the plant. */
export function rotatePlantLocal(
  plant: Pick<PlantInstance, 'x' | 'z' | 'rotation'>,
  localX: number,
  localZ: number,
  out: { x: number; z: number },
): { x: number; z: number } {
  const c = Math.cos(plant.rotation);
  const s = Math.sin(plant.rotation);
  out.x = plant.x + localX * c + localZ * s;
  out.z = plant.z - localX * s + localZ * c;
  return out;
}

export function writeHostFruitWorldTip(
  plant: PlantInstance,
  index: number,
  out: BitePoint,
): void {
  const local = hostFruitLocalTip(index);
  rotatePlantLocal(plant, local.x, local.z, out);
  out.y = local.y;
}

export function nearestHostBiteIndexFromMask(
  plant: PlantInstance,
  fromX: number,
  fromZ: number,
  visible: readonly boolean[],
): number {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < HOST_FRUIT_STEMS.length; i++) {
    if (!visible[i]) continue;
    writeHostFruitWorldTip(plant, i, WORLD_SCRATCH);
    const dist = Math.hypot(WORLD_SCRATCH.x - fromX, WORLD_SCRATCH.z - fromZ);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

export function hostBiteWorldPoint(plant: PlantInstance): BitePoint | null {
  if (!plant.isHost || plant.bitesRemaining <= 0) return null;
  const point = { x: 0, y: 0, z: 0 };
  writeHostFruitWorldTip(plant, Math.max(0, plant.bitesRemaining - 1), point);
  return point;
}
