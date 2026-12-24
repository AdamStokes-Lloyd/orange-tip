// Pure game simulation for the caterpillar stage — no Three.js or DOM imports,
// so physics, object collisions, stealth, Robin flight, and pupation are all
// deterministically verifiable with automated tests.

import {
  findPlantSpecies,
  type HabitatConfig,
  type PlantKind,
  type SpeciesConfig,
} from '../data/species';
import {
  resolveCircleCollisions,
  type CollisionContact,
  type WorldCollider,
} from './collision';
import {
  createWorldLayout,
  OAK_OPENING_HALF_WIDTH,
  type PlantInstance,
  type PupationStem,
  type ShelterInstance,
  type WorldLayout,
} from './worldLayout';

export type GamePhase =
  | 'title'
  | 'playing'
  | 'ready_to_pupate'
  | 'pupating'
  | 'complete'
  | 'caught';

export type BirdState = 'patrol' | 'telegraph' | 'swoop' | 'recover';

export interface SimInput {
  /** Desired world-space X direction (-1..1). */
  wishX: number;
  /** Desired world-space Z direction (-1..1). */
  wishZ: number;
  /** True while the player is holding Hide / Freeze. */
  hideHeld: boolean;
}

export interface CaterpillarState {
  x: number;
  z: number;
  /** Vertical elevation above ground (0 on grass, climbs stem during pupation). */
  y: number;
  /** Facing angle where yaw = 0 faces world -Z and +yaw turns towards +X. */
  yaw: number;
  speed: number;
  /** Current solid physical collision radius (scales with instar). */
  bodyRadius: number;
  /** Growth percentage from 0 to 100. */
  growth: number;
  /** Current instar (1 to 5). */
  instar: number;
  /** Visual body scale derived from current instar. */
  bodyScale: number;
  isHiding: boolean;
  inShelter: boolean;
  /** True when camouflaged safely beneath foliage. */
  isHidden: boolean;
  /** Continuous seconds spent hidden under shelter (prevents 1-frame tap parries). */
  hiddenDuration: number;
  isMunching: boolean;
  munchProgress: number;
  munchTargetId: string | null;
  vitality: number;
  maxVitality: number;
  /** Invulnerability countdown after taking a hit, in seconds. */
  graceTimer: number;
  /** Reserved for future species like Cinnabar moth feeding on ragwort. */
  toxicity: number;
}

export interface BirdSimState {
  state: BirdState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Wing bank angle in radians during turns/orbiting. */
  roll: number;
  wingPhase: number;
  shadowX: number;
  shadowZ: number;
  targetX: number;
  targetZ: number;
  /** 0..1 countdown progress during the warning telegraph. */
  telegraphProgress: number;
  /** Seconds remaining in patrol before the bird can spot again. */
  cooldownTimer: number;
}

export interface RunStats {
  hostBitesTaken: number;
  plantsFinished: number;
  wrongPlantsTouched: number;
  swoopsDodged: number;
  hitsTaken: number;
  elapsedSeconds: number;
}

export type GameEvent =
  | { type: 'munch'; plantId: string; plantKind: PlantKind; growth: number }
  | { type: 'plant_finished'; plantId: string; plantKind: PlantKind }
  | { type: 'wrong_plant'; plantId: string; plantKind: PlantKind; note: string }
  | { type: 'instar_up'; instar: number; note: string }
  | { type: 'open_hide_hint' }
  | { type: 'collision'; contact: CollisionContact }
  | { type: 'bird_spotting' }
  | { type: 'bird_swoop' }
  | { type: 'bird_dodged' }
  | { type: 'player_hit'; vitalityRemaining: number }
  | { type: 'pupation_ready' }
  | { type: 'pupating_started' }
  | { type: 'pupation_complete' }
  | { type: 'game_over' };

export interface GameSimulation {
  readonly species: SpeciesConfig;
  readonly habitat: HabitatConfig;
  readonly layout: WorldLayout;
  readonly phase: GamePhase;
  readonly caterpillar: Readonly<CaterpillarState>;
  readonly bird: Readonly<BirdSimState>;
  readonly plants: readonly PlantInstance[];
  readonly shelters: readonly ShelterInstance[];
  readonly pupationStem: Readonly<PupationStem>;
  readonly colliders: readonly WorldCollider[];
  /** Solid object contacts detected during the most recent simulation step. */
  readonly activeContacts: readonly CollisionContact[];
  readonly pupationProgress: number;
  readonly stats: Readonly<RunStats>;
  start(): void;
  reset(newSeed?: number): void;
  step(dt: number, input: SimInput): GameEvent[];
}

