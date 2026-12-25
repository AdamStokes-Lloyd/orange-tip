// The winged half of the life cycle: a female Orange-tip flies the clearing she
// grew up in, drinks nectar, and lays her eggs one by one on host plants that
// have no egg on them yet.
// Pure rules, like simulation.ts: no Three.js and no page.

import type { AdultStage, HabitatConfig, PlantKind, SpeciesConfig } from '../data/species';
import { createGusts, type GustState, type WingSide } from './gusts';
import { createMales, type MaleState } from './males';
import { createWorldLayout, mulberry32, type WorldLayout } from './worldLayout';

export type FlightPhase = 'waiting' | 'flying' | 'laid' | 'exhausted';
export type FlightMode = 'flying' | 'settling' | 'perched' | 'laying';

export interface FlightInput {
  /** Right on the stick is positive. Turns her that way. */
  steerX: number;
  /** Up on the stick is positive. Pulling down turns her right round. */
  steerY: number;
  /** A wing pressed since the last step. */
  press: WingSide | null;
}

export interface ButterflyState {
  x: number;
  y: number;
  z: number;
  /** Same convention as the caterpillar: 0 faces -Z, positive turns towards +X. */
  yaw: number;
  turnRate: number;
  speed: number;
  energy: number;
  mode: FlightMode;
  /** The plant she is landing on or resting on. */
  plantId: string | null;
  /** Seconds left of being carried by a current. */
  glide: number;
  /** Which way she banked into that current: -1 left, 1 right. */
  glideBank: number;
  /** Currents caught without a miss in between. */
  chain: number;
  /** Seconds left to find a flower once energy runs out, or null. */
  weary: number | null;
  /** Sideways knock from a mistimed press or a missed gust, fading to 0. */
  wobble: number;
  drinking: boolean;
  /** 0 to 1 while laying. */
  laying: number;
}

export interface FlowerState {
  id: string;
  kind: PlantKind;
  x: number;
  z: number;
  /** Height of the flower head she rests on. */
  top: number;
  isHost: boolean;
  nectar: number;
  /** Whose egg is here already, if anyone's. */
  egg: 'other' | 'own' | null;
  visited: boolean;
}

export interface FlightStats {
  eggsLaid: number;
  currentsMet: number;
  currentsCaught: number;
  bestChain: number;
  flowersVisited: number;
  elapsedSeconds: number;
}

export type FlightEvent =
  | { type: 'caught'; clean: boolean; chain: number; side: WingSide }
  | { type: 'missed' }
  | { type: 'flutter' }
  | { type: 'gust_near'; side: WingSide }
  | { type: 'landed'; plantId: string }
  | { type: 'took_off' }
  | { type: 'taken'; note: string }
  | { type: 'wrong_plant'; note: string }
  | { type: 'laying' }
  | { type: 'male_near'; note: string }
  | { type: 'weary' }
  | { type: 'laid'; eggsLaid: number }
  | { type: 'exhausted' };

export interface FlightSimulation {
  readonly adult: AdultStage;
  readonly layout: WorldLayout;
  readonly phase: FlightPhase;
  readonly butterfly: Readonly<ButterflyState>;
  readonly gust: Readonly<GustState>;
  readonly males: readonly Readonly<MaleState>[];
  readonly flowers: readonly Readonly<FlowerState>[];
  /** Host plants still without an egg. */
  readonly goals: readonly Readonly<FlowerState>[];
  /** The nearest of them, once the search has gone on long enough to deserve a pointer. */
  readonly hint: Readonly<FlowerState> | null;
  /** The flower she would land on if the stick were let go now. */
  readonly inReach: Readonly<FlowerState> | null;
  readonly stats: Readonly<FlightStats>;
  step(dt: number, input: FlightInput): FlightEvent[];
}

const FLOWER_TOP: Record<PlantKind, number> = {
  cuckooflower: 2.0,
  garlic_mustard: 2.25,
  buttercup: 1.45,
};

