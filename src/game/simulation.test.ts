import { describe, expect, it } from 'vitest';
import {
  findPlantSpecies,
  ORANGE_TIP_SPECIES,
  WOODLAND_EDGE_HABITAT,
} from '../data/species';
import { createGameSimulation, type GameEvent } from './simulation';
import { createWorldLayout } from './worldLayout';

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

describe('worldLayout', () => {
  it('creates a deterministic glade with sufficient host nutrition across many seeds', () => {
    const layoutA = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    const layoutB = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    expect(layoutA).toEqual(layoutB);

    for (const seed of [1, 7, 42, 123, 9999]) {
      const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, seed);
      const hosts = layout.plants.filter((p) => p.isHost);
      const distractors = layout.plants.filter((p) => !p.isHost);
      expect(hosts.length).toBeGreaterThanOrEqual(8);
      expect(distractors.length).toBeGreaterThanOrEqual(4);
      expect(layout.shelters.length).toBeGreaterThanOrEqual(6);

      const totalNutrition = hosts.reduce((sum, p) => {
        const info = findPlantSpecies(ORANGE_TIP_SPECIES, p.kind);
        return sum + info.nutrition * p.bitesTotal;
      }, 0);
      expect(totalNutrition).toBeGreaterThanOrEqual(100);

      for (const plant of layout.plants) {
        const distFromSpawn = Math.hypot(plant.x, plant.z);
        expect(distFromSpawn).toBeGreaterThan(2.0);
        expect(distFromSpawn).toBeLessThan(layout.gladeRadius);
      }

      for (const shelter of layout.shelters) {
        expect(Math.hypot(shelter.x, shelter.z)).toBeLessThan(layout.gladeRadius);
      }

      const stemDist = Math.hypot(layout.pupationStem.x, layout.pupationStem.z);
      expect(stemDist).toBeGreaterThan(4);
      expect(stemDist).toBeLessThan(layout.gladeRadius - 1);
    }
  });
});

