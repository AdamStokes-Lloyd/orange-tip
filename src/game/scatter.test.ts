import { describe, expect, it } from 'vitest';
import {
  DOWNLAND_HABITAT,
  MARBLED_WHITE_SPECIES,
  ORANGE_TIP_SPECIES,
  WOODLAND_EDGE_HABITAT,
} from '../data/species';
import {
  createFlightSimulation,
  type FlightEvent,
  type FlightInput,
  type FlightSimulation,
  LAND_RADIUS,
} from './flight';
import { createScatter, type GrassPatch, type LandedEgg } from './scatter';
import type { Place } from './scent';
import { createWorldLayout, mulberry32, openGrassland } from './worldLayout';

const DT = 1 / 60;
const { adult } = MARBLED_WHITE_SPECIES;
const RULES = adult.scatter!;
const RANGE = DOWNLAND_HABITAT.range!;
const LET_GO: FlightInput = { steerX: 0, steerY: 0, press: null };
const AHEAD: FlightInput = { steerX: 0, steerY: 1, press: null };

const between = (a: Readonly<Place>, b: Readonly<Place>) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = <T extends Place>(list: readonly T[], to: Readonly<Place>): T | undefined =>
  [...list].sort((a, b) => between(a, to) - between(b, to))[0];

const fly = (seed = 5) => createFlightSimulation(MARBLED_WHITE_SPECIES, DOWNLAND_HABITAT, seed);

/** Steers for a place. With `stop` she comes down there. */
function towards({ butterfly }: FlightSimulation, to: Readonly<Place>, stop = false, off = 0): FlightInput {
  const away = between(to, butterfly);
  if (stop && away < LAND_RADIUS * 0.6) return LET_GO;
  const turn = Math.atan2(to.x - butterfly.x, -(to.z - butterfly.z)) - butterfly.yaw + off;
  // Ease off when close, or she circles the flower.
  const push = stop && away < 4 ? 0.55 : 1;
  return { steerX: Math.sin(turn) * push, steerY: Math.cos(turn) * push, press: null };
}

function run(
  sim: FlightSimulation,
  seconds: number,
  think: (sim: FlightSimulation) => FlightInput,
  until: (events: FlightEvent[]) => boolean = () => false,
) {
  const all: FlightEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const events = sim.step(DT, think(sim));
    all.push(...events);
    if (until(events)) break;
  }
  return all;
}

const count = (events: FlightEvent[], type: FlightEvent['type']) =>
  events.filter((event) => event.type === type).length;

describe('the patches of grass', () => {
  it('stand apart, inside the edge, with the flowers between them', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const home = createWorldLayout(MARBLED_WHITE_SPECIES, DOWNLAND_HABITAT, seed);
      const downs = openGrassland(home, MARBLED_WHITE_SPECIES, RANGE, RULES);
      // Everything the caterpillar knew is still there.
      expect(downs.plants.slice(0, home.plants.length)).toEqual(home.plants);
      // Always several more than she needs.
      expect(downs.patches).toHaveLength(RULES.patches);
      expect(downs.patches.length * RULES.perPatch).toBeGreaterThan(adult.eggsToLay * 1.5);
      const flowers = downs.plants.filter((plant) => plant.id.startsWith('far-flower'));
      expect(flowers).toHaveLength(RANGE.plants);
      for (const patch of downs.patches) {
        expect(Math.hypot(patch.x, patch.z) + patch.radius).toBeLessThan(RANGE.radius - 2);
        const tufts = downs.plants.filter((plant) => plant.isHost && between(plant, patch) < patch.radius);
        expect(tufts.length).toBeGreaterThanOrEqual(3);
        for (const other of downs.patches) {
          if (other === patch) continue;
          expect(between(other, patch) - other.radius - patch.radius).toBeGreaterThanOrEqual(RULES.gap - 1e-9);
        }
        for (const flower of flowers) expect(between(flower, patch)).toBeGreaterThan(patch.radius);
      }
    }
  });

  it('come up the same from the same seed', () => {
    expect(fly(9).layout).toEqual(fly(9).layout);
    expect(fly(9).scatter!.patches).toEqual(fly(9).scatter!.patches);
  });

  it('put the first one just ahead of her as she takes off', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { butterfly, scatter } = fly(seed);
      const [first] = scatter!.patches;
      const off = Math.atan2(first.x - butterfly.x, -(first.z - butterfly.z)) - butterfly.yaw;
      expect(Math.cos(off)).toBeGreaterThan(0.85);
      expect(between(first, butterfly)).toBeLessThan(16);
    }
  });
});