// Asymmetric proleg grip: brisk acceleration, crisp mossy braking when stopping/hiding.
const ACCEL_EASE = 8.0;
const BRAKE_EASE = 16.0;
const HIDE_BRAKE_EASE = 24.0;

export const MUNCH_DURATION = 20 / 24; // One Feed cycle at the Blender scene frame rate.
const WRONG_PLANT_COOLDOWN = 4.0;
const OPEN_HIDE_HINT_COOLDOWN = 6.0;
const PUPATION_DURATION = 3.6;
/**
 * Pupation progress when the larva finishes the climb and the chrysalis takes over.
 * The larva mesh hides below this value; the chrysalis mesh shows at and above it,
 * so the two never share a frame.
 */
export const PUPATION_CLIMB_END = 0.38;
/**
 * Pupation progress spent walking along the ground to the foot of the stem.
 * The vertical climb only starts after this, so the body does not rise while
 * it is still closing the gap to the bark.
 */
export const PUPATION_GROUND_APPROACH = 0.14;
/** Silk-girdle side of the stem. Matches the chrysalis anchor in flora.ts. */
const PUPATION_GIRDLE_X = 0.23;
const PUPATION_GIRDLE_Z = 0.04;
const PUPATION_GIRDLE_HEIGHT = 0.95;

/** True while the caterpillar mesh should be on screen. */
export function isLarvaVisible(pupationProgress: number): boolean {
  return pupationProgress < PUPATION_CLIMB_END;
}

/** True once the chrysalis mesh should be on screen. */
export function isChrysalisVisible(pupationProgress: number): boolean {
  return pupationProgress >= PUPATION_CLIMB_END;
}
const HIDE_BREAK_SIGHT_TIME = 0.3;
const MIN_HIDDEN_TIME_TO_DODGE = 0.2;
const SHELTER_FRINGE_GRACE = 0.22;
const GRACE_DURATION = 2.4;
const RECOVER_DURATION = 1.65;
const GLADE_MARGIN = 0.55;

