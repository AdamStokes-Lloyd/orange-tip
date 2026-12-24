// Pure game simulation for the caterpillar stage — no Three.js or DOM imports,
// so physics, object collisions, stealth, the hunting wasp, and pupation are all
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
import { createWasp, type PredatorSimState } from './wasp';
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
  /** True when still and close to a host plant's pods, which makes it harder to notice. */
  isBlending: boolean;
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

export interface RunStats {
  hostBitesTaken: number;
  plantsFinished: number;
  wrongPlantsTouched: number;
  strikesDodged: number;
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
  | { type: 'predator_warning' }
  | { type: 'predator_strike' }
  | { type: 'predator_dodged' }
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
  readonly predator: Readonly<PredatorSimState>;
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
const PUPATION_DURATION = 6.2;
/**
 * Pupation progress spent walking along the ground to the foot of the stem.
 * The vertical climb only starts after this, so the body does not rise while
 * it is still closing the gap to the bark.
 */
export const PUPATION_GROUND_APPROACH = 0.1;
/** Pupation progress when the climb ends and the larva starts to spin its girdle. */
export const PUPATION_CLIMB_END = 0.28;
/**
 * Pupation progress when the girdle is spun and the chrysalis takes over.
 * The larva mesh shows below this value and the chrysalis mesh at and above it,
 * so the two never share a frame.
 */
export const PUPATION_CHRYSALIS = 0.66;
/** A caterpillar draws itself in, short and stout, before it sheds its last skin. */
const PUPATION_SHRINK = 0.62;
/** Silk-girdle side of the stem. Matches the chrysalis anchor in flora.ts. */
const PUPATION_GIRDLE_X = 0.23;
const PUPATION_GIRDLE_Z = 0.04;
const PUPATION_GIRDLE_HEIGHT = 0.95;

/** True while the caterpillar mesh should be on screen. */
export function isLarvaVisible(pupationProgress: number): boolean {
  return pupationProgress < PUPATION_CHRYSALIS;
}

/** True once the chrysalis mesh should be on screen. */
export function isChrysalisVisible(pupationProgress: number): boolean {
  return pupationProgress >= PUPATION_CHRYSALIS;
}
const SHELTER_FRINGE_GRACE = 0.22;
const GRACE_DURATION = 2.4;
const GLADE_MARGIN = 0.55;
/** Below this speed a hiding caterpillar counts as still. */
const STILL_SPEED = 0.08;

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

  const caterpillar: CaterpillarState = createInitialCaterpillar(species);
  const wasp = createWasp(species.predator, layout);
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
    wasp.reset(layout);
    Object.assign(stats, createInitialStats());

  }

  function step(rawDt: number, input: SimInput): GameEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: GameEvent[] = [];

    if (phase === 'title' || phase === 'complete' || phase === 'caught') {
      activeContacts = [];
      wasp.fly(dt);
      return events;
    }

    if (phase === 'pupating') {
      pupationTimer += dt;
      const progress = Math.min(1, pupationTimer / PUPATION_DURATION);
      caterpillar.isMunching = false;
      caterpillar.isHiding = false;
      caterpillar.isHidden = false;
      caterpillar.isBlending = false;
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
        const climbSpan = PUPATION_CLIMB_END - PUPATION_GROUND_APPROACH;
        const climbT = smoothstep(
          Math.min(1, (progress - PUPATION_GROUND_APPROACH) / climbSpan),
        );
        caterpillar.y = climbT * PUPATION_GIRDLE_HEIGHT;
        const drawnIn = smoothstep(
          Math.max(
            0,
            Math.min(
              1,
              (progress - PUPATION_CLIMB_END) / (PUPATION_CHRYSALIS - PUPATION_CLIMB_END),
            ),
          ),
        );
        // Creep up as the body shortens, so its middle stays inside the silk.
        caterpillar.y += drawnIn * 0.4;
        const grown = species.instarScales[caterpillar.instar - 1];
        caterpillar.bodyScale = grown * (1 - PUPATION_SHRINK * drawnIn);
        // The thinner body closes on the bark as it goes.
        const closer = pupationGoalDist - 0.24 * drawnIn;
        caterpillar.x = stemX + Math.cos(pupationGoalAngle) * closer;
        caterpillar.z = stemZ + Math.sin(pupationGoalAngle) * closer;
      }
      // A little crawl wave while the scripted climb is underway. Position is
      // set above; this speed is only for the inchworm visual.
      caterpillar.speed = progress < PUPATION_CLIMB_END ? 0.55 : 0;
      faceStem();

      wasp.fly(dt);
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
    updateBlending();
    updatePupationCheck(events);

    if (phase === 'playing' || phase === 'ready_to_pupate') {
      updatePredator(dt, events);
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
      wasp.state.state === 'warning' &&
      openHideHintTimer <= 0
    ) {
      openHideHintTimer = OPEN_HIDE_HINT_COOLDOWN;
      events.push({ type: 'open_hide_hint' });
    }
  }

  // Real larvae rest along a stem or pod, where they are very hard to see.
  function updateBlending() {
    caterpillar.isBlending =
      caterpillar.isHiding &&
      !caterpillar.inShelter &&
      caterpillar.speed < STILL_SPEED &&
      layout.plants.some(
        (plant) =>
          plant.isHost &&
          plant.bitesRemaining > 0 &&
          Math.hypot(caterpillar.x - plant.x, caterpillar.z - plant.z) <= plant.radius,
      );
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
      caterpillar.isBlending = false;
      caterpillar.hiddenDuration = 0;
      wasp.giveUp();
      events.push({ type: 'pupating_started' });
    }
  }

  function updatePredator(dt: number, events: GameEvent[]) {
    wasp.hunt(dt, caterpillar, (outcome) => {
      if (outcome === 'noticed') {
        events.push({ type: 'predator_warning' });
      } else if (outcome === 'struck') {
        events.push({ type: 'predator_strike' });
      } else if (outcome === 'dodged') {
        stats.strikesDodged += 1;
        events.push({ type: 'predator_dodged' });
      } else {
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
          events.push({ type: 'game_over' });
        }
      }
    });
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
    predator: wasp.state,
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
    isBlending: false,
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

function createInitialStats(): RunStats {
  return {
    hostBitesTaken: 0,
    plantsFinished: 0,
    wrongPlantsTouched: 0,
    strikesDodged: 0,
    hitsTaken: 0,
    elapsedSeconds: 0,
  };
}
