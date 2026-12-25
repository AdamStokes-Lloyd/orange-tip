import { describe, expect, it } from 'vitest';
import { FEN_HABITAT, SWALLOWTAIL_SPECIES } from '../data/species';
import { createFlightSimulation, type FlightEvent, type FlightInput } from './flight';
import { createHorn } from './horn';
import { createShowers } from './showers';
import { createGameSimulation, type GameEvent, type GameSimulation } from './simulation';
import { STIRS_AT } from './spiders';

const RULES = SWALLOWTAIL_SPECIES.horn!;
const STEP = 1 / 60;
const still = { wishX: 0, wishZ: 0, hideHeld: false };
const lyingStill = { ...still, hideHeld: true };

function start(seed = 5): GameSimulation {
  const sim = createGameSimulation(SWALLOWTAIL_SPECIES, FEN_HABITAT, seed);
  sim.start();
  return sim;
}

/** Puts the caterpillar down beside the first spider's plant, already grown to `instar`. */
function besideSpider(sim: GameSimulation, instar = 1) {
  const spider = sim.fen!.spiders[0];
  const larva = sim.caterpillar as { -readonly [K in keyof typeof sim.caterpillar]: never };
  const at = larva as unknown as Record<string, number>;
  at.x = spider.home.x + 1.2;
  at.z = spider.home.z;
  at.instar = instar;
  at.growth = SWALLOWTAIL_SPECIES.instarThresholds[instar - 1];
  return spider;
}

/** Walks on the spot, round and round, which is as good as walking about to a spider. */
function pace(sim: GameSimulation, until: (events: GameEvent[]) => boolean, seconds = 12) {
  for (let t = 0; t < seconds; t += STEP) {
    const angle = t * 3;
    const events = sim.step(STEP, { wishX: Math.cos(angle), wishZ: Math.sin(angle), hideHeld: false });
    if (until(events)) return true;
  }
  return false;
}

const has = (type: GameEvent['type']) => (events: GameEvent[]) => events.some((e) => e.type === type);

function wait(sim: GameSimulation, seconds: number, input = still) {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...sim.step(STEP, input));
  return events;
}

describe('spiders of the fen', () => {
  it('wait on stems away from the start, one to a plant', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { spiders } = start(seed).fen!;
      expect(spiders.length).toBeGreaterThanOrEqual(6);
      expect(new Set(spiders.map((spider) => spider.home.plantId)).size).toBe(spiders.length);
      for (const { home } of spiders) expect(Math.hypot(home.x, home.z)).toBeGreaterThan(4.5);
    }
  });

  it('stir at footsteps, and settle again when they stop', () => {
    const sim = start();
    const spider = besideSpider(sim);
    expect(pace(sim, has('spider_stirs'))).toBe(true);
    expect(spider.alert).toBeGreaterThanOrEqual(STIRS_AT);
    const events = wait(sim, 2, lyingStill);
    expect(has('predator_warning')(events)).toBe(false);
    expect(spider.alert).toBe(0);
  });

  it('lose a small caterpillar that lies still, and strike one that does not', () => {
    const quiet = start();
    besideSpider(quiet);
    expect(pace(quiet, has('predator_warning'))).toBe(true);
    const events = wait(quiet, 3, lyingStill);
    expect(has('predator_dodged')(events)).toBe(true);
    expect(quiet.caterpillar.vitality).toBe(3);

    const loud = start();
    besideSpider(loud);
    expect(pace(loud, has('player_hit'))).toBe(true);
    expect(loud.caterpillar.vitality).toBe(2);
  });

  it('are not fooled by a bright one, but are put off by its horn', () => {
    const sim = start();
    const spider = besideSpider(sim, 4);
    expect(pace(sim, has('predator_warning'))).toBe(true);
    // Too early: the spider is still on its way, and the horn has gone in again.
    // Late enough: it is close by.
    wait(sim, 1.5);
    const events = wait(sim, 0.5, lyingStill);
    expect(has('horn_raised')(events)).toBe(true);
    expect(has('horn_worked')(events)).toBe(true);
    expect(sim.caterpillar.vitality).toBe(3);
    expect(spider.scared).toBe(true);
    // It keeps away for a good while.
    expect(pace(sim, () => spider.state === 'warning', RULES.scares - 4)).toBe(false);
  });

  it('strike a bright one that only lies still', () => {
    const sim = start();
    besideSpider(sim, 4);
    expect(pace(sim, has('predator_warning'))).toBe(true);
    // Held from now on, the button raises the horn once, and far too soon.
    const events = wait(sim, 3, lyingStill);
    expect(has('player_hit')(events)).toBe(true);
  });

  it('go home to the same stem afterwards', () => {
    const sim = start();
    const spider = besideSpider(sim);
    pace(sim, has('predator_warning'));
    wait(sim, 9, lyingStill);
    expect(spider.state).toBe('patrol');
    expect(spider.grip).toBe(1);
    expect(spider.x).toBeCloseTo(spider.home.x, 1);
    expect(spider.y).toBeCloseTo(spider.home.y, 1);
  });

  it('cannot feel footsteps through a downpour', () => {
    const sim = start();
    const rain = () => sim.fen!.weather.rain > 0.99;
    for (let t = 0; t < 60 && !rain(); t += STEP) sim.step(STEP, still);
    expect(rain()).toBe(true);
    besideSpider(sim);
    expect(pace(sim, has('spider_stirs'), 5)).toBe(false);
  });
});

