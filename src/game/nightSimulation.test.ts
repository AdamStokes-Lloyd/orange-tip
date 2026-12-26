import { describe, expect, it } from 'vitest';
import { DOWNLAND_HABITAT, MARBLED_WHITE_SPECIES } from '../data/species';
import { createNightClock, SLEEP_TIME } from './night';
import { HIDE_HEIGHT } from './nightSimulation';
import { createGameSimulation, type GameEvent, type SimInput } from './simulation';
import { alongStem, STEM_RADIUS } from './stems';
import { createSwoop } from './swoop';
import { mulberry32 } from './worldLayout';

const DT = 1 / 60;
const STILL: SimInput = { wishX: 0, wishZ: 0, hideHeld: false };
const UP: SimInput = { ...STILL, climb: 1 };
const DOWN: SimInput = { ...STILL, climb: -1 };
const HIDE: SimInput = { ...STILL, hideHeld: true };

function newNight(seed = 3) {
  const sim = createGameSimulation(MARBLED_WHITE_SPECIES, DOWNLAND_HABITAT, seed);
  sim.reset(seed);
  const night = sim.night!;
  const seen: GameEvent['type'][] = [];
  const play = (seconds: number, input: SimInput | (() => SimInput), until = () => false) => {
    for (let t = 0; t < seconds && !until(); t += DT) {
      for (const event of sim.step(DT, typeof input === 'function' ? input() : input)) {
        seen.push(event.type);
      }
    }
  };
  const towards = (goal: { x: number; z: number }): SimInput => {
    const dx = goal.x - sim.caterpillar.x;
    const dz = goal.z - sim.caterpillar.z;
    const far = Math.hypot(dx, dz) || 1;
    return { wishX: dx / far, wishZ: dz / far, hideHeld: false };
  };
  const onto = (index = 0) =>
    play(12, () => towards(night.stems[index]), () => night.footing === 'stem');
  return { sim, night, seen, play, towards, onto };
}

describe('the clock', () => {
  it('gets light before the sun comes up, and waits for it to be slept through', () => {
    const clock = createNightClock(MARBLED_WHITE_SPECIES.night!);
    const { length, firstLight } = MARBLED_WHITE_SPECIES.night!;
    const run = (seconds: number) => {
      const changes = [];
      for (let t = 0; t < seconds; t += DT) changes.push(clock.step(DT));
      return changes.filter(Boolean);
    };
    expect(run(length - firstLight - 1)).toEqual([]);
    expect(clock.dawning).toBe(false);
    expect(clock.sky.light).toBeLessThan(0.02);
    expect(run(2)).toEqual(['first_light']);
    expect(clock.dawning).toBe(true);
    expect(run(firstLight)).toEqual(['sunrise']);
    // The day goes on for as long as it stays out in it.
    expect(run(60)).toEqual([]);
    expect(clock.sky.light).toBe(1);
    clock.sleep();
    expect(run(SLEEP_TIME + 0.1)).toEqual(['nightfall']);
    expect(clock.nights).toBe(2);
  });

  it('never makes the light jump', () => {
    const clock = createNightClock(MARBLED_WHITE_SPECIES.night!);
    let last = { ...clock.sky };
    const check = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT) {
        clock.step(DT);
        expect(Math.abs(clock.sky.light - last.light)).toBeLessThan(0.03);
        expect(Math.abs(clock.sky.glow - last.glow)).toBeLessThan(0.03);
        last = { ...clock.sky };
      }
    };
    check(MARBLED_WHITE_SPECIES.night!.length + 1);
    clock.sleep();
    check(SLEEP_TIME + 12);
    clock.breakDay(6);
    check(7);
    expect(clock.sky.light).toBeCloseTo(1);
  });

  it('goes on from whatever sky it falls asleep under', () => {
    const { length, firstLight } = MARBLED_WHITE_SPECIES.night!;
    // Before the light has come at all, half-way to sunrise, and in broad day.
    for (const asleepAt of [length - firstLight + 0.1, length - firstLight / 2, length + 15]) {
      const clock = createNightClock(MARBLED_WHITE_SPECIES.night!);
      for (let t = 0; t < asleepAt; t += DT) clock.step(DT);
      let last = { ...clock.sky };
      clock.sleep();
      for (let t = 0; t < SLEEP_TIME; t += DT) {
        clock.step(DT);
        for (const part of ['light', 'glow', 'moon', 'hour'] as const) {
          expect(Math.abs(clock.sky[part] - last[part])).toBeLessThan(0.04);
        }
        last = { ...clock.sky };
      }
    }
  });
});

