// Where the camera stands when the player takes a photo. The moment is frozen,
// and the camera swings round the subject on the end of a line.

import { MathUtils, PerspectiveCamera, type Vector3 } from 'three';

export interface PhotoSubject {
  /** The middle of the animal. */
  centre: Vector3;
  /** Which way it faces: 0 is world -Z, and positive turns towards +X. */
  yaw: number;
  /** Its length or wingspan, in world units. */
  size: number;
}

/** Something that could stand between the camera and the subject, seen from above. */
export interface Obstacle {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface Viewfinder {
  readonly camera: PerspectiveCamera;
  /** Goes to a good first angle, on the side the player was already looking from. */
  aim(subject: PhotoSubject, eye: Vector3, obstacles: readonly Obstacle[], gladeRadius: number): void;
  /** Turns round the subject, and rises over it, in radians. */
  swing(turn: number, rise: number): void;
  /** From 0 (whole scene) to 1 (as close as it goes). */
  setZoom(zoom: number): void;
  readonly zoom: number;
  /** Fits the view so that `frame` holds exactly what the photo will. */
  fit(width: number, height: number, frame: { x: number; y: number; size: number }): void;
  /** The photo's own square camera, from where this one stands. */
  square(): PerspectiveCamera;
  /** How far away the subject is. */
  readonly distance: number;
}

/** A portrait lens: the background stays large, and the animal undistorted. */
const FIELD = 32;
const NEAREST = 0.95;
const FURTHEST = 3.6;
const FIRST_ZOOM = 0.62;
const FIRST_PITCH = 0.3;
const LOWEST = 0.14;
const STEEPEST = 1.36;

/** Angles worth trying first, away from straight in front of the face, best first. */
const VIEWS = [0.75, 1.35, 2.2];

/** The compass direction to stand in, so that the face shows and little is in the way. */
export function bestBearing(
  subject: PhotoSubject,
  distance: number,
  eye: { x: number; z: number },
  obstacles: readonly Obstacle[],
  gladeRadius: number,
): number {
  const { centre } = subject;
  const ahead = Math.atan2(Math.sin(subject.yaw), -Math.cos(subject.yaw));
  const from = Math.atan2(eye.x - centre.x, eye.z - centre.z);
  let best = ahead;
  let lowest = Infinity;
  VIEWS.forEach((view, rank) => {
    for (const side of [-1, 1]) {
      const bearing = ahead + side * view;
      const x = centre.x + Math.sin(bearing) * distance;
      const z = centre.z + Math.cos(bearing) * distance;
      let cost = rank * 0.8 + Math.abs(angleBetween(bearing, from)) * 0.25;
      cost += Math.max(0, Math.hypot(x, z) - gladeRadius) * 2;
      for (const thing of obstacles) {
        if (thing.height < centre.y - 0.3) continue;
        // One it is already under would be in the way from everywhere.
        if (Math.hypot(thing.x - centre.x, thing.z - centre.z) < thing.radius) continue;
        cost += blocks(centre, x, z, thing) ? 3 : 0;
      }
      if (cost < lowest) [lowest, best] = [cost, bearing];
    }
  });
  return best;
}

function blocks(from: { x: number; z: number }, x: number, z: number, thing: Obstacle): boolean {
  const dx = x - from.x;
  const dz = z - from.z;
  const along = ((thing.x - from.x) * dx + (thing.z - from.z) * dz) / (dx * dx + dz * dz);
  const t = MathUtils.clamp(along, 0, 1);
  return Math.hypot(from.x + dx * t - thing.x, from.z + dz * t - thing.z) < thing.radius;
}

export function createViewfinder(): Viewfinder {
  const camera = new PerspectiveCamera(FIELD, 1, 0.06, 90);
  let subject: PhotoSubject | null = null;
  let bearing = 0;
  let pitch = FIRST_PITCH;
  let zoom = FIRST_ZOOM;
  let distance = 1;

  function place() {
    if (!subject) return;
    const { centre, size } = subject;
    distance = size * MathUtils.lerp(FURTHEST, NEAREST, zoom);
    // Never through the ground, however low the player drags.
    const lowest = Math.asin(MathUtils.clamp((LOWEST - centre.y) / distance, -0.95, 0.95));
    pitch = MathUtils.clamp(pitch, Math.max(lowest, -0.7), STEEPEST);
    camera.position.set(
      centre.x + Math.sin(bearing) * Math.cos(pitch) * distance,
      centre.y + Math.sin(pitch) * distance,
      centre.z + Math.cos(bearing) * Math.cos(pitch) * distance,
    );
    camera.lookAt(centre);
    camera.updateMatrixWorld();
  }

  return {
    camera,
    get zoom() {
      return zoom;
    },
    get distance() {
      return distance;
    },
    aim(next, eye, obstacles, gladeRadius) {
      subject = { ...next, centre: next.centre.clone() };
      zoom = FIRST_ZOOM;
      pitch = FIRST_PITCH;
      place();
      bearing = bestBearing(subject, distance, eye, obstacles, gladeRadius);
      place();
    },
    swing(turn, rise) {
      bearing += turn;
      pitch += rise;
      place();
    },
    setZoom(next) {
      zoom = MathUtils.clamp(next, 0, 1);
      place();
    },
    fit(width, height, frame) {
      const half = Math.tan(MathUtils.degToRad(FIELD / 2));
      camera.fov = MathUtils.radToDeg(2 * Math.atan((half * height) / frame.size));
      camera.aspect = width / height;
      // The frame need not be in the middle of the screen, but its middle is the
      // middle of the photo.
      camera.setViewOffset(width, height, width / 2 - frame.x, height / 2 - frame.y, width, height);
    },
    square() {
      const photo = new PerspectiveCamera(FIELD, 1, camera.near, camera.far);
      photo.position.copy(camera.position);
      photo.quaternion.copy(camera.quaternion);
      photo.updateMatrixWorld();
      return photo;
    },
  };
}

function angleBetween(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}
