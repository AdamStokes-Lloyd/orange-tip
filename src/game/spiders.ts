// How the stretch-spiders of the fen behave: each lies along the stem of its own
// plant and feels for footsteps. Walking wakes it quickly, eating slowly, and
// keeping still lets it settle. Once it is sure, it runs down and pounces.
// Pure rules with no Three.js, so whole hunts can be tested quickly.

import type { HornRules, PredatorSpecies } from '../data/species';
import type {
  HuntConditions,
  HuntOutcome,
  Prey,
  PredatorSimState,
  PredatorState,
  Wasp,
} from './wasp';
import { mulberry32, type WorldLayout } from './worldLayout';

/** The stem it waits on, and where on that stem. */
export interface SpiderHome {
  plantId: string;
  x: number;
  y: number;
  z: number;
  /** Which side of the stem, measured like a yaw. */
  side: number;
}

export interface Spider extends PredatorSimState {
  readonly home: Readonly<SpiderHome>;
  /** How sure it is that something is walking about, from 0 to 1. At 1 it hunts. */
  alert: number;
  /** 1 while it lies along its stem, and 0 when it is down on the ground. */
  grip: number;
  /** It has met the horn, and is not coming near for a while. */
  scared: boolean;
}

export interface Spiders extends Wasp {
  readonly all: readonly Readonly<Spider>[];
}

const SPIDERS = 8;
/** None waits this near to where the caterpillar hatches. */
const CLEAR_START = 5;
const HOME_HEIGHT = [0.95, 1.35] as const;
const STEM_GAP = 0.16;

/** World units per second that wakes it fastest. */
const FULL_CRAWL = 1.95;
/** Alert gained per second right beside it: at a full crawl, and while eating. */
const FEELS_STEPS = 1.05;
const FEELS_EATING = 0.42;
/** How much weaker both are at the limit of its reach. */
const FAINT_AT_EDGE = 0.45;
const SETTLES = 0.75;
/** Below this speed there is nothing to feel. */
const STILL_SPEED = 0.08;
/** The game's own idea: rain drumming on the leaves drowns out nearly everything. */
const RAIN_DROWNS = 0.94;
/** From here on it is worth telling the player that a spider stirs. */
export const STIRS_AT = 0.5;

/** Seconds that a small caterpillar must lie still for a hunting spider to lose it. */
const LOSES_IT_AFTER = 0.8;
const LOSES_IT_LATE = 0.3;
/** The horn only puts off a spider that has come close: this far into its warning. */
export const HORN_WORKS_FROM = 0.62;
const HORN_REACH = 2.1;
/** Just outside the circle that it feels, it loses track and turns back. */
const TURNS_BACK = 1.03;

const FAIR: HuntConditions = { rain: 0, grown: false, hornOut: false };

const CLIMB_DOWN = 0.42;
const RUN_SPEED = 5.2;
const HOME_SPEED = 3.4;
const LEAP = 0.34;
const SITS = 0.35;

