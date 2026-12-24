// Flies behind the butterfly. Unlike the caterpillar's camera it always comes
// round to her heading, so her left wing is always on the left of the screen.

import { type PerspectiveCamera, Vector3 } from 'three';
import type { ButterflyState, FlightPhase } from './game/flight';

const BACK = 5;
const GLIDE_BACK = 6.3;
const REST_BACK = 3.5;
const REST_RISE = 1.15;
const REST_DROP = 0.1;
const TURN_CATCH_UP = 2.8;
const CATCH_UP = 6.5;
const END_ORBIT = 0.3;

export interface ChaseCamera {
  snap(butterfly: Readonly<ButterflyState>): void;
  /**
   * Gets ready to carry on from the resting view without moving the camera, and
   * says where that view is, so that another camera can finish its move there.
   */
  ready(butterfly: Readonly<ButterflyState>): { eye: Vector3; look: Vector3 };
  update(dt: number, phase: FlightPhase, butterfly: Readonly<ButterflyState>): void;
}

export function createChaseCamera(camera: PerspectiveCamera): ChaseCamera {
  const eye = new Vector3();
  const look = new Vector3();
  const lookGoal = new Vector3();
  let yaw = 0;
  let back = BACK;
  let rise = 1.8;
  let ahead = 2.2;
  let drop = 0.5;
  let roll = 0;
  /** 0 in the air, 1 at rest on a flower. */
  let settled = 0;

  function place(butterfly: Readonly<ButterflyState>) {
    // A tall phone shows less to each side, so stand further off.
    // A phone on its side shows little height, so do the same for raised wings.
    const wideRest = camera.aspect > 1.2 ? 1 + 0.45 * settled : 1;
    const distance = back * (camera.aspect < 0.75 ? 1.14 : wideRest);
    const forwardX = Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    eye.set(
      butterfly.x - forwardX * distance,
      butterfly.y + rise,
      butterfly.z - forwardZ * distance,
    );
    lookGoal.set(
      butterfly.x + forwardX * ahead,
      butterfly.y - drop,
      butterfly.z + forwardZ * ahead,
    );
  }

  return {
    snap(butterfly) {
      yaw = butterfly.yaw;
      roll = 0;
      back = BACK;
      place(butterfly);
      camera.position.copy(eye);
      look.copy(lookGoal);
      camera.lookAt(look);
    },
    ready(butterfly) {
      yaw = butterfly.yaw;
      roll = 0;
      settled = 1;
      back = REST_BACK;
      rise = REST_RISE;
      ahead = 0;
      drop = REST_DROP;
      place(butterfly);
      look.copy(lookGoal);
      return { eye, look: lookGoal };
    },
    update(dt, phase, butterfly) {
      const resting = butterfly.mode !== 'flying' || phase === 'waiting';
      const ended = phase === 'laid' || phase === 'exhausted';
      if (ended) yaw += END_ORBIT * dt;
      else {
        const off = butterfly.yaw - yaw;
        yaw +=
          Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-TURN_CATCH_UP * dt));
      }
      const settle = 1 - Math.exp(-2.6 * dt);
      const goal = resting ? REST_BACK : butterfly.glide > 0 ? GLIDE_BACK : BACK;
      settled += ((resting ? 1 : 0) - settled) * settle;
      back += (goal - back) * settle;
      rise += ((resting ? REST_RISE : 1.8) - rise) * settle;
      ahead += ((resting ? 0 : 2.2) - ahead) * settle;
      drop += ((resting ? REST_DROP : 0.5) - drop) * settle;
      place(butterfly);
      const follow = 1 - Math.exp(-CATCH_UP * dt);
      camera.position.lerp(eye, follow);
      look.lerp(lookGoal, follow);
      camera.lookAt(look);
      // Lean very slightly into a current. Enough to feel, not enough to tip the horizon.
      roll += (butterfly.glideBank * 0.05 - roll) * settle;
      camera.rotateZ(-roll);
    },
  };
}
