// A low, close camera that follows the caterpillar like a macro lens held
// just above the grass. Eases smoothly on turns, crouches slightly when hiding,
// and orbits gracefully around the chrysalis during pupation.

import { PerspectiveCamera, Vector3 } from 'three';
import type { CaterpillarVisual } from './caterpillar';
import type { GamePhase } from './game/simulation';
import type { PupationStem } from './game/worldLayout';

/** Upper limit on vertical FOV (degrees) so tall phones don't show mostly sky. */
const MAX_VERTICAL_FOV = 58;

/** Narrower macro horizontal FOV (degrees) so the caterpillar fills the frame. */
const MAX_HORIZONTAL_FOV = 46;

const BACK = 5.4;
const HEIGHT = 1.45;
const REACH_BACK = 2.4;
const REACH_HEIGHT = 0.32;
const LOOK_AHEAD = 0.55;
const LOOK_HEIGHT = 0.34;
const CATCH_UP = 6.2;

export interface FollowCamera {
  camera: PerspectiveCamera;
  resize(width: number, height: number): void;
  snap(caterpillar: CaterpillarVisual): void;
  update(
    dt: number,
    time: number,
    phase: GamePhase,
    caterpillar: CaterpillarVisual,
    isHiding: boolean,
    pupationStem: Readonly<PupationStem>,
  ): void;
}

export function createFollowCamera(): FollowCamera {
  const camera = new PerspectiveCamera(40, 1, 0.08, 85);
  const desired = new Vector3();
  const look = new Vector3();
  const smoothedLook = new Vector3();

  function computeFollowTargets(
    caterpillar: CaterpillarVisual,
    isHiding: boolean,
  ) {
    const yaw = caterpillar.getYaw();
    const forwardX = Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const head = caterpillar.position;

    const reach = caterpillar.getSideReach();
    const hideZoom = isHiding ? 0.85 : 1;
    const back = (BACK + reach * REACH_BACK) * hideZoom;
    const height = (HEIGHT + reach * REACH_HEIGHT) * (isHiding ? 0.82 : 1);

    desired.set(head.x - forwardX * back, height, head.z - forwardZ * back);
    look.set(
      head.x + forwardX * LOOK_AHEAD,
      LOOK_HEIGHT,
      head.z + forwardZ * LOOK_AHEAD,
    );
  }

  return {
    camera,
    resize(width, height) {
      const aspect = width / Math.max(1, height);
      const maxVertical = (MAX_VERTICAL_FOV * Math.PI) / 180;
      const maxHorizontal = (MAX_HORIZONTAL_FOV * Math.PI) / 180;
      const verticalFromWidth =
        2 * Math.atan(Math.tan(maxHorizontal / 2) / aspect);
      const vertical = Math.min(maxVertical, verticalFromWidth);
      camera.aspect = aspect;
      camera.fov = (vertical * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    snap(caterpillar) {
      computeFollowTargets(caterpillar, false);
      camera.position.copy(desired);
      smoothedLook.copy(look);
      camera.lookAt(smoothedLook);
    },
    update(dt, time, phase, caterpillar, isHiding, pupationStem) {
      if (phase === 'title') {
        // Gentle macro showcase orbit around the starting patch behind the title card.
        const angle = time * 0.22;
        desired.set(Math.sin(angle) * 4.8, 1.4, Math.cos(angle) * 4.8);
        look.set(0, 0.35, -0.8);
      } else if (phase === 'pupating' || phase === 'complete') {
        // Intimate macro orbit around the stem & newly formed thorn-shaped chrysalis.
        const angle = time * 0.38;
        desired.set(
          pupationStem.x + Math.sin(angle) * 2.8,
          1.45,
          pupationStem.z + Math.cos(angle) * 2.8,
        );
        look.set(pupationStem.x, 1.05, pupationStem.z);
      } else {
        computeFollowTargets(caterpillar, isHiding);
      }

      const rate = phase === 'pupating' || phase === 'complete' ? 3.2 : CATCH_UP;
      const t = 1 - Math.exp(-rate * dt);
      camera.position.lerp(desired, t);
      smoothedLook.lerp(look, t);
      camera.lookAt(smoothedLook);
    },
  };
}
