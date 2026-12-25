// A low, close camera that follows the caterpillar like a macro lens held
// just above the grass. Decouples camera heading from sharp 180° turns so
// holding S / pulling down on a thumbstick turns cleanly instead of spinning
// in place, clamps inside the woodland edge to avoid bush/tree clipping, and
// orbits smoothly around the chrysalis during pupation. The player can swing
// the same camera up to a view from above, and back.

import { PerspectiveCamera, Vector3 } from 'three';
import type { CaterpillarVisual } from './caterpillar';
import type { GamePhase } from './game/simulation';
import { MOSS_OUT } from './game/burrow';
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
/** Higher than any head on the ground. Above this, the caterpillar is up a stem. */
const ON_A_STEM = 0.3;
const POS_CATCH_UP = 6.2;
const YAW_ALIGN_RATE = 1.9;
/** Fastest the view may swing round (rad/s) to stay inside the woodland edge. */
const EDGE_SWING_RATE = 1.4;
/** How steeply the view from above looks down. Short of vertical, so plants keep their shape. */
const OVERHEAD_PITCH = (74 * Math.PI) / 180;
const OVERHEAD_DISTANCE = 13;
/** Rise further once fully grown, when the player is looking for the stem. */
const STEM_SEARCH_DISTANCE = 19;
const TILT_RATE = 5;
/** Above this tilt the camera is higher than the bushes and may leave the clearing. */
const CLEAR_OF_EDGE_TILT = 0.35;
/** Leave a view the player has just turned alone for this long (seconds). */
const LOOK_HOLD = 1.2;
const ORBIT_RADIUS = 2.75;
/** Fastest the camera may swing round the stem (rad/s). */
const ORBIT_RATE = 0.75;
const THREE_QUARTER = 0.6;

/** The two views, one from each side, that show the chrysalis well: nearer one first. */
export function chrysalisViews(stemSide: number, from: number): [number, number] {
  const turns = [-1, 1].map((side) => {
    const turn = Math.PI / 2 - stemSide + side * THREE_QUARTER - from;
    return Math.atan2(Math.sin(turn), Math.cos(turn));
  });
  turns.sort((a, b) => Math.abs(a) - Math.abs(b));
  return [from + turns[0], from + turns[1]];
}

/** Where to stand, and where to look, to watch the last skin come off. */
export function chrysalisStand({ x, z, side, turn }: Readonly<PupationStem>) {
  // Tied to the stem, or lying in the moss beside it.
  if (turn === undefined) return { x, z, look: 1.05, height: 1.45, radius: ORBIT_RADIUS };
  return {
    x: x + Math.cos(side) * MOSS_OUT * 0.8,
    z: z + Math.sin(side) * MOSS_OUT * 0.8,
    look: 0.28,
    height: 1.5,
    radius: 2.5,
  };
}

