import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  findPlantSpecies,
  ORANGE_TIP_SPECIES,
  WOODLAND_EDGE_HABITAT,
} from '../data/species';
import { createFollowCamera } from '../followCamera';
import { resolveCircleCollisions } from './collision';
import {
  createGameSimulation,
  isChrysalisVisible,
  isLarvaVisible,
  MUNCH_DURATION,
  PUPATION_CLIMB_END,
  PUPATION_GROUND_APPROACH,
  type GameEvent,
} from './simulation';
import { createWorldLayout, PUPATION_TRIGGER_SLACK } from './worldLayout';

function stepMany(
  sim: ReturnType<typeof createGameSimulation>,
  steps: number,
  dt: number,
  inputFn: () => { wishX: number; wishZ: number; hideHeld: boolean },
): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...sim.step(dt, inputFn()));
  }
  return all;
}

function crawlTowards(
  sim: ReturnType<typeof createGameSimulation>,
  targetX: number,
  targetZ: number,
  arrivalRadius: number,
  maxSeconds = 25,
): { events: GameEvent[]; arrived: boolean } {
  const events: GameEvent[] = [];
  const dt = 0.05;
  const maxSteps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxSteps; i++) {
    const dx = targetX - sim.caterpillar.x;
    const dz = targetZ - sim.caterpillar.z;
    if (Math.hypot(dx, dz) <= arrivalRadius) {
      return { events, arrived: true };
    }
    events.push(...sim.step(dt, { wishX: dx, wishZ: dz, hideHeld: false }));
  }
  return { events, arrived: false };
}

describe('worldLayout & shelter fairness', () => {
  it('lets each instar cross the oak arch and blocks hiding through either folded end', () => {
    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
    sim.start();
    for (const oak of sim.shelters.filter((s) => s.kind === 'oak_leaf')) {
      const cos = Math.cos(oak.rotation);
      const sin = Math.sin(oak.rotation);
      const at = (x: number, z: number) => ({
        x: oak.x + cos * x + sin * z,
        z: oak.z - sin * x + cos * z,
      });
      const ends = sim.colliders.filter((c) => c.id.startsWith(oak.id + '-'));
      expect(ends).toHaveLength(2);
      for (const scale of ORANGE_TIP_SPECIES.instarScales) {
        const r = scale * ORANGE_TIP_SPECIES.baseBodyRadius;
        const resolve = (x: number, z: number) => {
          const p = at(x, z);
          return resolveCircleCollisions(p.x, p.z, r, ends, sim.layout.gladeRadius, 0);
        };
        for (let i = -18; i <= 18; i++) {
          expect(resolve(0, i / 10).contacts).toHaveLength(0);
        }
        for (const side of [-1, 1]) {
          const hit = resolve(side * 1.48, 0.3);
          expect(hit.contacts).toHaveLength(1);
          const normal = hit.contacts[0];
          expect(normal.normalX * cos - normal.normalZ * sin).toBeCloseTo(side);
        }
      }
      for (const side of [-1, 1]) {
        Object.assign(sim.caterpillar, at(side * 1.82, 0));
        sim.step(1 / 60, { wishX: 0, wishZ: 0, hideHeld: true });
        expect(sim.caterpillar.isHidden).toBe(false);
        Object.assign(sim.caterpillar, at(0, side * 1.1));
        sim.step(1 / 60, { wishX: 0, wishZ: 0, hideHeld: true });
        expect(sim.caterpillar.isHidden).toBe(true);
      }
    }
  });

  it('guarantees deterministic layout, sufficient nutrition, and reachable shelters across 30 seeds', () => {
    const layoutA = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    const layoutB = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    expect(layoutA).toEqual(layoutB);

    for (let seed = 1; seed <= 30; seed++) {
      const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, seed);
      const hosts = layout.plants.filter((p) => p.isHost);
      expect(hosts.length).toBeGreaterThanOrEqual(8);
      expect(layout.shelters.length).toBeGreaterThanOrEqual(8);
      expect(layout.colliders.length).toBeGreaterThan(20);

      const totalNutrition = hosts.reduce((sum, p) => {
        const info = findPlantSpecies(ORANGE_TIP_SPECIES, p.kind);
        return sum + info.nutrition * p.bitesTotal;
      }, 0);
      expect(totalNutrition).toBeGreaterThanOrEqual(100);

      // Every host plant must have a shelter within fair crawl distance (<= 3.8u cover edge).
      for (const host of hosts) {
        const minEdgeDist = Math.min(
          ...layout.shelters.map(
            (s) => Math.hypot(host.x - s.x, host.z - s.z) - s.coverRadius,
          ),
        );
        expect(minEdgeDist).toBeLessThanOrEqual(3.8);
      }

      // Pupation stem must keep victory camera orbit clear AND have a nearby shelter.
      const stemNearestShelter = Math.min(
        ...layout.shelters.map(
          (s) =>
            Math.hypot(layout.pupationStem.x - s.x, layout.pupationStem.z - s.z) -
            s.coverRadius,
        ),
      );
      expect(stemNearestShelter).toBeLessThanOrEqual(3.6);
    }
  });
});

