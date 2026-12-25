import { describe, expect, it } from 'vitest';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from '../data/species';
import {
  createFlightSimulation,
  type FlightEvent,
  type FlightInput,
  type FlightSimulation,
  LAND_RADIUS,
} from './flight';

const DT = 1 / 60;
const AHEAD: FlightInput = { steerX: 0, steerY: 1, press: null };
const LET_GO: FlightInput = { steerX: 0, steerY: 0, press: null };

const fly = (seed = 5) =>
  createFlightSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, seed);

/** Steers towards a point and lets go above it. */
function towards(sim: FlightSimulation, x: number, z: number): FlightInput {
  const { butterfly } = sim;
  const dx = x - butterfly.x;
  const dz = z - butterfly.z;
  const away = Math.hypot(dx, dz);
  if (away < LAND_RADIUS * 0.6) return LET_GO;
  const off = Math.atan2(dx, -dz) - butterfly.yaw;
  const angle = Math.atan2(Math.sin(off), Math.cos(off));
  // Ease off when close, or she circles the flower.
  const push = away < 4 ? 0.55 : 1;
  return { steerX: Math.sin(angle) * push, steerY: Math.cos(angle) * push, press: null };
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

const has = (events: FlightEvent[], type: FlightEvent['type']) =>
  events.some((event) => event.type === type);

/** Catches everything, pressing once per gust. */
const catcher = (sim: FlightSimulation): FlightInput => ({
  ...AHEAD,
  press: sim.gust.ripe ? sim.gust.side : null,
});

describe('flight', () => {
  it('waits on the chrysalis until the stick is pushed', () => {
    const sim = fly();
    run(sim, 5, () => LET_GO);
    expect(sim.phase).toBe('waiting');
    expect(sim.butterfly.energy).toBe(100);
    sim.step(DT, AHEAD);
    expect(sim.phase).toBe('flying');
  });

  it('leaves the right number of plants free, none of them next to the last', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const sim = fly(seed);
      const hosts = sim.flowers.filter((flower) => flower.isHost);
      expect(sim.goals).toHaveLength(ORANGE_TIP_SPECIES.adult.eggsToLay);
      expect(hosts.filter((flower) => flower.egg === 'other')).toHaveLength(
        hosts.length - sim.goals.length,
      );
      for (const flower of sim.goals) {
        const others = sim.goals.filter((other) => other !== flower);
        const farthest = Math.max(
          ...others.map((other) => Math.hypot(other.x - flower.x, other.z - flower.z)),
        );
        expect(farthest).toBeGreaterThan(8);
      }
    }
  });

  it('grows the same clearing back from the same seed', () => {
    expect(fly(9).layout.plants).toEqual(fly(9).layout.plants);
    expect(fly(9).flowers).toEqual(fly(9).flowers);
  });

  it('turns towards the stick, and right round when pulled down', () => {
    const right = fly();
    const start = right.butterfly.yaw;
    run(right, 0.6, () => ({ steerX: 1, steerY: 0, press: null }));
    expect(right.butterfly.yaw).toBeGreaterThan(start + 0.4);

    const back = fly();
    run(back, 2.2, () => ({ steerX: 0, steerY: -1, press: null }));
    expect(Math.abs(back.butterfly.yaw - start)).toBeGreaterThan(2.4);
  });

  it('never leaves the clearing, whichever way it is steered', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const sim = fly(seed);
      for (let i = 0; i < 1500; i++) {
        sim.step(DT, { steerX: Math.sin(i / 90) * 0.4, steerY: 1, press: null });
        expect(Math.hypot(sim.butterfly.x, sim.butterfly.z)).toBeLessThan(
          WOODLAND_EDGE_HABITAT.gladeRadius,
        );
      }
    }
  });

  it('lands when the stick is released above a flower, and drinks', () => {
    const sim = fly();
    const flower = sim.flowers.find((f) => f.egg === 'other')!;
    const events = run(
      sim,
      30,
      (s) => towards(s, flower.x, flower.z),
      (now) => has(now, 'landed'),
    );
    expect(has(events, 'landed')).toBe(true);
    const before = sim.butterfly.energy;
    expect(before).toBeLessThan(95);
    const resting = run(sim, 2, () => LET_GO);
    expect(has(resting, 'taken')).toBe(true);
    expect(sim.butterfly.mode).toBe('perched');
    expect(sim.butterfly.energy).toBeGreaterThan(before);
  });

  it('takes off again without snapping back to the same flower', () => {
    const sim = fly();
    const flower = sim.flowers.find((f) => f.egg === 'other')!;
    run(sim, 30, (s) => towards(s, flower.x, flower.z), (now) => has(now, 'taken'));
    run(sim, 0.2, () => AHEAD);
    run(sim, 1.5, () => LET_GO);
    expect(sim.butterfly.plantId).not.toBe(flower.id);
  });

  it('lays one egg on each free plant and ends the flight', () => {
    const sim = fly();
    const events = run(
      sim,
      120,
      (s) => {
        const resting = s.butterfly.mode !== 'flying';
        const flower = s.flowers.find((f) => f.id === s.butterfly.plantId);
        if (resting && (flower?.egg !== 'own' || s.butterfly.drinking)) return LET_GO;
        const next = s.goals[0];
        return next ? towards(s, next.x, next.z) : LET_GO;
      },
      () => sim.phase === 'laid',
    );
    expect(sim.phase).toBe('laid');
    expect(sim.stats.eggsLaid).toBe(ORANGE_TIP_SPECIES.adult.eggsToLay);
    expect(events.filter((event) => event.type === 'laid')).toHaveLength(sim.stats.eggsLaid);
    expect(sim.flowers.filter((flower) => flower.egg === 'own')).toHaveLength(3);
    expect(sim.goals).toHaveLength(0);
  });

  it('points to a free plant once the search has gone on too long', () => {
    const sim = fly();
    run(sim, 20, catcher);
    // Nothing yet, unless she needs a drink.
    expect(sim.hint).toBe(sim.drink);
    run(sim, 40, (s) => (s.butterfly.weary === null ? catcher(s) : LET_GO));
    Object.assign(sim.butterfly, { energy: 100 });
    if (sim.phase === 'flying') expect(sim.goals).toContain(sim.hint);
  });

  it('warns before running out of energy, and a flower rescues her', () => {
    const lost = fly();
    const circle = () => ({ steerX: 0.8, steerY: 0.6, press: null });
    const events = run(lost, 90, circle, (now) => has(now, 'exhausted'));
    const order = events.map((event) => event.type);
    expect(order.indexOf('weary')).toBeGreaterThan(-1);
    expect(order.indexOf('exhausted')).toBeGreaterThan(order.indexOf('weary'));
    expect(lost.phase).toBe('exhausted');

    const saved = fly();
    run(saved, 90, circle, (now) => has(now, 'weary'));
    const { butterfly } = saved;
    const nearest = [...saved.flowers]
      .filter((flower) => flower.isHost)
      .sort(
        (a, b) =>
          Math.hypot(a.x - butterfly.x, a.z - butterfly.z) -
          Math.hypot(b.x - butterfly.x, b.z - butterfly.z),
      )[0];
    run(
      saved,
      12,
      (s) => (s.butterfly.mode === 'flying' ? towards(s, nearest.x, nearest.z) : LET_GO),
    );
    expect(saved.phase).not.toBe('exhausted');
    expect(saved.butterfly.energy).toBeGreaterThan(10);
  });
});

