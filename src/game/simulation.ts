// Pure game simulation for the caterpillar stage — no Three.js or DOM imports,
// so every rule (eating, growth, hiding, bird swoops, pupation) can be verified
// cleanly with automated unit tests.

import {
  findPlantSpecies,
  type HabitatConfig,
  type PlantKind,
  type SpeciesConfig,
} from '../data/species';
import {
  createWorldLayout,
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
  /** Facing angle where yaw = 0 faces world -Z and +yaw turns towards +X. */
  yaw: number;
  speed: number;
  /** Growth percentage from 0 to 100. */
  growth: number;
  /** Current instar (1 to 5). */
  instar: number;
  /** Visual body scale derived from current instar. */
  bodyScale: number;
  isHiding: boolean;
  inShelter: boolean;
  /** True when camouflaged safely from overhead birds. */
  isHidden: boolean;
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
  wingPhase: number;
  shadowX: number;
  shadowZ: number;
  targetX: number;
  targetZ: number;
  /** 0..1 countdown progress during the warning telegraph. */
  telegraphProgress: number;
  /** Seconds remaining before the bird can spot the caterpillar again. */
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
  readonly pupationProgress: number;
  readonly stats: Readonly<RunStats>;
  start(): void;
  reset(newSeed?: number): void;
  step(dt: number, input: SimInput): GameEvent[];
}