describe('Solid object collision detection', () => {
  it('detects and resolves solid collisions against plant stems, pupation stem, and glade edge', () => {
    const direct = resolveCircleCollisions(
      0.1,
      0,
      0.25,
      [{ id: 'stem-1', kind: 'plant_stem', x: 0, z: 0, radius: 0.2, height: 1.5 }],
      16,
      0.55,
    );
    expect(direct.contacts.length).toBe(1);
    expect(direct.contacts[0].colliderId).toBe('stem-1');
    expect(Math.hypot(direct.x, direct.z)).toBeGreaterThanOrEqual(0.449);

    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    sim.start();

    // Crawl directly into the starter plant's stalk centre — must detect collision & never penetrate.
    const starterHost = sim.plants[0];
    let collidedWithPlant = false;
    for (let i = 0; i < 160; i++) {
      const dx = starterHost.x - sim.caterpillar.x;
      const dz = starterHost.z - sim.caterpillar.z;
      const ev = sim.step(0.05, { wishX: dx, wishZ: dz, hideHeld: false });
      if (
        ev.some((e) => e.type === 'collision' && e.contact.colliderId === starterHost.id) ||
        sim.activeContacts.some((c) => c.colliderId === starterHost.id)
      ) {
        collidedWithPlant = true;
      }
      const dist = Math.hypot(
        sim.caterpillar.x - starterHost.x,
        sim.caterpillar.z - starterHost.z,
      );
      expect(dist).toBeGreaterThanOrEqual(
        sim.caterpillar.bodyRadius + starterHost.solidRadius - 0.01,
      );
    }
    expect(collidedWithPlant).toBe(true);
  });
});

