// The winged half of the life cycle. A female Orange-tip flies the clearing she
// grew up in, drinks nectar, and lays her eggs one by one on host plants that
// have no egg on them yet. A male moth cannot feed: he follows a scent upwind to
// one female after another, until he finds one that no other male has reached.
// A female Marbled White lets her eggs fall into patches of the right grass. A male
// Wall Brown keeps his ground clear of other males, and then goes to find a female.
// Pure rules, like simulation.ts: no Three.js and no page.

import type { AdultStage, HabitatConfig, PlantKind, SpeciesConfig } from '../data/species';
import { createGusts, type GustState, type WingSide } from './gusts';
import { createMales, type MaleState } from './males';
import { createScatter, type LandedEgg, type ScatterState } from './scatter';
import { chooseSource, createScentTrail, type Place, type ScentTrail } from './scent';
import { createShowers, type ShowerState } from './showers';
import { createTerritory, FIT, type TerritoryNews, type TerritoryState } from './territory';
import {
  createWorldLayout,
  growUneven,
  mulberry32,
  openGrassland,
  openOut,
  type WorldLayout,
} from './worldLayout';

export type FlightPhase = 'waiting' | 'flying' | 'laid' | 'exhausted';
export type FlightMode = 'flying' | 'settling' | 'perched' | 'laying';

export interface FlightInput {
  /** Right on the stick is positive. Turns her that way. */
  steerX: number;
  /** Up on the stick is positive. Pulling down turns her right round. */
  steerY: number;
  /** A wing pressed since the last step. */
  press: WingSide | null;
  /** Lets an egg fall, if she is one to scatter them. */
  drop?: boolean;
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
  /** Set by each wingbeat as she drinks, on that side, and fading to 0: -1 left, 1 right. */
  beat: number;
}

export interface FlowerState {
  id: string;
  /** A bare rock will do to rest on, and a male comes down beside a female. */
  kind: PlantKind | 'rock' | 'female';
  x: number;
  z: number;
  /** Height of the flower head she rests on. */
  top: number;
  isHost: boolean;
  nectar: number;
  /** Whose egg is here already, if anyone's. */
  egg: 'other' | 'own' | null;
  /** Hidden down among the rest, so that she will not lay on it. */
  low: boolean;
  visited: boolean;
}

/** What a male can smell, and how he is getting on. */
export interface ScentState {
  trail: ScentTrail;
  /** Clean air (0) to right in the stream (1), as his feathery antennae feel it. */
  strength: number;
  /** Seconds since he was last in it. */
  lostFor: number;
  /** Close enough to land beside her. */
  besideHer: boolean;
}

