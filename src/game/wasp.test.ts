import { describe, expect, it } from 'vitest';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from '../data/species';
import { humLevel } from '../wasp';
import { createGameSimulation, type GameEvent } from './simulation';
import { createWasp, type HuntOutcome, type Prey } from './wasp';
import { createWorldLayout } from './worldLayout';

const DT = 1 / 60;
const PREDATOR = ORANGE_TIP_SPECIES.predator;
const layoutFor = (seed: number) =>
  createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, seed);

function prey(over: Partial<Prey> = {}): Prey {
  return {
    x: 0, z: 0, yaw: 0, speed: 0, bodyRadius: 0.2,
    isHiding: false, inShelter: false, isHidden: false, isBlending: false,
    hiddenDuration: 0, graceTimer: 0, ...over,
  };
}

/** Runs one hunt against prey the wasp cannot miss noticing. */
function hunt(seconds: number, victim: Prey, each: (state: string, t: number) => void = () => {}) {
  const wasp = createWasp({ ...PREDATOR, spotRadius: 40 }, layoutFor(101));
  const outcomes: HuntOutcome[] = [];
  for (let t = 0; t < seconds; t += DT) {
    wasp.hunt(DT, victim, (outcome) => outcomes.push(outcome));
    each(wasp.state.state, t);
  }
  return { wasp, outcomes };
}

