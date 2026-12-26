// Pure game simulation for the caterpillar stage — no Three.js or DOM imports,
// so physics, object collisions, stealth, the hunting wasp, and pupation are all
// deterministically verifiable with automated tests.

import {
  findPlantSpecies,
  type HabitatConfig,
  type PlantKind,
  type SpeciesConfig,
} from '../data/species';
import type { CollisionContact, WorldCollider } from './collision';
import { planClimb, type Climb } from './climb';
import { isUnder } from './cover';
import {
  crawl,
  createInitialCaterpillar,
  createInitialStats,
  keepClear,
  moult,
} from './larva';
import { createHorn, type HornState } from './horn';
import type { NightClock } from './night';
import { createNightSimulation, type Footing, type Posture } from './nightSimulation';
import { createShowers, type Showers, type ShowerState } from './showers';
import { createSpiders, type Spider } from './spiders';
import type { GrassStem } from './stems';
import type { SwoopState } from './swoop';
import { createWasp, type PredatorSimState } from './wasp';
import { createWinter, type WinterAct, type WinterState } from './winter';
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

export interface SimInput {
  /** Desired world-space X direction (-1..1). */
  wishX: number;
  /** Desired world-space Z direction (-1..1). */
  wishZ: number;
  /** True while the player is holding Hide / Freeze. */
  hideHeld: boolean;
  /** The stick's own up (1) and down (-1), for going up and down a stem. */
  climb?: number;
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
  /** True beside a host plant with nothing left on it, and nothing else to eat in reach. */
  onEatenPlant: boolean;
  vitality: number;
  maxVitality: number;
  /** Invulnerability countdown after taking a hit, in seconds. */
  graceTimer: number;
  /** Reserved for future species like Cinnabar moth feeding on ragwort. */
  toxicity: number;
  /** True while the horn behind its head is raised, if it has one. */
  hornOut?: boolean;
  /** Set for one that climbs: how it is holding on. */
  posture?: Readonly<Posture>;
}

/** What only a caterpillar of the night has to do with. */
export interface NightState {
  readonly clock: NightClock;
  readonly bird: Readonly<SwoopState>;
  readonly stems: readonly GrassStem[];
  readonly footing: Footing;
  /** How far up a stem it is. */
  readonly height: number;
  /** The leaf it is eating. */
  readonly eating: Readonly<{ stem: number; leaf: number }> | null;
  readonly caughtBy: 'beetle' | 'bird' | null;
}

/** What only a caterpillar of the fen has to do with. */
export interface FenState {
  readonly horn: Readonly<HornState>;
  readonly spiders: readonly Readonly<Spider>[];
  readonly weather: Readonly<ShowerState>;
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
  // The rest happen only to a caterpillar that climbs by night.
  | { type: 'climbing' }
  | { type: 'let_go' }
  | { type: 'landed' }
  | { type: 'first_light' }
  | { type: 'sunrise' }
  | { type: 'nightfall' }
  | { type: 'bird_seen' }
  | { type: 'bird_missed' }
  // And these only to one that lives among spiders, in the rain.
  | { type: 'spider_stirs' }
  | { type: 'horn_raised' }
  /** Tapped again before it had rested. */
  | { type: 'horn_tired' }
  | { type: 'horn_worked' }
  | { type: 'rain_starts' }
  | { type: 'rain_stops' }
  // And these to one that is awake all winter.
  | { type: 'season'; act: WinterAct }
  | { type: 'frost_coming' }
  | { type: 'thaw'; safe: boolean }
  | { type: 'chilled' }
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
  /** Null by day. */
  readonly night: NightState | null;
  /** Null everywhere but in the fen. */
  readonly fen: FenState | null;
  /** Null for any that does not have to keep warm. */
  readonly winter: WinterState | null;
  start(): void;
  reset(newSeed?: number): void;
  step(dt: number, input: SimInput): GameEvent[];
}

export const MUNCH_DURATION = 20 / 24; // One Feed cycle at the Blender scene frame rate.
const WRONG_PLANT_COOLDOWN = 4.0;
const OPEN_HIDE_HINT_COOLDOWN = 6.0;
export const PUPATION_DURATION = 7.2;
/** Pupation progress when the climb ends and the larva starts to spin its girdle. */
export const PUPATION_CLIMB_END = 0.38;
/**
 * Pupation progress when the girdle is spun and the chrysalis takes over.
 * The larva mesh shows below this value and the chrysalis mesh at and above it,
 * so the two never share a frame.
 */
