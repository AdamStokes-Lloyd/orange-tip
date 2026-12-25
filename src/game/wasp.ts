// How the hunting wasp behaves: it searches from plant to plant at flower
// height, closes in with a side-to-side hover, darts, lands briefly and drifts
// off. Pure rules with no Three.js, so whole hunts can be tested quickly. The
// simulation owns the caterpillar and decides what a strike costs.

import type { PredatorSpecies } from '../data/species';
import { mulberry32, type WorldLayout } from './worldLayout';

export type PredatorState = 'patrol' | 'warning' | 'strike' | 'leave';

export interface PredatorSimState {
  state: PredatorState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Bank angle in radians during turns. */
  roll: number;
  /** Where it believes the caterpillar is. */
  targetX: number;
  targetZ: number;
  /** 0..1 countdown from being noticed to the strike. */
  warningProgress: number;
  /** Seconds before it can notice the caterpillar again. */
  cooldownTimer: number;
}

/** What the wasp can sense of the caterpillar. */
export interface Prey {
  x: number;
  /** How high up it is. Only a hunter on foot takes any notice of this. */
  y?: number;
  z: number;
  yaw: number;
  speed: number;
  bodyRadius: number;
  isHiding: boolean;
  inShelter: boolean;
  isHidden: boolean;
  isBlending: boolean;
  hiddenDuration: number;
  graceTimer: number;
  /** Only a hunter that feels its way takes any notice of this. */
  isMunching?: boolean;
}

/** The last two come only from a spider: it stirs on its stem, and it meets the horn. */
export type HuntOutcome = 'noticed' | 'struck' | 'hit' | 'dodged' | 'stirs' | 'repelled';

/** What else a spider goes by. */
export interface HuntConditions {
  /** How hard it is raining, from 0 to 1. */
  rain: number;
  /** Too big and bright to be lost by lying still. */
  grown: boolean;
  hornOut: boolean;
}

export interface Wasp {
  readonly state: Readonly<PredatorSimState>;
  reset(layout: WorldLayout): void;
  /** Flies without hunting, behind the title card and after a run. */
  fly(dt: number): void;
  hunt(
    dt: number,
    prey: Readonly<Prey>,
    report: (outcome: HuntOutcome) => void,
    about?: Readonly<HuntConditions>,
  ): void;
  /** Loses interest at once. */
  giveUp(): void;
}

const INSPECT_DISTANCE = 0.8;
const INSPECT_LOW = 1.05;
/** A wasp that cannot reach a stop tries another one after this long. */
const MAX_TRAVEL_TIME = 9;
const RECENT_STOPS = 5;
/** How strongly half-eaten plants draw it. Wasps learn to search damaged leaves. */
const DAMAGE_PULL = 8;
const FIRST_NOTICE_DELAY = 6;
const HOVER_HEIGHT = 0.95;
const HOVER_SWAY = 0.55;
const HIDE_BREAK_SIGHT_TIME = 0.3;
const MIN_HIDDEN_TIME_TO_DODGE = 0.2;
const LANDING_DURATION = 0.4;
const LEAVE_DURATION = 1.65;
/** After a hunt it flies on to a plant at least this far away. */
const MOVE_ON_DISTANCE = 6;