describe('an egg', () => {
  const patch: GrassPatch = { id: 'patch', x: 0, z: -10, radius: 3 };
  const make = () => createScatter(RULES, [patch], mulberry32(4));
  const over = { x: 0, y: 2.75, z: -10, yaw: 0, speed: 0 };

  function fall(scatter: ReturnType<typeof make>, from: typeof over) {
    for (let t = 0; t < 2; t += DT) {
      const [egg] = scatter.update(DT, from);
      if (egg) return { egg, time: t };
    }
    throw new Error('It never landed');
  }

  it('lands where the mark said it would, in under a second', () => {
    for (const from of [over, { ...over, speed: 3.6 }, { ...over, y: 4, yaw: 1.2, speed: 6.4 }]) {
      const scatter = make();
      scatter.update(DT, from);
      const mark = { ...scatter.state.aim };
      expect(scatter.drop(from)).toBe(true);
      const { egg, time } = fall(scatter, from);
      expect(between(egg, mark)).toBeLessThan(0.05);
      expect(time).toBeLessThan(1);
    }
  });

  it('carries on the way she was going, and drifts on the breeze', () => {
    const scatter = make();
    const { aim, breeze } = scatter.state;
    scatter.update(DT, over);
    const still = { ...aim };
    expect((still.x - over.x) * breeze.x + (still.z - over.z) * breeze.z).toBeGreaterThan(0.5);
    scatter.update(DT, { ...over, speed: 3.6 });
    // Facing -Z, so it lands that way: two or three units farther on.
    expect(still.z - aim.z).toBeGreaterThan(2);
    expect(still.z - aim.z).toBeLessThan(4);
  });

  it('counts in the right grass, until the patch has its share', () => {
    const scatter = make();
    const landed: LandedEgg[] = [];
    for (let i = 0; i <= RULES.perPatch; i++) {
      expect(scatter.drop(over)).toBe(true);
      landed.push(fall(scatter, over).egg);
    }
    expect(landed.map(({ where }) => where)).toEqual([
      ...Array<string>(RULES.perPatch).fill('counted'),
      'sown',
    ]);
    expect(landed.map(({ left }) => left)).toEqual([2, 1, 0, 0]);
    expect(scatter.state.over).toBeNull();
    expect(scatter.nearest(over)).toBeNull();
    const astray = { ...over, x: 20 };
    scatter.drop(astray);
    expect(fall(scatter, astray).egg.where).toBe('lost');
  });

  it('is let go one at a time, and the patch asks for no more than are on their way', () => {
    const scatter = make();
    scatter.update(DT, over);
    expect(scatter.state.over).not.toBeNull();
    let dropped = 0;
    let asked = 0;
    for (let t = 0; t < 0.7; t += DT) {
      if (scatter.state.over) {
        asked += 1;
        if (scatter.drop(over)) dropped += 1;
      }
      scatter.update(DT, over);
    }
    expect(dropped).toBe(RULES.perPatch);
    expect(asked).toBeGreaterThan(dropped);
  });
});