describe('the climb', () => {
  it('takes hold of a tall stem that it pushes into, and eats each leaf on the way up', () => {
    const { sim, night, seen, play, onto } = newNight();
    onto();
    expect(seen).toContain('climbing');
    play(14, UP);
    expect(night.stems[0].leaves.every((leaf) => leaf.bitesLeft === 0)).toBe(true);
    expect(seen.filter((type) => type === 'munch')).toHaveLength(6);
    expect(seen).toContain('plant_finished');
    expect(sim.caterpillar.growth).toBe(30);
    expect(sim.caterpillar.y).toBeGreaterThan(2);
  });

  it('keeps its feet on the moving stem', () => {
    const { sim, night, play, onto } = newNight();
    onto(1);
    const middle = { x: 0, y: 0, z: 0 };
    play(12, () => {
      alongStem(night.stems[1], night.height, middle);
      const gap = Math.hypot(
        middle.x - sim.caterpillar.x,
        middle.y - sim.caterpillar.y,
        middle.z - sim.caterpillar.z,
      );
      if (night.footing === 'stem') expect(gap).toBeLessThan(STEM_RADIUS + 0.05);
      return UP;
    });
  });

  it('turns round and walks down to the ground', () => {
    const { sim, night, play, onto } = newNight();
    onto();
    play(4, UP);
    play(9, DOWN, () => night.footing === 'ground');
    expect(night.footing).toBe('ground');
    expect(sim.caterpillar.y).toBe(0);
    expect(sim.stats.hitsTaken).toBe(0);
  });

  it('stays on the stem however the stick is shaken', () => {
    const lost: string[] = [];
    for (let seed = 1; seed <= 24; seed++) {
      const { sim, night, towards, play } = newNight(seed);
      // Big enough to reach right down to the ground as it turns round.
      Object.assign(sim.caterpillar, { bodyScale: MARBLED_WHITE_SPECIES.instarScales.at(-1) });
      const rand = mulberry32(seed);
      const nearest = () =>
        [...night.stems].sort(
          (a, b) =>
            Math.hypot(a.x - sim.caterpillar.x, a.z - sim.caterpillar.z) -
            Math.hypot(b.x - sim.caterpillar.x, b.z - sim.caterpillar.z),
        )[0];
      const flung = () =>
        sim.caterpillar.y < -1e-9 || night.height < -1e-9 || night.height > 6;
      for (let i = 0; i < 160 && !flung(); i++) {
        const climb = rand() < 0.5 ? 1 : -1;
        play(0.05 + 0.6 * rand(), () => ({ ...towards(nearest()), climb }), flung);
      }
      if (flung()) lost.push(`${seed}: ${night.footing} at ${night.height}`);
    }
    expect(lost).toEqual([]);
  });

  it('knows that a stem has nothing left on it while it turns round', () => {
    const { sim, night, play, onto } = newNight();
    onto();
    play(30, UP, () => sim.caterpillar.onEatenPlant);
    play(5, DOWN, () => night.footing === 'turn');
    expect(night.footing).toBe('turn');
    play(0.1, DOWN);
    expect(night.footing).toBe('turn');
    expect(sim.caterpillar.onEatenPlant).toBe(true);
  });

  it('does not take hold again of a stem with nothing left on it, unless it is hunted', () => {
    const { sim, night, seen, play, towards, onto } = newNight();
    onto();
    play(30, UP, () => sim.caterpillar.onEatenPlant);
    play(20, DOWN, () => night.footing === 'ground');
    play(1, STILL);
    seen.length = 0;
    const push = () => towards(night.stems[0]);
    const beetle = sim.predator as { state: string };
    play(3, push, () => beetle.state !== 'patrol' && beetle.state !== 'leave');
    expect(seen).not.toContain('climbing');
    play(3, () => {
      beetle.state = 'warning';
      return push();
    }, () => night.footing === 'mount');
    expect(night.footing).toBe('mount');
  });

  it('lets go from high up, rolls into a ring and lies still', () => {
    const { sim, night, seen, play, onto } = newNight();
    onto();
    play(12, UP);
    expect(night.height).toBeGreaterThan(HIDE_HEIGHT);
    play(3, HIDE);
    expect(seen).toContain('let_go');
    expect(seen).toContain('landed');
    expect(night.footing).toBe('ring');
    expect(sim.caterpillar.posture!.lying).toBe(1);
    play(1.5, STILL);
    expect(night.footing).toBe('ground');
    expect(sim.caterpillar.posture!.lying).toBe(0);
    expect(sim.stats.hitsTaken).toBe(0);
  });

  /** On a stem in the wind for `seconds`, and then down among the leaves. */
  function dropFrom(seed: number, seconds: number, hold: SimInput) {
    const game = newNight(seed);
    game.onto(seed % 4);
    game.play(seconds, UP);
    game.play(0.05, HIDE);
    game.play(3, hold, () => game.night.footing === 'ring');
    return game;
  }

  it('always comes down among the leaves, where it can hide', () => {
    const open: string[] = [];
    for (let seed = 1; seed <= 24; seed++) {
      for (const up of [2, 6, 12]) {
        const { sim, night, play } = dropFrom(seed, up, HIDE);
        if (night.footing !== 'ring') continue;
        play(0.1, HIDE);
        if (!sim.caterpillar.isHidden) open.push(`${seed} after ${up}`);
      }
    }
    expect(open).toEqual([]);
  });

  it('is hidden while it is curled up, even if Hide was only tapped', () => {
    const { sim, night, play } = dropFrom(3, 12, STILL);
    play(0.3, STILL);
    expect(night.footing).toBe('ring');
    expect(sim.caterpillar.isHidden).toBe(true);
    play(1.5, STILL);
    expect(night.footing).toBe('ground');
    expect(sim.caterpillar.isHidden).toBe(false);
  });

  it('uncurls for a new push of the stick, but not for one held since it was climbing', () => {
    const push: SimInput = { ...HIDE, wishX: 1 };
    const { night, play } = dropFrom(3, 12, push);
    play(4, push);
    expect(night.footing).toBe('ring');
    play(0.2, HIDE);
    play(1, push);
    expect(night.footing).toBe('ground');
  });

  it('never moves its head in a jump', () => {
    const { sim, night, play, onto } = newNight(8);
    let last = { ...sim.caterpillar };
    const watch = (input: SimInput) => () => {
      const { x, y, z } = sim.caterpillar;
      expect(Math.hypot(x - last.x, y - last.y, z - last.z)).toBeLessThan(0.2);
      last = { ...sim.caterpillar };
      return input;
    };
    onto(2);
    last = { ...sim.caterpillar };
    play(5, watch(UP));
    play(9, watch(DOWN), () => night.footing === 'ground');
    play(1, watch(STILL));
  });
});