export function createSpiders(
  species: PredatorSpecies,
  horn: HornRules,
  firstLayout: WorldLayout,
): Spiders {
  let layout = firstLayout;
  let spiders: Spider[] = [];
  /** Only one hunts at a time. */
  let hunter: Spider | null = null;
  let timer = 0;
  let stillFor = 0;
  let struck = false;
  let clock = 0;
  const from = { x: 0, y: 0, z: 0 };
  /** The one that matters most just now, for the words and sounds. */
  const lead = {} as PredatorSimState;

  reset(firstLayout);

  function reset(next: WorldLayout) {
    layout = next;
    hunter = null;
    timer = stillFor = clock = 0;
    struck = false;
    spiders = settle(layout);
    copyLead(0, 0);
  }

  function copyLead(x: number, z: number) {
    const nearest = (spider: Spider) =>
      spider.alert * 4 - Math.hypot(spider.x - x, spider.z - z) * 0.2;
    const one =
      hunter ??
      spiders.reduce<Spider | null>((a, b) => (a && nearest(a) >= nearest(b) ? a : b), null);
    if (!one) {
      Object.assign(lead, waiting({ plantId: '', x: 0, y: 0, z: 0, side: 0 }));
      return;
    }
    for (const key of LEAD_KEYS) Object.assign(lead, { [key]: one[key] });
  }

  function enter(spider: Spider, state: PredatorState) {
    spider.state = state;
    timer = 0;
    if (state !== 'warning' && state !== 'strike') spider.warningProgress = 0;
    from.x = spider.x;
    from.y = spider.y;
    from.z = spider.z;
  }

  function sendHome(spider: Spider, seconds: number, scared = false) {
    enter(spider, 'leave');
    spider.alert = 0;
    spider.scared = scared;
    spider.cooldownTimer = seconds;
    if (hunter === spider) hunter = null;
  }

  function turn(spider: Spider, x: number, z: number, dt: number, rate: number) {
    if (Math.hypot(x, z) < 1e-3) return;
    const off = Math.atan2(x, -z) - spider.yaw;
    spider.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-rate * dt));
  }

  /** Runs over the ground, no faster than `speed`. True once it is there. */
  function run(spider: Spider, x: number, z: number, speed: number, dt: number) {
    const dx = x - spider.x;
    const dz = z - spider.z;
    const far = Math.hypot(dx, dz);
    const step = Math.min(far, speed * dt);
    if (far > 1e-4) {
      spider.x += (dx / far) * step;
      spider.z += (dz / far) * step;
    }
    return far <= speed * dt + 1e-3;
  }

  /** Back to its own stem and up it. */
  function goHome(spider: Spider, dt: number) {
    const { home } = spider;
    if (spider.grip < 0.02 || Math.hypot(spider.x - home.x, spider.z - home.z) > 0.02) {
      spider.y += (0.12 - spider.y) * (1 - Math.exp(-10 * dt));
      turn(spider, home.x - spider.x, home.z - spider.z, dt, 9);
      if (!run(spider, home.x, home.z, HOME_SPEED, dt)) {
        spider.grip = Math.max(0, spider.grip - dt / CLIMB_DOWN);
        return;
      }
    }
    turn(spider, -Math.sin(home.side), Math.cos(home.side), dt, 9);
    spider.grip = Math.min(1, spider.grip + dt * 2.2);
    spider.y += Math.min(home.y - spider.y, 1.3 * dt);
    if (spider.grip >= 1 && home.y - spider.y < 0.01) spider.state = 'patrol';
  }

  function feel(spider: Spider, dt: number, prey: Readonly<Prey>, rain: number, busy: boolean) {
    const far = Math.hypot(prey.x - spider.home.x, prey.z - spider.home.z);
    const reach = species.spotRadius;
    let felt = 0;
    if (far < reach && prey.graceTimer <= 0) {
      const near = 1 - (1 - FAINT_AT_EDGE) * (far / reach);
      const steps = prey.speed > STILL_SPEED ? Math.min(1, prey.speed / FULL_CRAWL) : 0;
      const eating = prey.isMunching ? FEELS_EATING : 0;
      felt = near * Math.max(steps * FEELS_STEPS, eating) * (1 - RAIN_DROWNS * rain);
    }
    const settling = SETTLES * (felt > 0 ? Math.max(0, 0.12 - felt) / 0.12 : 1);
    spider.alert = Math.max(0, Math.min(busy ? 0.95 : 1, spider.alert + (felt - settling) * dt));
  }

  function hunt(
    dt: number,
    prey: Readonly<Prey>,
    report: (outcome: HuntOutcome) => void,
    { rain, grown, hornOut }: Readonly<HuntConditions> = FAIR,
  ) {
    clock += dt;
    for (const spider of spiders) {
      if (spider.state === 'leave') {
        goHome(spider, dt);
        continue;
      }
      if (spider !== hunter) {
        if (spider.cooldownTimer > 0) {
          spider.cooldownTimer = Math.max(0, spider.cooldownTimer - dt);
          if (spider.cooldownTimer === 0) spider.scared = false;
          continue;
        }
        const before = spider.alert;
        feel(spider, dt, prey, rain, !!hunter);
        if (before < STIRS_AT && spider.alert >= STIRS_AT) report('stirs');
        if (spider.alert >= 1 && !hunter) {
          hunter = spider;
          stillFor = 0;
          enter(spider, 'warning');
          spider.targetX = prey.x;
          spider.targetZ = prey.z;
          report('noticed');
        }
      }
    }

    if (hunter?.state === 'warning') warn(hunter, dt, prey, report, grown, hornOut);
    else if (hunter?.state === 'strike') strike(hunter, dt, prey, report, grown, hornOut);
    copyLead(prey.x, prey.z);
  }

  /** The horn goes up in its face. */
  function putOff(spider: Spider, prey: Readonly<Prey>, report: (outcome: HuntOutcome) => void) {
    if (Math.hypot(spider.x - prey.x, spider.z - prey.z) > HORN_REACH) return false;
    sendHome(spider, horn.scares, true);
    report('repelled');
    return true;
  }

  function warn(
    spider: Spider,
    dt: number,
    prey: Readonly<Prey>,
    report: (outcome: HuntOutcome) => void,
    grown: boolean,
    hornOut: boolean,
  ) {
    timer += dt;
    const progress = Math.min(1, timer / species.warningDuration);
    spider.warningProgress = progress;
    stillFor = !grown && prey.isHiding && prey.speed < STILL_SPEED ? stillFor + dt : 0;
    if (stillFor >= LOSES_IT_AFTER || strayed(spider, prey)) {
      sendHome(spider, species.cooldown);
      report('dodged');
      return;
    }
    if (hornOut && progress >= HORN_WORKS_FROM && putOff(spider, prey, report)) return;

    // A small one lying still is hard to place, so the spider only half follows it.
    const ease = 1 - Math.exp(-(stillFor > 0 ? 1.5 : 6) * dt);
    spider.targetX += (prey.x + Math.sin(prey.yaw) * prey.speed * 0.2 - spider.targetX) * ease;
    spider.targetZ += (prey.z - Math.cos(prey.yaw) * prey.speed * 0.2 - spider.targetZ) * ease;

    const down = Math.min(1, timer / CLIMB_DOWN);
    spider.grip = 1 - down;
    spider.y = from.y + (0.12 - from.y) * down * down;
    if (down >= 1) {
      // It comes to within a leap, and circles a little while it makes up its mind.
      const bearing =
        Math.atan2(spider.z - spider.targetZ, spider.x - spider.targetX) + Math.sin(clock * 2.3) * 0.02;
      const goalX = spider.targetX + Math.cos(bearing) * species.hoverDistance;
      const goalZ = spider.targetZ + Math.sin(bearing) * species.hoverDistance;
      run(spider, goalX, goalZ, RUN_SPEED * (0.35 + 0.65 * (1 - progress)), dt);
    }
    turn(spider, spider.targetX - spider.x, spider.targetZ - spider.z, dt, 9);

    if (timer >= species.warningDuration) {
      enter(spider, 'strike');
      struck = false;
      report('struck');
    }
  }

  function strayed(spider: Spider, prey: Readonly<Prey>) {
    const { home } = spider;
    return Math.hypot(prey.x - home.x, prey.z - home.z) > species.spotRadius * TURNS_BACK;
  }

  function strike(
    spider: Spider,
    dt: number,
    prey: Readonly<Prey>,
    report: (outcome: HuntOutcome) => void,
    grown: boolean,
    hornOut: boolean,
  ) {
    timer += dt;
    stillFor = !grown && prey.isHiding && prey.speed < STILL_SPEED ? stillFor + dt : 0;
    if (struck) {
      spider.y += (0.12 - spider.y) * (1 - Math.exp(-12 * dt));
      if (timer >= species.strikeDuration + SITS) sendHome(spider, species.cooldown + 3);
      return;
    }
    const t = Math.min(1, timer / species.strikeDuration);
    if (hornOut && putOff(spider, prey, report)) return;
    if (t < 0.35 && stillFor === 0) {
      const ease = 1 - Math.exp(-3 * dt);
      spider.targetX += (prey.x - spider.targetX) * ease;
      spider.targetZ += (prey.z - spider.targetZ) * ease;
    }
    const s = t * t * (2 - t);
    spider.x = from.x + (spider.targetX - from.x) * s;
    spider.z = from.z + (spider.targetZ - from.z) * s;
    spider.y = 0.12 + Math.sin(t * Math.PI) * LEAP + prey.bodyRadius * t;
    if (t < 1) return;
    struck = true;
    const reached =
      Math.hypot(prey.x - spider.x, prey.z - spider.z) <= species.strikeRadius;
    const lost = stillFor >= LOSES_IT_LATE;
    report(reached && !lost && prey.graceTimer <= 0 ? 'hit' : 'dodged');
  }

  return {
    state: lead,
    get all() {
      return spiders;
    },
    reset,
    fly(dt) {
      clock += dt;
      hunter = null;
      for (const spider of spiders) {
        if (spider.state === 'warning' || spider.state === 'strike') enter(spider, 'leave');
        if (spider.state === 'leave') goHome(spider, dt);
        spider.alert = Math.max(0, spider.alert - SETTLES * dt);
      }
      copyLead(0, 0);
    },
    hunt,
    giveUp() {
      if (hunter) sendHome(hunter, species.cooldown);
      for (const spider of spiders) spider.alert = 0;
    },
  };
}

