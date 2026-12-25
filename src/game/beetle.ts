// How the hunting beetle behaves: it trots over the ground from tuft to tuft,
// stopping to feel about with its antennae. When it notices the caterpillar it
// circles in and rushes. It cannot fly, and gives up on anything out of its
// reach. Pure rules, and used just as the wasp's are.

import type { PredatorSpecies } from '../data/species';
import type { HuntOutcome, PredatorSimState, PredatorState, Prey } from './wasp';
import { mulberry32, type WorldLayout } from './worldLayout';

export interface Beetle {
  readonly state: Readonly<PredatorSimState>;
  reset(layout: WorldLayout): void;
  /** Walks without hunting, behind the title card and after a run. */
  roam(dt: number): void;
  hunt(dt: number, prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void): void;
  giveUp(): void;
  /** Keeps away, and notices nothing, for this long. */
  wait(seconds: number): void;
}

/** Anything higher up a stem than this is out of its reach. */
export const BEETLE_REACH = 0.8;
const STOP_SHORT = 1.05;
const MAX_TRAVEL_TIME = 11;
const FIRST_NOTICE_DELAY = 7;
/** It loses anything out of its reach, or hidden, for this long. */
const LOSE_TIME = 0.3;
/** It waits about below before it wanders off. */
const LINGER = 1.3;
const LEAVE_DURATION = 2.6;
const RECENT_STOPS = 4;