/** She climbs to the tip of the stem to dry her wings. */
const STEM_TOP = 2.62;
/** A lighter push than this counts as letting go, which is how she lands. */
const REST_PUSH = 0.12;
const TAKE_OFF_PUSH = 0.3;
export const LAND_RADIUS = 1.7;
const LAND_SPEED = 2.2;
const SETTLE_TIME = 0.65;
const INSPECT_TIME = 0.7;
const LAY_TIME = 2.4;
const DRINK_RATE = 30;
const EDGE_MARGIN = 1.2;
const GLIDE_TIME = 2.7;
const CLEAN_GLIDE_TIME = 3.4;
const GLIDE_LIFT = 1.25;
/** Energy given back by a catch, and by each further one in a row. */
const CATCH_ENERGY = 4;
const CHAIN_ENERGY = 2;
const MAX_CHAIN_BONUS = 4;
const EMPTY_PRESS_COST = 1.5;
/** Stops a wing being drummed until something happens. */
const PRESS_REST = 0.45;
export const WEARY_TIME = 10;
/** Searching this long for one egg's plant, or checking this many, earns a pointer. */
const HINT_SECONDS = 45;
const HINT_CHECKS = 5;

export function createFlightSimulation(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number,
): FlightSimulation {
  const { adult } = species;
  // The same seed grows the same clearing back, a year on.
  const layout = createWorldLayout(species, habitat, seed);
  const rand = mulberry32(seed ^ 0x2f1e7);
  const stem = layout.pupationStem;

  const flowers: FlowerState[] = layout.plants.map((plant) => ({
    id: plant.id,
    kind: plant.kind,
    x: plant.x,
    z: plant.z,
    top: FLOWER_TOP[plant.kind],
    isHost: plant.isHost,
    nectar: plant.isHost ? adult.nectarPerFlower : 0,
    egg: plant.isHost ? 'other' : null,
    visited: false,
  }));
  // Each free plant is among the farthest from where she will be coming from, so
  // the next one is never simply next door.
  let last: { x: number; z: number } = stem;
  for (let i = 0; i < adult.eggsToLay; i++) {
    const from = last;
    const taken = flowers
      .filter((flower) => flower.egg === 'other')
      .sort((a, b) => between(b, from) - between(a, from));
    const free = taken[Math.floor(rand() * Math.ceil(taken.length / 3))];
    if (!free) break;
    free.egg = null;
    last = free;
  }

  let phase: FlightPhase = 'waiting';
  const butterfly: ButterflyState = {
    x: stem.x,
    y: STEM_TOP,
    z: stem.z,
    // Out of the chrysalis and straight towards the middle of the clearing.
    yaw: Math.atan2(-stem.x, stem.z),
    turnRate: 0,
    speed: 0,
    energy: 100,
    mode: 'flying',
    plantId: null,
    glide: 0,
    glideBank: 0,
    chain: 0,
    weary: null,
    wobble: 0,
    drinking: false,
    laying: 0,
  };
  const stats: FlightStats = {
    eggsLaid: 0,
    currentsMet: 0,
    currentsCaught: 0,
    bestChain: 0,
    flowersVisited: 0,
    elapsedSeconds: 0,
  };
  const gusts = createGusts(mulberry32(seed ^ 0x67757374));
  // A male changing his mind about a flower must never change the next gust.
  const males = createMales(adult.maleCount, layout.gladeRadius, mulberry32(seed ^ 0xb10c), flowers);

  let lastTurnSide = 1;
  let pressRest = 0;
  let modeTime = 0;
  let from = { x: 0, y: 0, z: 0 };
  /** She has to leave a flower before she can land on it again. */
  let leftPlantId: string | null = null;
  let checked = 0;
  let checkedSinceEgg = 0;
  let searchTime = 0;
  let metMale = false;
  let announcedGust = 0;

  function freePlants() {
    return flowers.filter((flower) => flower.isHost && flower.egg === null);
  }

  function currentFlower() {
    return flowers.find((flower) => flower.id === butterfly.plantId) ?? null;
  }

  function step(rawDt: number, input: FlightInput): FlightEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: FlightEvent[] = [];
    // A resting female is left in peace, and the close view of her stays clear.
    males.update(dt, butterfly, phase === 'flying' && butterfly.mode === 'flying');
    if (phase === 'laid' || phase === 'exhausted') return events;
    if (phase === 'waiting') {
      // Drying her wings above the empty chrysalis until the stick is first pushed.
      if (Math.hypot(input.steerX, input.steerY) < TAKE_OFF_PUSH) return events;
      phase = 'flying';
      events.push({ type: 'took_off' });
    }

    stats.elapsedSeconds += dt;
    searchTime += dt;
    pressRest = Math.max(0, pressRest - dt);
    butterfly.wobble *= Math.exp(-3.2 * dt);
    if (Math.abs(butterfly.wobble) < 0.01) butterfly.wobble = 0;

    if (butterfly.mode === 'flying') fly(dt, input, events);
    else rest(dt, input, events);

    if (!metMale && stats.elapsedSeconds > 6 && butterfly.mode === 'flying') {
      metMale = males.states.some(
        (male) => between(male, butterfly) < 5,
      );
      if (metMale) events.push({ type: 'male_near', note: adult.maleNote });
    }
    return events;
  }

  function fly(dt: number, input: FlightInput, events: FlightEvent[]) {
    const push = Math.min(1, Math.hypot(input.steerX, input.steerY));
    let turnWish = 0;
    let forward = 1;
    if (push > REST_PUSH) {
      const angle = Math.atan2(input.steerX, input.steerY);
      // Straight down could mean either way round. Keep to the last one.
      if (Math.abs(angle) < 2.6) lastTurnSide = angle < 0 ? -1 : 1;
      turnWish = lastTurnSide * Math.min(1, Math.abs(angle) / (Math.PI / 2)) * push;
      forward = 0.45 + 0.55 * Math.max(0, Math.cos(angle / 2));
    }

    // Turn her back before the hedge, so she never flies along a wall.
    const out = Math.hypot(butterfly.x, butterfly.z);
    const edge = layout.gladeRadius - EDGE_MARGIN;
    const outward = Math.sin(butterfly.yaw) * butterfly.x - Math.cos(butterfly.yaw) * butterfly.z;
    if (out > edge - 1.8 && outward > 0 && push > REST_PUSH) {
      const inward = Math.atan2(-butterfly.x, butterfly.z) - butterfly.yaw;
      const bend = Math.atan2(Math.sin(inward), Math.cos(inward));
      const urgency = Math.min(1, (out - (edge - 1.8)) / 1.8);
      turnWish = turnWish * (1 - urgency) + (bend < 0 ? -1 : 1) * urgency * 1.35;
    }
    butterfly.turnRate +=
      (turnWish * adult.turnSpeed - butterfly.turnRate) * (1 - Math.exp(-7 * dt));
    butterfly.yaw += butterfly.turnRate * dt;

    const tired = butterfly.weary !== null;
    const gliding = butterfly.glide > 0;
    const flapping = adult.cruiseSpeed * (tired ? 0.6 : 1) * push * forward;
    // Easing off the stick spills the wind, or she would circle a flower for ever.
    const riding = Math.max(0, Math.min(1, (push - 0.6) / 0.35)) * forward ** 2;
    const targetSpeed =
      push > REST_PUSH
        ? flapping + (gliding ? (adult.glideSpeed - flapping) * riding : 0)
        : 0;
    const braking = push > 0.85 ? 1.8 : 3.4;
    const ease = targetSpeed < butterfly.speed ? braking : 4.5;
    butterfly.speed += (targetSpeed - butterfly.speed) * (1 - Math.exp(-ease * dt));

    const sideways = butterfly.wobble * 1.6;
    butterfly.x +=
      (Math.sin(butterfly.yaw) * butterfly.speed + Math.cos(butterfly.yaw) * sideways) * dt;
    butterfly.z +=
      (-Math.cos(butterfly.yaw) * butterfly.speed + Math.sin(butterfly.yaw) * sideways) * dt;
    const reach = Math.hypot(butterfly.x, butterfly.z);
    if (reach > edge) {
      butterfly.x *= edge / reach;
      butterfly.z *= edge / reach;
    }
    const height =
      adult.cruiseHeight +
      (gliding ? GLIDE_LIFT * Math.min(1, butterfly.glide) : 0) -
      (tired ? 0.35 : 0);
    butterfly.y += (height - butterfly.y) * (1 - Math.exp(-(gliding ? 2.6 : 1.5) * dt));

    updateGusts(dt, input.press, events);
    butterfly.glide = Math.max(0, butterfly.glide - dt);
    if (gliding && butterfly.glide === 0) butterfly.glideBank = 0;
    updateEnergy(dt, push, gliding, events);
    if (phase !== 'flying') return;

    const left = flowers.find((flower) => flower.id === leftPlantId);
    if (left && between(left, butterfly) > LAND_RADIUS * 1.15) {
      leftPlantId = null;
    }
    if (push <= REST_PUSH && butterfly.speed < LAND_SPEED) tryToLand(events);
  }

  function updateGusts(dt: number, press: WingSide | null, events: FlightEvent[]) {
    const slipped = gusts.update(dt, butterfly, layout.gladeRadius);
    const { state } = gusts;
    if (state.active && announcedGust !== state.id) {
      announcedGust = state.id;
      stats.currentsMet += 1;
      events.push({ type: 'gust_near', side: state.side });
    }
    if (slipped) {
      butterfly.chain = 0;
      butterfly.wobble = state.side === 'left' ? 1 : -1;
      events.push({ type: 'missed' });
      return;
    }
    if (!press || pressRest > 0) return;

    pressRest = PRESS_REST;
    const result = gusts.press(press);
    if (result === 'clean' || result === 'caught') {
      butterfly.chain += 1;
      butterfly.glide = result === 'clean' ? CLEAN_GLIDE_TIME : GLIDE_TIME;
      butterfly.glideBank = press === 'left' ? -1 : 1;
      butterfly.energy = Math.min(
        100,
        butterfly.energy +
          CATCH_ENERGY +
          CHAIN_ENERGY * Math.min(MAX_CHAIN_BONUS, butterfly.chain - 1),
      );
      butterfly.weary = null;
      stats.currentsCaught += 1;
      stats.bestChain = Math.max(stats.bestChain, butterfly.chain);
      pressRest = 0;
      events.push({
        type: 'caught',
        clean: result === 'clean',
        chain: butterfly.chain,
        side: press,
      });
      return;
    }
    // One hard flap at nothing. It costs a little and tips her sideways.
    butterfly.energy = Math.max(0, butterfly.energy - EMPTY_PRESS_COST);
    butterfly.wobble = press === 'left' ? 0.5 : -0.5;
    events.push({ type: 'flutter' });
  }

  function updateEnergy(dt: number, push: number, gliding: boolean, events: FlightEvent[]) {
    const effort = gliding ? 0.1 : 0.55 + 0.45 * push;
    butterfly.energy = Math.max(0, butterfly.energy - adult.flapCost * effort * dt);
    if (butterfly.weary === null) {
      if (butterfly.energy > 0) return;
      butterfly.weary = WEARY_TIME;
      events.push({ type: 'weary' });
      return;
    }
    butterfly.weary = Math.max(0, butterfly.weary - dt);
    if (butterfly.weary === 0) {
      phase = 'exhausted';
      butterfly.speed = 0;
      events.push({ type: 'exhausted' });
    }
  }

  function nearestInReach() {
    let nearest: FlowerState | null = null;
    let nearestDistance = LAND_RADIUS;
    for (const flower of flowers) {
      if (flower.id === leftPlantId) continue;
      const distance = between(flower, butterfly);
      if (distance < nearestDistance) {
        nearest = flower;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  function tryToLand(events: FlightEvent[]) {
    const nearest = nearestInReach();
    if (!nearest) return;
    butterfly.mode = 'settling';
    butterfly.plantId = nearest.id;
    butterfly.glide = 0;
    butterfly.glideBank = 0;
    butterfly.turnRate = 0;
    modeTime = 0;
    from = { x: butterfly.x, y: butterfly.y, z: butterfly.z };
    events.push({ type: 'landed', plantId: nearest.id });
  }

  function rest(dt: number, input: FlightInput, events: FlightEvent[]) {
    const flower = currentFlower();
    if (!flower) {
      butterfly.mode = 'flying';
      return;
    }
    modeTime += dt;
    butterfly.speed = 0;
    // The air keeps moving, but one that passes a resting butterfly is not a miss.
    gusts.update(dt, butterfly, layout.gladeRadius);

    if (butterfly.mode === 'settling') {
      const t = Math.min(1, modeTime / SETTLE_TIME);
      const eased = t * t * (3 - 2 * t);
      butterfly.x = from.x + (flower.x - from.x) * eased;
      butterfly.z = from.z + (flower.z - from.z) * eased;
      butterfly.y = from.y + (flower.top - from.y) * eased;
      if (t >= 1) {
        butterfly.mode = 'perched';
        butterfly.weary = null;
        modeTime = 0;
      }
      return;
    }

    if (butterfly.mode === 'laying') {
      butterfly.laying = Math.min(1, modeTime / LAY_TIME);
      if (butterfly.laying >= 1) {
        flower.egg = 'own';
        stats.eggsLaid += 1;
        butterfly.laying = 0;
        butterfly.mode = 'perched';
        butterfly.energy = Math.max(5, butterfly.energy - adult.eggCost);
        searchTime = 0;
        checkedSinceEgg = 0;
        if (freePlants().length === 0) phase = 'laid';
        events.push({ type: 'laid', eggsLaid: stats.eggsLaid });
      }
      return;
    }

    butterfly.drinking = flower.nectar > 0 && butterfly.energy < 100;
    if (butterfly.drinking) {
      const sip = Math.min(flower.nectar, DRINK_RATE * dt, 100 - butterfly.energy);
      flower.nectar -= sip;
      butterfly.energy += sip;
    }
    if (!flower.visited && modeTime >= INSPECT_TIME) {
      flower.visited = true;
      stats.flowersVisited += 1;
      if (flower.isHost && flower.egg === null) {
        butterfly.mode = 'laying';
        butterfly.drinking = false;
        modeTime = 0;
        events.push({ type: 'laying' });
        return;
      }
      if (flower.isHost) {
        const notes = adult.takenNotes;
        events.push({ type: 'taken', note: notes[Math.min(checked, notes.length - 1)] });
        checked += 1;
        checkedSinceEgg += 1;
      } else {
        events.push({
          type: 'wrong_plant',
          note: 'Meadow Buttercup is no use for an egg. Look for Cuckooflower or Garlic Mustard.',
        });
      }
    }
    if (Math.hypot(input.steerX, input.steerY) > TAKE_OFF_PUSH) {
      leftPlantId = flower.id;
      butterfly.mode = 'flying';
      butterfly.plantId = null;
      butterfly.drinking = false;
      // An empty flower gives no strength to go on with.
      if (butterfly.energy <= 0) butterfly.weary = WEARY_TIME;
      events.push({ type: 'took_off' });
    }
  }

  return {
    adult,
    layout,
    get phase() {
      return phase;
    },
    butterfly,
    gust: gusts.state,
    males: males.states,
    flowers,
    get goals() {
      return freePlants();
    },
    get hint() {
      if (phase !== 'flying') return null;
      if (searchTime < HINT_SECONDS && checkedSinceEgg < HINT_CHECKS) return null;
      return freePlants().sort((a, b) => between(a, butterfly) - between(b, butterfly))[0] ?? null;
    },
    get inReach() {
      return phase === 'flying' && butterfly.mode === 'flying' ? nearestInReach() : null;
    },
    stats,
    step,
  };
}

function between(
  a: Readonly<{ x: number; z: number }>,
  b: Readonly<{ x: number; z: number }>,
): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