const LEAD_KEYS = [
  'state',
  'x',
  'y',
  'z',
  'yaw',
  'pitch',
  'roll',
  'targetX',
  'targetZ',
  'warningProgress',
  'cooldownTimer',
] as const satisfies readonly (keyof PredatorSimState)[];

function waiting(home: SpiderHome): Spider {
  return {
    home,
    state: 'patrol',
    x: home.x,
    y: home.y,
    z: home.z,
    yaw: home.side + Math.PI,
    pitch: 0,
    roll: 0,
    targetX: home.x,
    targetZ: home.z,
    warningProgress: 0,
    cooldownTimer: 0,
    alert: 0,
    grip: 1,
    scared: false,
  };
}

/** One to a plant, some way from the start, and as spread out as the plants allow. */
function settle(layout: WorldLayout): Spider[] {
  const random = mulberry32((layout.seed ^ 0x7e11) >>> 0);
  const hosts = layout.plants
    .filter((plant) => plant.isHost && Math.hypot(plant.x, plant.z) > CLEAR_START)
    .map((plant) => ({ plant, order: random() }))
    .sort((a, b) => a.order - b.order);
  return hosts.slice(0, SPIDERS).map(({ plant }) => {
    const side = random() * Math.PI * 2;
    const [low, high] = HOME_HEIGHT;
    return waiting({
      plantId: plant.id,
      x: plant.x + Math.sin(side) * STEM_GAP,
      z: plant.z - Math.cos(side) * STEM_GAP,
      y: (low + random() * (high - low)) * (plant.size ?? 1),
      side,
    });
  });
}
