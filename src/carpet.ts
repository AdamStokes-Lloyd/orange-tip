// Open country is covered in small plants, far too many to draw at once. Only
// the clumps near the camera and in front of it are ever sent to be drawn.

import { Frustum, type InstancedMesh, Matrix4, type PerspectiveCamera, Sphere, Vector3 } from 'three';

/** One clump. The pattern repeats, so it stands at the nearest copy of this place. */
export interface Spot {
  x: number;
  z: number;
  turn: number;
  size: number;
  /** Which plant it is, once the kind of ground is known. */
  pick: number;
  /** Each has its own distance, so they never arrive as a line. */
  shy: number;
  shade: number;
}

export interface Circle {
  x: number;
  z: number;
  r: number;
}

/** No clump reaches further from its foot than this. */
const CLUMP = 1.6;
/** The pattern is ruled into this many squares each way, so that most of it can be passed over at once. */
const SQUARES = 16;
/** They fade in over this share of the distance. */
const FADE = 0.38;

export function scatterSpots(rand: () => number, count: number, tile: number): Spot[] {
  return Array.from({ length: count }, () => ({
    x: rand() * tile,
    z: rand() * tile,
    turn: rand() * Math.PI * 2,
    size: 0.7 + 0.75 * rand(),
    pick: rand(),
    shy: rand(),
    shade: 0.72 + 0.5 * rand(),
  }));
}

export function createCarpet<S extends Spot>(
  spots: readonly S[],
  tile: number,
  hollow: number,
  /** The shyest are drawn only this share of the way out. A low share thins the far ones. */
  least = 0.8,
) {
  const frustum = new Frustum();
  const clip = new Matrix4();
  const eye = new Vector3();
  const facing = new Vector3();
  const lastFacing = new Vector3();
  const bounds = new Sphere(new Vector3(), CLUMP);
  let lastX = Infinity;
  let lastZ = 0;
  let keepOff: readonly Circle[] = [];
  const near: Circle[] = [];

  const wide = tile / SQUARES;
  const column = (at: number) => Math.floor((((at % tile) + tile) % tile) / wide) % SQUARES;
  const home = Uint16Array.from(spots, ({ x, z }) => column(z) * SQUARES + column(x));
  const inSight = new Uint8Array(SQUARES * SQUARES);
  /** Marks the squares with anything in them to draw. The spots keep their order. */
  function lookOver(reach: number): void {
    const corner = wide * Math.SQRT1_2;
    // Two copies of one square could both be in reach, so every spot must be tried.
    if (reach + corner > tile / 2) {
      inSight.fill(1);
      return;
    }
    bounds.radius = CLUMP + corner;
    for (let i = 0; i < inSight.length; i++) {
      let x = ((i % SQUARES) + 0.5) * wide;
      let z = (Math.floor(i / SQUARES) + 0.5) * wide;
      x += tile * Math.round((eye.x - x) / tile);
      z += tile * Math.round((eye.z - z) / tile);
      bounds.center.set(x, 0.3, z);
      inSight[i] = Math.hypot(x - eye.x, z - eye.z) < reach + corner && frustum.intersectsSphere(bounds) ? 1 : 0;
    }
  }

  return {
    /** Nothing grows inside these. */
    setKeepOff(circles: readonly Circle[]) {
      keepOff = circles;
      lastX = Infinity;
    },
    /** Picks again on the next call, even if the camera has not moved. */
    stale() {
      lastX = Infinity;
    },
    /** Hands over every clump in view. Returns false if the camera has hardly moved since last time. */
    visit(
      camera: PerspectiveCamera,
      reach: number,
      lay: (spot: S, x: number, z: number, shown: number) => void,
    ): boolean {
      camera.getWorldPosition(eye);
      camera.getWorldDirection(facing);
      if (Math.hypot(eye.x - lastX, eye.z - lastZ) < 0.7 && facing.dot(lastFacing) > 0.9985) return false;
      lastX = eye.x;
      lastZ = eye.z;
      lastFacing.copy(facing);
      frustum.setFromProjectionMatrix(
        clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      near.length = 0;
      for (const item of keepOff) {
        if (Math.hypot(item.x - eye.x, item.z - eye.z) - item.r > reach) continue;
        bounds.center.set(item.x, 0.3, item.z);
        bounds.radius = CLUMP + item.r;
        if (frustum.intersectsSphere(bounds)) near.push(item);
      }
      lookOver(reach);
      bounds.radius = CLUMP;
      for (let i = 0; i < spots.length; i++) {
        if (!inSight[home[i]]) continue;
        const spot = spots[i];
        // The copy of this clump nearest to the camera.
        const x = spot.x + tile * Math.round((eye.x - spot.x) / tile);
        const z = spot.z + tile * Math.round((eye.z - spot.z) / tile);
        const away = Math.hypot(x - eye.x, z - eye.z);
        const limit = reach * (least + (1 - least) * spot.shy);
        if (away > limit) continue;
        if (Math.hypot(x, z) < hollow) continue;
        bounds.center.set(x, 0.3, z);
        if (!frustum.intersectsSphere(bounds)) continue;
        if (covered(x, z)) continue;
        lay(spot, x, z, Math.min(1, (limit - away) / (reach * FADE)));
      }
      return true;
    },
  };

  function covered(x: number, z: number) {
    for (const item of near) {
      if ((item.x - x) ** 2 + (item.z - z) ** 2 < item.r ** 2) return true;
    }
    return false;
  }
}

/** Sends only the part in use, as this happens many times a second in flight. */
export function sendInstances(mesh: InstancedMesh, count: number, ...names: string[]) {
  mesh.count = count;
  const lists = [mesh.instanceMatrix, mesh.instanceColor];
  for (const name of names) lists.push(mesh.geometry.getAttribute(name) as typeof mesh.instanceMatrix);
  for (const list of lists) {
    if (!list) continue;
    list.clearUpdateRanges();
    list.addUpdateRange(0, count * list.itemSize);
    list.needsUpdate = true;
  }
}