describe('the horn', () => {
  it('waits for the fourth skin, comes out for a moment, and then rests', () => {
    const horn = createHorn(RULES);
    expect(horn.step(STEP, true, 3)).toBe(null);
    // Still held as it moults.
    expect(horn.step(STEP, true, 4)).toBe(null);
    horn.step(STEP, false, 4);
    expect(horn.step(STEP, true, 4)).toBe('raised');
    for (let t = 0; t < RULES.out + 0.1; t += STEP) horn.step(STEP, false, 4);
    expect(horn.state.out).toBe(0);
    expect(horn.step(STEP, true, 4)).toBe('tired');
    for (let t = 0; t < RULES.rest; t += STEP) horn.step(STEP, false, 4);
    expect(horn.step(STEP, true, 4)).toBe('raised');
  });
});

describe('showers', () => {
  it('come and go, cloud first and rainbow last', () => {
    const rules = FEN_HABITAT.showers!;
    const showers = createShowers(rules, 3);
    let started = 0;
    let stopped = 0;
    let time = 0;
    let brightest = 0;
    for (; time < 150; time += STEP) {
      const { rain, cloud } = showers.state;
      if (rain > 0.02) expect(cloud + showers.state.rainbow).toBeGreaterThan(0);
      const news = showers.step(STEP);
      if (news === 'rain_starts') {
        started += 1;
        expect(showers.state.cloud).toBeGreaterThan(0.9);
      }
      if (news === 'rain_stops') {
        stopped += 1;
        expect(showers.state.wet).toBeGreaterThan(0.9);
      }
      brightest = Math.max(brightest, showers.state.rainbow);
    }
    expect(started).toBeGreaterThanOrEqual(3);
    expect(stopped).toBeGreaterThanOrEqual(3);
    expect(brightest).toBeCloseTo(1, 1);
  });
});