describe('GameSimulation physics, stealth, and anti-exploit guarantees', () => {
  it.each([20, 30, 60])('times three bites in 2.5 seconds at %i fps', (fps) => {
    const sim = createGameSimulation(
      { ...ORANGE_TIP_SPECIES, predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 } },
      WOODLAND_EDGE_HABITAT,
      101,
    );
    sim.start();
    const host = sim.plants[0];
    expect(crawlTowards(sim, host.x, host.z, 0.8).arrived).toBe(true);
    const idle = { wishX: 0, wishZ: 0, hideHeld: false };
    sim.step(1 / fps, { ...idle, hideHeld: true });
    // Hide preserves a partial bite. Subtract it from the expected frame times.
    const paused = sim.caterpillar.munchProgress;
    const bites: number[] = [];
    for (let frame = 1; frame <= 2.5 * fps; frame++) {
      const events = sim.step(1 / fps, idle);
      if (events.some((e) => e.type === 'munch')) bites.push(frame);
    }
    expect(bites).toEqual([1, 2, 3].map((n) => Math.ceil((n - paused) * fps * 5 / 6 - 1e-9)));
    expect(host.bitesRemaining).toBe(0);
    expect(sim.caterpillar.munchProgress).toBe(0);
  });

  it('stays in title phase until start() and clamps movement to the glade', () => {
    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
    expect(sim.phase).toBe('title');
    sim.step(0.05, { wishX: 0, wishZ: -1, hideHeld: false });
    expect(sim.caterpillar.x).toBe(0);
    expect(sim.caterpillar.z).toBe(0);

    sim.start();
    stepMany(sim, 400, 0.05, () => ({ wishX: 0, wishZ: -1, hideHeld: false }));
    const dist = Math.hypot(sim.caterpillar.x, sim.caterpillar.z);
    expect(dist).toBeLessThanOrEqual(WOODLAND_EDGE_HABITAT.gladeRadius);
    expect(dist).toBeGreaterThan(WOODLAND_EDGE_HABITAT.gladeRadius - 1.5);
  });

  it('catches a player who blindly walks straight in open grass instead of hiding', () => {
    const testSpecies = {
      ...ORANGE_TIP_SPECIES,
      predator: {
        ...ORANGE_TIP_SPECIES.predator,
        spotRadius: 20,
        cooldown: 0.1,
      },
    };
    const sim = createGameSimulation(testSpecies, WOODLAND_EDGE_HABITAT, 15);
    sim.start();

    // Wait for spotting, then blindly walk straight forward without using shelters.
    let spotted = false;
    for (let i = 0; i < 120; i++) {
      const ev = sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      if (ev.some((e) => e.type === 'bird_spotting')) {
        spotted = true;
        break;
      }
    }
    expect(spotted).toBe(true);

    const chaseEvents = stepMany(sim, 120, 0.05, () => ({
      wishX: 0,
      wishZ: -1,
      hideHeld: false,
    }));
    expect(chaseEvents.some((e) => e.type === 'player_hit')).toBe(true);
    expect(sim.caterpillar.vitality).toBeLessThan(testSpecies.maxVitality);
  });

  it('prevents 1-frame Hide-tap parries while rewarding genuine hiding under cover', () => {
    const fastSpecies = {
      ...ORANGE_TIP_SPECIES,
      predator: {
        ...ORANGE_TIP_SPECIES.predator,
        spotRadius: 20,
        cooldown: 0.1,
      },
    };
    const sim = createGameSimulation(fastSpecies, WOODLAND_EDGE_HABITAT, 12);
    sim.start();

    // Pressing Hide in open grass is NOT hidden.
    sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: true });
    expect(sim.caterpillar.inShelter).toBe(false);
    expect(sim.caterpillar.isHidden).toBe(false);

    // Move inside the starter fern's cover ring (offset from its solid central crown).
    const shelter = sim.shelters[0];
    const arrival = crawlTowards(sim, shelter.x - 0.75, shelter.z, 0.25);
    expect(arrival.arrived).toBe(true);
    expect(sim.caterpillar.inShelter).toBe(true);

    // Wait exposed until Robin spots us, then hold Hide to break sight cleanly.
    let spotted = false;
    for (let i = 0; i < 160; i++) {
      const ev = sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      if (ev.some((e) => e.type === 'bird_spotting')) {
        spotted = true;
        break;
      }
    }
    expect(spotted).toBe(true);

    // Zero-dt step during telegraph must keep yaw finite and unchanged.
    const yawBefore = sim.bird.yaw;
    sim.step(0, { wishX: 0, wishZ: 0, hideHeld: false });
    expect(sim.bird.yaw).toBe(yawBefore);

    const dodgeEvents = stepMany(sim, 30, 0.05, () => ({
      wishX: 0,
      wishZ: 0,
      hideHeld: true,
    }));
    expect(sim.caterpillar.isHidden).toBe(true);
    expect(dodgeEvents.some((e) => e.type === 'bird_dodged')).toBe(true);
    expect(sim.caterpillar.vitality).toBe(fastSpecies.maxVitality);
  });

  it('precesses Robin patrol across all quadrants with no permanent outer-rim blind zone', () => {
    const calmSim = createGameSimulation(
      {
        ...ORANGE_TIP_SPECIES,
        predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 },
      },
      WOODLAND_EDGE_HABITAT,
      77,
    );
    calmSim.start();

    let maxReachX = 0;
    let maxReachZ = 0;
    const quadrants = new Set<string>();
    for (let i = 0; i < 1600; i++) {
      calmSim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      const { x, z } = calmSim.bird;
      maxReachX = Math.max(maxReachX, Math.abs(x));
      maxReachZ = Math.max(maxReachZ, Math.abs(z));
      if (Math.hypot(x, z) > 9) {
        quadrants.add(`${x >= 0 ? '+' : '-'}${z >= 0 ? '+' : '-'}`);
      }
    }
    expect(maxReachX).toBeGreaterThan(11.5);
    expect(maxReachZ).toBeGreaterThan(11.5);
    expect(quadrants.size).toBe(4);
  });

  it('allows holding S (reverse) with FollowCamera without spinning in place', () => {
    const sim = createGameSimulation(
      {
        ...ORANGE_TIP_SPECIES,
        predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 },
      },
      WOODLAND_EDGE_HABITAT,
      5,
    );
    sim.start();

    const follow = createFollowCamera();
    follow.resize(390, 844);
    const proxyCat = {
      groundTrail: [],
      position: new Vector3(0, 0.2, 0),
      getYaw: () => sim.caterpillar.yaw,
      getSideReach: () => 0,
      setShowThrough: () => {},
      resetTrail: () => {},
      update: () => {},
      dispose: () => {},
    };
    follow.snap(proxyCat, sim.layout.gladeRadius);

    // Hold "S" (down on stick: moveX = 0, moveY = -1) for 3 seconds.
    const dt = 1 / 60;
    for (let i = 0; i < 180; i++) {
      follow.camera.updateMatrixWorld();
      const m = follow.camera.matrixWorld.elements;
      // Stick down = -cameraForward = (+m[8], +m[10]) projected on XZ.
      const wishX = m[8];
      const wishZ = m[10];
      sim.step(dt, { wishX, wishZ, hideHeld: false });
      proxyCat.position.set(sim.caterpillar.x, 0.2, sim.caterpillar.z);
      follow.update(
        dt,
        i * dt,
        sim.phase,
        proxyCat,
        sim.caterpillar.speed,
        false,
        sim.pupationStem,
        sim.layout.gladeRadius,
      );
    }

    // Caterpillar must actually crawl smoothly backward (+Z) rather than spinning inside 0.3u!
    expect(sim.caterpillar.z).toBeGreaterThan(3.0);
  });

  it('completes 10 full playthroughs across 10 distinct seeds with realistic stealth play', () => {
    const seeds = [101, 202, 303, 404, 505, 606, 707, 808, 909, 1010];
    let totalSpottings = 0;
    let totalDodges = 0;
    let totalWins = 0;

    for (const seed of seeds) {
      const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, seed);
      sim.start();

      let reactionTimer = 0;
      let fleeingToShelter = false;
      let targetShelterIdx = 0;
      const dt = 0.05;

      for (let stepIdx = 0; stepIdx < 2400; stepIdx++) {
        if (sim.phase === 'complete' || sim.phase === 'caught') break;

        let wishX = 0;
        let wishZ = 0;
        let hideHeld = false;

        if (sim.bird.state === 'telegraph' || sim.bird.state === 'swoop') {
          if (!fleeingToShelter) {
            reactionTimer += dt;
            if (reactionTimer >= 0.45) {
              fleeingToShelter = true;
              // Pick the closest shelter cover edge.
              let bestDist = Infinity;
              sim.shelters.forEach((s, idx) => {
                const d =
                  Math.hypot(sim.caterpillar.x - s.x, sim.caterpillar.z - s.z) -
                  s.coverRadius;
                if (d < bestDist) {
                  bestDist = d;
                  targetShelterIdx = idx;
                }
              });
            }
          }
          if (fleeingToShelter) {
            const s = sim.shelters[targetShelterIdx];
            if (sim.caterpillar.inShelter) {
              hideHeld = true;
            } else {
              // Aim slightly beside solid shelter crown so we enter shade smoothly.
              const aimX = s.x + (sim.caterpillar.x >= s.x ? 0.5 : -0.5);
              const aimZ = s.z;
              wishX = aimX - sim.caterpillar.x;
              wishZ = aimZ - sim.caterpillar.z;
            }
          }
        } else {
          reactionTimer = 0;
          fleeingToShelter = false;

          if (sim.phase === 'playing') {
            let bestHost = null;
            let bestDist = Infinity;
            for (const p of sim.plants) {
              if (!p.isHost || p.bitesRemaining <= 0) continue;
              const d = Math.hypot(sim.caterpillar.x - p.x, sim.caterpillar.z - p.z);
              if (d < bestDist) {
                bestDist = d;
                bestHost = p;
              }
            }
            if (bestHost && bestDist > 0.72) {
              wishX = bestHost.x - sim.caterpillar.x;
              wishZ = bestHost.z - sim.caterpillar.z;
            }
          } else if (sim.phase === 'ready_to_pupate') {
            wishX = sim.pupationStem.x - sim.caterpillar.x;
            wishZ = sim.pupationStem.z - sim.caterpillar.z;
          }
        }

        const events = sim.step(dt, { wishX, wishZ, hideHeld });
        if (events.some((e) => e.type === 'bird_spotting')) totalSpottings++;
        if (events.some((e) => e.type === 'bird_dodged')) totalDodges++;
      }

      expect(sim.phase).toBe('complete');
      totalWins++;
    }

    expect(totalWins).toBe(10);
    // Across 10 realistic runs, the Robin must actively engage the player (no dead runs).
    expect(totalSpottings).toBeGreaterThanOrEqual(8);
    expect(totalDodges).toBeGreaterThanOrEqual(8);
  });
});