export interface FlightStats {
  /** Or, for a male, the females found. Scattered eggs count once they land in the right grass. */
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
  | { type: 'scent_lost' }
  | { type: 'scent_found' }
  | { type: 'weary' }
  | { type: 'egg_dropped' }
  | ({ type: 'egg_landed' } & LandedEgg)
  | { type: 'laid'; eggsLaid: number }
  | { type: 'sipped'; side: WingSide }
  | { type: 'rain_starts' }
  | { type: 'rain_stops' }
  | TerritoryNews
  | { type: 'exhausted' };

export interface FlightSimulation {
  readonly adult: AdultStage;
  readonly layout: WorldLayout;
  readonly phase: FlightPhase;
  readonly butterfly: Readonly<ButterflyState>;
  readonly gust: Readonly<GustState>;
  readonly males: readonly Readonly<MaleState>[];
  readonly flowers: readonly Readonly<FlowerState>[];
  /** Null for a female. */
  readonly scent: Readonly<ScentState> | null;
  /** Null for any but a female who scatters her eggs. */
  readonly scatter: ScatterState | null;
  /** Null for any but a male who keeps other males off his ground. */
  readonly territory: TerritoryState | null;
  /** Null where no rain comes. */
  readonly weather: Readonly<ShowerState> | null;
  /** Host plants still without an egg, or the one the scent leads to. */
  readonly goals: readonly Readonly<FlowerState>[];
  /**
   * The nearest of them, or of the scent, or of the patches of grass, once the
   * search has gone on long enough to deserve a pointer.
   */
  readonly hint: Readonly<Place> | null;
  /** The nearest flower with something to drink, while she is tired and in the air. */
  readonly drink: Readonly<FlowerState> | null;
  /** The flower she would land on if the stick were let go now. */
  readonly inReach: Readonly<FlowerState> | null;
  readonly stats: Readonly<FlightStats>;
  step(dt: number, input: FlightInput): FlightEvent[];
}

const FLOWER_TOP: Record<PlantKind, number> = {
  cuckooflower: 2.0,
  garlic_mustard: 2.25,
  buttercup: 1.45,
  heather: 1.62,
  bramble: 1.5,
  bog_asphodel: 1.4,
  red_fescue: 2.2,
  knapweed: 2.0,
  milk_parsley: 2.3,
  ragged_robin: 1.75,
  cocks_foot: 1.9,
  yorkshire_fog: 1.6,
  hawkweed: 1.35,
};

/** She climbs to the tip of the stem to dry her wings. */
const STEM_TOP = 2.62;
/** A lighter push than this counts as letting go, which is how she lands. */
const REST_PUSH = 0.12;
const TAKE_OFF_PUSH = 0.3;
export const LAND_RADIUS = 1.7;
const LAND_SPEED = 2.2;
const SETTLE_TIME = 0.65;
/** Let go above a flower and she lands on it, even if she drifts this far past its reach. */
const OVERSHOOT = 0.9;
/** How hard she slows down when there is a flower to stop for. */
const AIMED_BRAKING = 5.5;
/** Let go for this long above the flower she has just left, and she goes back to it. */
const SECOND_THOUGHTS = 1.6;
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
/** Rain makes flying this much harder work, at its heaviest. */
const RAIN_COST = 0.8;
/** Between two beats of her wings as she drinks. */
const BEAT_REST = 0.12;
/** With less strength than this, finding a drink comes before anything else. */
export const TIRED = 30;
/** A flower with less than this left is not worth sending her to. */
const SIP_WORTH = 10;
/** Searching this long for one egg's plant, or checking this many, earns a pointer. */
const HINT_SECONDS = 45;
const HINT_CHECKS = 5;
/** Patches of grass are seen from much farther off, so this long without one is really lost. */
const PATCH_HINT_SECONDS = 25;
/** How she flies on by herself once her last egg is down. */
const FLY_ON: FlightInput = { steerX: 0.35, steerY: 0.75, press: null };

/** In the scent above this. Below it, his antennae only catch a trace. */
export const ON_SCENT = 0.4;
/** She is large and unmissable, so he may come down a little farther off. */
const PAIR_RADIUS = 2.7;
/** The female who sits low in the grass. */
export const HER = 'her';
const HER_TOP = 0.62;
/** A search this long earns a pointer to her. */
const HER_HINT_SECONDS = 18;
/** He settles beside her, this far to her side and downwind, so that neither hides the other. */
export const BESIDE = { across: 1.85, down: 0.5 };
/** Out of the scent this long, and he has lost it. */
const LOST_AFTER = 0.9;
/** Then this long to cast about before a pointer shows the way back, less the first time. */
const SCENT_HINT = [4, 10];
/** On the scent the winds come close together, and off it they are rare. */
const HASTE = { on: 3, off: 0.6 };
/** Each wind in a row carries him this much faster than the last, up to a limit. */
const CHAIN_SPEED = 0.05;
const MAX_CHAIN_SPEED = 6;

export function createFlightSimulation(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number,
): FlightSimulation {
  const { adult } = species;
  // The same seed grows the same clearing back, a year on.
  const home = createWorldLayout(species, habitat, seed);
  const downs =
    adult.scatter && habitat.range
      ? openGrassland(home, species, habitat.range, adult.scatter)
      : null;
  const open = downs ?? (habitat.range ? openOut(home, species, habitat.range) : home);
  const { choosy, sips } = adult;
  /** Set for one who only drinks from the other flowers, as the food plant gives nothing. */
  const apart = !!(downs || choosy || adult.territory);
  const layout = choosy ? growUneven(open, choosy) : open;
  const showers = habitat.showers ? createShowers(habitat.showers, seed ^ 0xf17) : null;
  const rand = mulberry32(seed ^ 0x2f1e7);
  const stem = layout.pupationStem;

  const flowers: FlowerState[] = layout.plants.map((plant) => ({
    id: plant.id,
    kind: plant.kind,
    x: plant.x,
    z: plant.z,
    top: FLOWER_TOP[plant.kind] * (plant.size ?? 1),
    isHost: plant.isHost,
    // Where the food plant is no use to her, she drinks from the other flowers instead.
    nectar: plant.isHost === !apart ? adult.nectarPerFlower : 0,
    egg: plant.isHost && !adult.scent && !apart ? 'other' : null,
    low: !!choosy && plant.isHost && (plant.size ?? 1) < 1,
    visited: false,
  }));
  // Each free plant is among the farthest from where she will be coming from, so
  // the next one is never simply next door.
  let last: { x: number; z: number } = stem;
  for (let i = 0; i < adult.eggsToLay && !adult.scent && !apart; i++) {
    const from = last;
    const taken = flowers
      .filter((flower) => flower.egg === 'other')
      .sort((a, b) => between(b, from) - between(a, from));
    const free = taken[Math.floor(rand() * Math.ceil(taken.length / 3))];
    if (!free) break;
    free.egg = null;
    last = free;
  }

  const ground = adult.territory ? createTerritory(adult.territory, layout, seed) : null;
  if (ground) {
    for (const { id, x, z, height } of layout.rocks) {
      flowers.push({ id, kind: 'rock', x, z, top: height + 0.05, isHost: false, nectar: 0, egg: null, low: false, visited: true });
    }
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
    beat: 0,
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
  // On the open downs they keep nearer to the middle, or she would hardly meet one.
  const haunt = downs ? (home.gladeRadius + downs.gladeRadius) / 2 : layout.gladeRadius;
  const males = createMales(adult.maleCount, haunt, mulberry32(seed ^ 0xb10c), flowers);

  let lastTurnSide = 1;
  let pressRest = 0;
  let modeTime = 0;
  let from = { x: 0, y: 0, z: 0 };
  /** Longer from farther off, so that she never darts back to a flower. */
  let settleTime = SETTLE_TIME;
  /** Where on the plant the feet come down. */
  let perch: Place = { x: 0, z: 0 };
  /** She has to leave a flower before she can land on it again, or wait above it a moment. */
  let leftPlantId: string | null = null;
  let hovering = 0;
  /** The flower in reach as the stick was let go. */
  let aimedId: string | null = null;
  let letGo = false;
  let checked = 0;
  let checkedSinceEgg = 0;
  let searchTime = 0;
  let metMale = false;
  let refused = 0;
  let lastBeat: WingSide | null = null;
  let beatRest = 0;
  let announcedGust = 0;

  const scentRand = mulberry32(seed ^ 0x5ce27);
  const tried = new Set<string>();
  const scent: ScentState | null = adult.scent
    ? { trail: nextTrail(stem, 0), strength: 0, lostFor: 0, besideHer: false }
    : null;

  const scatter =
    adult.scatter && downs
      ? createScatter(adult.scatter, downs.patches, mulberry32(seed ^ 0x9e55))
      : null;

  function updateEggs(dt: number, wish: boolean, events: FlightEvent[]) {
    if (!scatter) return;
    // With her strength gone she has none left for another.
    if (wish && butterfly.weary !== 0 && scatter.drop(butterfly)) {
      butterfly.energy = Math.max(0, butterfly.energy - adult.eggCost);
      events.push({ type: 'egg_dropped' });
    }
    for (const egg of scatter.update(dt, butterfly)) {
      events.push({ type: 'egg_landed', ...egg });
      if (egg.where !== 'counted' || phase !== 'flying') continue;
      stats.eggsLaid += 1;
      searchTime = 0;
      if (stats.eggsLaid < adult.eggsToLay) continue;
      phase = 'laid';
      events.push({ type: 'laid', eggsLaid: stats.eggsLaid });
    }
  }

  function countSeenOff() {
    stats.eggsLaid = ground!.state.seenOff;
  }

  function holdGround(dt: number, events: FlightEvent[]) {
    const { mode } = butterfly;
    const resting =
      mode === 'perched' || mode === 'laying' ? { rock: currentFlower()?.kind === 'rock' } : null;
    ground!.step(dt, butterfly, resting, (news) => events.push(news));
    const { her } = ground!.state;
    if (!her || flowers.some(({ id }) => id === HER)) return;
    flowers.push({
      id: HER, kind: 'female', x: her.x, z: her.z, top: HER_TOP, isHost: false, nectar: 0, egg: null, low: false, visited: false,
    });
  }

  /** Behind the last card: eggs still in the air come down, and she flies on. */
  function flyOn(dt: number, events: FlightEvent[]) {
    if (!scatter) return;
    updateEggs(dt, false, events);
    if (phase !== 'laid') return;
    if (butterfly.mode === 'settling') rest(dt, FLY_ON, []);
    if (butterfly.mode !== 'flying') return;
    butterfly.glide = Math.max(0, butterfly.glide - dt);
    steer(dt, FLY_ON);
  }

  /** The wind turns, and brings him another female's scent. */
  function nextTrail(place: Readonly<Place>, index: number): ScentTrail {
    const rules = adult.scent!;
    const hosts = flowers.filter((flower) => flower.isHost);
    const source = chooseSource(hosts, place, tried, rules.distance, scentRand) ?? hosts[0];
    tried.add(source.id);
    return createScentTrail(rules, source, place, index, scentRand);
  }

  function updateScent(dt: number, events: FlightEvent[]) {
    if (!scent) return;
    const { source } = scent.trail;
    const felt = scent.trail.strengthAt(butterfly.x, butterfly.z);
    scent.strength += (felt - scent.strength) * (1 - Math.exp(-5 * dt));
    scent.besideHer = between(source, butterfly) < PAIR_RADIUS;
    if (felt >= ON_SCENT) {
      if (scent.lostFor > LOST_AFTER) events.push({ type: 'scent_found' });
      scent.lostFor = 0;
      return;
    }
    const before = scent.lostFor;
    scent.lostFor += dt;
    if (before <= LOST_AFTER && scent.lostFor > LOST_AFTER) events.push({ type: 'scent_lost' });
  }

  /** Where to pick the scent up again: level with him, and a little nearer to her. */
  function scentPointer(): Place | null {
    if (!scent) return null;
    const wait = scent.trail.index === 0 ? SCENT_HINT[0] : SCENT_HINT[1];
    if (scent.lostFor < wait) return null;
    const along = scent.trail.downwind(butterfly.x, butterfly.z);
    const far = scent.trail.downwind(stem.x, stem.z);
    const reach = Math.max(12, Math.hypot(far, layout.gladeRadius));
    return scent.trail.middleAt(Math.max(0, Math.min(reach, along - 4)), { x: 0, z: 0 });
  }

  function freePlants() {
    if (scatter) return [];
    if (ground) return flowers.filter(({ id }) => id === HER);
    if (scent) {
      const { id } = scent.trail.source;
      return phase === 'laid' ? [] : flowers.filter((flower) => flower.id === id);
    }
    return flowers.filter((flower) => flower.isHost && flower.egg === null && !flower.low);
  }

  function currentFlower() {
    return flowers.find((flower) => flower.id === butterfly.plantId) ?? null;
  }

  function step(rawDt: number, input: FlightInput): FlightEvent[] {
    const dt = Math.max(0, Math.min(0.05, rawDt));
    const events: FlightEvent[] = [];
    // A resting female is left in peace, and the close view of her stays clear.
    males.update(dt, butterfly, phase === 'flying' && butterfly.mode === 'flying');
    const change = phase === 'waiting' ? null : showers?.step(dt);
    if (change) events.push({ type: change });
    if (phase === 'laid' || phase === 'exhausted') {
      flyOn(dt, events);
      return events;
    }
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
    butterfly.beat *= Math.exp(-7 * dt);
    if (Math.abs(butterfly.beat) < 0.01) butterfly.beat = 0;
    beatRest = Math.max(0, beatRest - dt);

    if (ground?.spar(dt, butterfly, (news) => events.push(news))) {
      countSeenOff();
      return events;
    }
    if (butterfly.mode === 'flying') fly(dt, input, events);
    else rest(dt, input, events);
    if (ground && phase === 'flying') holdGround(dt, events);
    if (phase === 'flying' && butterfly.mode === 'flying') updateScent(dt, events);
    if (phase === 'flying') updateEggs(dt, input.drop === true, events);

    if (!metMale && males.states.length > 0 && stats.elapsedSeconds > 6 && butterfly.mode === 'flying') {
      metMale = males.states.some(
        (male) => between(male, butterfly) < 5,
      );
      if (metMale) events.push({ type: 'male_near', note: adult.maleNote });
    }
    return events;
  }

  function fly(dt: number, input: FlightInput, events: FlightEvent[]) {
    const gliding = butterfly.glide > 0;
    const wasLetGo = letGo;
    letGo = Math.hypot(input.steerX, input.steerY) <= REST_PUSH;
    if (!letGo) aimedId = null;
    else if (!wasLetGo) aimedId = nearestInReach()?.id ?? null;
    const push = steer(dt, input);
    updateGusts(dt, input.press, events);
    butterfly.glide = Math.max(0, butterfly.glide - dt);
    if (gliding && butterfly.glide === 0) butterfly.glideBank = 0;
    updateEnergy(dt, push, gliding, events);
    if (phase !== 'flying') return;

    const left = flowers.find((flower) => flower.id === leftPlantId);
    hovering = push <= REST_PUSH ? hovering + dt : 0;
    if (left && (between(left, butterfly) > LAND_RADIUS * 1.15 || hovering > SECOND_THOUGHTS)) {
      leftPlantId = null;
    }
    if (push <= REST_PUSH && butterfly.speed < LAND_SPEED) tryToLand(events);
  }

  /** Moves her as the stick asks. Returns how far it is pushed. */
  function steer(dt: number, input: FlightInput): number {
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
    const pace = ground?.pace ?? 1;
    const flapping = adult.cruiseSpeed * pace * (tired ? 0.6 : 1) * push * forward;
    // Easing off the stick spills the wind, or she would circle a flower for ever.
    const riding = Math.max(0, Math.min(1, (push - 0.6) / 0.35)) * forward ** 2;
    const chained = scent ? Math.min(MAX_CHAIN_SPEED, Math.max(0, butterfly.chain - 1)) : 0;
    const carried = adult.glideSpeed * (1 + CHAIN_SPEED * chained) * Math.max(1, 1 + (pace - 1) * 0.6);
    const targetSpeed =
      push > REST_PUSH
        ? flapping + (gliding ? (carried - flapping) * riding : 0)
        : 0;
    const braking = push > 0.85 ? 1.8 : aimedId ? AIMED_BRAKING : 3.4;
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
    const low = ground?.height ?? 1;
    const height =
      adult.cruiseHeight * low +
      (gliding ? GLIDE_LIFT * low * Math.min(1, butterfly.glide) : 0) -
      (tired ? 0.35 * low : 0);
    butterfly.y += (height - butterfly.y) * (1 - Math.exp(-(gliding ? 2.6 : 1.5) * dt));
    return push;
  }

  function updateGusts(dt: number, press: WingSide | null, events: FlightEvent[]) {
    const haste = !scent ? 1 : scent.strength >= ON_SCENT ? HASTE.on : HASTE.off;
    const slipped = gusts.update(dt, butterfly, layout.gladeRadius, haste);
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
      // A wind rests her wings. It cannot give back what a male has already spent.
      if (!scent) {
        butterfly.energy = Math.min(
          100,
          butterfly.energy +
            CATCH_ENERGY +
            CHAIN_ENERGY * Math.min(MAX_CHAIN_BONUS, butterfly.chain - 1),
        );
        butterfly.weary = null;
      }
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
    const effort =
      (gliding ? 0.1 : 0.55 + 0.45 * push) * (1 + RAIN_COST * (showers?.state.rain ?? 0));
    butterfly.energy = Math.max(0, butterfly.energy - adult.flapCost * effort * dt);
    if (butterfly.weary === null) {
      if (butterfly.energy > 0) return;
      butterfly.weary = WEARY_TIME;
      events.push({ type: 'weary' });
      return;
    }
    butterfly.weary = Math.max(0, butterfly.weary - dt);
    // An egg already on its way down may still be the last one she needs.
    if (butterfly.weary === 0 && !scatter?.state.falling.length) {
      phase = 'exhausted';
      butterfly.speed = 0;
      events.push({ type: 'exhausted' });
    }
  }

  function nearestInReach() {
    if (scent?.besideHer) return freePlants()[0] ?? null;
    const [her] = ground ? freePlants() : [];
    if (her && between(her, butterfly) < PAIR_RADIUS) return her;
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

  /** Still close enough to the flower that was in reach when the stick was let go. */
  function aimedFlower() {
    const flower = flowers.find(({ id }) => id === aimedId);
    if (!flower) return null;
    const pair = flower.id === HER || scent?.trail.source.id === flower.id;
    const reach = pair ? PAIR_RADIUS : LAND_RADIUS;
    return between(flower, butterfly) < reach + OVERSHOOT ? flower : null;
  }

  function tryToLand(events: FlightEvent[]) {
    const nearest = aimedFlower() ?? nearestInReach();
    if (!nearest) return;
    aimedId = null;
    if (scent) scent.besideHer = nearest.id === scent.trail.source.id;
    butterfly.mode = 'settling';
    butterfly.plantId = nearest.id;
    butterfly.glide = 0;
    butterfly.glideBank = 0;
    butterfly.turnRate = 0;
    modeTime = 0;
    from = { x: butterfly.x, y: butterfly.y, z: butterfly.z };
    settleTime = SETTLE_TIME * Math.max(1, between(nearest, butterfly) / LAND_RADIUS);
    perch = { x: nearest.x, z: nearest.z };
    if (nearest.kind === 'female') {
      // Beside her, on whichever side he came from.
      const gap = Math.max(0.01, between(nearest, butterfly));
      perch.x += ((butterfly.x - nearest.x) / gap) * 1.1;
      perch.z += ((butterfly.z - nearest.z) / gap) * 1.1;
    }
    if (scent?.besideHer) {
      const { windX, windZ } = scent.trail;
      perch.x += windX * BESIDE.down + windZ * BESIDE.across;
      perch.z += windZ * BESIDE.down - windX * BESIDE.across;
    }
    events.push({ type: 'landed', plantId: nearest.id });
  }

  /** Left and right in turn. The same side twice brings nothing up. */
  function beatWings(press: WingSide | null, events: FlightEvent[]): number {
    if (!press || press === lastBeat || beatRest > 0) return 0;
    lastBeat = press;
    beatRest = BEAT_REST;
    butterfly.beat = press === 'left' ? -1 : 1;
    events.push({ type: 'sipped', side: press });
    return sips!.perBeat;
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
      const t = Math.min(1, modeTime / settleTime);
      const eased = t * t * (3 - 2 * t);
      butterfly.x = from.x + (perch.x - from.x) * eased;
      butterfly.z = from.z + (perch.z - from.z) * eased;
      butterfly.y = from.y + (flower.top - from.y) * eased;
      if (scent) {
        // He comes to rest facing into the wind, as she faces away from it.
        const off = Math.atan2(-scent.trail.windX, scent.trail.windZ) - butterfly.yaw;
        butterfly.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-7 * dt));
      }
      if (t >= 1) {
        butterfly.mode = 'perched';
        if (!scent) butterfly.weary = null;
        modeTime = 0;
      }
      return;
    }

    if (butterfly.mode === 'laying') {
      butterfly.laying = Math.min(1, modeTime / LAY_TIME);
      if (butterfly.laying >= 1) {
        if (!scent && !ground) flower.egg = 'own';
        stats.eggsLaid += 1;
        butterfly.laying = 0;
        butterfly.mode = 'perched';
        butterfly.energy = Math.max(5, butterfly.energy - adult.eggCost);
        searchTime = 0;
        checkedSinceEgg = 0;
        if (scent || ground || stats.eggsLaid >= adult.eggsToLay) phase = 'laid';
        events.push({ type: 'laid', eggsLaid: stats.eggsLaid });
      }
      return;
    }

    butterfly.drinking = flower.nectar > 0 && butterfly.energy < 100;
    if (butterfly.drinking) {
      const wanted = sips ? sips.still * dt + beatWings(input.press, events) : DRINK_RATE * dt;
      const sip = Math.min(flower.nectar, wanted, 100 - butterfly.energy);
      flower.nectar -= sip;
      butterfly.energy += sip;
    }
    const sheIsHere = scent !== null && flower.id === scent.trail.source.id;
    if ((!flower.visited || sheIsHere) && modeTime >= INSPECT_TIME) {
      flower.visited = true;
      stats.flowersVisited += 1;
      if (scent && sheIsHere) {
        const { index } = scent.trail;
        if (index + 1 < adult.eggsToLay) {
          stats.eggsLaid += 1;
          const notes = adult.takenNotes;
          events.push({ type: 'taken', note: notes[Math.min(index, notes.length - 1)] });
          scent.trail = nextTrail(flower, index + 1);
          scent.lostFor = 0;
          scent.besideHer = false;
          return;
        }
      } else if (scent) {
        events.push({ type: 'wrong_plant', note: adult.wrongPlantNote });
        return;
      }
      if (flower.kind === 'female') {
        butterfly.mode = 'laying';
        modeTime = 0;
        events.push({ type: 'laying' });
        return;
      }
      if (ground) return;
      if (scatter) {
        // Once is enough. She may well come back to let her eggs fall from here.
        if (flower.isHost && checked++ === 0) {
          events.push({ type: 'wrong_plant', note: adult.wrongPlantNote });
        }
      } else if (flower.low) {
        const notes = choosy!.lowNotes;
        events.push({ type: 'taken', note: notes[Math.min(checked, notes.length - 1)] });
        checked += 1;
        checkedSinceEgg += 1;
      } else if (flower.isHost && flower.egg === null) {
        butterfly.mode = 'laying';
        butterfly.drinking = false;
        modeTime = 0;
        events.push({ type: 'laying' });
        return;
      } else if (flower.isHost) {
        const notes = adult.takenNotes;
        events.push({ type: 'taken', note: notes[Math.min(checked, notes.length - 1)] });
        checked += 1;
        checkedSinceEgg += 1;
      } else if (!choosy || refused++ === 0) {
        // She comes to these to drink, so once is enough.
        events.push({ type: 'wrong_plant', note: adult.wrongPlantNote });
      }
    }
    if (Math.hypot(input.steerX, input.steerY) > TAKE_OFF_PUSH) {
      leftPlantId = flower.id;
      butterfly.mode = 'flying';
      butterfly.plantId = null;
      butterfly.drinking = false;
      // An empty flower gives no strength to go on with.
      if (butterfly.energy <= 0) butterfly.weary ??= WEARY_TIME;
      events.push({ type: 'took_off' });
    }
  }