describe('currents', () => {
  it('carries her faster, higher and for less energy when caught', () => {
    const sim = fly(3);
    run(sim, 60, catcher, (now) => has(now, 'caught'));
    const before = sim.butterfly.energy;
    let fastest = 0;
    for (let i = 0; i < 90; i++) {
      sim.step(DT, AHEAD);
      fastest = Math.max(fastest, sim.butterfly.speed);
    }
    expect(fastest).toBeGreaterThan(ORANGE_TIP_SPECIES.adult.cruiseSpeed * 1.4);
    expect(sim.butterfly.y).toBeGreaterThan(ORANGE_TIP_SPECIES.adult.cruiseHeight + 0.5);
    expect(before - sim.butterfly.energy).toBeLessThan(1);
  });

  it('comes to a player who flies normally, from both sides, with time to react', () => {
    let met = 0;
    let ripeSeen = 0;
    const sides = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const sim = fly(seed);
      let ripeFor = 0;
      // Tours the flowers at full speed without landing, which is what searching is.
      let next = 0;
      for (let i = 0; i < 60 * 25; i++) {
        const { x, z } = sim.flowers[(next * 5) % sim.flowers.length];
        const steer = towards(sim, x, z);
        if (steer === LET_GO) next += 1;
        const events = sim.step(DT, steer === LET_GO ? AHEAD : steer);
        for (const event of events) if (event.type === 'gust_near') sides.add(event.side);
        if (sim.gust.ripe) ripeFor += DT;
        else if (ripeFor > 0) {
          if (ripeFor >= 0.45) ripeSeen += 1;
          ripeFor = 0;
        }
      }
      met += sim.stats.currentsMet;
    }
    expect(sides).toEqual(new Set(['left', 'right']));
    // Most of the gusts that set out must arrive, and stay long enough to press.
    expect(ripeSeen / met).toBeGreaterThan(0.7);
    expect(met / 20).toBeGreaterThan(2.5);
  });

  it('needs the matching wing, and only one press', () => {
    const wrong = fly(3);
    const flip = { left: 'right', right: 'left' } as const;
    const events = run(wrong, 20, (s) => ({
      ...AHEAD,
      press: s.gust.ripe ? flip[s.gust.side] : null,
    }));
    expect(has(events, 'caught')).toBe(false);
    expect(has(events, 'flutter')).toBe(true);

    const right = fly(3);
    let presses = 0;
    run(
      right,
      60,
      (s) => {
        if (s.gust.ripe) presses += 1;
        return catcher(s);
      },
      (now) => has(now, 'caught'),
    );
    expect(presses).toBe(1);
    expect(right.butterfly.glide).toBeGreaterThan(2);
  });

  it('makes drumming the wings worse than flying quietly', () => {
    // On the ground of fairness: no gust is ever in reach here, so this is pure cost.
    const quiet = fly(3);
    const drummer = fly(3);
    run(quiet, 2, () => AHEAD);
    run(drummer, 2, () => ({ ...AHEAD, press: 'left' }));
    expect(drummer.butterfly.energy).toBeLessThan(quiet.butterfly.energy - 3);
  });

  it('counts catches in a row and forgets them after a miss', () => {
    const sim = fly(4);
    run(sim, 60, catcher, () => sim.butterfly.chain >= 2);
    expect(sim.stats.bestChain).toBeGreaterThanOrEqual(2);
    run(sim, 30, () => ({ steerX: 0, steerY: 1, press: null }), (now) => has(now, 'missed'));
    expect(sim.butterfly.chain).toBe(0);
  });
});

