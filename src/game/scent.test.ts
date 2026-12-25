import { describe, expect, it } from 'vitest';
import { EMPEROR_MOTH_SPECIES, MOOR_HABITAT } from '../data/species';
import {
  BESIDE,
  createFlightSimulation,
  type FlightEvent,
  type FlightInput,
  type FlightSimulation,
} from './flight';
import { chooseSource, createScentTrail, type Place } from './scent';
import { mulberry32 } from './worldLayout';

const DT = 1 / 60;
const LET_GO: FlightInput = { steerX: 0, steerY: 0, press: null };
const RULES = EMPEROR_MOTH_SPECIES.adult.scent!;

const moth = (seed = 5) => createFlightSimulation(EMPEROR_MOTH_SPECIES, MOOR_HABITAT, seed);

function towards({ butterfly }: FlightSimulation, { x, z }: Place): FlightInput {
  const off = Math.atan2(x - butterfly.x, -(z - butterfly.z)) - butterfly.yaw;
  return { steerX: Math.sin(off), steerY: Math.cos(off), press: null };
}

/** Keeps to the middle of the stream and lets go beside her. Never touches a wing. */
function follower(sim: FlightSimulation): FlightInput {
  const { butterfly, scent } = sim;
  const { trail, besideHer } = scent!;
  if (besideHer && (butterfly.mode === 'flying' || butterfly.plantId === trail.source.id)) {
    return LET_GO;
  }
  const along = trail.downwind(butterfly.x, butterfly.z);
  return towards(sim, trail.middleAt(Math.max(0, along - 5), { x: 0, z: 0 }));
}

function run(
  sim: FlightSimulation,
  seconds: number,
  think: (sim: FlightSimulation) => FlightInput,
  after: (events: FlightEvent[]) => boolean | void = () => false,
) {
  const all: FlightEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const events = sim.step(DT, think(sim));
    all.push(...events);
    if (after(events) || sim.phase === 'laid' || sim.phase === 'exhausted') break;
  }
  return all;
}

const count = (events: FlightEvent[], type: FlightEvent['type']) =>
  events.filter((event) => event.type === type).length;

describe('scent', () => {
  it('blows from her to him, strongest in the middle and near her', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const source = { id: 'heather', x: 12, z: -30 };
      const from = { x: -4, z: 6 };
      const trail = createScentTrail(RULES, source, from, 0, mulberry32(seed));
      // The first one reaches him where he sits.
      expect(trail.strengthAt(from.x, from.z)).toBeGreaterThan(0.95);
      expect(trail.downwind(from.x, from.z)).toBeGreaterThan(0);
      const at = trail.middleAt(20, { x: 0, z: 0 });
      expect(trail.strengthAt(at.x, at.z)).toBeCloseTo(1, 5);
      const aside = { x: at.x - trail.windZ * 6, z: at.z + trail.windX * 6 };
      expect(trail.strengthAt(aside.x, aside.z)).toBeLessThan(0.2);
      // Nothing reaches the air upwind of her.
      expect(trail.strengthAt(source.x - trail.windX * 5, source.z - trail.windZ * 5)).toBe(0);
    }
  });

  it('chooses a female worth the journey, and never the same one twice', () => {
    const rand = mulberry32(3);
    const places = [4, 20, 40, 60, 90].map((x) => ({ id: `at ${x}`, x, z: 0 }));
    const used = new Set<string>();
    for (let i = 0; i < 2; i++) {
      const next = chooseSource(places, { x: 0, z: 0 }, used, [34, 72], rand)!;
      expect(next.x).toBeGreaterThanOrEqual(34);
      expect(next.x).toBeLessThanOrEqual(72);
      expect(used.has(next.id)).toBe(false);
      used.add(next.id);
    }
    // With none left at the right distance, the farthest will do.
    expect(chooseSource(places, { x: 0, z: 0 }, used, [34, 72], rand)!.x).toBe(90);
  });
});

describe('the flight of a male Emperor Moth', () => {
  it('can be won on any moor by following the scent, without catching one wind', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const sim = moth(seed);
      const events = run(sim, 200, follower);
      expect(sim.phase).toBe('laid');
      expect(sim.stats.currentsCaught).toBe(0);
      expect(count(events, 'taken')).toBe(RULES.trails - 1);
      expect(count(events, 'laid')).toBe(1);
      expect(sim.stats.eggsLaid).toBe(RULES.trails);
    }
  });

  it('never regains strength, because he cannot feed', () => {
    const sim = moth(8);
    let last = sim.butterfly.energy;
    run(
      sim,
      200,
      (now) => ({ ...follower(now), press: now.gust.ripe ? now.gust.side : null }),
      () => {
        expect(sim.butterfly.energy).toBeLessThanOrEqual(last);
        expect(sim.butterfly.drinking).toBe(false);
        last = sim.butterfly.energy;
      },
    );
    expect(sim.stats.currentsCaught).toBeGreaterThan(3);
    expect(sim.butterfly.energy).toBeGreaterThan(50);
  });

  it('settles beside her facing the wind, so that both can be seen', () => {
    const sim = moth(11);
    const { source, windX, windZ } = sim.scent!.trail;
    run(sim, 60, follower, () => sim.butterfly.mode === 'perched');
    const { x, z, yaw } = sim.butterfly;
    expect(Math.hypot(x - source.x, z - source.z)).toBeCloseTo(
      Math.hypot(BESIDE.across, BESIDE.down),
      3,
    );
    expect(Math.sin(yaw) * windX - Math.cos(yaw) * windZ).toBeLessThan(-0.9);
  });

  it('says when he strays, points the way back in time, and says when he finds it', () => {
    const sim = moth(4);
    sim.step(DT, { steerX: 0, steerY: 1, press: null });
    const { windX, windZ } = sim.scent!.trail;
    let pointed = false;
    // Straight across the wind until the pointer comes, then after the pointer.
    const events = run(
      sim,
      40,
      (now) => {
        if (now.hint) {
          pointed = true;
          return towards(now, now.hint);
        }
        const { x, z } = now.butterfly;
        return pointed ? follower(now) : towards(now, { x: x - windZ * 9, z: z + windX * 9 });
      },
      (now) => now.some((event) => event.type === 'scent_found'),
    );
    expect(count(events, 'scent_lost')).toBe(1);
    expect(pointed).toBe(true);
    expect(count(events, 'scent_found')).toBe(1);
  });

  it('only offers to land beside her', () => {
    const sim = moth(6);
    let offers = 0;
    run(sim, 200, follower, () => {
      if (!sim.inReach) return;
      offers += 1;
      expect(sim.scent!.besideHer).toBe(true);
    });
    expect(offers).toBeGreaterThan(0);
  });

  it('is over when his strength runs out', () => {
    const sim = moth(9);
    const circling = { steerX: 0.6, steerY: 0.8, press: null };
    const events = run(sim, 300, () => circling);
    expect(sim.phase).toBe('exhausted');
    expect(count(events, 'weary')).toBe(1);
    expect(sim.stats.eggsLaid).toBeLessThan(RULES.trails);
  });
});