export function createWasp(species: PredatorSpecies, firstLayout: WorldLayout): Wasp {
  let layout = firstLayout;
  let random = mulberry32(0);
  let clock = 0;
  let velocityX = 0;
  let velocityY = 0;
  let velocityZ = 0;

  let stop = 0;
  let recent: number[] = [];
  let travelTime = 0;
  let inspecting = false;
  let inspectTimer = 0;
  let inspectAngle = 0;
  let inspectTurn = 1;

  let stateTimer = 0;
  let warningTime = 0;
  let hiddenTime = 0;
  let hoverBearing = 0;
  let startX = 0;
  let startY = 0;
  let startZ = 0;
  let startDistance = 0;
  let landY = 0;
  let landed = false;

  const wasp = {} as PredatorSimState;
  reset(firstLayout);

  function reset(nextLayout: WorldLayout) {
    layout = nextLayout;
    random = mulberry32((nextLayout.seed ^ 0x5a5b) >>> 0);
    clock = 0;
    velocityX = velocityY = velocityZ = 0;
    stateTimer = warningTime = hiddenTime = 0;
    recent = [];
    Object.assign(wasp, {
      state: 'patrol',
      x: layout.gladeRadius * 0.55,
      y: species.cruiseHeight,
      z: -layout.gladeRadius * 0.4,
      yaw: 0,
      pitch: 0,
      roll: 0,
      targetX: 0,
      targetZ: 0,
      warningProgress: 0,
      cooldownTimer: FIRST_NOTICE_DELAY,
    } satisfies PredatorSimState);
    chooseStop();
  }

  /** Picks the next plant: usually a fairly near one, and never one just searched. */
  function chooseStop(avoid?: { x: number; z: number }) {
    const weights = layout.plants.map((plant, index) => {
      if (recent.includes(index)) return 0;
      if (
        avoid &&
        Math.hypot(plant.x - avoid.x, plant.z - avoid.z) < MOVE_ON_DISTANCE
      ) {
        return 0;
      }
      const distance = Math.hypot(plant.x - wasp.x, plant.z - wasp.z);
      const nearness = 0.12 + Math.exp(-(((distance - 6) / 4) ** 2));
      const damaged = plant.bitesRemaining < plant.bitesTotal;
      return nearness * (damaged ? DAMAGE_PULL : 1);
    });
    let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
    let next = weights.findIndex((weight) => (pick -= weight) < 0);
    if (next < 0) next = Math.floor(random() * layout.plants.length);
    stop = next;
    recent = [next, ...recent].slice(0, RECENT_STOPS);
    travelTime = 0;
    inspecting = false;
  }

  /** Eases the velocity towards a wanted one, so the path never kinks or jumps. */
  function steer(dt: number, x: number, y: number, z: number, rate: number) {
    const ease = 1 - Math.exp(-rate * dt);
    velocityX += (x - velocityX) * ease;
    velocityY += (y - velocityY) * ease;
    velocityZ += (z - velocityZ) * ease;
    wasp.x += velocityX * dt;
    wasp.y = Math.max(0.2, wasp.y + velocityY * dt);
    wasp.z += velocityZ * dt;
  }

  /** Turns smoothly towards a direction, banking and tipping with the flight. */
  function face(dt: number, x: number, z: number, pitch: number, rate = 7) {
    if (Math.hypot(x, z) > 1e-4) {
      const off = Math.atan2(x, -z) - wasp.yaw;
      const turn =
        Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-rate * dt));
      wasp.yaw += turn;
      const bank = dt > 1e-4 ? Math.max(-0.5, Math.min(0.5, (-turn / dt) * 0.16)) : wasp.roll;
      wasp.roll += (bank - wasp.roll) * (1 - Math.exp(-8 * dt));
    }
    wasp.pitch += (pitch - wasp.pitch) * (1 - Math.exp(-8 * dt));
  }

  function search(dt: number, speed: number, height: number) {
    clock += dt;
    const plant = layout.plants[stop];
    if (!plant) {
      steer(dt, 0, 0, 0, 3);
      return;
    }

    if (inspecting) {
      inspectTimer -= dt;
      inspectAngle += inspectTurn * 0.95 * dt;
      const goalX = plant.x + Math.cos(inspectAngle) * INSPECT_DISTANCE;
      const goalZ = plant.z + Math.sin(inspectAngle) * INSPECT_DISTANCE;
      const goalY = (INSPECT_LOW + height) / 2 + Math.cos(clock * 1.7) * (height - INSPECT_LOW) / 2;
      steer(dt, (goalX - wasp.x) * 3, (goalY - wasp.y) * 2.4, (goalZ - wasp.z) * 3, 6);
      face(dt, plant.x - wasp.x, plant.z - wasp.z, -0.12);
      if (inspectTimer <= 0) chooseStop();
      return;
    }

    travelTime += dt;
    const dx = plant.x - wasp.x;
    const dz = plant.z - wasp.z;
    const distance = Math.max(0.001, Math.hypot(dx, dz));
    if (distance < INSPECT_DISTANCE + 0.35) {
      inspecting = true;
      inspectTimer = species.inspectTime * (0.7 + random() * 0.6);
      inspectAngle = Math.atan2(-dz, -dx);
      inspectTurn = random() < 0.5 ? -1 : 1;
      return;
    }
    if (travelTime > MAX_TRAVEL_TIME) {
      chooseStop();
      return;
    }
    // Weave across the line of flight, less so when arriving.
    const weave = Math.sin(clock * 2.6) * 0.6 * Math.min(1, distance / 3);
    const pace = speed * Math.min(1, 0.45 + distance / 4);
    steer(
      dt,
      ((dx - dz * weave) / distance) * pace,
      (height + Math.sin(clock * 3.1) * 0.16 - wasp.y) * 1.8,
      ((dz + dx * weave) / distance) * pace,
      3.4,
    );
    face(dt, velocityX, velocityZ, -0.08);
  }

  function enter(state: PredatorState) {
    wasp.state = state;
    stateTimer = 0;
    if (state !== 'warning' && state !== 'strike') wasp.warningProgress = 0;
  }

  function leave(prey?: { x: number; z: number }) {
    enter('leave');
    wasp.cooldownTimer = species.cooldown;
    chooseStop(prey);
  }

  /** Slow and uninterested, climbing a little before the next search. */
  function drift(dt: number) {
    stateTimer += dt;
    search(dt, species.cruiseSpeed * 0.75, species.cruiseHeight + 0.5);
    if (stateTimer >= LEAVE_DURATION) enter('patrol');
  }

  function notice(prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    if (wasp.cooldownTimer > 0 || prey.graceTimer > 0 || prey.isHidden) return;
    // Staying still beside a pod helps before it notices, but does not end a hunt.
    const reach =
      species.spotRadius *
      (prey.inShelter ? 0.55 : prey.isBlending ? 0.25 : prey.isHiding ? 0.72 : 1);
    if (Math.hypot(wasp.x - prey.x, wasp.z - prey.z) > reach) return;
    enter('warning');
    warningTime = 0;
    hiddenTime = 0;
    wasp.targetX = prey.x;
    wasp.targetZ = prey.z;
    hoverBearing = Math.atan2(wasp.z - prey.z, wasp.x - prey.x);
    startDistance = Math.max(species.hoverDistance, Math.hypot(wasp.x - prey.x, wasp.z - prey.z));
    startY = wasp.y;
    report('noticed');
  }

  /** Aims slightly ahead, so walking straight on is not an escape. */
  function track(dt: number, prey: Readonly<Prey>, rate: number, lead: number) {
    const ease = 1 - Math.exp(-rate * dt);
    const aheadX = prey.x + Math.sin(prey.yaw) * prey.speed * lead;
    const aheadZ = prey.z - Math.cos(prey.yaw) * prey.speed * lead;
    wasp.targetX += (aheadX - wasp.targetX) * ease;
    wasp.targetZ += (aheadZ - wasp.targetZ) * ease;
  }

  function closeIn(dt: number, prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    stateTimer += dt;
    clock += dt;
    // Freezing in the open slightly delays the strike.
    const still = prey.isHiding && !prey.inShelter && prey.speed < 0.08;
    warningTime += dt * (still ? 0.8 : 1);
    const progress = Math.min(1, warningTime / species.warningDuration);
    wasp.warningProgress = progress;

    if (prey.isHidden) {
      hiddenTime += dt;
      if (hiddenTime >= HIDE_BREAK_SIGHT_TIME) {
        leave(prey);
        report('dodged');
        return;
      }
    } else {
      hiddenTime = 0;
      track(dt, prey, 5.4, 0.22);
    }

    const closing = smoothstep(progress * 1.15);
    const distance = startDistance + (species.hoverDistance - startDistance) * closing;
    const bearing = hoverBearing + Math.sin(stateTimer * 3.3) * HOVER_SWAY * (1 - 0.5 * progress);
    const goalX = wasp.targetX + Math.cos(bearing) * distance;
    const goalZ = wasp.targetZ + Math.sin(bearing) * distance;
    const goalY =
      startY + (HOVER_HEIGHT - startY) * closing + Math.sin(stateTimer * 5.2) * 0.07;
    steer(dt, (goalX - wasp.x) * 5, (goalY - wasp.y) * 5, (goalZ - wasp.z) * 5, 9);
    face(dt, wasp.targetX - wasp.x, wasp.targetZ - wasp.z, -0.2 * progress, 9);

    if (warningTime >= species.warningDuration) {
      enter('strike');
      startX = wasp.x;
      startY = wasp.y;
      startZ = wasp.z;
      landed = false;
      report('struck');
    }
  }

  function strike(dt: number, prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    stateTimer += dt;
    if (!landed) {
      const t = Math.min(1, stateTimer / species.strikeDuration);
      if (t < 0.3 && !prey.isHidden) track(dt, prey, 3.2, 0);
      const s = t * t * (2 - t);
      landY = 0.12 + prey.bodyRadius * 1.5;
      wasp.x = startX + (wasp.targetX - startX) * s;
      wasp.z = startZ + (wasp.targetZ - startZ) * s;
      wasp.y = startY + (landY - startY) * s;
      face(dt, wasp.targetX - startX, wasp.targetZ - startZ, -0.45, 14);
      if (t < 1) return;
      landed = true;
      velocityX = velocityY = velocityZ = 0;
      const safe =
        prey.isHidden && prey.hiddenDuration >= MIN_HIDDEN_TIME_TO_DODGE;
      const reached =
        Math.hypot(prey.x - wasp.x, prey.z - wasp.z) <= species.strikeRadius;
      report(!safe && reached && prey.graceTimer <= 0 ? 'hit' : 'dodged');
      return;
    }
    face(dt, 0, 0, 0);
    if (stateTimer >= species.strikeDuration + LANDING_DURATION) leave(prey);
  }

  return {
    state: wasp,
    reset,
    fly(dt) {
      if (wasp.state === 'patrol') search(dt, species.cruiseSpeed, species.cruiseHeight);
      else drift(dt);
    },
    hunt(dt, prey, report) {
      switch (wasp.state) {
        case 'patrol':
          wasp.cooldownTimer = Math.max(0, wasp.cooldownTimer - dt);
          search(dt, species.cruiseSpeed, species.cruiseHeight);
          notice(prey, report);
          return;
        case 'warning':
          closeIn(dt, prey, report);
          return;
        case 'strike':
          strike(dt, prey, report);
          return;
        case 'leave':
          drift(dt);
      }
    },
    giveUp() {
      if (wasp.state !== 'patrol') leave();
    },
  };
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}
