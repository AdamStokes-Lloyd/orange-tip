// A low, close camera that follows the caterpillar like a macro lens held
// just above the grass. Decouples camera heading from sharp 180° turns so
// holding S / pulling down on a thumbstick turns cleanly instead of spinning
// in place, clamps inside the woodland edge to avoid bush/tree clipping, and
// orbits smoothly around the chrysalis during pupation.

import { PerspectiveCamera, Vector3 } from 'three';
import type { CaterpillarVisual } from './caterpillar';
import type { GamePhase } from './game/simulation';
import type { PupationStem } from './game/worldLayout';

/** Upper limit on vertical FOV (degrees) — generous enough for portrait phones. */
const MAX_VERTICAL_FOV = 68;

/** Narrower macro horizontal FOV (degrees) on wide desktop screens. */
const MAX_HORIZONTAL_FOV = 48;

const BACK = 5.4;
const HEIGHT = 1.5;
const REACH_BACK = 2.0;
const REACH_HEIGHT = 0.28;
const LOOK_AHEAD = 0.45;
// Leave the flower heads clear of the landscape HUD as the larva approaches.
const LOOK_HEIGHT = 0.53;
const POS_CATCH_UP = 6.2;
const YAW_ALIGN_RATE = 1.9;

export interface FollowCamera {
  camera: PerspectiveCamera;
  resize(width: number, height: number): void;
  snap(caterpillar: CaterpillarVisual, gladeRadius: number): void;
  update(
    dt: number,
    time: number,
    phase: GamePhase,
    caterpillar: CaterpillarVisual,
    speed: number,
    isHiding: boolean,
    pupationStem: Readonly<PupationStem>,
    gladeRadius: number,
  ): void;
}

export function createFollowCamera(): FollowCamera {
  const camera = new PerspectiveCamera(42, 1, 0.08, 90);
  const desired = new Vector3();
  const look = new Vector3();
  const smoothedLook = new Vector3();

  let cameraYaw = 0;
  let currentAspect = 1;

  function computeFollowTargets(
    caterpillar: CaterpillarVisual,
    isHiding: boolean,
    gladeRadius: number,
  ) {
    const camForwardX = Math.sin(cameraYaw);
    const camForwardZ = -Math.cos(cameraYaw);
    const head = caterpillar.position;

    const reach = caterpillar.getSideReach();
    const hideZoom = isHiding ? 0.88 : 1;
    // Slight pull-back on tall portrait phones so nearby ferns & blooms stay visible.
    const portraitBoost = currentAspect < 0.75 ? 1.12 : 1;
    // Keep the growing tail clear of the bottom edge on wide screens.
    const growth = Math.max(0, Math.min(.10, head.y - 0.16)) * 5.5;
    const back = (BACK + growth + reach * REACH_BACK) * hideZoom * portraitBoost;
    let height = (HEIGHT + reach * REACH_HEIGHT) * (isHiding ? 0.88 : 1);

    let camX = head.x - camForwardX * back;
    let camZ = head.z - camForwardZ * back;

    // Keep camera inside the clearing so it never clips into perimeter bushes or trees.
    const maxCamR = Math.max(2, gladeRadius - 0.65);
    const radial = Math.hypot(camX, camZ);
    let clampedRatio = 0;
    if (radial > maxCamR && radial > 1e-5) {
      clampedRatio = Math.min(1, (radial - maxCamR) / Math.max(1, back));
      camX = (camX / radial) * maxCamR;
      camZ = (camZ / radial) * maxCamR;
      // Lift slightly when backed up against the hedgerow so sightlines stay clear.
      height += Math.min(1.1, clampedRatio * 1.4);
    }

    desired.set(camX, height, camZ);

    // Damp look-ahead when clamped at the perimeter so `look` can never cross
    // radially behind the camera and flip screen-forward 180°.
    const effectiveLookAhead = LOOK_AHEAD * (1 - clampedRatio);
    let lookX = head.x + Math.sin(caterpillar.getYaw()) * effectiveLookAhead;
    let lookZ = head.z - Math.cos(caterpillar.getYaw()) * effectiveLookAhead;
    const lookR = Math.hypot(lookX, lookZ);
    const maxLookR = Math.max(1, maxCamR - 0.2);
    if (lookR > maxLookR && lookR > 1e-5) {
      lookX = (lookX / lookR) * maxLookR;
      lookZ = (lookZ / lookR) * maxLookR;
    }
    look.set(lookX, LOOK_HEIGHT + head.y * 0.4, lookZ);
  }

  return {
    camera,
    resize(width, height) {
      currentAspect = width / Math.max(1, height);
      const maxVertical = (MAX_VERTICAL_FOV * Math.PI) / 180;
      const maxHorizontal = (MAX_HORIZONTAL_FOV * Math.PI) / 180;
      const verticalFromWidth =
        2 * Math.atan(Math.tan(maxHorizontal / 2) / currentAspect);
      // Preserve a vertical window for the tall flowers on wide phones.
    const vertical = Math.min(maxVertical, Math.max(31 * Math.PI / 180, verticalFromWidth));
      camera.aspect = currentAspect;
      camera.fov = (vertical * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    snap(caterpillar, gladeRadius) {
      cameraYaw = caterpillar.getYaw();
      computeFollowTargets(caterpillar, false, gladeRadius);
      camera.position.copy(desired);
      smoothedLook.copy(look);
      camera.lookAt(smoothedLook);
    },
    update(dt, time, phase, caterpillar, speed, isHiding, pupationStem, gladeRadius) {
      if (phase === 'title') {
        const angle = time * 0.22;
        desired.set(Math.sin(angle) * 4.2, 1.45, Math.cos(angle) * 4.2);
        look.set(0, 0.35, -0.8);
      } else if (phase === 'pupating' || phase === 'complete') {
        const angle = time * 0.38;
        desired.set(
          pupationStem.x + Math.sin(angle) * 2.75,
          1.45,
          pupationStem.z + Math.cos(angle) * 2.75,
        );
        look.set(pupationStem.x, 1.05, pupationStem.z);
      } else {
        // Gently align cameraYaw behind the caterpillar ONLY when crawling mostly
        // forward relative to the camera. Pulling down (S) or hard left/right keeps
        // cameraYaw steady so the player never gets trapped in a steering spin loop!
        const catYaw = caterpillar.getYaw();
        const yawDiff = Math.atan2(
          Math.sin(catYaw - cameraYaw),
          Math.cos(catYaw - cameraYaw),
        );
        const forwardAlignment = Math.cos(yawDiff);
        if (speed > 0.35 && forwardAlignment > 0.35) {
          const alignStrength =
            YAW_ALIGN_RATE * ((forwardAlignment - 0.35) / 0.65);
          const yawEase = 1 - Math.exp(-alignStrength * dt);
          cameraYaw += yawDiff * yawEase;
        }
        computeFollowTargets(caterpillar, isHiding, gladeRadius);
      }

      const rate = phase === 'pupating' || phase === 'complete' ? 3.2 : POS_CATCH_UP;
      const t = 1 - Math.exp(-rate * dt);
      camera.position.lerp(desired, t);
      smoothedLook.lerp(look, t);
      camera.lookAt(smoothedLook);
    },
  };
}
