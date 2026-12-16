// A low, close camera that follows the caterpillar, like a macro lens held
// just above the grass. It eases towards where it wants to be, so turns feel smooth.

import { PerspectiveCamera, Vector3 } from 'three';
import type { Caterpillar } from './caterpillar';

/**
 * Upper limit on the vertical field of view, in degrees.
 * A phone is very tall, and a wide vertical angle would be mostly empty sky.
 */
const MAX_VERTICAL_FOV = 58;

/**
 * Upper limit on the horizontal field of view, in degrees.
 * Narrower than a normal game camera, so the caterpillar fills the picture
 * the way it would through a macro lens.
 */
const MAX_HORIZONTAL_FOV = 46;

/** How far behind the head the camera sits when the body is straight. */
const BACK = 5.6;

/** How high the camera is above the ground. Low, but high enough to look down a little. */
const HEIGHT = 1.35;

/** Extra distance per unit the tail sticks out sideways, so a bend stays on screen. */
const REACH_BACK = 2.6;
const REACH_HEIGHT = 0.35;

/** Look just in front of the head, so the nose stays in the picture. */
const LOOK_AHEAD = 0.4;
const LOOK_HEIGHT = 0.32;

/** Higher means the camera catches up faster. */
const CATCH_UP = 6.5;

export type FollowCamera = {
  camera: PerspectiveCamera;
  resize(width: number, height: number): void;
  /** Jump straight into place. Used once at the start, so it does not fly in. */
  snap(caterpillar: Caterpillar): void;
  update(dt: number, caterpillar: Caterpillar): void;
};

export function createFollowCamera(): FollowCamera {
  const camera = new PerspectiveCamera(40, 1, 0.08, 80);
  const desired = new Vector3();
  const look = new Vector3();
  const smoothedLook = new Vector3();

  function aim(caterpillar: Caterpillar, dt: number | null) {
    const yaw = caterpillar.getYaw();
    const forwardX = Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const head = caterpillar.position;

    // A straight caterpillar is seen from close up. A bent one sticks out
    // sideways, so the camera steps back until the tail is on the screen again.
    const reach = caterpillar.getSideReach();
    const back = BACK + reach * REACH_BACK;
    const height = HEIGHT + reach * REACH_HEIGHT;
    desired.set(head.x - forwardX * back, height, head.z - forwardZ * back);
    // Look along the direction the head is facing, not at the bent body.
    // If the camera stared at the curve, "forwards" on the stick would
    // keep turning the caterpillar in a circle.
    look.set(head.x + forwardX * LOOK_AHEAD, LOOK_HEIGHT, head.z + forwardZ * LOOK_AHEAD);

    if (dt === null) {
      camera.position.copy(desired);
      smoothedLook.copy(look);
    } else {
      const t = 1 - Math.exp(-CATCH_UP * dt);
      camera.position.lerp(desired, t);
      smoothedLook.lerp(look, t);
    }

    camera.lookAt(smoothedLook);
  }

  return {
    camera,
    resize(width, height) {
      const aspect = width / Math.max(1, height);
      const maxVertical = (MAX_VERTICAL_FOV * Math.PI) / 180;
      const maxHorizontal = (MAX_HORIZONTAL_FOV * Math.PI) / 180;
      // On a tall phone, the vertical limit bites first (otherwise the picture
      // is a tall fisheye of sky). On a wide monitor, the horizontal limit
      // bites first, so the caterpillar does not shrink away.
      const verticalFromWidth = 2 * Math.atan(Math.tan(maxHorizontal / 2) / aspect);
      const vertical = Math.min(maxVertical, verticalFromWidth);
      camera.aspect = aspect;
      camera.fov = (vertical * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    snap(caterpillar) {
      aim(caterpillar, null);
    },
    update(dt, caterpillar) {
      aim(caterpillar, dt);
    },
  };
}
