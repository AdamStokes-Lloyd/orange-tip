import { describe, expect, it } from 'vitest';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from './data/species';
import {
  HOST_FRUIT_STEMS,
  hostBiteWorldPoint,
  hostFruitLocalTip,
  nearestHostBiteIndexFromMask,
  writeHostFruitWorldTip,
} from './floraBite';
import { createGameSimulation } from './game/simulation';
import { createWorldLayout, HOST_FEED_RADIUS } from './game/worldLayout';

/** Matches the procedural hatchling mesh in caterpillar.ts. */
const HATCHLING_SCALE = ORANGE_TIP_SPECIES.instarScales[0];
const HEAD_RADIUS = 0.24;
const SQUASH = 0.86;
const HATCHLING_HEAD_TOP =
  HEAD_RADIUS * SQUASH * HATCHLING_SCALE * 2 + 0.006;
const FEED_LIFT = 0.26 * HATCHLING_SCALE;

describe('host bite reach', () => {
  it('places bowed fruiting tips at hatchling mouth height on seed 101', () => {
    const layout = createWorldLayout(
      ORANGE_TIP_SPECIES,
      WOODLAND_EDGE_HABITAT,
      101,
    );
    const starter = layout.plants[0];
    expect(starter.id).toBe('plant-0');
    expect(starter.kind).toBe('cuckooflower');
    expect(starter.radius).toBe(HOST_FEED_RADIUS);

    const bite = hostBiteWorldPoint(starter);
    expect(bite).not.toBeNull();
    expect(bite!.y).toBeGreaterThan(0.34);
    expect(bite!.y).toBeLessThan(0.44);

    // Decorative flower heads used to sit near y = 1.25–1.55, leaving a
    // ~0.59 gap above the hatchling. The bowed tips close that gap.
    expect(bite!.y - HATCHLING_HEAD_TOP).toBeLessThan(0.12);
    expect(HATCHLING_HEAD_TOP + FEED_LIFT).toBeGreaterThan(bite!.y - 0.04);

    const reach = Math.hypot(bite!.x - starter.x, bite!.z - starter.z);
    expect(reach).toBeGreaterThan(0.64);
    expect(reach).toBeLessThan(0.76);

    const nearest = nearestHostBiteIndexFromMask(
      starter,
      0,
      0,
      [true, true, true],
    );
    expect(nearest).toBeGreaterThanOrEqual(0);
    const tip = { x: 0, y: 0, z: 0 };
    writeHostFruitWorldTip(starter, nearest, tip);
    const spawnDist = Math.hypot(tip.x - 0, tip.z - 0);
    for (let i = 0; i < 3; i++) {
      writeHostFruitWorldTip(starter, i, tip);
      expect(Math.hypot(tip.x, tip.z)).toBeGreaterThanOrEqual(spawnDist - 1e-6);
    }
  });

  it('keeps every host feeding ring inside the bowed-pod reach band', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const layout = createWorldLayout(
        ORANGE_TIP_SPECIES,
        WOODLAND_EDGE_HABITAT,
        seed,
      );
      for (const host of layout.plants.filter((plant) => plant.isHost)) {
        expect(host.radius).toBe(HOST_FEED_RADIUS);
        const bite = hostBiteWorldPoint(host);
        expect(bite).not.toBeNull();
        const tipReach = Math.hypot(bite!.x - host.x, bite!.z - host.z);
        // Collision keeps the body outside the stalk; the feeding ring must
        // still overlap a bowed tip closely enough for a short lean, not a
        // body-length stretch across the old 1.2 trigger.
        expect(host.radius - tipReach).toBeLessThan(0.5);
        expect(host.radius).toBeGreaterThan(0.72);
        expect(host.radius).toBeLessThan(1.0);
      }
    }
  });

  it('keeps three fruiting tips and can hide any remaining stem', () => {
    expect(HOST_FRUIT_STEMS).toHaveLength(3);
    expect(hostFruitLocalTip(2).y).toBe(HOST_FRUIT_STEMS[2].height);
    const layout = createWorldLayout(
      ORANGE_TIP_SPECIES,
      WOODLAND_EDGE_HABITAT,
      101,
    );
    const starter = layout.plants[0];
    expect(
      nearestHostBiteIndexFromMask(starter, starter.x, starter.z, [
        false,
        true,
        false,
      ]),
    ).toBe(1);
  });

  it('still lets a seed 101 hatchling start and finish the first bite', () => {
    const sim = createGameSimulation(
      {
        ...ORANGE_TIP_SPECIES,
        predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 },
      },
      WOODLAND_EDGE_HABITAT,
      101,
    );
    sim.start();
    const host = sim.plants[0];
    const dt = 0.05;
    let started = false;
    for (let i = 0; i < 240; i++) {
      const dx = host.x - sim.caterpillar.x;
      const dz = host.z - sim.caterpillar.z;
      sim.step(dt, { wishX: dx, wishZ: dz, hideHeld: false });
      if (sim.caterpillar.isMunching) {
        started = true;
        const dist = Math.hypot(
          sim.caterpillar.x - host.x,
          sim.caterpillar.z - host.z,
        );
        expect(dist).toBeLessThanOrEqual(host.radius + 1e-4);
        break;
      }
    }
    expect(started).toBe(true);

    const growthBefore = sim.caterpillar.growth;
    let finishedBite = false;
    for (let i = 0; i < 20; i++) {
      const events = sim.step(dt, { wishX: 0, wishZ: 0, hideHeld: false });
      if (events.some((event) => event.type === 'munch' && event.plantId === host.id)) {
        finishedBite = true;
        break;
      }
    }
    expect(finishedBite).toBe(true);
    expect(sim.caterpillar.growth).toBeGreaterThan(growthBefore);
    expect(host.bitesRemaining).toBe(host.bitesTotal - 1);
  });
});