describe('the flight of a female Marbled White', () => {
  it('drinks from the knapweed, and never from the grass', () => {
    const sim = fly();
    const flower = nearest(sim.flowers.filter(({ kind }) => kind === 'knapweed'), sim.butterfly)!;
    run(sim, 30, (s) => towards(s, flower, true), () => sim.butterfly.mode === 'perched');
    const before = sim.butterfly.energy;
    const drinking = run(sim, 1.5, () => LET_GO);
    expect(sim.butterfly.plantId).toBe(flower.id);
    expect(sim.butterfly.energy).toBeGreaterThan(before);
    expect(count(drinking, 'wrong_plant')).toBe(0);

    const grass = fly();
    const notes: FlightEvent[] = [];
    for (const tuft of grass.flowers.filter(({ kind }) => kind === 'red_fescue').slice(0, 2)) {
      expect(tuft.nectar).toBe(0);
      notes.push(...run(grass, 20, (s) => towards(s, tuft, true), () => grass.butterfly.mode === 'perched'));
      const tired = grass.butterfly.energy;
      notes.push(...run(grass, 1.5, () => LET_GO));
      expect(grass.butterfly.energy).toBe(tired);
      notes.push(...run(grass, 1.2, () => AHEAD));
    }
    // She is told once. She may come back on purpose, to let an egg fall.
    expect(count(notes, 'wrong_plant')).toBe(1);
    expect(count(notes, 'taken') + count(notes, 'laying')).toBe(0);
  });

  it('can let her eggs fall from a perch', () => {
    const sim = fly();
    const [patch] = sim.scatter!.patches;
    const tuft = nearest(sim.flowers.filter(({ isHost }) => isHost), patch)!;
    run(sim, 30, (s) => towards(s, tuft, true), () => sim.butterfly.mode === 'perched');
    const events = run(sim, 2, () => ({ ...LET_GO, drop: true }), () => sim.stats.eggsLaid > 0);
    expect(count(events, 'egg_dropped')).toBeGreaterThan(0);
    expect(sim.scatter!.patches[0].eggs).toBe(1);
  });

  it('loses nothing but a little strength over a lost egg', () => {
    const [quiet, careless] = [fly(3), fly(3)];
    const start = run(careless, 0.5, () => ({ ...AHEAD, drop: true }));
    run(quiet, 0.5, () => AHEAD);
    const let_go = count(start, 'egg_dropped');
    expect(let_go).toBeGreaterThan(0);
    expect(quiet.butterfly.energy - careless.butterfly.energy).toBeCloseTo(let_go * adult.eggCost, 5);
    expect(careless.butterfly.x).toBe(quiet.butterfly.x);
    expect(careless.phase).toBe('flying');
  });

  it('is over with the last egg down, and she flies on inside the downs', () => {
    const sim = fly(2);
    const events = run(sim, 300, tireless(sim), () => sim.phase === 'laid');
    expect(sim.stats.eggsLaid).toBe(adult.eggsToLay);
    expect(count(events, 'laid')).toBe(1);
    expect(sim.scatter!.patches.reduce((sum, { eggs }) => sum + eggs, 0)).toBe(adult.eggsToLay);
    for (const { eggs } of sim.scatter!.patches) expect(eggs).toBeLessThanOrEqual(RULES.perPatch);
    const at = { x: sim.butterfly.x, z: sim.butterfly.z };
    for (let t = 0; t < 20; t += DT) {
      sim.step(DT, LET_GO);
      expect(Math.hypot(sim.butterfly.x, sim.butterfly.z)).toBeLessThan(RANGE.radius);
    }
    expect(sim.scatter!.falling).toHaveLength(0);
    expect(sim.phase).toBe('laid');
    if (sim.butterfly.mode === 'flying') expect(between(sim.butterfly, at)).toBeGreaterThan(0.5);
  });

  it('points to the nearest patch that needs eggs, once she has been long without', () => {
    const sim = fly();
    run(sim, 15, () => ({ steerX: 0.8, steerY: 0.6, press: null }));
    // Nothing yet, unless she needs a drink.
    expect(sim.hint).toBe(sim.drink);
    const flower = nearest(sim.flowers.filter(({ nectar }) => nectar > 0), sim.butterfly)!;
    run(sim, 15, (s) => (s.butterfly.mode === 'flying' ? towards(s, flower, true) : LET_GO));
    expect(sim.hint).toBe(nearest(sim.scatter!.patches, sim.butterfly));
  });

  it('is nothing to do with an Orange-tip, who has no eggs to drop', () => {
    const [plain, pressing] = [1, 2].map(() =>
      createFlightSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 5),
    );
    run(plain, 8, () => AHEAD);
    const events = run(pressing, 8, () => ({ ...AHEAD, drop: true }));
    expect(pressing.scatter).toBeNull();
    expect(count(events, 'egg_dropped')).toBe(0);
    expect(pressing.butterfly).toEqual(plain.butterfly);
  });
});

/** Flies from patch to patch with help from every wind, and drinks in good time. */
function tireless(sim: FlightSimulation) {
  return person(sim, 11, 1);
}

/**
 * Someone at the controls: sees only so far, steers a little off true, is late
 * or careless with the odd egg, and catches some share of the winds.
 */