describe('recovery blink after a hit', () => {
  const still = () => ({ wishX: 0, wishZ: 0, hideHeld: false });

  it('ends with the run, so the larva does not flicker behind the end card', () => {
    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 3);
    sim.start();
    for (let i = 0; i < 6000 && sim.phase !== 'caught'; i++) sim.step(0.05, still());
    expect(sim.phase).toBe('caught');
    expect(sim.stats.hitsTaken).toBe(ORANGE_TIP_SPECIES.maxVitality);
    expect(sim.caterpillar.graceTimer).toBe(0);
  });

  it('ends when pupation starts, even straight after a hit', () => {
    // One bite to full size beside a watchful Robin: wait for a hit, then go.
    const [host] = ORANGE_TIP_SPECIES.hostPlants;
    const species = {
      ...ORANGE_TIP_SPECIES,
      maxVitality: 50,
      hostPlants: [{ ...host, nutrition: 100 }],
      predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 40, cooldown: 0 },
    };
    const sim = createGameSimulation(species, WOODLAND_EDGE_HABITAT, 101);
    sim.start();
    crawlTowards(sim, sim.plants[0].x, sim.plants[0].z, 0.72);
    stepMany(sim, 40, 0.05, still);
    expect(sim.phase).toBe('ready_to_pupate');
    const stem = sim.pupationStem;
    crawlTowards(sim, stem.x, stem.z, stem.radius + 0.4);
    for (let i = 0; i < 400; i++) {
      if (sim.step(0.05, still()).some((e) => e.type === 'player_hit')) break;
    }
    expect(sim.caterpillar.graceTimer).toBeGreaterThan(2);
    for (let i = 0; i < 40 && sim.phase === 'ready_to_pupate'; i++) {
      sim.step(0.05, {
        wishX: stem.x - sim.caterpillar.x,
        wishZ: stem.z - sim.caterpillar.z,
        hideHeld: false,
      });
    }
    expect(sim.phase).toBe('pupating');
    expect(sim.caterpillar.graceTimer).toBe(0);
  });
});