export function createGameSimulation(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number = Date.now(),
): GameSimulation {
  let layout = createWorldLayout(species, habitat, seed);
  let phase: GamePhase = 'title';
  let pupationTimer = 0;

  let wrongPlantTimer = 0;
  let lastWrongPlantId: string | null = null;
  let openHideHintTimer = 0;
  let activeContacts: CollisionContact[] = [];
  let prevContactIds = new Set<string>();

  // Ground approach from where pupation began, then a vertical climb at the bark.
  let pupationStartAngle = 0;
  let pupationStartDist = 0.5;
  let pupationGoalAngle = 0;
  let pupationGoalDist = 0.5;

  // Internal bird flight state
  let patrolTime = 0;
  let patrolPrecessionAngle = 0;
  let birdStateTimer = 0;
  let telegraphAccum = 0;
  let hiddenDuringTelegraphTimer = 0;
  let telegraphAngle = 0;
  let telegraphOrbitDir = 1;
  let telegraphRadius = 2.6;
  let swoopStartX = 0;
  let swoopStartY = species.predator.patrolAltitude;
  let swoopStartZ = 0;
  let swoopEndX = 0;
  let swoopEndZ = 0;
  let swoopTroughY = 0.55;
  let swoopStrikeChecked = false;

  const caterpillar: CaterpillarState = createInitialCaterpillar(species);
  const bird: BirdSimState = createInitialBird(species, habitat);
  const stats: RunStats = createInitialStats();

  function resetState(newSeed: number, nextPhase: GamePhase) {
    layout = createWorldLayout(species, habitat, newSeed);
    phase = nextPhase;
    pupationTimer = 0;
    wrongPlantTimer = 0;
    lastWrongPlantId = null;
    openHideHintTimer = 0;
    activeContacts = [];
    prevContactIds = new Set<string>();

    Object.assign(caterpillar, createInitialCaterpillar(species));
    Object.assign(bird, createInitialBird(species, habitat));
    Object.assign(stats, createInitialStats());

    patrolTime = 0;
    patrolPrecessionAngle = 0;
    birdStateTimer = 0;
    telegraphAccum = 0;
    hiddenDuringTelegraphTimer = 0;
    telegraphAngle = 0;
    telegraphOrbitDir = 1;
    telegraphRadius = 2.6;
    swoopStrikeChecked = false;
  }

  function step(rawDt: number, input: SimInput): GameEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: GameEvent[] = [];

    if (phase === 'title' || phase === 'complete' || phase === 'caught') {
      activeContacts = [];
      advancePassiveBird(dt);
      return events;
    }

    if (phase === 'pupating') {
      pupationTimer += dt;
      const progress = Math.min(1, pupationTimer / PUPATION_DURATION);
      caterpillar.isMunching = false;
      caterpillar.isHiding = false;
      caterpillar.isHidden = false;
      caterpillar.hiddenDuration = 0;
      activeContacts = [];

      // Walk to the girdle side of the trunk on the ground, then climb straight up.
      // Rising and moving inward at the same time reads as floating off the grass.
      const stemX = layout.pupationStem.x;
      const stemZ = layout.pupationStem.z;
      if (progress < PUPATION_GROUND_APPROACH) {
        const t = smoothstep(progress / PUPATION_GROUND_APPROACH);
        const angleDiff = Math.atan2(
          Math.sin(pupationGoalAngle - pupationStartAngle),
          Math.cos(pupationGoalAngle - pupationStartAngle),
        );
        const curAngle = pupationStartAngle + angleDiff * t;
        const curDist =
          pupationStartDist + (pupationGoalDist - pupationStartDist) * t;
        caterpillar.x = stemX + Math.cos(curAngle) * curDist;
        caterpillar.z = stemZ + Math.sin(curAngle) * curDist;
        caterpillar.y = 0;
      } else {
        caterpillar.x = stemX + Math.cos(pupationGoalAngle) * pupationGoalDist;
        caterpillar.z = stemZ + Math.sin(pupationGoalAngle) * pupationGoalDist;
        const climbSpan = PUPATION_CLIMB_END - PUPATION_GROUND_APPROACH;
        const climbT = smoothstep(
          Math.min(1, (progress - PUPATION_GROUND_APPROACH) / climbSpan),
        );
        caterpillar.y = climbT * PUPATION_GIRDLE_HEIGHT;
      }
      // A little crawl wave while the scripted climb is underway. Position is
      // set above; this speed is only for the inchworm visual.
      caterpillar.speed = progress < PUPATION_CLIMB_END ? 0.55 : 0;
      faceStem();

      advancePassiveBird(dt);
      if (pupationTimer >= PUPATION_DURATION) {
        pupationTimer = PUPATION_DURATION;
        phase = 'complete';
        events.push({ type: 'pupation_complete' });
      }
      return events;
    }

    // Active play ('playing' or 'ready_to_pupate')
    stats.elapsedSeconds += dt;
    if (caterpillar.graceTimer > 0) {
      caterpillar.graceTimer = Math.max(0, caterpillar.graceTimer - dt);
    }
    if (wrongPlantTimer > 0) {
      wrongPlantTimer = Math.max(0, wrongPlantTimer - dt);
    }
    if (openHideHintTimer > 0) {
      openHideHintTimer = Math.max(0, openHideHintTimer - dt);
    }

    updateCaterpillarMovement(dt, input, events);
    updateShelterState(dt, input.hideHeld, events);
    updateFeeding(dt, events);
    updatePupationCheck(events);

    if (phase === 'playing' || phase === 'ready_to_pupate') {
      updateBird(dt, events);
    }

    return events;
  }

  function updateCaterpillarMovement(
    dt: number,
    input: SimInput,
    events: GameEvent[],
  ) {
    const push = Math.min(1, Math.hypot(input.wishX, input.wishZ));
    caterpillar.isHiding = input.hideHeld;

    let targetSpeed = 0;
    // Holding Hide curls the caterpillar down and slows movement to a quiet creep.
    const speedFactor = input.hideHeld ? 0.16 : 1;
    // Limit turning rate while hiding so segments don't knot in place.
    const effectiveTurnSpeed = input.hideHeld
      ? species.turnSpeed * 0.25
      : species.turnSpeed;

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

    const rawX = caterpillar.x + Math.sin(caterpillar.yaw) * caterpillar.speed * dt;
    const rawZ = caterpillar.z - Math.cos(caterpillar.yaw) * caterpillar.speed * dt;

    // Resolve solid collisions against plant stalks, shelter crowns, woody stem, bushes, and glade edge.
    const resolved = resolveCircleCollisions(
      rawX,
      rawZ,
      caterpillar.bodyRadius,
      layout.colliders,
      layout.gladeRadius,
      GLADE_MARGIN,
    );

    caterpillar.x = resolved.x;
    caterpillar.z = resolved.z;
    caterpillar.y = 0;
    activeContacts = resolved.contacts;

    const currentIds = new Set<string>();
    for (const contact of resolved.contacts) {
      currentIds.add(contact.colliderId);
      if (!prevContactIds.has(contact.colliderId)) {
        events.push({ type: 'collision', contact });
      }
    }
    prevContactIds = currentIds;
  }

  function updateShelterState(
    dt: number,
    hideHeld: boolean,
    events: GameEvent[],
  ) {
    let insideCover = false;
    // Slight rim forgiveness when actively holding Hide right at a fern/leaf edge.
    const grace = hideHeld ? SHELTER_FRINGE_GRACE : 0;
    for (const shelter of layout.shelters) {
      const dx = caterpillar.x - shelter.x;
      const dz = caterpillar.z - shelter.z;
      if (Math.hypot(dx, dz) > shelter.coverRadius + grace) continue;
      if (shelter.kind === 'oak_leaf') {
        // The closed ends block entry even when Hide grants extra reach.
        const across = dx * Math.cos(shelter.rotation) - dz * Math.sin(shelter.rotation);
        if (Math.abs(across) > OAK_OPENING_HALF_WIDTH + grace) continue;
      }
      insideCover = true;
      break;
    }

    caterpillar.inShelter = insideCover;
    caterpillar.isHidden = insideCover && hideHeld;
    if (caterpillar.isHidden) {
      caterpillar.hiddenDuration += dt;
    } else {
      caterpillar.hiddenDuration = 0;
    }

    // Teach new players immediately if they press Hide in open grass while spotted.
    if (
      hideHeld &&
      !insideCover &&
      bird.state === 'telegraph' &&
      openHideHintTimer <= 0
    ) {
      openHideHintTimer = OPEN_HIDE_HINT_COOLDOWN;
      events.push({ type: 'open_hide_hint' });
    }
  }

  function clearBite() {
    caterpillar.isMunching = false;
    caterpillar.munchProgress = 0;
    caterpillar.munchTargetId = null;
  }

  function updateFeeding(dt: number, events: GameEvent[]) {
    if (phase !== 'playing') {
      clearBite();
      return;
    }

    let nearestHost: PlantInstance | null = null;
    let nearestHostDist = Infinity;
    let nearestDistractor: PlantInstance | null = null;
    let nearestDistractorDist = Infinity;

    for (const plant of layout.plants) {
      const dist = Math.hypot(caterpillar.x - plant.x, caterpillar.z - plant.z);
      if (plant.isHost) {
        if (
          plant.bitesRemaining > 0 &&
          dist <= plant.radius &&
          dist < nearestHostDist
        ) {
          nearestHost = plant;
          nearestHostDist = dist;
        }
      } else if (dist <= plant.radius && dist < nearestDistractorDist) {
        nearestDistractor = plant;
        nearestDistractorDist = dist;
      }
    }

    if (nearestHost) {
      if (caterpillar.munchTargetId !== nearestHost.id) {
        caterpillar.munchTargetId = nearestHost.id;
        caterpillar.munchProgress = 0;
      }
      // Holding Hide freezes the bite. A brief duck must not wipe the progress.
      if (caterpillar.isHiding) {
        caterpillar.isMunching = false;
        return;
      }
      caterpillar.isMunching = true;
      caterpillar.munchProgress += dt / MUNCH_DURATION;

      if (caterpillar.munchProgress >= 1 - 1e-9) {
        // Keep the fraction of this frame spent on the next bite.
        caterpillar.munchProgress = Math.max(0, caterpillar.munchProgress - 1);
        nearestHost.bitesRemaining = Math.max(0, nearestHost.bitesRemaining - 1);
        const plantInfo = findPlantSpecies(species, nearestHost.kind);

        stats.hostBitesTaken += 1;
        caterpillar.growth = Math.min(100, caterpillar.growth + plantInfo.nutrition);
        caterpillar.toxicity = Math.min(100, caterpillar.toxicity + plantInfo.toxinGain);

        events.push({
          type: 'munch',
          plantId: nearestHost.id,
          plantKind: nearestHost.kind,
          growth: caterpillar.growth,
        });

        if (nearestHost.bitesRemaining === 0) {
          stats.plantsFinished += 1;
          caterpillar.munchTargetId = null;
          caterpillar.isMunching = false;
          events.push({
            type: 'plant_finished',
            plantId: nearestHost.id,
            plantKind: nearestHost.kind,
          });
        }

        if (!caterpillar.isMunching) caterpillar.munchProgress = 0;
        checkInstarUpgrade(events);

        if (caterpillar.growth >= 100 && phase === 'playing') {
          phase = 'ready_to_pupate';
          caterpillar.isMunching = false;
          caterpillar.munchProgress = 0;
          caterpillar.munchTargetId = null;
          events.push({ type: 'pupation_ready' });
        }
      }
      return;
    }

    // Off the host plant the bite ends. Hide still must not count as tasting a distractor.
    clearBite();
    if (caterpillar.isHiding) return;

    if (
      nearestDistractor &&
      (wrongPlantTimer <= 0 || lastWrongPlantId !== nearestDistractor.id)
    ) {
      const info = findPlantSpecies(species, nearestDistractor.kind);
      wrongPlantTimer = WRONG_PLANT_COOLDOWN;
      lastWrongPlantId = nearestDistractor.id;
      stats.wrongPlantsTouched += 1;
      events.push({
        type: 'wrong_plant',
        plantId: nearestDistractor.id,
        plantKind: nearestDistractor.kind,
        note: info.fieldNote,
      });
    }
  }

  function checkInstarUpgrade(events: GameEvent[]) {
    let targetInstar = 1;
    for (let i = 0; i < species.instarThresholds.length; i++) {
      if (caterpillar.growth >= species.instarThresholds[i]) {
        targetInstar = i + 1;
      }
    }
    let grew = false;
    while (caterpillar.instar < targetInstar) {
      caterpillar.instar += 1;
      caterpillar.bodyScale = species.instarScales[caterpillar.instar - 1];
      caterpillar.bodyRadius = species.baseBodyRadius * caterpillar.bodyScale;
      grew = true;
      events.push({
        type: 'instar_up',
        instar: caterpillar.instar,
        note: species.instarNotes[caterpillar.instar - 1],
      });
    }
    if (grew) {
      // Immediately push the newly grown body cleanly outside any adjacent stalk.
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
    }
  }

  function faceStem() {
    const inwardX = layout.pupationStem.x - caterpillar.x;
    const inwardZ = layout.pupationStem.z - caterpillar.z;
    if (inwardX * inwardX + inwardZ * inwardZ < 1e-8) return;
    // yaw = 0 faces world -Z, matching normal steering.
    caterpillar.yaw = Math.atan2(inwardX, -inwardZ);
  }

  function updatePupationCheck(events: GameEvent[]) {
    if (phase !== 'ready_to_pupate') return;
    const dist = Math.hypot(
      caterpillar.x - layout.pupationStem.x,
      caterpillar.z - layout.pupationStem.z,
    );
    if (dist <= layout.pupationStem.radius) {
      phase = 'pupating';
      pupationTimer = 0;
      const dx = caterpillar.x - layout.pupationStem.x;
      const dz = caterpillar.z - layout.pupationStem.z;
      const gripDist = layout.pupationStem.solidRadius + caterpillar.bodyRadius;
      pupationStartAngle = Math.atan2(dz, dx);
      pupationStartDist = Math.max(gripDist, Math.hypot(dx, dz));
      pupationGoalAngle = Math.atan2(PUPATION_GIRDLE_Z, PUPATION_GIRDLE_X);
      pupationGoalDist = gripDist;
      caterpillar.speed = 0;
      // A hit just before the stem must not leave the larva blinking up it.
      caterpillar.graceTimer = 0;
      caterpillar.isMunching = false;
      caterpillar.isHiding = false;
      caterpillar.isHidden = false;
      caterpillar.hiddenDuration = 0;
      if (bird.state !== 'patrol') {
        bird.state = 'recover';
        birdStateTimer = 0;
      }
      bird.telegraphProgress = 0;
      events.push({ type: 'pupating_started' });
    }
  }

  function getPatrolPosition(t: number, precession: number) {
    const orbitRadius = layout.gladeRadius * 0.78;
    // Precessing figure-eight sweeps across all quadrants and the outer rim,
    // eliminating any permanent blind zones.
    const lx = Math.sin(t) * orbitRadius;
    const lz = Math.sin(t * 2) * orbitRadius * 0.62;
    const cosP = Math.cos(precession);
    const sinP = Math.sin(precession);
    return {
      x: lx * cosP - lz * sinP,
      z: lx * sinP + lz * cosP,
      y: species.predator.patrolAltitude + Math.sin(t * 2.7) * 0.3,
    };
  }

  function advancePassiveBird(dt: number) {
    if (bird.state === 'patrol') {
      advancePatrol(dt);
    } else {
      advanceRecover(dt);
    }
  }

  function advancePatrol(dt: number) {
    const pred = species.predator;
    patrolTime += dt * pred.patrolSpeed;
    patrolPrecessionAngle += dt * pred.patrolPrecession;

    const prevX = bird.x;
    const prevZ = bird.z;
    const prevYaw = bird.yaw;
    const pos = getPatrolPosition(patrolTime, patrolPrecessionAngle);

    // Smooth blend prevents any position pop on the very first patrol frame.
    const blend = 1 - Math.exp(-6 * dt);
    bird.x += (pos.x - bird.x) * blend;
    bird.y += (pos.y - bird.y) * blend;
    bird.z += (pos.z - bird.z) * blend;
    bird.shadowX = bird.x;
    bird.shadowZ = bird.z;

    const dx = bird.x - prevX;
    const dz = bird.z - prevZ;
    if (Math.hypot(dx, dz) > 1e-5) {
      const nextYaw = Math.atan2(dx, -dz);
      const yawDelta = Math.atan2(
        Math.sin(nextYaw - prevYaw),
        Math.cos(nextYaw - prevYaw),
      );
      bird.yaw = nextYaw;
      const yawRate = dt > 1e-4 ? yawDelta / dt : 0;
      const targetRoll = Math.max(-0.6, Math.min(0.6, -yawRate * 0.35));
      bird.roll += (targetRoll - bird.roll) * (1 - Math.exp(-8 * dt));
    }
    bird.pitch *= 1 - Math.exp(-6 * dt);
    bird.wingPhase += dt * 9.5;
  }

  function updateBird(dt: number, events: GameEvent[]) {
    const pred = species.predator;

    if (bird.state === 'patrol') {
      if (bird.cooldownTimer > 0) {
        bird.cooldownTimer = Math.max(0, bird.cooldownTimer - dt);
      }

      const prevX = bird.x;
      const prevZ = bird.z;
      advancePatrol(dt);

      if (bird.cooldownTimer > 0 || caterpillar.graceTimer > 0) return;
      if (caterpillar.isHidden) return;

      let effectiveSpotRadius = pred.spotRadius;
      if (caterpillar.inShelter) effectiveSpotRadius *= 0.55;
      else if (caterpillar.isHiding) effectiveSpotRadius *= 0.72;

      const dist = Math.hypot(
        bird.shadowX - caterpillar.x,
        bird.shadowZ - caterpillar.z,
      );
      if (dist <= effectiveSpotRadius) {
        bird.state = 'telegraph';
        birdStateTimer = 0;
        telegraphAccum = 0;
        hiddenDuringTelegraphTimer = 0;
        bird.telegraphProgress = 0;
        bird.targetX = caterpillar.x;
        bird.targetZ = caterpillar.z;

        const rx = bird.x - bird.targetX;
        const rz = bird.z - bird.targetZ;
        telegraphAngle = Math.atan2(rz, rx);
        telegraphRadius = Math.max(2.6, Math.hypot(rx, rz));
        // Choose clockwise or counter-clockwise orbit matching patrol velocity so yaw never snaps.
        const vx = bird.x - prevX;
        const vz = bird.z - prevZ;
        const cross = rx * vz - rz * vx;
        telegraphOrbitDir = cross >= 0 ? 1 : -1;
        events.push({ type: 'bird_spotting' });
      }
      return;
    }

    if (bird.state === 'telegraph') {
      birdStateTimer += dt;
      // Freezing completely still in open grass slightly delays the bird's lock-on.
      const freezeSlow =
        caterpillar.isHiding && !caterpillar.inShelter && caterpillar.speed < 0.08
          ? 0.8
          : 1;
      telegraphAccum += dt * freezeSlow;
      bird.telegraphProgress = Math.min(1, telegraphAccum / pred.telegraphDuration);
      bird.wingPhase += dt * 12.5;

      const radiusEase = 1 - Math.exp(-3.2 * dt);
      telegraphRadius += (2.6 - telegraphRadius) * radiusEase;
      telegraphAngle += telegraphOrbitDir * 1.9 * dt;

      const prevX = bird.x;
      const prevZ = bird.z;
      const goalX = bird.targetX + Math.cos(telegraphAngle) * telegraphRadius;
      const goalZ = bird.targetZ + Math.sin(telegraphAngle) * telegraphRadius;
      const goalY = pred.patrolAltitude - bird.telegraphProgress * 1.05;

      const posEase = 1 - Math.exp(-7 * dt);
      bird.x += (goalX - bird.x) * posEase;
      bird.z += (goalZ - bird.z) * posEase;
      bird.y += (goalY - bird.y) * posEase;
      // Keep the bird shadow continuously beneath the bird (no sudden shadow jumps).
      bird.shadowX = bird.x;
      bird.shadowZ = bird.z;

      const dx = bird.x - prevX;
      const dz = bird.z - prevZ;
      if (Math.hypot(dx, dz) > 1e-5) {
        bird.yaw = Math.atan2(dx, -dz);
      }
      bird.pitch += (-0.18 - bird.pitch) * posEase;
      // Negative roll drops the inner right wing on a clockwise (+1) orbit.
      const targetRoll = -telegraphOrbitDir * 0.58;
      bird.roll += (targetRoll - bird.roll) * posEase;

      if (caterpillar.isHidden) {
        hiddenDuringTelegraphTimer += dt;
        if (hiddenDuringTelegraphTimer >= HIDE_BREAK_SIGHT_TIME) {
          bird.state = 'recover';
          birdStateTimer = 0;
          bird.telegraphProgress = 0;
          bird.cooldownTimer = pred.cooldown;
          stats.swoopsDodged += 1;
          events.push({ type: 'bird_dodged' });
          return;
        }
      } else {
        hiddenDuringTelegraphTimer = 0;
        // Tight tracking with slight velocity lead closes the passive straight-walk exploit.
        const leadX = caterpillar.x + Math.sin(caterpillar.yaw) * caterpillar.speed * 0.22;
        const leadZ = caterpillar.z - Math.cos(caterpillar.yaw) * caterpillar.speed * 0.22;
        const trackEase = 1 - Math.exp(-5.4 * dt);
        bird.targetX += (leadX - bird.targetX) * trackEase;
        bird.targetZ += (leadZ - bird.targetZ) * trackEase;
      }

      if (telegraphAccum >= pred.telegraphDuration) {
        bird.state = 'swoop';
        birdStateTimer = 0;
        swoopStrikeChecked = false;
        swoopStartX = bird.x;
        swoopStartY = bird.y;
        swoopStartZ = bird.z;

        // If target lies beneath a shelter canopy, skim cleanly over the foliage roof.
        const overShelter = layout.shelters.some(
          (s) =>
            Math.hypot(bird.targetX - s.x, bird.targetZ - s.z) <=
            s.coverRadius + 0.3,
        );
        swoopTroughY = overShelter ? 1.48 : 0.55;

        const dirX = bird.targetX - swoopStartX;
        const dirZ = bird.targetZ - swoopStartZ;
        const len = Math.max(0.01, Math.hypot(dirX, dirZ));
        swoopEndX = bird.targetX + (dirX / len) * 4.8;
        swoopEndZ = bird.targetZ + (dirZ / len) * 4.8;
        events.push({ type: 'bird_swoop' });
      }
      return;
    }

    if (bird.state === 'swoop') {
      birdStateTimer += dt;
      const rawT = Math.min(1, birdStateTimer / pred.swoopDuration);

      // Gentle mid-dive tracking during the first 30% of the swoop if still exposed.
      if (rawT < 0.3 && !caterpillar.isHidden) {
        const diveTrack = 1 - Math.exp(-3.2 * dt);
        bird.targetX += (caterpillar.x - bird.targetX) * diveTrack;
        bird.targetZ += (caterpillar.z - bird.targetZ) * diveTrack;
        const enteredShelter = layout.shelters.some(
          (s) =>
            Math.hypot(bird.targetX - s.x, bird.targetZ - s.z) <=
            s.coverRadius + 0.3,
        );
        if (enteredShelter) swoopTroughY = 1.48;
      }

      // Energy-consistent smoothstep timing: accelerates downhill (fastest at trough t=0.5),
      // then naturally decelerates as the Robin climbs back up!
      const s = rawT * rawT * (3 - 2 * rawT);
      const diveHeightProfile = Math.cos(Math.PI * s) * 0.5 + 0.5;
      // Smoothly joins swoopStartY -> swoopTroughY -> patrolAltitude.
      const baseAlt =
        s <= 0.5
          ? swoopStartY + (swoopTroughY - swoopStartY) * Math.sin(s * Math.PI)
          : pred.patrolAltitude +
            (swoopTroughY - pred.patrolAltitude) * Math.sin(s * Math.PI);

      const prevX = bird.x;
      const prevY = bird.y;
      const prevZ = bird.z;

      // Pass through (targetX, targetZ) cleanly at s = 0.5.
      const ctrlX = 2 * bird.targetX - 0.5 * (swoopStartX + swoopEndX);
      const ctrlZ = 2 * bird.targetZ - 0.5 * (swoopStartZ + swoopEndZ);
      const inv = 1 - s;
      bird.x = inv * inv * swoopStartX + 2 * inv * s * ctrlX + s * s * swoopEndX;
      bird.z = inv * inv * swoopStartZ + 2 * inv * s * ctrlZ + s * s * swoopEndZ;
      bird.y = Math.max(swoopTroughY, baseAlt + diveHeightProfile * 0.05);
      bird.shadowX = bird.x;
      bird.shadowZ = bird.z;
      bird.wingPhase += dt * (rawT < 0.55 ? 3.5 : 13.5);

      const dx = bird.x - prevX;
      const dy = bird.y - prevY;
      const dz = bird.z - prevZ;
      const horiz = Math.hypot(dx, dz);
      if (horiz > 1e-5) {
        bird.yaw = Math.atan2(dx, -dz);
        const targetPitch = Math.max(-0.85, Math.min(0.75, Math.atan2(dy, horiz)));
        bird.pitch += (targetPitch - bird.pitch) * (1 - Math.exp(-14 * dt));
      }
      bird.roll *= 1 - Math.exp(-10 * dt);

      // Check impact cleanly at the trough of the dive.
      if (!swoopStrikeChecked && rawT >= 0.5) {
        swoopStrikeChecked = true;
        const strikeDist = Math.hypot(
          caterpillar.x - bird.targetX,
          caterpillar.z - bird.targetZ,
        );
        const safelyHidden =
          caterpillar.isHidden &&
          caterpillar.hiddenDuration >= MIN_HIDDEN_TIME_TO_DODGE;

        if (
          !safelyHidden &&
          caterpillar.graceTimer <= 0 &&
          strikeDist <= pred.strikeRadius
        ) {
          caterpillar.vitality = Math.max(0, caterpillar.vitality - 1);
          caterpillar.graceTimer = GRACE_DURATION;
          stats.hitsTaken += 1;
          events.push({
            type: 'player_hit',
            vitalityRemaining: caterpillar.vitality,
          });
          if (caterpillar.vitality <= 0) {
            phase = 'caught';
            // Nothing counts this down once play stops, and the larva blinks while it runs.
            caterpillar.graceTimer = 0;
            bird.state = 'recover';
            birdStateTimer = 0;
            bird.telegraphProgress = 0;
            events.push({ type: 'game_over' });
          }
        } else {
          stats.swoopsDodged += 1;
          events.push({ type: 'bird_dodged' });
        }
      }

      if (rawT >= 1) {
        bird.state = 'recover';
        birdStateTimer = 0;
        bird.telegraphProgress = 0;
        bird.cooldownTimer = pred.cooldown;
      }
      return;
    }

    advanceRecover(dt);
  }

  function advanceRecover(dt: number) {
    const pred = species.predator;
    birdStateTimer += dt;
    // Keep advancing patrol gently so recovery smoothly rejoins a forward moving point.
    patrolTime += dt * pred.patrolSpeed * 0.5;
    patrolPrecessionAngle += dt * pred.patrolPrecession * 0.5;

    const t = Math.min(1, birdStateTimer / RECOVER_DURATION);
    const goal = getPatrolPosition(patrolTime, patrolPrecessionAngle);

    const ease = 1 - Math.exp(-3.0 * dt);
    const prevX = bird.x;
    const prevZ = bird.z;
    bird.x += (goal.x - bird.x) * ease;
    bird.y += (goal.y - bird.y) * ease;
    bird.z += (goal.z - bird.z) * ease;
    bird.shadowX = bird.x;
    bird.shadowZ = bird.z;
    bird.wingPhase += dt * 11;
    bird.pitch *= 1 - ease;
    bird.roll *= 1 - ease;

    const dx = bird.x - prevX;
    const dz = bird.z - prevZ;
    if (Math.hypot(dx, dz) > 1e-5) {
      bird.yaw = Math.atan2(dx, -dz);
    }

    if (t >= 1) {
      bird.state = 'patrol';
      birdStateTimer = 0;
    }
  }

  return {
    species,
    habitat,
    get layout() {
      return layout;
    },
    get phase() {
      return phase;
    },
    caterpillar,
    bird,
    get plants() {
      return layout.plants;
    },
    get shelters() {
      return layout.shelters;
    },
    get pupationStem() {
      return layout.pupationStem;
    },
    get colliders() {
      return layout.colliders;
    },
    get activeContacts() {
      return activeContacts;
    },
    get pupationProgress() {
      return Math.min(1, pupationTimer / PUPATION_DURATION);
    },
    stats,
    start() {
      if (phase === 'title') {
        phase = 'playing';
      }
    },
    reset(newSeed?: number) {
      resetState(newSeed ?? Date.now(), 'playing');
    },
    step,
  };
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function createInitialCaterpillar(species: SpeciesConfig): CaterpillarState {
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
    hiddenDuration: 0,
    isMunching: false,
    munchProgress: 0,
    munchTargetId: null,
    vitality: species.maxVitality,
    maxVitality: species.maxVitality,
    graceTimer: 0,
    toxicity: 0,
  };
}

function createInitialBird(
  species: SpeciesConfig,
  habitat: HabitatConfig,
): BirdSimState {
  return {
    state: 'patrol',
    x: habitat.gladeRadius * 0.55,
    y: species.predator.patrolAltitude,
    z: -habitat.gladeRadius * 0.4,
    yaw: 0,
    pitch: 0,
    roll: 0,
    wingPhase: 0,
    shadowX: habitat.gladeRadius * 0.55,
    shadowZ: -habitat.gladeRadius * 0.4,
    targetX: 0,
    targetZ: 0,
    telegraphProgress: 0,
    cooldownTimer: 2.6,
  };
}

function createInitialStats(): RunStats {
  return {
    hostBitesTaken: 0,
    plantsFinished: 0,
    wrongPlantsTouched: 0,
    swoopsDodged: 0,
    hitsTaken: 0,
    elapsedSeconds: 0,
  };
}