describe('males', () => {
  it('takes turns on nectar flowers, folds up for a few seconds and leaves the crop intact', () => {
    const sim = fly(101);
    const initial = structuredClone(sim.flowers);
    const feeding = sim.males.map(() => 0);
    const approaching = new Set<number>();
    const departures = new Set<number>();
    for (let frame = 0; frame < 60 * 60; frame++) {
      sim.step(DT, LET_GO);
      const occupied = new Set<string>();
      sim.males.forEach((male, i) => {
        if (male.feedingAt === null) {
          if (male.landing > 0) approaching.add(i);
          if (feeding[i]) {
            expect(male.targetId).toBeNull();
            expect(male.landing).toBe(0);
            expect(feeding[i] * DT).toBeGreaterThanOrEqual(5);
            expect(feeding[i] * DT).toBeLessThan(8.1);
            departures.add(i);
          }
          feeding[i] = 0;
          return;
        }
        const flower = sim.flowers.find(f => f.id === male.feedingAt)!;
        if (feeding[i] === 0) {
          expect(approaching.delete(i)).toBe(true);
          expect(male.landing).toBe(1);
        }
        expect(flower.nectar).toBeGreaterThan(0);
        expect(occupied.has(flower.id)).toBe(false);
        occupied.add(flower.id);
        expect([male.x, male.y, male.z]).toEqual([flower.x, flower.top, flower.z]);
        feeding[i]++;
      });
    }
    expect(departures.size).toBe(sim.males.length);
    expect(sim.flowers).toEqual(initial);
  });

  it('vacates a bloom before the player can settle on it', () => {
    const sim = fly(101);
    run(sim, 20, () => LET_GO, () => sim.males.some(m => m.feedingAt !== null));
    const male = sim.males.find(m => m.feedingAt !== null)!;
    const bloom = sim.flowers.find(f => f.id === male.feedingAt)!;
    Object.assign(sim.butterfly, { x: bloom.x, z: bloom.z });
    sim.step(DT, LET_GO);
    expect(male.feedingAt).toBeNull();
    expect(Math.hypot(male.x - bloom.x, male.z - bloom.z)).toBeGreaterThan(0);
  });

  it('stay around the clearing and come close enough to be seen', () => {
    let seen = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const sim = fly(seed);
      expect(sim.males).toHaveLength(ORANGE_TIP_SPECIES.adult.maleCount);
      const events = run(sim, 60, catcher);
      if (events.some((event) => event.type === 'male_near')) seen += 1;
      for (const male of sim.males) {
        expect(Math.hypot(male.x, male.z)).toBeLessThan(WOODLAND_EDGE_HABITAT.gladeRadius + 1);
        expect(male.y).toBeGreaterThan(1.5);
      }
    }
    expect(seen).toBeGreaterThanOrEqual(7);
  });
});