describe('GameSimulation', () => {
  it('stays in title phase until start() and clamps movement to the glade', () => {
    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
    expect(sim.phase).toBe('title');
    sim.step(0.05, { wishX: 0, wishZ: -1, hideHeld: false });
    expect(sim.caterpillar.x).toBe(0);
    expect(sim.caterpillar.z).toBe(0);

    sim.start();
    expect(sim.phase).toBe('playing');

    stepMany(sim, 400, 0.05, () => ({ wishX: 0, wishZ: -1, hideHeld: false }));
    const dist = Math.hypot(sim.caterpillar.x, sim.caterpillar.z);
    expect(dist).toBeLessThanOrEqual(WOODLAND_EDGE_HABITAT.gladeRadius);
    expect(dist).toBeGreaterThan(WOODLAND_EDGE_HABITAT.gladeRadius - 1.5);
  });

  it('eats host plants to grow through instars and ignores non-host buttercups for growth', () => {
    const sim = createGameSimulation(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 7);
    sim.start();

    // First visit a non-host Meadow Buttercup.
    const buttercup = sim.plants.find((p) => !p.isHost)!;
    const visitButtercup = crawlTowards(sim, buttercup.x, buttercup.z, 0.4);
    expect(visitButtercup.arrived).toBe(true);
    expect(visitButtercup.events.some((e) => e.type === 'wrong_plant')).toBe(true);
    expect(sim.caterpillar.growth).toBe(0);

    // Standing on the buttercup should throttle repeated wrong_plant toasts.
    const repeatEvents = stepMany(sim, 10, 0.05, () => ({
      wishX: 0,
      wishZ: 0,
      hideHeld: false,
    }));
    expect(repeatEvents.some((e) => e.type === 'wrong_plant')).toBe(false);

    // Now crawl to the starter host plant and consume all its bites.
    const host = sim.plants.find((p) => p.isHost)!;
    const visitHost = crawlTowards(sim, host.x, host.z, 0.4);
    expect(visitHost.arrived).toBe(true);
    const events: GameEvent[] = [...visitHost.events];
    events.push(
      ...stepMany(sim, 60, 0.05, () => ({ wishX: 0, wishZ: 0, hideHeld: false })),
    );

    expect(host.bitesRemaining).toBe(0);
    expect(sim.caterpillar.growth).toBeGreaterThanOrEqual(36);
    expect(sim.caterpillar.instar).toBeGreaterThanOrEqual(2);
    expect(events.some((e) => e.type === 'munch')).toBe(true);
    expect(events.some((e) => e.type === 'plant_finished')).toBe(true);
    expect(events.some((e) => e.type === 'instar_up')).toBe(true);
  });

  it('requires shelter to be fully hidden, smoothly banks into telegraph, and dodges on hide', () => {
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

    // Holding Hide in open grass should NOT mark isHidden.
    sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: true });
    expect(sim.caterpillar.inShelter).toBe(false);
    expect(sim.caterpillar.isHidden).toBe(false);

    // Crawl into the starter shelter first.
    const shelter = sim.shelters[0];
    const arrival = crawlTowards(sim, shelter.x, shelter.z, 0.25);
    expect(arrival.arrived).toBe(true);
    expect(sim.caterpillar.inShelter).toBe(true);

    // Wait exposed until the Robin spots us, verifying smooth entry with no teleport.
    let spotted = false;
    let prevBirdX = sim.bird.x;
    let prevBirdZ = sim.bird.z;
    for (let i = 0; i < 160; i++) {
      prevBirdX = sim.bird.x;
      prevBirdZ = sim.bird.z;
      const ev = sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      if (ev.some((e) => e.type === 'bird_spotting')) {
        spotted = true;
        break;
      }
    }
    expect(spotted).toBe(true);
    expect(sim.bird.state).toBe('telegraph');

    // Step one telegraph frame and verify no sudden position jump or zero-dt yaw snap.
    sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
    expect(Math.hypot(sim.bird.x - prevBirdX, sim.bird.z - prevBirdZ)).toBeLessThan(1.5);
    const yawBeforeZeroDt = sim.bird.yaw;
    sim.step(0, { wishX: 0, wishZ: 0, hideHeld: false });
    expect(sim.bird.yaw).toBe(yawBeforeZeroDt);

    // Immediately hold Hide under the shelter to break line of sight.
    const dodgeEvents = stepMany(sim, 40, 0.05, () => ({
      wishX: 0,
      wishZ: 0,
      hideHeld: true,
    }));
    expect(sim.caterpillar.isHidden).toBe(true);
    expect(dodgeEvents.some((e) => e.type === 'bird_dodged')).toBe(true);
    expect(sim.caterpillar.vitality).toBe(fastSpecies.maxVitality);
    expect(sim.stats.swoopsDodged).toBeGreaterThanOrEqual(1);
  });

  it('damages an exposed caterpillar, recovers bird smoothly on fatal hit, and resets cleanly', () => {
    const aggressiveSpecies = {
      ...ORANGE_TIP_SPECIES,
      maxVitality: 2,
      predator: {
        ...ORANGE_TIP_SPECIES.predator,
        spotRadius: 20,
        telegraphDuration: 0.5,
        swoopDuration: 0.45,
        cooldown: 0.1,
      },
    };
    const sim = createGameSimulation(aggressiveSpecies, WOODLAND_EDGE_HABITAT, 99);
    sim.start();

    // Stand still in the open clearing until caught (takes 2 hits with grace period between).
    const events: GameEvent[] = [];
    for (let i = 0; i < 450 && sim.phase !== 'caught'; i++) {
      events.push(...sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false }));
    }

    expect(events.filter((e) => e.type === 'player_hit').length).toBe(2);
    expect(events.some((e) => e.type === 'game_over')).toBe(true);
    expect(sim.phase).toBe('caught');
    expect(sim.caterpillar.vitality).toBe(0);

    // Next frame after caught should ease the bird smoothly upward instead of teleporting.
    const birdYAtCaught = sim.bird.y;
    sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
    expect(Math.abs(sim.bird.y - birdYAtCaught)).toBeLessThan(1.5);

    // Resetting restores fresh vitality, stats, position, and playing phase.
    sim.reset(555);
    expect(sim.phase).toBe('playing');
    expect(sim.caterpillar.vitality).toBe(2);
    expect(sim.caterpillar.x).toBe(0);
    expect(sim.caterpillar.z).toBe(0);
    expect(sim.stats.hitsTaken).toBe(0);
    expect(sim.stats.elapsedSeconds).toBe(0);
  });

  it('completes the full caterpillar life cycle through pupation', () => {
    const calmSpecies = {
      ...ORANGE_TIP_SPECIES,
      predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 },
    };
    const sim = createGameSimulation(calmSpecies, WOODLAND_EDGE_HABITAT, 21);
    sim.start();

    const hosts = sim.plants.filter((p) => p.isHost);
    for (const host of hosts) {
      if (sim.phase !== 'playing') break;
      const move = crawlTowards(sim, host.x, host.z, 0.35);
      expect(move.arrived).toBe(true);
      let guard = 0;
      while (sim.phase === 'playing' && host.bitesRemaining > 0 && guard < 80) {
        sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
        guard++;
      }
    }

    expect(sim.caterpillar.growth).toBe(100);
    expect(sim.caterpillar.instar).toBe(5);
    expect(sim.phase).toBe('ready_to_pupate');

    // Crawl to the pupation stem to begin metamorphosis.
    const stemMove = crawlTowards(
      sim,
      sim.pupationStem.x,
      sim.pupationStem.z,
      sim.pupationStem.radius * 0.5,
    );
    expect(stemMove.arrived).toBe(true);
    expect(stemMove.events.some((e) => e.type === 'pupating_started')).toBe(true);
    expect(sim.phase).toBe('pupating');
    expect(sim.caterpillar.isHidden).toBe(false);

    // Wait for metamorphosis to finish.
    const finishEvents = stepMany(sim, 90, 0.05, () => ({
      wishX: 0,
      wishZ: 0,
      hideHeld: false,
    }));
    expect(finishEvents.some((e) => e.type === 'pupation_complete')).toBe(true);
    expect(sim.phase).toBe('complete');
    expect(sim.pupationProgress).toBe(1);
    expect(sim.stats.hostBitesTaken).toBeGreaterThanOrEqual(7);
  });
});