describe('the morning', () => {
  it('sleeps through the day once it is hidden at the foot of a tuft', () => {
    const { sim, night, seen, play, onto } = newNight();
    onto();
    play(60, HIDE, () => night.clock.part === 'asleep');
    expect(sim.caterpillar.isHidden).toBe(true);
    expect(seen).toContain('first_light');
    play(SLEEP_TIME + 0.1, STILL);
    expect(seen).toContain('nightfall');
    expect(seen).not.toContain('sunrise');
    expect(night.clock.part).toBe('night');
  });

  it('sleeps where it drops, if it lets go as the day is coming', () => {
    const { sim, night, seen, play, onto } = newNight();
    onto();
    play(90, UP, () => seen.includes('sunrise'));
    play(0.05, HIDE);
    play(3, STILL, () => night.clock.part === 'asleep');
    expect(night.clock.part).toBe('asleep');
    expect(sim.stats.hitsTaken).toBe(0);
  });

  it('is found by a bird if it is still up a stem when the sun is up', () => {
    const { sim, night, seen, play, onto } = newNight();
    onto();
    play(12, UP);
    play(90, UP, () => sim.phase === 'caught');
    expect(seen).toContain('sunrise');
    expect(seen).toContain('bird_seen');
    expect(seen).toContain('player_hit');
    expect(night.caughtBy === null || night.caughtBy === 'bird').toBe(true);
    expect(sim.stats.hitsTaken).toBeGreaterThan(0);
  });
});

