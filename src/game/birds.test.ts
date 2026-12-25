import { expect, it } from 'vitest';
import { birdsOf, createBirdRules, type Bird, type BirdCall, type BirdMoment, type Haunt } from './birds';
import { SEASONS_LENGTH, seasonsAt } from './seasons';

const SPRING: BirdMoment = { season: 'spring', light: 1, yearPassing: false };

/** The same rolls every time. */
function rolls(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function listen(
  length: number,
  momentAt: (t: number) => BirdMoment,
  seed = 7,
  seconds: (bird: Bird) => number = () => 3,
  haunt: Haunt = 'woodland',
) {
  const rules = createBirdRules(haunt, rolls(seed));
  const heard: (BirdCall & { at: number; season: string; light: number })[] = [];
  for (let t = 0; t < length; t += 1 / 60) {
    const moment = momentAt(t);
    const call = rules.next(t, moment, seconds);
    if (call) heard.push({ ...call, at: t, season: moment.season, light: moment.light });
  }
  return heard;
}

const yearAt = (t: number): BirdMoment => ({ ...seasonsAt(t), yearPassing: true });

it('fills a spring morning with different birds, and leaves quiet between them', () => {
  const heard = listen(180, () => SPRING);
  expect(new Set(heard.map((call) => call.bird)).size).toBe(6);
  heard.slice(1).forEach((call, i) => {
    expect(call.bird).not.toBe(heard[i].bird);
    expect(call.at - heard[i].at).toBeGreaterThanOrEqual(5);
    expect(call.at - heard[i].at).toBeLessThan(10.1);
  });
});

it('keeps each bird on its own perch', () => {
  const bearings = new Map<Bird, number>();
  for (const { bird, bearing } of listen(180, () => SPRING)) {
    expect(bearings.get(bird) ?? bearing).toBe(bearing);
    bearings.set(bird, bearing);
  }
});

it('gives the year an owl on two nights, a robin in the cold, and a chorus in spring', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const heard = listen(SEASONS_LENGTH, yearAt, seed);
    const owls = heard.filter((call) => call.bird === 'tawny-owl');
    expect(owls).toHaveLength(2);
    expect(owls.every((call) => call.light < 0.4)).toBe(true);
    const day = heard.filter((call) => call.bird !== 'tawny-owl');
    expect(day.every((call) => call.light >= 0.4)).toBe(true);
    for (const cold of ['autumn', 'winter']) {
      const birds = day.filter((call) => call.season === cold).map((call) => call.bird);
      expect(new Set(birds)).toEqual(new Set(['robin']));
    }
    expect(day.some((call) => call.season === 'spring')).toBe(true);
  }
});

it('gives open country its own birds, and lets it fall silent for the winter', () => {
  const during = (haunt: Haunt) => listen(SEASONS_LENGTH, yearAt, 3, undefined, haunt);
  const cold = (haunt: Haunt) =>
    during(haunt).filter((call) => call.season === 'autumn' || call.season === 'winter');
  expect(cold('moor')).toEqual([]);
  expect(cold('downland').every((call) => call.bird === 'tawny-owl')).toBe(true);
  expect(new Set(cold('fen').map((call) => call.bird))).toEqual(new Set(['cettis-warbler']));
  const morning = (haunt: Haunt) =>
    new Set(listen(240, () => SPRING, 5, undefined, haunt).map((call) => call.bird));
  expect(morning('moor')).toEqual(new Set(['curlew', 'skylark', 'meadow-pipit', 'cuckoo']));
  expect(morning('fen').size).toBe(5);
  for (const haunt of ['moor', 'downland', 'fen'] as const) {
    for (const bird of morning(haunt)) expect(birdsOf(haunt)).toContain(bird);
  }
});

it('stays silent until a recording is ready, then uses only what it has', () => {
  expect(listen(60, () => SPRING, 7, () => 0)).toEqual([]);
  const heard = listen(60, () => SPRING, 7, (bird) => (bird === 'wren' ? 4 : 0));
  expect(heard.length).toBeGreaterThan(4);
  expect(heard.every((call) => call.bird === 'wren')).toBe(true);
});