  function nearestDrink(): FlowerState | null {
    if (phase !== 'flying' || scent || butterfly.mode !== 'flying' || ground?.state.sparring) return null;
    if (Math.round(butterfly.energy) >= TIRED) return null;
    let best: FlowerState | null = null;
    for (const flower of flowers) {
      if (flower.nectar < SIP_WORTH) continue;
      if (!best || between(flower, butterfly) < between(best, butterfly)) best = flower;
    }
    return best;
  }

  /** To a sunny rock when he is cold, to the other male, or in the end to her. */
  function groundPointer({ warmth, act, light, rival, her, searching }: TerritoryState): Place | null {
    if (butterfly.mode !== 'flying') return null;
    if (act === 'hot') return searching > HER_HINT_SECONDS ? her : null;
    if (warmth >= FIT) return rival?.part === 'about' ? rival : null;
    let best: FlowerState | null = null;
    for (const flower of flowers) {
      if (flower.kind !== 'rock' || light.at(flower.x, flower.z) < 0.6) continue;
      if (!best || between(flower, butterfly) < between(best, butterfly)) best = flower;
    }
    return best ?? light.nearest(butterfly.x, butterfly.z);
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
    scent,
    scatter: scatter?.state ?? null,
    territory: ground?.state ?? null,
    weather: showers?.state ?? null,
    flowers,
    get goals() {
      return freePlants();
    },
    get drink() {
      return nearestDrink();
    },
    get hint() {
      if (phase !== 'flying') return null;
      if (scent) return scentPointer();
      const drink = nearestDrink();
      if (drink) return drink;
      if (ground) return groundPointer(ground.state);
      if (scatter) return searchTime < PATCH_HINT_SECONDS ? null : scatter.nearest(butterfly);
      if (searchTime < HINT_SECONDS && checkedSinceEgg < HINT_CHECKS) return null;
      return freePlants().sort((a, b) => between(a, butterfly) - between(b, butterfly))[0] ?? null;
    },
    get inReach() {
      if (phase !== 'flying' || butterfly.mode !== 'flying' || ground?.state.sparring) return null;
      // Only she is worth a male's landing.
      return scent && !scent.besideHer ? null : (aimedFlower() ?? nearestInReach());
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