describe('hunting wasp', () => {
  it('searches plant by plant at flower height, all over the clearing', () => {
    for (const seed of [3, 77, 101]) {
      const layout = layoutFor(seed);
      const wasp = createWasp(PREDATOR, layout);
      const visited = new Set<string>();
      const quadrants = new Set<string>();
      for (let t = 0; t < 240; t += DT) {
        wasp.fly(DT);
        const { x, y, z } = wasp.state;
        expect(y).toBeGreaterThan(0.7);
        expect(y).toBeLessThan(2.8);
        expect(Math.hypot(x, z)).toBeLessThan(layout.gladeRadius);
        for (const plant of layout.plants) {
          if (Math.hypot(plant.x - x, plant.z - z) < 1.2) visited.add(plant.id);
        }
        if (Math.hypot(x, z) > 8) quadrants.add(`${x > 0}${z > 0}`);
      }
      expect(quadrants.size).toBe(4);
      expect(visited.size).toBeGreaterThan(layout.plants.length * 0.75);
    }
  });

  it('flies without a jump through every part of a hunt, at any frame rate', () => {
    for (const fps of [20, 60, 144]) {
      const wasp = createWasp({ ...PREDATOR, spotRadius: 5, cooldown: 1 }, layoutFor(7));
      const seen = new Set<string>();
      const victim = prey({ speed: 1.9 });
      let last = { ...wasp.state };
      for (let i = 0; i < 180 * fps; i++) {
        // Crawls round and round at full speed.
        victim.yaw = (i / fps) * 0.4;
        victim.x += (Math.sin(victim.yaw) * victim.speed) / fps;
        victim.z -= (Math.cos(victim.yaw) * victim.speed) / fps;
        wasp.hunt(1 / fps, victim, () => {});
        const now = wasp.state;
        seen.add(now.state);
        const speed =
          Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z) * fps;
        // Only the dart itself is quick.
        expect(speed).toBeLessThan(now.state === 'strike' ? 14 : 9);
        const turn = now.yaw - last.yaw;
        expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * fps).toBeLessThan(45);
        expect(Number.isFinite(now.roll + now.pitch)).toBe(true);
        last = { ...now };
      }
      expect([...seen].sort()).toEqual(['leave', 'patrol', 'strike', 'warning']);
    }
  });

  it('gives a full warning, closing in with a hover before it strikes', () => {
    let noticedAt = 0;
    let struckAt = 0;
    const { wasp, outcomes } = hunt(12, prey(), (state, t) => {
      if (state === 'warning') noticedAt ||= t;
      if (state === 'strike') struckAt ||= t;
    });
    expect(outcomes.slice(0, 3)).toEqual(['noticed', 'struck', 'hit']);
    expect(struckAt - noticedAt).toBeCloseTo(PREDATOR.warningDuration, 1);
    expect(wasp.state.cooldownTimer).toBeGreaterThan(0);
  });

  it('loses interest in a hidden caterpillar and moves on to a distant plant', () => {
    const victim = prey();
    const { wasp } = hunt(7, victim, (state) => {
      if (state === 'warning') {
        victim.isHiding = victim.inShelter = victim.isHidden = true;
        victim.hiddenDuration += DT;
      }
    });
    const outcomes: HuntOutcome[] = [];
    let furthest = 0;
    for (let t = 0; t < 5; t += DT) {
      wasp.hunt(DT, victim, (outcome) => outcomes.push(outcome));
      furthest = Math.max(furthest, Math.hypot(wasp.state.x, wasp.state.z));
    }
    expect(outcomes).not.toContain('hit');
    expect(furthest).toBeGreaterThan(4);
  });

  it('is less likely to notice a still caterpillar beside a pod, but can', () => {
    const noticed = (isBlending: boolean) => {
      let count = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const layout = layoutFor(seed);
        const { x, z } = layout.plants[0];
        layout.plants[0].bitesRemaining = 1;
        const wasp = createWasp(PREDATOR, layout);
        for (let t = 0; t < 30 && wasp.state.state === 'patrol'; t += 0.05) {
          wasp.hunt(0.05, prey({ x: x + 0.7, z, isHiding: isBlending, isBlending }), () => count++);
        }
      }
      return count;
    };
    const moving = noticed(false);
    const still = noticed(true);
    expect(still).toBeGreaterThan(0);
    expect(still).toBeLessThan(moving * 0.75);
  });

  it('counts as blending in only while still, hiding and close to pods', () => {
    const sim = createGameSimulation(
      { ...ORANGE_TIP_SPECIES, predator: { ...PREDATOR, spotRadius: 0 } },
      WOODLAND_EDGE_HABITAT,
      101,
    );
    sim.start();
    const step = (wishX: number, wishZ: number, hideHeld: boolean) =>
      sim.step(0.05, { wishX, wishZ, hideHeld });
    for (let i = 0; i < 10; i++) step(0, 0, true);
    expect(sim.caterpillar.isHiding).toBe(true);
    // Open ground, or a plant within reach, depending on the layout.
    const host = sim.plants[0];
    const reach = () => Math.hypot(host.x - sim.caterpillar.x, host.z - sim.caterpillar.z);
    expect(reach()).toBeGreaterThan(host.radius);
    expect(sim.caterpillar.isBlending).toBe(false);
    for (let i = 0; i < 200 && reach() > 0.8; i++) {
      step(host.x - sim.caterpillar.x, host.z - sim.caterpillar.z, false);
    }
    expect(sim.caterpillar.isBlending).toBe(false);
    for (let i = 0; i < 10; i++) step(0, 0, true);
    expect(sim.caterpillar.isBlending).toBe(true);
    step(0, 0, false);
    expect(sim.caterpillar.isBlending).toBe(false);
  });

  it('repeats exactly for the same seed, including after a restart', () => {
    const record = (sim: ReturnType<typeof createGameSimulation>) => {
      const events: GameEvent[] = [];
      for (let i = 0; i < 1200; i++) {
        events.push(...sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false }));
      }
      return JSON.stringify([sim.predator, events]);
    };
    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 9);
    sim.start();
    const first = record(sim);
    sim.reset(9);
    expect(record(sim)).toBe(first);
  });

  it('hums louder as it nears, and loudest during the warning', () => {
    const at = (x: number, over = {}) =>
      humLevel({ ...createWasp(PREDATOR, layoutFor(1)).state, x, z: 0, ...over }, { x: 0, z: 0 });
    expect(at(9)).toBe(0);
    expect(at(2)).toBeGreaterThan(at(5));
    expect(at(3, { state: 'warning', warningProgress: 0 })).toBeGreaterThan(at(0.5));
    expect(at(3, { state: 'warning', warningProgress: 1 })).toBe(1);
  });
});