describe('the bird', () => {
  it('gives up when there is nothing to see, and hits what stays in the open', () => {
    const target = { x: 2, y: 3, z: -1 };
    const outcomes = (seen: (t: number) => boolean) => {
      const bird = createSwoop();
      const all: string[] = [];
      for (let t = 0; t < 6.5; t += DT) bird.step(DT, target, seen(t), (one) => all.push(one));
      return all;
    };
    expect(outcomes(() => true)).toEqual(['noticed', 'hit']);
    expect(outcomes((t) => t < 3.5)).toEqual(['noticed', 'dodged']);
    expect(outcomes(() => false)).toEqual([]);
  });

  /** Up a stem until the bird has come `state` far. */
  function hunted(seed: number, state: string) {
    const game = newNight(seed);
    game.onto();
    game.play(150, UP, () => game.night.bird.state === state || game.sim.phase === 'caught');
    return game;
  }

  it('misses a caterpillar that lets go as it dives', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { sim, night, seen, play } = hunted(seed, 'diving');
      expect(night.height).toBeGreaterThan(HIDE_HEIGHT);
      play(3, HIDE);
      expect(seen).toContain('let_go');
      expect(seen).toContain('bird_missed');
      expect(sim.stats.hitsTaken).toBe(0);
    }
  });

  it('flies off when it is fooled, instead of vanishing', () => {
    const { sim, night, play, towards } = hunted(3, 'circling');
    let last = { ...night.bird };
    play(8, () => {
      const { state, x, y, z } = night.bird;
      // It may only go out of play once it is high up and far away.
      if (state === 'away' && last.state !== 'away') {
        expect(last.state).toBe('leaving');
        expect(Math.hypot(last.x - sim.caterpillar.x, last.z - sim.caterpillar.z)).toBeGreaterThan(8);
      }
      if (state !== 'away' && last.state !== 'away') {
        expect(Math.hypot(x - last.x, y - last.y, z - last.z)).toBeLessThan(1);
      }
      last = { ...night.bird };
      if (night.footing === 'stem' && night.height > HIDE_HEIGHT) return HIDE;
      return night.footing === 'ground' && !sim.caterpillar.inShelter ? towards(night.stems[0]) : HIDE;
    });
    expect(night.clock.part).not.toBe('day');
  });

  it('flies away after it has caught something, which then lies still', () => {
    const { sim, night, play } = hunted(3, 'caught');
    expect(sim.phase).toBe('caught');
    expect(night.caughtBy).toBe('bird');
    expect(sim.caterpillar.speed).toBe(0);
    play(3, STILL);
    expect(night.bird.state).toBe('away');
  });
});

describe('the end of the crawl', () => {
  it('goes down into the moss when it is full, and wakes to the light', () => {
    const { sim, night, seen, play, towards } = newNight(5);
    // Eats everything it can reach, and comes down when the sky lightens.
    play(
      240,
      () => {
        const { footing, clock, stems } = night;
        const near = [...stems.keys()].sort((a, b) => {
          const far = (i: number) =>
            Math.hypot(stems[i].x - sim.caterpillar.x, stems[i].z - sim.caterpillar.z);
          return far(a) - far(b);
        });
        const left = (i: number) => stems[i].leaves.some((leaf) => leaf.bitesLeft > 0);
        const full = sim.phase === 'ready_to_pupate';
        const home = clock.part === 'day' || (clock.part === 'night' && clock.untilSunrise < 9);
        if (footing === 'stem' || footing === 'turn') {
          if (home && night.height < 1.2) return HIDE;
          return home || full || !left(near[0]) ? DOWN : UP;
        }
        if (home) {
          const stem = stems[near[0]];
          const far = Math.hypot(stem.x - sim.caterpillar.x, stem.z - sim.caterpillar.z);
          return far < 0.95 ? HIDE : towards(stem);
        }
        return towards(full ? sim.pupationStem : stems[near.find(left)!]);
      },
      () => sim.phase === 'complete' || sim.phase === 'caught',
    );
    expect(sim.phase).toBe('complete');
    expect(night.clock.nights).toBeGreaterThan(1);
    expect(seen).toContain('pupating_started');
    expect(night.clock.sky.light).toBeGreaterThan(0.95);
    const { pupationStem: stem, caterpillar } = sim;
    expect(caterpillar.y).toBe(0);
    expect(Math.hypot(caterpillar.x - stem.x, caterpillar.z - stem.z)).toBeLessThan(1);
    expect(stem.turn).toBeDefined();
  });
});
