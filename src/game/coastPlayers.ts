// Two make-believe players of the cliff-top, for the checks: one who minds what the
// screen says, and one who takes no notice of the cold. Not part of the game.

import { COAST_HABITAT, WALL_BROWN_SPECIES } from '../data/species';
import { createFlightSimulation, type FlightInput, type FlightSimulation } from './flight';
import { createGameSimulation, type GameEvent, type GameSimulation } from './simulation';
import { READY } from './territory';
import { CHILLY } from './winter';

export const DT = 1 / 30;

type Spot = Readonly<{ x: number; z: number }>;
const away = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export interface WinterLife {
  sim: GameSimulation;
  seconds: number;
  /** When winter and spring began. */
  acts: number[];
  hits: { cold: number; bird: number };
  /** Seconds spent curled up in a tussock. */
  hidden: number;
  events: GameEvent[];
}

/** `minds` is false for one who only ever goes to the nearest food. */
export function liveWinter(seed: number, minds = true, limit = 420): WinterLife {
  const sim = createGameSimulation(WALL_BROWN_SPECIES, COAST_HABITAT, seed);
  sim.start();
  const winter = sim.winter!;
  const { light } = winter;
  const life: WinterLife = { sim, seconds: 0, acts: [], hits: { cold: 0, bird: 0 }, hidden: 0, events: [] };
  for (let t = 0; t < limit; t += DT) {
    const me = sim.caterpillar;
    life.seconds = t;
    if (sim.phase === 'caught' || sim.phase === 'complete') break;
    const hunted = winter.bird.state === 'circling' || winter.bird.state === 'diving';
    const food = sim.plants
      .filter((plant) => plant.isHost && plant.bitesRemaining > 0)
      .map((plant) => ({ plant, cost: away(plant, me) + (minds && winter.cold > 0.3 ? 9 * (1 - light.at(plant.x, plant.z)) : 0) }))
      .sort((a, b) => a.cost - b.cost)[0]?.plant;
    const tussock = sim.layout.shelters
      .filter((shelter) => shelter.kind === 'tussock')
      .sort((a, b) => away(a, me) - away(b, me))[0];
    let goal: Spot | null = food ?? null;
    let hide = false;
    if (sim.phase === 'ready_to_pupate') goal = sim.pupationStem;
    if (minds) {
      const sunny = light.nearest(me.x, me.z);
      const cold = winter.warmth < CHILLY + 6 && winter.sun < 0.4;
      if (hunted) {
        // Beside the nearest grass, eaten or not.
        const grass = sim.plants.filter((plant) => plant.isHost).sort((a, b) => away(a, me) - away(b, me))[0];
        const beside = away(grass, me) < 0.95;
        goal = beside ? null : grass;
        hide = beside;
      } else if (winter.spell !== 'mild' && sim.phase === 'playing') {
        const inside = winter.sheltered && away(tussock, me) < 0.7;
        goal = inside ? null : tussock;
        hide = inside;
      } else if (cold && sim.phase === 'playing') goal = sunny ?? goal;
    }
    if (me.isMunching && winter.warmth > CHILLY) goal = null;
    if (hide && me.isHidden) life.hidden += DT;
    const gap = goal ? away(goal, me) : 1;
    const push = goal && gap > 0.3 ? 1 / gap : 0;
    const events = sim.step(DT, {
      wishX: goal ? (goal.x - me.x) * push : 0,
      wishZ: goal ? (goal.z - me.z) * push : 0,
      hideHeld: hide,
    });
    for (const event of events) {
      if (event.type === 'season') life.acts.push(t);
      if (event.type === 'player_hit') life.hits[winter.caughtBy!] += 1;
    }
    life.events.push(...events);
  }
  return life;
}

export interface GroundLife {
  sim: FlightSimulation;
  seconds: number;
  /** When each rival was seen off, and when the day turned hot. */
  seenOff: number[];
  hot: number;
  basked: number;
  bumps: number;
  chilled: number;
  /** Times a rival was too quick for his cold wings. */
  outflown: number;
}

/** `basks` is false for one who chases every rival without ever warming up. */
export function holdGround(seed: number, basks = true, limit = 420): GroundLife {
  const sim = createFlightSimulation(WALL_BROWN_SPECIES, COAST_HABITAT, seed);
  const ground = sim.territory!;
  const life: GroundLife = { sim, seconds: 0, seenOff: [], hot: 0, basked: 0, bumps: 0, chilled: 0, outflown: 0 };
  let warming = true;
  let sweep = 0;
  for (let t = 0; t < limit; t += DT) {
    const me = sim.butterfly;
    life.seconds = t;
    if (sim.phase === 'laid' || sim.phase === 'exhausted') break;
    if (ground.warmth > 88) warming = false;
    else if (ground.warmth < 34) warming = basks;
    let goal: Spot | null = null;
    let land = false;
    if (ground.act === 'hot') {
      const { her } = ground;
      if (her && (away(her, me) < 12 || sim.hint)) {
        goal = her;
        land = true;
      } else {
        // Up and down the ground, a strip at a time.
        const spots = [-9, -3, 3, 9].flatMap((x, i) => (i % 2 ? [{ x, z: 11 }, { x, z: -11 }] : [{ x, z: -11 }, { x, z: 11 }]));
        goal = spots[sweep % spots.length];
        if (away(goal, me) < 3) sweep += 1;
      }
    } else if (warming) {
      goal = sim.flowers
        .filter((flower) => flower.kind === 'rock' && ground.light.at(flower.x, flower.z) > 0.5)
        .sort((a, b) => away(a, me) - away(b, me))[0] ?? ground.light.nearest(me.x, me.z);
      land = true;
    } else goal = ground.rival ?? { x: 0, z: 0 };
    if (sim.drink && ground.act === 'cool') {
      goal = sim.drink;
      land = true;
    }
    const input: FlightInput = { steerX: 0, steerY: 0, press: null };
    if (me.mode === 'perched') {
      life.basked += DT;
      const stay =
        me.plantId === 'her' ||
        (me.drinking && me.energy < 95) ||
        (warming && ground.sun > 0.4 && me.energy > 20) ||
        (!warming && ground.act === 'cool' && !ground.rival && ground.warmth < READY + 30 && ground.sun > 0.4);
      if (!stay) input.steerY = 1;
    } else if (me.mode === 'flying' && goal) {
      const gap = away(goal, me);
      const off = Math.atan2(goal.x - me.x, me.z - goal.z) - me.yaw;
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      if (!(land && gap < (goal === ground.her ? 2.5 : 1.3))) {
        input.steerX = Math.sin(turn);
        input.steerY = Math.max(0.1, Math.cos(turn)) * (land && gap < 5 ? 0.5 : 1);
      }
    }
    if (sim.gust.active && sim.gust.ripe && sim.butterfly.mode === 'flying') input.press = sim.gust.side;
    for (const event of sim.step(DT, input)) {
      if (event.type === 'seen_off') life.seenOff.push(t);
      if (event.type === 'heat') life.hot = t;
      if (event.type === 'bumped') life.bumps += 1;
      if (event.type === 'chilled') life.chilled += 1;
      if (event.type === 'outflown') life.outflown += 1;
    }
  }
  return life;
}