export function createBeetle(species: PredatorSpecies, firstLayout: WorldLayout): Beetle {
  let layout = firstLayout;
  let random = mulberry32(0);
  let clock = 0;
  let speed = 0;
  let stop = 0;
  let recent: number[] = [];
  let travelTime = 0;
  let pause = 0;
  let stateTimer = 0;
  let lostFor = 0;
  let bearing = 0;
  let circle = 1;
  let startDistance = 0;
  let startX = 0;
  let startZ = 0;
  let struck = false;
  let glanceFrom = 0;
  /** The plant it is on its way round, and which way round. */
  let rounding = -1;
  let roundSide = 1;

  const beetle = {} as PredatorSimState;
  reset(firstLayout);

  function reset(nextLayout: WorldLayout) {
    layout = nextLayout;
    random = mulberry32((nextLayout.seed ^ 0xbee7) >>> 0);
    clock = speed = pause = stateTimer = lostFor = 0;
    recent = [];
    Object.assign(beetle, {
      state: 'patrol',
      x: layout.gladeRadius * 0.6,
      y: 0,
      z: -layout.gladeRadius * 0.35,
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

  function chooseStop(avoid?: { x: number; z: number }) {
    const weights = layout.plants.map((plant, index) => {
      if (recent.includes(index)) return 0;
      if (avoid && Math.hypot(plant.x - avoid.x, plant.z - avoid.z) < 6) return 0;
      const distance = Math.hypot(plant.x - beetle.x, plant.z - beetle.z);
      // Where something has been feeding there may be something to catch.
      const nibbled = plant.bitesRemaining < plant.bitesTotal ? 4 : 1;
      return (0.1 + Math.exp(-(((distance - 5.5) / 4) ** 2))) * nibbled;
    });
    let pick = random() * weights.reduce((sum, weight) => sum + weight, 0);
    let next = weights.findIndex((weight) => (pick -= weight) < 0);
    if (next < 0) next = Math.floor(random() * layout.plants.length);
    stop = next;
    recent = [next, ...recent].slice(0, RECENT_STOPS);
    travelTime = 0;
    rounding = -1;
  }

  function enter(state: PredatorState) {
    beetle.state = state;
    stateTimer = 0;
    if (state !== 'warning' && state !== 'strike') beetle.warningProgress = 0;
  }

  /** The plant whose stalks it is among, or -1. */
  function plantAt(): number {
    let nearest = -1;
    let nearestGap = Infinity;
    layout.plants.forEach((plant, index) => {
      const gap = Math.hypot(beetle.x - plant.x, beetle.z - plant.z);
      if (gap > plant.solidRadius + 0.75 || gap < 1e-4 || gap >= nearestGap) return;
      nearest = index;
      nearestGap = gap;
    });
    return nearest;
  }

  /** Turns towards a heading and walks that way, going round any plant that is in it. */
  function walk(dt: number, dirX: number, dirZ: number, pace: number, turnRate = 5) {
    const index = plantAt();
    const plant = layout.plants[index];
    if (plant) {
      const gap = Math.hypot(beetle.x - plant.x, beetle.z - plant.z);
      const outX = (beetle.x - plant.x) / gap;
      const outZ = (beetle.z - plant.z) / gap;
      const into = -(dirX * outX + dirZ * outZ);
      if (into > 0) {
        // It keeps to the way round that it chose. Changing its mind at every
        // step would have it turning on the spot.
        if (rounding !== index) roundSide = dirZ * outX - dirX * outZ < 0 ? -1 : 1;
        rounding = index;
        const away = into + 0.6 * (1 - gap / (plant.solidRadius + 0.75));
        dirX += outX * away - outZ * into * roundSide;
        dirZ += outZ * away + outX * into * roundSide;
      }
    }
    if (Math.hypot(dirX, dirZ) > 1e-4) {
      const off = Math.atan2(dirX, -dirZ) - beetle.yaw;
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      beetle.yaw += Math.max(-turnRate * dt, Math.min(turnRate * dt, turn));
      // It slows for a sharp turn, as anything on six legs must.
      pace *= Math.max(0.25, Math.cos(turn));
    }
    speed += (pace - speed) * (1 - Math.exp(-9 * dt));
    beetle.x += Math.sin(beetle.yaw) * speed * dt;
    beetle.z -= Math.cos(beetle.yaw) * speed * dt;
    const out = Math.hypot(beetle.x, beetle.z);
    const edge = layout.gladeRadius - 0.8;
    if (out > edge) {
      beetle.x *= edge / out;
      beetle.z *= edge / out;
    }
  }

  function search(dt: number, pace: number) {
    clock += dt;
    const plant = layout.plants[stop];
    if (!plant) return;
    if (pause > 0) {
      pause -= dt;
      walk(dt, 0, 0, 0);
      if (pause <= 0) chooseStop();
      return;
    }
    travelTime += dt;
    const dx = plant.x - beetle.x;
    const dz = plant.z - beetle.z;
    const distance = Math.hypot(dx, dz);
    if (distance < STOP_SHORT) {
      pause = species.inspectTime * (0.6 + 0.8 * random());
      return;
    }
    if (travelTime > MAX_TRAVEL_TIME) {
      chooseStop();
      return;
    }
    // Short runs with a check between them, and never quite straight.
    const run = Math.sin(clock * 1.9) > -0.72 ? 1 : 0.08;
    const weave = Math.sin(clock * 1.3) * 0.35;
    walk(dt, (dx - dz * weave) / distance, (dz + dx * weave) / distance, pace * run);
  }

  /** It stands and looks one way and then the other. */
  function glance(dt: number) {
    speed *= Math.exp(-9 * dt);
    const goal = glanceFrom + Math.sin((stateTimer / LINGER) * Math.PI * 2) * 0.6;
    beetle.yaw += (goal - beetle.yaw) * (1 - Math.exp(-10 * dt));
  }

  function leave(prey?: { x: number; z: number }) {
    enter('leave');
    glanceFrom = beetle.yaw;
    beetle.cooldownTimer = species.cooldown;
    pause = 0;
    chooseStop(prey);
  }

  const outOfReach = (prey: Readonly<Prey>) => prey.isHidden || (prey.y ?? 0) > BEETLE_REACH;

  function notice(prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    if (beetle.cooldownTimer > 0 || prey.graceTimer > 0 || outOfReach(prey)) return;
    // It goes by touch and smell. Something that lies still is easy to miss.
    const reach =
      species.spotRadius * (prey.isBlending ? 0.42 : prey.isHiding || prey.speed < 0.08 ? 0.7 : 1);
    const distance = Math.hypot(beetle.x - prey.x, beetle.z - prey.z);
    if (distance > reach) return;
    enter('warning');
    lostFor = 0;
    beetle.targetX = prey.x;
    beetle.targetZ = prey.z;
    bearing = Math.atan2(beetle.z - prey.z, beetle.x - prey.x);
    circle = random() < 0.5 ? -1 : 1;
    startDistance = Math.max(species.hoverDistance, distance);
    report('noticed');
  }

  function track(dt: number, prey: Readonly<Prey>, rate: number, lead: number) {
    const ease = 1 - Math.exp(-rate * dt);
    beetle.targetX += (prey.x + Math.sin(prey.yaw) * prey.speed * lead - beetle.targetX) * ease;
    beetle.targetZ += (prey.z - Math.cos(prey.yaw) * prey.speed * lead - beetle.targetZ) * ease;
  }

  function face(dt: number, rate: number) {
    const off = Math.atan2(beetle.targetX - beetle.x, beetle.z - beetle.targetZ) - beetle.yaw;
    beetle.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-rate * dt));
  }

  function closeIn(dt: number, prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    stateTimer += dt;
    clock += dt;
    const progress = Math.min(1, stateTimer / species.warningDuration);
    beetle.warningProgress = progress;
    if (outOfReach(prey)) {
      lostFor += dt;
      if (lostFor >= LOSE_TIME) {
        leave(prey);
        report('dodged');
        return;
      }
    } else {
      lostFor = 0;
      track(dt, prey, 5, 0.2);
    }
    // It scuttles round as it comes in, always facing what it is after.
    bearing += circle * 0.75 * dt * (1 - 0.6 * progress);
    const near = Math.min(1, progress * 1.2);
    const distance = startDistance + (species.hoverDistance - startDistance) * near;
    const goalX = beetle.targetX + Math.cos(bearing) * distance;
    const goalZ = beetle.targetZ + Math.sin(bearing) * distance;
    const ease = 1 - Math.exp(-6 * dt);
    const beforeX = beetle.x;
    const beforeZ = beetle.z;
    beetle.x += (goalX - beetle.x) * ease;
    beetle.z += (goalZ - beetle.z) * ease;
    speed = dt > 0 ? Math.hypot(beetle.x - beforeX, beetle.z - beforeZ) / dt : speed;
    face(dt, 9);
    if (progress < 1) return;
    enter('strike');
    startX = beetle.x;
    startZ = beetle.z;
    struck = false;
    report('struck');
  }

  function strike(dt: number, prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    stateTimer += dt;
    if (struck) {
      if (stateTimer >= species.strikeDuration + 0.45) leave(prey);
      return;
    }
    const t = Math.min(1, stateTimer / species.strikeDuration);
    if (t < 0.35 && !outOfReach(prey)) track(dt, prey, 3.2, 0);
    const dash = t * t * (2 - t);
    // It stops with its jaws there, and not its middle.
    const long = Math.max(0.001, Math.hypot(beetle.targetX - startX, beetle.targetZ - startZ));
    const reach = Math.max(0, 1 - 0.55 / long);
    beetle.x = startX + (beetle.targetX - startX) * dash * reach;
    beetle.z = startZ + (beetle.targetZ - startZ) * dash * reach;
    speed = 4;
    face(dt, 14);
    if (t < 1) return;
    struck = true;
    speed = 0;
    const near = Math.hypot(prey.x - beetle.targetX, prey.z - beetle.targetZ) <= species.strikeRadius;
    report(near && !outOfReach(prey) && prey.graceTimer <= 0 ? 'hit' : 'dodged');
  }

  return {
    state: beetle,
    reset,
    roam(dt) {
      if (beetle.state !== 'patrol') enter('patrol');
      search(dt, species.cruiseSpeed);
    },
    hunt(dt, prey, report) {
      switch (beetle.state) {
        case 'patrol':
          beetle.cooldownTimer = Math.max(0, beetle.cooldownTimer - dt);
          search(dt, species.cruiseSpeed);
          notice(prey, report);
          return;
        case 'warning':
          closeIn(dt, prey, report);
          return;
        case 'strike':
          strike(dt, prey, report);
          return;
        case 'leave':
          stateTimer += dt;
          // Cheated of its meal, it casts about for a moment first.
          if (stateTimer < LINGER) glance(dt);
          else search(dt, species.cruiseSpeed * 1.25);
          clock += dt;
          if (stateTimer >= LEAVE_DURATION) enter('patrol');
      }
    },
    giveUp() {
      if (beetle.state !== 'patrol') leave();
    },
    wait(seconds) {
      beetle.cooldownTimer = Math.max(beetle.cooldownTimer, seconds);
    },
  };
}