describe('feeding pause and pupation approach', () => {
  const calmPredator = {
    ...ORANGE_TIP_SPECIES.predator,
    spotRadius: 0,
  };

  it('pauses bite progress while Hide is held, then resumes the same bite', () => {
    const sim = createGameSimulation(
      { ...ORANGE_TIP_SPECIES, predator: calmPredator },
      WOODLAND_EDGE_HABITAT,
      101,
    );
    sim.start();

    const host = sim.plants[0];
    const approach = crawlTowards(sim, host.x + 0.85, host.z, 0.08);
    expect(approach.arrived).toBe(true);
    expect(Math.hypot(sim.caterpillar.x - host.x, sim.caterpillar.z - host.z)).toBeLessThanOrEqual(
      host.radius,
    );

    let guard = 0;
    while (sim.caterpillar.munchProgress < 0.35 && guard < 40) {
      sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      guard++;
    }
    expect(sim.caterpillar.munchProgress).toBeGreaterThanOrEqual(0.35);
    expect(sim.caterpillar.munchProgress).toBeLessThan(1);

    const pausedAt = sim.caterpillar.munchProgress;
    const targetId = sim.caterpillar.munchTargetId;
    const growthBefore = sim.caterpillar.growth;
    expect(targetId).toBe(host.id);

    for (let i = 0; i < 12; i++) {
      sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: true });
      expect(sim.caterpillar.isHiding).toBe(true);
      expect(sim.caterpillar.isMunching).toBe(false);
      expect(sim.caterpillar.munchProgress).toBeCloseTo(pausedAt, 5);
      expect(sim.caterpillar.munchTargetId).toBe(targetId);
      expect(sim.caterpillar.growth).toBe(growthBefore);
    }

    // Resume halfway to the next bite boundary, even when almost finished.
    const resumeDt = Math.min(0.05, (1 - pausedAt) * MUNCH_DURATION / 2);
    sim.step(resumeDt, { wishX: 0, wishZ: 0, hideHeld: false });
    expect(sim.caterpillar.isMunching).toBe(true);
    expect(sim.caterpillar.munchProgress).toBeCloseTo(pausedAt + resumeDt / MUNCH_DURATION, 6);
    expect(sim.caterpillar.munchTargetId).toBe(targetId);

    const resumed: GameEvent[] = [];
    for (let i = 0; i < 30; i++) {
      resumed.push(...sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false }));
    }
    expect(resumed.some((event) => event.type === 'munch' && event.plantId === host.id)).toBe(
      true,
    );
    expect(sim.caterpillar.growth).toBeGreaterThan(growthBefore);
  });

  it('clears a bite only after the caterpillar leaves the plant', () => {
    const sim = createGameSimulation(
      { ...ORANGE_TIP_SPECIES, predator: calmPredator },
      WOODLAND_EDGE_HABITAT,
      101,
    );
    sim.start();

    const host = sim.plants[0];
    expect(crawlTowards(sim, host.x + 0.85, host.z, 0.08).arrived).toBe(true);
    let guard = 0;
    while (sim.caterpillar.munchProgress < 0.35 && guard < 40) {
      sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      guard++;
    }
    expect(sim.caterpillar.munchProgress).toBeGreaterThanOrEqual(0.35);

    const left = crawlTowards(sim, 0, 0, 0.25);
    expect(left.arrived).toBe(true);
    expect(
      Math.hypot(sim.caterpillar.x - host.x, sim.caterpillar.z - host.z),
    ).toBeGreaterThan(host.radius);
    expect(sim.caterpillar.munchProgress).toBe(0);
    expect(sim.caterpillar.munchTargetId).toBeNull();
    expect(sim.caterpillar.isMunching).toBe(false);
  });

  it('pupates against the trunk, crawls to the bark on the ground, then climbs straight up', () => {
    const matureScale =
      ORANGE_TIP_SPECIES.instarScales[ORANGE_TIP_SPECIES.instarScales.length - 1];
    const quick = createGameSimulation(
      {
        ...ORANGE_TIP_SPECIES,
        predator: calmPredator,
        hostPlants: [
          { ...ORANGE_TIP_SPECIES.hostPlants[0], nutrition: 100, bites: 1 },
          ...ORANGE_TIP_SPECIES.hostPlants.slice(1),
        ],
      },
      WOODLAND_EDGE_HABITAT,
      101,
    );
    quick.start();

    const contact =
      quick.pupationStem.solidRadius + ORANGE_TIP_SPECIES.baseBodyRadius * matureScale;
    expect(quick.pupationStem.radius).toBeCloseTo(contact + PUPATION_TRIGGER_SLACK, 5);
    expect(quick.pupationStem.radius).toBeGreaterThan(contact);
    expect(quick.pupationStem.radius).toBeLessThan(1);

    const host = quick.plants[0];
    let ready = false;
    for (let i = 0; i < 500; i++) {
      const dx = host.x - quick.caterpillar.x;
      const dz = host.z - quick.caterpillar.z;
      quick.step(0.05, { wishX: dx, wishZ: dz, hideHeld: false });
      if (quick.phase === 'ready_to_pupate') {
        ready = true;
        break;
      }
    }
    expect(ready).toBe(true);
    expect(quick.caterpillar.bodyRadius).toBeCloseTo(
      ORANGE_TIP_SPECIES.baseBodyRadius * matureScale,
      5,
    );

    const stem = quick.pupationStem;
    const toStemX = stem.x - quick.caterpillar.x;
    const toStemZ = stem.z - quick.caterpillar.z;
    const toStem = Math.hypot(toStemX, toStemZ);
    const stageX = stem.x - (toStemX / toStem) * (stem.radius + 0.3);
    const stageZ = stem.z - (toStemZ / toStem) * (stem.radius + 0.3);

    let staged = false;
    for (let i = 0; i < 900; i++) {
      const dx = stageX - quick.caterpillar.x;
      const dz = stageZ - quick.caterpillar.z;
      const stemDist = Math.hypot(quick.caterpillar.x - stem.x, quick.caterpillar.z - stem.z);
      if (Math.hypot(dx, dz) < 0.25 && stemDist > stem.radius) {
        staged = true;
        break;
      }
      expect(quick.phase).toBe('ready_to_pupate');
      quick.step(0.05, { wishX: dx, wishZ: dz, hideHeld: false });
    }
    expect(staged).toBe(true);

    const stagedDist = Math.hypot(quick.caterpillar.x - stem.x, quick.caterpillar.z - stem.z);
    expect(stagedDist).toBeGreaterThan(stem.radius);
    expect(stagedDist).toBeLessThan(1.5);
    for (let i = 0; i < 8; i++) {
      quick.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
    }
    expect(quick.phase).toBe('ready_to_pupate');

    let startedDist = -1;
    for (let i = 0; i < 200; i++) {
      const dx = stem.x - quick.caterpillar.x;
      const dz = stem.z - quick.caterpillar.z;
      const events = quick.step(0.05, { wishX: dx, wishZ: dz, hideHeld: false });
      if (events.some((event) => event.type === 'pupating_started')) {
        startedDist = Math.hypot(quick.caterpillar.x - stem.x, quick.caterpillar.z - stem.z);
        break;
      }
    }
    expect(startedDist).toBeGreaterThan(contact);
    expect(startedDist).toBeLessThanOrEqual(stem.radius + 1e-4);
    expect(quick.caterpillar.y).toBe(0);

    const grip = stem.solidRadius + quick.caterpillar.bodyRadius;
    let sawGround = false;
    let firstGroundDist = 0;
    let lastGroundDist = 0;
    let sawClimb = false;
    let climbX = 0;
    let climbZ = 0;
    let firstClimbY = 0;
    let lastClimbY = 0;

    while (quick.phase === 'pupating') {
      quick.step(0.05, { wishX: 1, wishZ: 1, hideHeld: true });
      const progress = quick.pupationProgress;
      const dist = Math.hypot(quick.caterpillar.x - stem.x, quick.caterpillar.z - stem.z);
      if (progress < PUPATION_GROUND_APPROACH) {
        sawGround = true;
        expect(quick.caterpillar.y).toBe(0);
        expect(dist).toBeGreaterThanOrEqual(grip - 1e-4);
        if (!firstGroundDist) firstGroundDist = dist;
        lastGroundDist = dist;
      } else if (progress < PUPATION_CLIMB_END) {
        expect(dist).toBeCloseTo(grip, 4);
        expect(dist).toBeGreaterThan(0.35);
        if (!sawClimb) {
          sawClimb = true;
          climbX = quick.caterpillar.x;
          climbZ = quick.caterpillar.z;
          firstClimbY = quick.caterpillar.y;
        } else {
          expect(quick.caterpillar.x).toBeCloseTo(climbX, 5);
          expect(quick.caterpillar.z).toBeCloseTo(climbZ, 5);
          expect(quick.caterpillar.y).toBeGreaterThanOrEqual(firstClimbY - 1e-6);
        }
        lastClimbY = quick.caterpillar.y;
      }
    }

    expect(sawGround).toBe(true);
    expect(lastGroundDist).toBeLessThan(firstGroundDist);
    expect(sawClimb).toBe(true);
    expect(lastClimbY).toBeGreaterThan(firstClimbY + 0.4);
    expect(quick.phase).toBe('complete');
    expect(quick.pupationProgress).toBe(1);
  });

  it('hands the larva off to the chrysalis with no shared frame', () => {
    expect(PUPATION_GROUND_APPROACH).toBeLessThan(PUPATION_CLIMB_END);
    expect(isLarvaVisible(0)).toBe(true);
    expect(isChrysalisVisible(0)).toBe(false);

    for (let step = 0; step <= 200; step++) {
      const progress = step / 200;
      const larva = isLarvaVisible(progress);
      const chrysalis = isChrysalisVisible(progress);
      expect(larva && chrysalis).toBe(false);
      if (progress < PUPATION_CLIMB_END) {
        expect(larva).toBe(true);
        expect(chrysalis).toBe(false);
      } else {
        expect(larva).toBe(false);
        expect(chrysalis).toBe(true);
      }
    }
  });
});
