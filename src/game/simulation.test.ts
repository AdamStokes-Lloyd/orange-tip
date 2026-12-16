import { describe, expect, it } from 'vitest';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from '../data/species';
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
): GameEvent[] {
  const events: GameEvent[] = [];
  const dt = 0.05;
  const maxSteps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxSteps; i++) {
    const dx = targetX - sim.caterpillar.x;
    const dz = targetZ - sim.caterpillar.z;
    if (Math.hypot(dx, dz) <= arrivalRadius) break;
    events.push(...sim.step(dt, { wishX: dx, wishZ: dz, hideHeld: false }));
  }
  return events;
}

describe('worldLayout', () => {
  it('creates a deterministic glade with host plants, shelters, and a clear spawn', () => {
    const layoutA = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    const layoutB = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 42);
    expect(layoutA).toEqual(layoutB);

    const hosts = layoutA.plants.filter((p) => p.isHost);
    const distractors = layoutA.plants.filter((p) => !p.isHost);
    expect(hosts.length).toBeGreaterThanOrEqual(8);
    expect(distractors.length).toBeGreaterThanOrEqual(4);
    expect(layoutA.shelters.length).toBeGreaterThanOrEqual(6);

    for (const plant of layoutA.plants) {
      const distFromSpawn = Math.hypot(plant.x, plant.z);
      expect(distFromSpawn).toBeGreaterThan(2.0);
      expect(distFromSpawn).toBeLessThan(layoutA.gladeRadius);
    }

    for (const shelter of layoutA.shelters) {
      expect(Math.hypot(shelter.x, shelter.z)).toBeLessThan(layoutA.gladeRadius);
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
    const buttercup = sim.plants.find((p) => !p.isHost);
    expect(buttercup).toBeDefined();
    const distractorEvents = crawlTowards(sim, buttercup!.x, buttercup!.z, 0.4);
    expect(distractorEvents.some((e) => e.type === 'wrong_plant')).toBe(true);
    expect(sim.caterpillar.growth).toBe(0);

    // Now crawl to the starter host plant and consume all its bites.
    const host = sim.plants.find((p) => p.isHost)!;
    const events: GameEvent[] = [];
    events.push(...crawlTowards(sim, host.x, host.z, 0.4));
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

  it('hides safely under a shelter to break a Robin telegraph and dodge the swoop', () => {
    // Use a fast-spotting custom config so the test reliably triggers a telegraph.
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

    // Crawl into the starter shelter first.
    const shelter = sim.shelters[0];
    crawlTowards(sim, shelter.x, shelter.z, 0.25);
    expect(sim.caterpillar.inShelter).toBe(true);

    // Wait exposed until the Robin spots us, then immediately press Hide.
    let spotted = false;
    for (let i = 0; i < 160; i++) {
      const ev = sim.step(0.05, { wishX: 0, wishZ: 0, hideHeld: false });
      if (ev.some((e) => e.type === 'bird_spotting')) {
        spotted = true;
        break;
      }
    }
    expect(spotted).toBe(true);
    expect(sim.bird.state).toBe('telegraph');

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

  it('damages an exposed caterpillar on a bird swoop and ends the run at zero vitality', () => {
    const aggressiveSpecies = {
      ...ORANGE_TIP_SPECIES,
      maxVitality: 1,
      predator: {
        ...ORANGE_TIP_SPECIES.predator,
        spotRadius: 20,
        telegraphDuration: 0.6,
        swoopDuration: 0.5,
        cooldown: 0.1,
      },
    };
    const sim = createGameSimulation(aggressiveSpecies, WOODLAND_EDGE_HABITAT, 99);
    sim.start();

    // Stand still in the open clearing until caught.
    const events = stepMany(sim, 200, 0.05, () => ({
      wishX: 0,
      wishZ: 0,
      hideHeld: false,
    }));

    expect(events.some((e) => e.type === 'bird_swoop')).toBe(true);
    expect(events.some((e) => e.type === 'player_hit')).toBe(true);
    expect(events.some((e) => e.type === 'game_over')).toBe(true);
    expect(sim.phase).toBe('caught');
    expect(sim.caterpillar.vitality).toBe(0);
  });

  it('completes the full caterpillar life cycle through pupation', () => {
    // Disable bird spotting for the deterministic full-growth-to-pupation walkthrough.
    const calmSpecies = {
      ...ORANGE_TIP_SPECIES,
      predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 },
    };
    const sim = createGameSimulation(calmSpecies, WOODLAND_EDGE_HABITAT, 21);
    sim.start();

    const hosts = sim.plants.filter((p) => p.isHost);
    for (const host of hosts) {
      if (sim.phase !== 'playing') break;
      crawlTowards(sim, host.x, host.z, 0.35);
      // Munch until this plant is finished or growth reaches 100%.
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
    const stemEvents = crawlTowards(
      sim,
      sim.pupationStem.x,
      sim.pupationStem.z,
      sim.pupationStem.radius * 0.5,
    );
    expect(stemEvents.some((e) => e.type === 'pupating_started')).toBe(true);
    expect(sim.phase).toBe('pupating');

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