function person(sim: FlightSimulation, seed: number, catches: number, dt = DT) {
  const rand = mulberry32(seed * 7919 + 13);
  const { butterfly } = sim;
  const scatter = sim.scatter!;
  const seen = new Set<string>();
  let sway = rand() * 6;
  let wind = 0;
  let willCatch = false;
  let ripeFor = 0;
  let readyFor = 0;
  let late = 0.3;
  let wait = 0;
  let restedFor = 0;
  let wander: Place | null = null;

  function sees(place: Place, far: number) {
    const away = between(place, butterfly);
    if (away > far) return false;
    const off = Math.atan2(place.x - butterfly.x, -(place.z - butterfly.z)) - butterfly.yaw;
    return away < 4 || Math.cos(off) > 0.8;
  }
  function choose(): FlightInput {
    const off = 0.22 * Math.sin(sway);
    const flowers = sim.flowers.filter(({ id, nectar }) => nectar > 0 && seen.has(id));
    const flower = nearest(flowers, butterfly);
    if (flower && (butterfly.energy < 40 || butterfly.weary !== null)) {
      return towards(sim, flower, true, off);
    }
    const open = scatter.patches.filter(({ id, eggs }) => eggs < RULES.perPatch && seen.has(id));
    const patch = nearest(open, butterfly) ?? sim.hint;
    if (patch) return towards(sim, patch, false, off);
    if (!wander || between(wander, butterfly) < 4) {
      const angle = Math.atan2(butterfly.z, butterfly.x) + 0.9;
      const out = RANGE.radius * (0.45 + 0.35 * rand());
      wander = { x: Math.cos(angle) * out, z: Math.sin(angle) * out };
    }
    return towards(sim, wander, false, off);
  }

  return (): FlightInput => {
    sway += dt * 1.3;
    wait = Math.max(0, wait - dt);
    for (const patch of scatter.patches) if (sees(patch, 30)) seen.add(patch.id);
    for (const flower of sim.flowers) if (sees(flower, 18)) seen.add(flower.id);
    if (butterfly.mode !== 'flying') {
      restedFor = butterfly.mode === 'perched' && !butterfly.drinking ? restedFor + dt : 0;
      return restedFor > 0.7 ? AHEAD : LET_GO;
    }
    restedFor = 0;
    const input = { ...choose() };
    const { gust } = sim;
    if (gust.active && gust.id !== wind) {
      wind = gust.id;
      willCatch = rand() < catches;
    }
    ripeFor = gust.active && gust.ripe ? ripeFor + dt : 0;
    if (willCatch && ripeFor > 0.15) {
      input.press = gust.side;
      willCatch = false;
    }
    readyFor = scatter.over ? readyFor + dt : 0;
    const beside = scatter.patches.some(
      (patch) => patch.eggs < RULES.perPatch && between(patch, butterfly) < patch.radius + 3,
    );
    const tooSoon = readyFor === 0 && beside && rand() < 0.24 * dt;
    if (wait === 0 && (readyFor > late || tooSoon)) {
      input.drop = true;
      wait = 0.45 + 0.4 * rand();
      late = 0.12 + 0.35 * rand();
    }
    return input;
  };
}

describe('how hard it is', () => {
  // Coarser steps than play itself, to get through many flights quickly.
  const STEP = 1 / 30;
  const PATIENCE = 30000;

  function play(catches: number, flights = 50) {
    const times: number[] = [];
    for (let seed = 1; seed <= flights; seed++) {
      const sim = fly(seed);
      const think = person(sim, seed, catches, STEP);
      for (let t = 0; t < 400 && (sim.phase === 'waiting' || sim.phase === 'flying'); t += STEP) {
        sim.step(STEP, think());
      }
      if (sim.phase === 'laid') times.push(sim.stats.elapsedSeconds);
    }
    times.sort((a, b) => a - b);
    return { won: times.length / flights, middle: times[times.length >> 1] };
  }

  it('is nearly always finished in about two minutes by someone who catches half the winds', () => {
    const { won, middle } = play(0.5);
    expect(won).toBeGreaterThan(0.93);
    expect(middle).toBeGreaterThan(90);
    expect(middle).toBeLessThan(150);
  }, PATIENCE);

  it('is finished less than half the time by someone who catches none', () => {
    const { won } = play(0);
    expect(won).toBeGreaterThan(0.25);
    expect(won).toBeLessThan(0.6);
  }, PATIENCE);
});