export interface FollowCamera {
  camera: PerspectiveCamera;
  resize(width: number, height: number): void;
  /** Cuts to the macro view behind the caterpillar. */
  snap(caterpillar: CaterpillarVisual, gladeRadius: number): void;
  /** Turns the view (radians) and tilts it between macro (0) and overhead (1). */
  swing(turn: number, tilt: number): void;
  /** Goes to the view from above, or back to the macro view. */
  toggleOverhead(): void;
  /** Where the view is heading: true once it is nearer overhead than macro. */
  isOverhead(): boolean;
  /** How far the view has risen now, from macro (0) to overhead (1). */
  getTilt(): number;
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

function cameraLimit(gladeRadius: number) {
  return Math.max(2, gladeRadius - 0.65);
}

export function createFollowCamera(): FollowCamera {
  const camera = new PerspectiveCamera(42, 1, 0.08, 90);
  const desired = new Vector3();
  const look = new Vector3();
  const smoothedLook = new Vector3();

  let cameraYaw = 0;
  let currentAspect = 1;
  /** Bearing of the camera around the pupation stem, or null before the climb. */
  let orbitAngle: number | null = null;
  let onTitle = false;
  let tilt = 0;
  let tiltGoal = 0;
  let lookHold = 0;
  let overheadDistance = OVERHEAD_DISTANCE;

  function followDistance(caterpillar: CaterpillarVisual, isHiding: boolean) {
    const hideZoom = isHiding ? 0.88 : 1;
    // Slight pull-back on tall portrait phones so nearby ferns & blooms stay visible.
    const portraitBoost = currentAspect < 0.75 ? 1.12 : 1;
    // Keep the growing tail clear of the bottom edge on wide screens.
    const growth =
      Math.max(0, Math.min(0.1, caterpillar.position.y - 0.16)) * 5.5;
    return (
      (BACK + growth + caterpillar.getSideReach() * REACH_BACK) *
      hideZoom *
      portraitBoost
    );
  }

  // Near the edge there is no room behind a caterpillar that faces inwards.
  // Swing round beside it and keep the low macro distance. Pulling the camera
  // in towards the head instead would leave it looking straight down.
  function swingInsideEdge(
    head: Vector3,
    back: number,
    maxCamR: number,
    maxStep: number,
  ) {
    const headR = Math.hypot(head.x, head.z);
    if (headR + back <= maxCamR || headR < 1e-5) return;
    const widest =
      (maxCamR * maxCamR - headR * headR - back * back) / (2 * headR * back);
    const minAngle = Math.acos(Math.max(-1, Math.min(1, widest)));
    // Angle of the camera around the head, measured from the outward direction.
    const outward = Math.atan2(head.z, head.x);
    const bearing = Math.atan2(Math.cos(cameraYaw), -Math.sin(cameraYaw));
    const angle = Math.atan2(
      Math.sin(bearing - outward),
      Math.cos(bearing - outward),
    );
    if (Math.abs(angle) >= minAngle) return;
    const side = angle < 0 ? -1 : 1;
    cameraYaw += side * Math.min(maxStep, minAngle - Math.abs(angle));
  }

  function computeFollowTargets(
    caterpillar: CaterpillarVisual,
    isHiding: boolean,
    gladeRadius: number,
  ) {
    const camForwardX = Math.sin(cameraYaw);
    const camForwardZ = -Math.cos(cameraYaw);
    const head = caterpillar.position;

    const reach = caterpillar.getSideReach();
    const back = followDistance(caterpillar, isHiding);
    let height = (HEIGHT + reach * REACH_HEIGHT) * (isHiding ? 0.88 : 1);

    let camX = head.x - camForwardX * back;
    let camZ = head.z - camForwardZ * back;

    // Keep camera inside the clearing so it never clips into perimeter bushes or trees.
    const maxCamR = cameraLimit(gladeRadius);
    const radial = Math.hypot(camX, camZ);
    let clampedRatio = 0;
    if (radial > maxCamR && radial > 1e-5) {
      clampedRatio = Math.min(1, (radial - maxCamR) / Math.max(1, back));
      camX = (camX / radial) * maxCamR;
      camZ = (camZ / radial) * maxCamR;
      // Lift slightly when backed up against the hedgerow so sightlines stay clear.
      height += Math.min(1.1, clampedRatio * 1.4);
    }

    // Up a stem with it, and a little less than all the way, to see what is below.
    const up = Math.max(0, head.y - ON_A_STEM);
    height += up * 0.96;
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
    look.set(lookX, LOOK_HEIGHT + Math.min(head.y, ON_A_STEM) * 0.4 + up * 0.9, lookZ);
    if (tilt > 0.001) raise();
  }

  // Swing the macro position up and away from the caterpillar. The bearing stays
  // on cameraYaw, so "up" on the stick means the same thing throughout.
  function raise() {
    const dx = desired.x - look.x;
    const dz = desired.z - look.z;
    const flat = Math.hypot(dx, dz);
    const rise = desired.y - look.y;
    const macroPitch = Math.atan2(rise, flat);
    const pitch = macroPitch + (OVERHEAD_PITCH - macroPitch) * tilt;
    const macroDistance = Math.hypot(flat, rise);
    // Rise before pulling away, so a small tilt looks over the plants up close.
    const distance =
      macroDistance + (overheadDistance - macroDistance) * tilt * tilt;
    const behind = Math.atan2(-Math.sin(cameraYaw), Math.cos(cameraYaw));
    const offLine = Math.atan2(dx, dz) - behind;
    const bearing =
      behind +
      Math.atan2(Math.sin(offLine), Math.cos(offLine)) *
        (1 - Math.min(1, tilt / CLEAR_OF_EDGE_TILT));
    desired.set(
      look.x + Math.sin(bearing) * Math.cos(pitch) * distance,
      look.y + Math.sin(pitch) * distance,
      look.z + Math.cos(bearing) * Math.cos(pitch) * distance,
    );
  }

  function resetTilt() {
    tilt = tiltGoal = lookHold = 0;
    overheadDistance = OVERHEAD_DISTANCE;
  }

  function snap(caterpillar: CaterpillarVisual, gladeRadius: number) {
    orbitAngle = null;
    resetTilt();
    cameraYaw = caterpillar.getYaw();
    computeFollowTargets(caterpillar, false, gladeRadius);
    camera.position.copy(desired);
    smoothedLook.copy(look);
    camera.lookAt(smoothedLook);
  }

  return {
    camera,
    snap,
    swing(turn, tiltBy) {
      if (turn !== 0) {
        cameraYaw += turn;
        lookHold = LOOK_HOLD;
      }
      tiltGoal = Math.max(0, Math.min(1, tiltGoal + tiltBy));
    },
    toggleOverhead() {
      tiltGoal = tiltGoal > 0.5 ? 0 : 1;
    },
    isOverhead: () => tiltGoal > 0.5,
    getTilt: () => tilt,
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
    update(dt, time, phase, caterpillar, speed, isHiding, pupationStem, gladeRadius) {
      // The title view circles the clearing. Cut to the player when play begins,
      // so the camera never sweeps overhead and turns the controls with it.
      if (onTitle && phase !== 'title') snap(caterpillar, gladeRadius);
      onTitle = phase === 'title';

      if (phase === 'title') {
        const angle = time * 0.22;
        desired.set(Math.sin(angle) * 4.2, 1.45, Math.cos(angle) * 4.2);
        look.set(0, 0.35, -0.8);
      } else if (phase === 'pupating' || phase === 'complete') {
        resetTilt();
        const stand = chrysalisStand(pupationStem);
        // Begin from wherever the camera already is, so it never cuts across the stem.
        orbitAngle ??= Math.atan2(camera.position.x - stand.x, camera.position.z - stand.z);
        // Come round to where the silk and the chrysalis can be seen, then stay.
        const left = chrysalisViews(pupationStem.side, orbitAngle)[0] - orbitAngle;
        const swing = Math.min(Math.abs(left) * 1.6, ORBIT_RATE) * dt;
        orbitAngle += Math.sign(left) * swing;
        desired.set(
          stand.x + Math.sin(orbitAngle) * stand.radius,
          stand.height,
          stand.z + Math.cos(orbitAngle) * stand.radius,
        );
        look.set(stand.x, stand.look, stand.z);
      } else {
        tilt += (tiltGoal - tilt) * (1 - Math.exp(-TILT_RATE * dt));
        if (Math.abs(tiltGoal - tilt) < 0.001) tilt = tiltGoal;
        const distanceGoal =
          phase === 'ready_to_pupate' ? STEM_SEARCH_DISTANCE : OVERHEAD_DISTANCE;
        overheadDistance += (distanceGoal - overheadDistance) * (1 - Math.exp(-2 * dt));
        lookHold = Math.max(0, lookHold - dt);
        // From above the view is a map, so it keeps its heading.
        const followHeading =
          lookHold > 0 ? 0 : 1 - Math.min(1, Math.max(tilt, tiltGoal) / 0.6);
        // Gently align cameraYaw behind the caterpillar ONLY when crawling mostly
        // forward relative to the camera. Pulling down (S) or hard left/right keeps
        // cameraYaw steady so the player never gets trapped in a steering spin loop!
        const catYaw = caterpillar.getYaw();
        const yawDiff = Math.atan2(
          Math.sin(catYaw - cameraYaw),
          Math.cos(catYaw - cameraYaw),
        );
        const forwardAlignment = Math.cos(yawDiff);
        let aligned = 0;
        if (speed > 0.35 && forwardAlignment > 0.35) {
          const alignStrength =
            YAW_ALIGN_RATE * ((forwardAlignment - 0.35) / 0.65);
          const yawEase = 1 - Math.exp(-alignStrength * followHeading * dt);
          aligned = yawDiff * yawEase;
          cameraYaw += aligned;
        }
        swingInsideEdge(
          caterpillar.position,
          followDistance(caterpillar, isHiding),
          cameraLimit(gladeRadius),
          (EDGE_SWING_RATE * dt + Math.abs(aligned)) *
            (1 - Math.min(1, Math.min(tilt, tiltGoal) / CLEAR_OF_EDGE_TILT)),
        );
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
