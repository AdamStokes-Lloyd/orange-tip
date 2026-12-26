import { describe, expect, it } from 'vitest';
import { COAST_HABITAT, WALL_BROWN_SPECIES } from '../data/species';
import { DT, holdGround, liveWinter } from './coastPlayers';
import { createFlightSimulation } from './flight';
import { createGameSimulation } from './simulation';
import { createSunlight } from './sunlight';
import { FIT } from './territory';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const still = { wishX: 0, wishZ: 0, hideHeld: false };

describe('pools of sun', () => {
  const rules = { pools: 3, extra: 0, drift: 0.6 };

  it('fall where the picture draws them, and the way to one leads into it', () => {
    const light = createSunlight(rules, 16, 4);
    for (let t = 0; t < 60; t += 1) {
      light.step(1, 4, 0, 0);
      for (const { x, z, radius } of light.pools) {
        if (radius < 1.5) continue;
        expect(light.at(x, z)).toBeGreaterThan(0.99);
      }
      const near = light.nearest(5, -7);
      if (near) expect(light.at(near.x, near.z)).toBeGreaterThan(0.6);
    }
  });

  it('do not matter under a clear sky', () => {
    const light = createSunlight(rules, 16, 4);
    light.step(1, 4, 0, 1);
    expect(light.at(-14, 14)).toBe(1);
    expect(light.nearest(-14, 14)).toBeNull();
  });
});

describe('a winter awake', () => {
  it('is lived through by feeding in the mild spells and sheltering from each frost', () => {
    for (const seed of SEEDS) {
      const { sim, seconds, acts, hits, hidden } = liveWinter(seed);
      expect(sim.phase).toBe('complete');
      expect(acts).toHaveLength(2);
      expect(hits.cold + hits.bird).toBeLessThanOrEqual(1);
      expect(hidden).toBeGreaterThan(8);
      expect(seconds).toBeLessThan(200);
    }
  });

  it('is too much for one who takes no notice of the cold', () => {
    const lives = SEEDS.map((seed) => liveWinter(seed, false));
    for (const { hits } of lives) expect(hits.cold).toBeGreaterThan(0);
    const caught = lives.filter(({ sim }) => sim.phase === 'caught');
    expect(caught.length).toBeGreaterThan(6);
    // But never by the first frost, before anybody could have learned about them.
    for (const { seconds } of caught) expect(seconds).toBeGreaterThan(35);
  });

  it('bites one that stays out, and spares one curled up in a tussock', () => {
    for (const shelter of [false, true]) {
      const sim = createGameSimulation(WALL_BROWN_SPECIES, COAST_HABITAT, 3);
      sim.start();
      const tussock = sim.shelters[0];
      const at = shelter ? tussock : { x: tussock.x + 3, z: tussock.z };
      Object.assign(sim.caterpillar, { x: at.x, z: at.z, instar: 3, growth: 40 });
      const input = { ...still, hideHeld: shelter };
      let frosts = 0;
      for (let t = 0; t < 40; t += DT) {
        for (const event of sim.step(DT, input)) if (event.type === 'thaw') frosts += 1;
      }
      expect(frosts).toBeGreaterThan(0);
      if (shelter) expect(sim.caterpillar.vitality).toBe(3);
      else expect(sim.caterpillar.vitality).toBeLessThan(3);
      expect(sim.winter!.caughtBy).toBe(shelter ? null : 'cold');
    }
  });

  it('begins again in autumn', () => {
    const { sim } = liveWinter(2, false);
    sim.reset(9);
    expect(sim.winter).toMatchObject({ act: 'autumn', cold: 0, frost: 0, spell: 'mild', caughtBy: null });
    expect(sim.winter!.warmth).toBeGreaterThan(70);
  });
});

describe('a male on his ground', () => {
  it('warms up, sees off every rival, and then finds a female', () => {
    for (const seed of SEEDS) {
      const { sim, seenOff, hot, seconds } = holdGround(seed);
      expect(sim.phase).toBe('laid');
      expect(seenOff).toHaveLength(WALL_BROWN_SPECIES.adult.territory!.rivals);
      expect(hot).toBeGreaterThan(seenOff[2] - 0.1);
      expect(seconds).toBeLessThan(200);
    }
  });

  it('cannot keep up with a rival on cold wings', () => {
    const { seenOff, outflown, sim } = holdGround(4, false, 90);
    expect(outflown).toBeGreaterThan(3);
    expect(seenOff).toHaveLength(0);
    expect(sim.territory!.warmth).toBeLessThan(FIT);
  });

  it('is not shown her until the day turns hot, and she never sits against a rock', () => {
    for (const seed of SEEDS) {
      const early = createFlightSimulation(WALL_BROWN_SPECIES, COAST_HABITAT, seed);
      expect(early.territory!.her).toBeNull();
      const { sim } = holdGround(seed);
      const { her } = sim.territory!;
      for (const rock of sim.layout.rocks) {
        expect(Math.hypot(rock.x - her!.x, rock.z - her!.z)).toBeGreaterThan(rock.radius + 1);
      }
    }
  });
});