export const PUPATION_CHRYSALIS = 0.71;
/** A caterpillar draws itself in, short and stout, before it sheds its last skin. */
const PUPATION_SHRINK = 0.62;
/** How high the head climbs. The chrysalis then hangs with its middle at about 1.05. */
const PUPATION_HEAD_HEIGHT = 1.5;

/** True while the caterpillar mesh should be on screen. */
export function isLarvaVisible(pupationProgress: number): boolean {
  return pupationProgress < PUPATION_CHRYSALIS;
}

/** True once the chrysalis mesh should be on screen. */
export function isChrysalisVisible(pupationProgress: number): boolean {
  return pupationProgress >= PUPATION_CHRYSALIS;
}
const DRY: ShowerState = { rain: 0, wet: 0, cloud: 0, rainbow: 0, untilRain: Infinity };
const SHELTER_FRINGE_GRACE = 0.22;
const GRACE_DURATION = 2.4;
/** It rears up to raise its horn, and hardly moves along meanwhile. */
const HORN_PACE = 0.2;
/** Below this speed a hiding caterpillar counts as still. */
const STILL_SPEED = 0.08;

export function createGameSimulation(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number = Date.now(),
): GameSimulation {
  if (species.night) return createNightSimulation(species, habitat, seed);
  let layout = createWorldLayout(species, habitat, seed);
  let phase: GamePhase = 'title';
  let pupationTimer = 0;

  let wrongPlantTimer = 0;
  let lastWrongPlantId: string | null = null;
  let openHideHintTimer = 0;
  let activeContacts: CollisionContact[] = [];
  let prevContactIds = new Set<string>();

  let climb: Climb | null = null;

  const caterpillar: CaterpillarState = createInitialCaterpillar(species);
  const spiders = species.horn ? createSpiders(species.predator, species.horn, layout) : null;
  const wasp = spiders ?? createWasp(species.predator, layout);
  const horn = species.horn ? createHorn(species.horn) : null;
  const winter = species.winter ? createWinter(species.winter, habitat.gladeRadius, seed) : null;
  let showers: Showers | null = habitat.showers ? createShowers(habitat.showers, seed) : null;
  const stats: RunStats = createInitialStats();
  const fen: FenState | null =
    spiders && horn && {
      horn: horn.state,
      get spiders() {
        return spiders.all;
      },
      get weather() {
        return showers?.state ?? DRY;
      },
    };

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
    caterpillar.hornOut = false;
    wasp.reset(layout);
    horn?.reset();
    winter?.reset(newSeed);
    if (habitat.showers) showers = createShowers(habitat.showers, newSeed);
    Object.assign(stats, createInitialStats());
  }

  function step(rawDt: number, input: SimInput): GameEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: GameEvent[] = [];
    // The weather waits for the first step, like everything else that is new.
    const change = phase === 'title' ? null : showers?.step(dt);
    if (change) events.push({ type: change });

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

      // Already walking when it arrives, and slowing to a stop at the top.
      const climbed = Math.min(1, progress / PUPATION_CLIMB_END);
      climb!.at(climb!.length * (1.5 * climbed - 0.5 * climbed ** 3), caterpillar);
      const drawnIn = smoothstep(
        (progress - PUPATION_CLIMB_END) / (PUPATION_CHRYSALIS - PUPATION_CLIMB_END),
      );
      // The head keeps its hold while the rest of the body is drawn up to it.
      const grown = species.instarScales[caterpillar.instar - 1];
      caterpillar.bodyScale = grown * (1 - PUPATION_SHRINK * drawnIn);
      // A little crawl wave while the scripted climb is underway. Position is
      // set above; this speed is only for the inchworm visual.
      caterpillar.speed = progress < PUPATION_CLIMB_END ? 0.55 : 0;
      winter?.step(dt, caterpillar, false, () => {});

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

    if (horn) input = useHorn(dt, input, events);
    if (winter) {
      const { pace } = winter;
      input = { ...input, wishX: input.wishX * pace, wishZ: input.wishZ * pace };
    }
    updateCaterpillarMovement(dt, input, events);
    updateShelterState(dt, input.hideHeld, events);
    updateFeeding(dt, events);
    updateBlending();
    updatePupationCheck(events);

    if (phase === 'playing' || phase === 'ready_to_pupate') {
      if (winter) updateWinter(dt, events);
      else updatePredator(dt, events);
    }

    return events;
  }

  /** Once it is big, the button that made it lie still raises the horn instead. */
  function useHorn(dt: number, input: SimInput, events: GameEvent[]): SimInput {
    const done = horn!.step(dt, input.hideHeld, caterpillar.instar);
    if (done === 'raised') events.push({ type: 'horn_raised' });
    else if (done === 'tired') events.push({ type: 'horn_tired' });
    caterpillar.hornOut = horn!.state.out > 0;
    if (!horn!.state.grown) return input;
    const pace = caterpillar.hornOut ? HORN_PACE : 1;
    return {
      ...input,
      wishX: input.wishX * pace,
      wishZ: input.wishZ * pace,
      hideHeld: false,
    };
  }

  function updateCaterpillarMovement(
    dt: number,
    input: SimInput,
    events: GameEvent[],
  ) {
    activeContacts = crawl(dt, caterpillar, input, species, layout);

    const currentIds = new Set<string>();
    for (const contact of activeContacts) {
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
    // Slight rim forgiveness when actively holding Hide right at a fern/leaf edge.
    const grace = hideHeld ? SHELTER_FRINGE_GRACE : 0;
    const insideCover = layout.shelters.some((shelter) =>
      isUnder(shelter, caterpillar.x, caterpillar.z, grace),
    );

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
      !horn &&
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
      // A small one that passes for a bird dropping can lie still anywhere.
      (!!horn || layout.plants.some(
        (plant) =>
          plant.isHost &&
          // Stretched out along a blade of grass, it hardly shows, eaten or not.
          (plant.bitesRemaining > 0 || !!winter) &&
          Math.hypot(caterpillar.x - plant.x, caterpillar.z - plant.z) <= plant.radius,
      ));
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
    let besideEaten = false;

    for (const plant of layout.plants) {
      const dist = Math.hypot(caterpillar.x - plant.x, caterpillar.z - plant.z);
      if (plant.isHost) {
        if (plant.bitesRemaining === 0 && dist <= plant.radius) besideEaten = true;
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

    caterpillar.onEatenPlant = besideEaten && !nearestHost;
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
      caterpillar.munchProgress += (dt / MUNCH_DURATION) * (winter?.pace ?? 1);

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
    const shed = moult(caterpillar, species);
    for (const instar of shed) {
      events.push({ type: 'instar_up', instar, note: species.instarNotes[instar - 1] });
    }
    // Immediately push the newly grown body cleanly outside any adjacent stalk.
    if (shed.length > 0) keepClear(caterpillar, layout);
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
      climb = planClimb(layout.pupationStem, caterpillar, PUPATION_HEAD_HEIGHT);
      layout.pupationStem.side = climb.side;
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
    const about = horn && {
      rain: showers?.state.rain ?? 0,
      grown: horn.state.grown,
      hornOut: horn.state.out > 0,
    };
    wasp.hunt(dt, caterpillar, (outcome) => {
      if (outcome === 'stirs') {
        events.push({ type: 'spider_stirs' });
      } else if (outcome === 'repelled') {
        stats.strikesDodged += 1;
        events.push({ type: 'horn_worked' });
      } else if (outcome === 'noticed') {
        events.push({ type: 'predator_warning' });
      } else if (outcome === 'struck') {
        events.push({ type: 'predator_strike' });
      } else if (outcome === 'dodged') {
        stats.strikesDodged += 1;
        events.push({ type: 'predator_dodged' });
      } else hurt(events);
    }, about ?? undefined);
  }

  /** Takes one of its lives, and says so. */
  function hurt(events: GameEvent[]) {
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

  function updateWinter(dt: number, events: GameEvent[]) {
    winter!.step(dt, caterpillar, true, (news) => {
      if (news.type === 'hurt') hurt(events);
      else if (news.type === 'act') events.push({ type: 'season', act: news.act });
      else {
        if (news.type === 'bird_missed') stats.strikesDodged += 1;
        events.push(news);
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
    night: null,
    get fen() {
      return fen;
    },
    winter: winter?.state ?? null,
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