describe('the flight over the fen', () => {
  const letGo: FlightInput = { steerX: 0, steerY: 0, press: null };

  function flyTo(sim: ReturnType<typeof newFlight>, goal: { x: number; z: number }, seconds = 60) {
    const events: FlightEvent[] = [];
    for (let t = 0; t < seconds; t += STEP) {
      const { x, z, yaw, mode } = sim.butterfly;
      const far = Math.hypot(goal.x - x, goal.z - z);
      if (mode === 'perched' && far < 0.5) break;
      const angle = Math.atan2(goal.x - x, -(goal.z - z)) - yaw;
      const input =
        far < 1.2 || mode === 'settling' || mode === 'laying'
          ? letGo
          : { steerX: Math.sin(angle), steerY: Math.max(0.3, Math.cos(angle)) * (far < 5 ? 0.5 : 1), press: null };
      events.push(...sim.step(STEP, input));
    }
    return events;
  }
  /** Already in the air, and tired enough to be thirsty. */
  function newFlight(seed = 5, airborne = 0) {
    const sim = createFlightSimulation(SWALLOWTAIL_SPECIES, FEN_HABITAT, seed);
    for (let t = 0; t < airborne; t += STEP) sim.step(STEP, { steerX: 0.5, steerY: 0.7, press: null });
    return sim;
  }
  const nearest = <T extends { x: number; z: number }>(sim: ReturnType<typeof newFlight>, all: readonly T[]) =>
    [...all].sort(
      (a, b) =>
        Math.hypot(a.x - sim.butterfly.x, a.z - sim.butterfly.z) -
        Math.hypot(b.x - sim.butterfly.x, b.z - sim.butterfly.z),
    )[0];

  it('has more tall plants than she has eggs, well apart, and flowers and water between them', () => {
    const { eggsToLay, choosy } = SWALLOWTAIL_SPECIES.adult;
    for (let seed = 1; seed <= 20; seed++) {
      const sim = newFlight(seed);
      expect(sim.goals).toHaveLength(choosy!.tallCount);
      expect(sim.goals.length).toBeGreaterThan(eggsToLay);
      for (const goal of sim.goals) {
        expect(goal.low).toBe(false);
        for (const other of sim.goals) {
          if (other !== goal) expect(Math.hypot(other.x - goal.x, other.z - goal.z)).toBeGreaterThan(7);
        }
      }
      expect(sim.flowers.filter((flower) => flower.nectar > 0).length).toBeGreaterThan(14);
      for (const pool of sim.layout.pools) {
        for (const plant of sim.layout.plants) {
          expect(Math.hypot(plant.x - pool.x, plant.z - pool.z)).toBeGreaterThan(pool.radius);
        }
      }
    }
  });

  it('will not lay on a low plant, and lays one egg on a tall one', () => {
    const sim = newFlight(5, 1);
    const low = nearest(sim, sim.flowers.filter((flower) => flower.low));
    let events = flyTo(sim, low);
    expect(sim.butterfly.plantId).toBe(low.id);
    for (let t = 0; t < 4; t += STEP) events.push(...sim.step(STEP, letGo));
    expect(events.some((event) => event.type === 'taken')).toBe(true);
    expect(sim.stats.eggsLaid).toBe(0);

    const tall = nearest(sim, sim.goals);
    events = flyTo(sim, tall);
    for (let t = 0; t < 4; t += STEP) events.push(...sim.step(STEP, letGo));
    expect(events.some((event) => event.type === 'laid')).toBe(true);
    expect(sim.stats.eggsLaid).toBe(1);
    expect(sim.goals.some((goal) => goal.id === tall.id)).toBe(false);
  });

  it('drinks faster with her wings beating in turn, and no faster on one wing', () => {
    const drink = (press: (beat: number) => FlightInput['press']) => {
      const sim = newFlight(5, 9);
      flyTo(sim, nearest(sim, sim.flowers.filter((flower) => flower.nectar > 0)));
      const before = sim.butterfly.energy;
      for (let i = 0; i < 60; i++) {
        sim.step(STEP, { ...letGo, press: i % 15 === 0 ? press(i / 15) : null });
      }
      return sim.butterfly.energy - before;
    };
    const still = drink(() => null);
    const oneWing = drink(() => 'left');
    const inTurn = drink((beat) => (beat % 2 ? 'right' : 'left'));
    expect(still).toBeGreaterThan(5);
    expect(oneWing).toBeLessThan(still + 7);
    expect(inTurn).toBeGreaterThan(still + 15);
  });

  it('is harder work in the rain', () => {
    const sim = newFlight();
    const cost = (raining: boolean) => {
      for (let t = 0; t < 90; t += STEP) {
        const { rain } = sim.weather!;
        if (raining ? rain > 0.98 : rain === 0 && t > 0.5) break;
        sim.step(STEP, { steerX: 0.3, steerY: 1, press: null });
      }
      const before = sim.butterfly.energy;
      for (let i = 0; i < 60; i++) sim.step(STEP, { steerX: 0.3, steerY: 1, press: null });
      return before - sim.butterfly.energy;
    };
    const dry = cost(false);
    expect(cost(true)).toBeGreaterThan(dry * 1.35);
  });
});
