// What every caterpillar can do, whichever level it lives in: crawl, grow, and
// begin its life again. Pure rules: no Three.js and no page.

import type { SpeciesConfig } from '../data/species';
import { resolveCircleCollisions, type CollisionContact } from './collision';
import type { CaterpillarState, RunStats, SimInput } from './simulation';
import type { WorldLayout } from './worldLayout';

// Asymmetric proleg grip: brisk acceleration, crisp mossy braking when stopping/hiding.
const ACCEL_EASE = 8.0;
const BRAKE_EASE = 16.0;
const HIDE_BRAKE_EASE = 24.0;
export const GLADE_MARGIN = 0.55;

/** Moves it over the ground, round whatever is in the way. Returns what it touched. */
export function crawl(
  dt: number,
  caterpillar: CaterpillarState,
  input: Readonly<SimInput>,
  species: SpeciesConfig,
  layout: WorldLayout,
): CollisionContact[] {
  const push = Math.min(1, Math.hypot(input.wishX, input.wishZ));
  caterpillar.isHiding = input.hideHeld;

  let targetSpeed = 0;
  // Holding Hide curls the caterpillar down and slows movement to a quiet creep.
  const speedFactor = input.hideHeld ? 0.16 : 1;
  // Limit turning rate while hiding so segments don't knot in place.
  const effectiveTurnSpeed = input.hideHeld ? species.turnSpeed * 0.25 : species.turnSpeed;

  if (push > 0.01) {
    const nx = input.wishX / push;
    const nz = input.wishZ / push;
    // yaw = 0 faces world -Z; positive yaw turns clockwise towards +X.
    const desiredYaw = Math.atan2(nx, -nz);
    let turn = desiredYaw - caterpillar.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const maxTurn = effectiveTurnSpeed * dt;
    caterpillar.yaw += Math.max(-maxTurn, Math.min(maxTurn, turn));

    const facing = Math.max(0.32, Math.cos(turn));
    targetSpeed = species.maxSpeed * push * facing * speedFactor;
  }

  // Asymmetric proleg grip: quick braking on moss, instant halt when hiding.
  const easeRate = input.hideHeld
    ? HIDE_BRAKE_EASE
    : targetSpeed < caterpillar.speed
      ? BRAKE_EASE
      : ACCEL_EASE;
  const ease = 1 - Math.exp(-easeRate * dt);
  caterpillar.speed += (targetSpeed - caterpillar.speed) * ease;
  if (caterpillar.speed < 0.001) caterpillar.speed = 0;

  caterpillar.x += Math.sin(caterpillar.yaw) * caterpillar.speed * dt;
  caterpillar.z -= Math.cos(caterpillar.yaw) * caterpillar.speed * dt;
  caterpillar.y = 0;
  return keepClear(caterpillar, layout);
}

/** Pushes it out of plant stalks, shelter crowns, the woody stem, bushes and the edge. */
export function keepClear(caterpillar: CaterpillarState, layout: WorldLayout): CollisionContact[] {
  const resolved = resolveCircleCollisions(
    caterpillar.x,
    caterpillar.z,
    caterpillar.bodyRadius,
    layout.colliders,
    layout.gladeRadius,
    GLADE_MARGIN,
  );
  caterpillar.x = resolved.x;
  caterpillar.z = resolved.z;
  return resolved.contacts;
}

/** Sheds as many skins as its growth calls for. Returns the number of each new one. */
export function moult(caterpillar: CaterpillarState, species: SpeciesConfig): number[] {
  let target = 1;
  species.instarThresholds.forEach((growth, i) => {
    if (caterpillar.growth >= growth) target = i + 1;
  });
  const shed: number[] = [];
  while (caterpillar.instar < target) {
    caterpillar.instar += 1;
    caterpillar.bodyScale = species.instarScales[caterpillar.instar - 1];
    caterpillar.bodyRadius = species.baseBodyRadius * caterpillar.bodyScale;
    shed.push(caterpillar.instar);
  }
  return shed;
}

export function createInitialCaterpillar(species: SpeciesConfig): CaterpillarState {
  const initialScale = species.instarScales[0];
  return {
    x: 0,
    z: 0,
    y: 0,
    yaw: 0,
    speed: 0,
    bodyRadius: species.baseBodyRadius * initialScale,
    growth: 0,
    instar: 1,
    bodyScale: initialScale,
    isHiding: false,
    inShelter: false,
    isHidden: false,
    isBlending: false,
    hiddenDuration: 0,
    isMunching: false,
    munchProgress: 0,
    munchTargetId: null,
    onEatenPlant: false,
    vitality: species.maxVitality,
    maxVitality: species.maxVitality,
    graceTimer: 0,
    toxicity: 0,
  };
}

export function createInitialStats(): RunStats {
  return {
    hostBitesTaken: 0,
    plantsFinished: 0,
    wrongPlantsTouched: 0,
    strikesDodged: 0,
    hitsTaken: 0,
    elapsedSeconds: 0,
  };
}