const SPEED_EASE = 7.5;
const MUNCH_DURATION = 0.58;
const WRONG_PLANT_COOLDOWN = 4.0;
const PUPATION_DURATION = 3.6;
const HIDE_BREAK_SIGHT_TIME = 0.4;
const GRACE_DURATION = 2.3;
const RECOVER_DURATION = 1.6;
const GLADE_MARGIN = 0.85;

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

  // Internal bird flight state
  let patrolTime = 0;
  let birdStateTimer = 0;
  let hiddenDuringTelegraphTimer = 0;
  let telegraphStartAngle = 0;
  let telegraphRadius = 2.6;
  let swoopStartX = 0;
  let swoopStartY = species.predator.patrolAltitude;
  let swoopStartZ = 0;
  let swoopEndX = 0;
  let swoopEndZ = 0;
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

    Object.assign(caterpillar, createInitialCaterpillar(species));
    Object.assign(bird, createInitialBird(species, habitat));
    Object.assign(stats, createInitialStats());

    patrolTime = 0;
    birdStateTimer = 0;
    hiddenDuringTelegraphTimer = 0;
    telegraphStartAngle = 0;
    telegraphRadius = 2.6;
    swoopStrikeChecked = false;
  }

  function step(rawDt: number, input: SimInput): GameEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: GameEvent[] = [];

    if (phase === 'title') {
      // Let the Robin glide peacefully in the background behind the title card.
      advancePassiveBird(dt);
      return events;
    }

    if (phase === 'complete' || phase === 'caught') {
      advancePassiveBird(dt);
      return events;
    }

    if (phase === 'pupating') {
      pupationTimer += dt;
      caterpillar.speed = 0;
      caterpillar.isMunching = false;
      caterpillar.isHiding = false;
      caterpillar.isHidden = false;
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

    updateCaterpillarMovement(dt, input);
    updateShelterState(input.hideHeld);
    updateFeeding(dt, events);
    updatePupationCheck(events);

    if (phase === 'playing' || phase === 'ready_to_pupate') {
      updateBird(dt, events);
    }

    return events;
  }

  function updateCaterpillarMovement(dt: number, input: SimInput) {
    const push = Math.min(1, Math.hypot(input.wishX, input.wishZ));
    caterpillar.isHiding = input.hideHeld;

    let targetSpeed = 0;
    // Holding Hide curls the caterpillar down and slows movement to a stealthy creep.
    const speedFactor = input.hideHeld ? 0.16 : 1;

    if (push > 0.01) {
      const nx = input.wishX / push;
      const nz = input.wishZ / push;
      // yaw = 0 faces world -Z; positive yaw turns clockwise towards +X.
      const desiredYaw = Math.atan2(nx, -nz);
      let turn = desiredYaw - caterpillar.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const maxTurn = species.turnSpeed * dt;
      caterpillar.yaw += Math.max(-maxTurn, Math.min(maxTurn, turn));

      const facing = Math.max(0.25, Math.cos(turn));
      targetSpeed = species.maxSpeed * push * facing * speedFactor;
    }

    const ease = 1 - Math.exp(-SPEED_EASE * dt);
    caterpillar.speed += (targetSpeed - caterpillar.speed) * ease;
    if (caterpillar.speed < 0.001) caterpillar.speed = 0;

    let nextX = caterpillar.x + Math.sin(caterpillar.yaw) * caterpillar.speed * dt;
    let nextZ = caterpillar.z - Math.cos(caterpillar.yaw) * caterpillar.speed * dt;

    // Keep the caterpillar inside the woodland-edge clearing with smooth edge sliding.
    const maxRadius = layout.gladeRadius - GLADE_MARGIN;
    const dist = Math.hypot(nextX, nextZ);
    if (dist > maxRadius && dist > 1e-6) {
      nextX = (nextX / dist) * maxRadius;
      nextZ = (nextZ / dist) * maxRadius;
    }

    caterpillar.x = nextX;
    caterpillar.z = nextZ;
  }

  function updateShelterState(hideHeld: boolean) {
    let insideCover = false;
    for (const shelter of layout.shelters) {
      if (
        Math.hypot(caterpillar.x - shelter.x, caterpillar.z - shelter.z) <=
        shelter.coverRadius
      ) {
        insideCover = true;
        break;
      }
    }
    caterpillar.inShelter = insideCover;
    // Safely concealed when ducking/freezing beneath fern fronds or fallen oak leaves.
    caterpillar.isHidden = insideCover && hideHeld;
  }

  function updateFeeding(dt: number, events: GameEvent[]) {
    if (phase !== 'playing' || caterpillar.isHiding) {
      caterpillar.isMunching = false;
      caterpillar.munchProgress = 0;
      caterpillar.munchTargetId = null;
      return;
    }

    // Look for the nearest edible host plant within reach.
    let nearestHost: PlantInstance | null = null;
    let nearestHostDist = Infinity;
    let nearestDistractor: PlantInstance | null = null;
    let nearestDistractorDist = Infinity;

    for (const plant of layout.plants) {
      const dist = Math.hypot(caterpillar.x - plant.x, caterpillar.z - plant.z);
      if (plant.isHost) {
        if (plant.bitesRemaining > 0 && dist <= plant.radius && dist < nearestHostDist) {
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
      caterpillar.isMunching = true;
      caterpillar.munchProgress += dt / MUNCH_DURATION;

      if (caterpillar.munchProgress >= 1) {
        caterpillar.munchProgress = 0;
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

        checkInstarUpgrade(events);

        if (caterpillar.growth >= 100 && phase === 'playing') {
          phase = 'ready_to_pupate';
          caterpillar.isMunching = false;
          caterpillar.munchTargetId = null;
          events.push({ type: 'pupation_ready' });
        }
      }
      return;
    }

    caterpillar.isMunching = false;
    caterpillar.munchProgress = 0;
    caterpillar.munchTargetId = null;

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
    while (caterpillar.instar < targetInstar) {
      caterpillar.instar += 1;
      caterpillar.bodyScale = species.instarScales[caterpillar.instar - 1];
      events.push({
        type: 'instar_up',
        instar: caterpillar.instar,
        note: species.instarNotes[caterpillar.instar - 1],
      });
    }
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
      caterpillar.speed = 0;
      caterpillar.isMunching = false;
      caterpillar.isHiding = false;
      caterpillar.isHidden = false;
      // Gently snap towards the stem base for the metamorphosis close-up.
      caterpillar.x = layout.pupationStem.x;
      caterpillar.z = layout.pupationStem.z;
      // Ease the Robin back to patrol smoothly instead of snapping its position.
      if (bird.state !== 'patrol') {
        bird.state = 'recover';
        birdStateTimer = 0;
      }
      bird.telegraphProgress = 0;
      events.push({ type: 'pupating_started' });
    }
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
    const orbitRadius = layout.gladeRadius * 0.62;
    const prevX = bird.x;
    const prevZ = bird.z;

    // Gentle figure-eight glide over the woodland clearing.
    bird.x = Math.sin(patrolTime) * orbitRadius;
    bird.z = Math.sin(patrolTime * 2) * orbitRadius * 0.55;
    bird.y = pred.patrolAltitude + Math.sin(patrolTime * 3.1) * 0.35;
    bird.shadowX = bird.x;
    bird.shadowZ = bird.z;

    const dx = bird.x - prevX;
    const dz = bird.z - prevZ;
    if (Math.hypot(dx, dz) > 1e-5) {
      bird.yaw = Math.atan2(dx, -dz);
    }
    bird.pitch = 0;
    bird.wingPhase += dt * 9.5;
  }

  function updateBird(dt: number, events: GameEvent[]) {
    const pred = species.predator;
    if (bird.cooldownTimer > 0) {
      bird.cooldownTimer = Math.max(0, bird.cooldownTimer - dt);
    }

    if (bird.state === 'patrol') {
      advancePatrol(dt);

      if (bird.cooldownTimer > 0 || caterpillar.graceTimer > 0) return;
      if (caterpillar.isHidden) return;

      // Shelter canopy partially masks the caterpillar even before pressing Hide;
      // freezing in the open grass gives a smaller cryptic camouflage bonus.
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
        hiddenDuringTelegraphTimer = 0;
        bird.telegraphProgress = 0;
        bird.targetX = caterpillar.x;
        bird.targetZ = caterpillar.z;
        // Start circling from the bird's actual current angle & radius so there is no jump.
        telegraphStartAngle = Math.atan2(
          bird.z - bird.targetZ,
          bird.x - bird.targetX,
        );
        telegraphRadius = Math.max(
          2.6,
          Math.hypot(bird.x - bird.targetX, bird.z - bird.targetZ),
        );
        events.push({ type: 'bird_spotting' });
      }
      return;
    }

    if (bird.state === 'telegraph') {
      birdStateTimer += dt;
      bird.telegraphProgress = Math.min(1, birdStateTimer / pred.telegraphDuration);
      bird.wingPhase += dt * 13;

      // Smoothly tighten the orbit radius from entry distance down to 2.6 units.
      const radiusEase = 1 - Math.exp(-3.5 * dt);
      telegraphRadius += (2.6 - telegraphRadius) * radiusEase;

      // Circle slightly above the spotted patch while preparing to dive.
      const bankAngle = telegraphStartAngle + birdStateTimer * 2.1;
      const prevX = bird.x;
      const prevZ = bird.z;
      bird.x = bird.targetX + Math.cos(bankAngle) * telegraphRadius;
      bird.z = bird.targetZ + Math.sin(bankAngle) * telegraphRadius;
      bird.y = pred.patrolAltitude - bird.telegraphProgress * 1.1;
      const dx = bird.x - prevX;
      const dz = bird.z - prevZ;
      if (Math.hypot(dx, dz) > 1e-5) {
        bird.yaw = Math.atan2(dx, -dz);
      }
      bird.pitch = -0.18;

      if (caterpillar.isHidden) {
        hiddenDuringTelegraphTimer += dt;
        // If the caterpillar ducks safely into cover before the dive, the Robin loses sight!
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
        // Gently track an exposed, moving caterpillar during the telegraph window.
        const trackEase = 1 - Math.exp(-2.8 * dt);
        bird.targetX += (caterpillar.x - bird.targetX) * trackEase;
        bird.targetZ += (caterpillar.z - bird.targetZ) * trackEase;
      }

      bird.shadowX = bird.targetX;
      bird.shadowZ = bird.targetZ;

      if (birdStateTimer >= pred.telegraphDuration) {
        bird.state = 'swoop';
        birdStateTimer = 0;
        swoopStrikeChecked = false;
        swoopStartX = bird.x;
        swoopStartY = bird.y;
        swoopStartZ = bird.z;

        const dirX = bird.targetX - swoopStartX;
        const dirZ = bird.targetZ - swoopStartZ;
        const len = Math.max(0.01, Math.hypot(dirX, dirZ));
        swoopEndX = bird.targetX + (dirX / len) * 5.2;
        swoopEndZ = bird.targetZ + (dirZ / len) * 5.2;
        events.push({ type: 'bird_swoop' });
      }
      return;
    }

    if (bird.state === 'swoop') {
      birdStateTimer += dt;
      const t = Math.min(1, birdStateTimer / pred.swoopDuration);
      bird.wingPhase += dt * 4.5;

      // Quadratic Bezier dive passing low through (targetX, 0.42, targetZ) at t = 0.5.
      const ctrlX = 2 * bird.targetX - 0.5 * (swoopStartX + swoopEndX);
      const ctrlZ = 2 * bird.targetZ - 0.5 * (swoopStartZ + swoopEndZ);
      const ctrlY = 2 * 0.42 - 0.5 * (swoopStartY + pred.patrolAltitude);

      const inv = 1 - t;
      const prevX = bird.x;
      const prevY = bird.y;
      const prevZ = bird.z;

      bird.x = inv * inv * swoopStartX + 2 * inv * t * ctrlX + t * t * swoopEndX;
      bird.y = Math.max(
        0.38,
        inv * inv * swoopStartY + 2 * inv * t * ctrlY + t * t * pred.patrolAltitude,
      );
      bird.z = inv * inv * swoopStartZ + 2 * inv * t * ctrlZ + t * t * swoopEndZ;
      bird.shadowX = bird.x;
      bird.shadowZ = bird.z;

      const dx = bird.x - prevX;
      const dy = bird.y - prevY;
      const dz = bird.z - prevZ;
      const horiz = Math.hypot(dx, dz);
      if (horiz > 1e-5) {
        bird.yaw = Math.atan2(dx, -dz);
        bird.pitch = Math.atan2(dy, horiz);
      }

      // Check impact near the bottom of the swoop arc.
      if (!swoopStrikeChecked && t >= 0.5) {
        swoopStrikeChecked = true;
        const strikeDist = Math.hypot(
          caterpillar.x - bird.targetX,
          caterpillar.z - bird.targetZ,
        );
        if (
          !caterpillar.isHidden &&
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
            // Pull up smoothly from the swoop instead of teleporting back to patrol.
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

      if (t >= 1) {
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
    const t = Math.min(1, birdStateTimer / RECOVER_DURATION);
    const orbitRadius = layout.gladeRadius * 0.62;
    const goalX = Math.sin(patrolTime) * orbitRadius;
    const goalZ = Math.sin(patrolTime * 2) * orbitRadius * 0.55;
    const goalY = pred.patrolAltitude;

    const ease = 1 - Math.exp(-3.2 * dt);
    const prevX = bird.x;
    const prevZ = bird.z;
    bird.x += (goalX - bird.x) * ease;
    bird.y += (goalY - bird.y) * ease;
    bird.z += (goalZ - bird.z) * ease;
    bird.shadowX = bird.x;
    bird.shadowZ = bird.z;
    bird.wingPhase += dt * 11;
    bird.pitch *= 1 - ease;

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

function createInitialCaterpillar(species: SpeciesConfig): CaterpillarState {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    growth: 0,
    instar: 1,
    bodyScale: species.instarScales[0],
    isHiding: false,
    inShelter: false,
    isHidden: false,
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
    x: habitat.gladeRadius * 0.5,
    y: species.predator.patrolAltitude,
    z: -habitat.gladeRadius * 0.4,
    yaw: 0,
    pitch: 0,
    wingPhase: 0,
    shadowX: habitat.gladeRadius * 0.5,
    shadowZ: -habitat.gladeRadius * 0.4,
    targetX: 0,
    targetZ: 0,
    telegraphProgress: 0,
    // Give the player a few calm seconds at the start to get their bearings.
    cooldownTimer: 4.5,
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
