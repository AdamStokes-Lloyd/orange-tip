import { describe, expect, it } from 'vitest';
import {
  EMERGE_AT,
  PLAY_HOUR,
  REGROW_AT,
  SEASON_STARTS,
  SEASONS_LENGTH,
  seasonsAt,
  type SeasonLook,
} from './seasons';

const DT = 1 / 60;
function* year(calm = false): Generator<[number, SeasonLook]> {
  for (let t = 0; t <= SEASONS_LENGTH + DT; t += DT) yield [t, seasonsAt(t, calm)];
}

describe('the year in the chrysalis', () => {
  it('runs summer, autumn, winter, spring, in under half a minute', () => {
    const seen: string[] = [];
    for (const [, look] of year()) {
      if (seen[seen.length - 1] !== look.season) seen.push(look.season);
    }
    expect(seen).toEqual(['summer', 'autumn', 'winter', 'spring']);
    expect(SEASONS_LENGTH).toBeLessThan(30);
  });

  it('joins on to play without a jump at either end', () => {
    const green = { light: 1, autumn: 0, cold: 0, snowfall: 0, snow: 0, growth: 1 };
    for (const calm of [false, true]) {
      const before = seasonsAt(0, calm);
      const after = seasonsAt(SEASONS_LENGTH, calm);
      expect(before).toMatchObject({ ...green, brown: 0, emerging: 0 });
      expect(after).toMatchObject({ ...green, brown: 1, emerging: 1 });
      expect(before.hour).toBeCloseTo(PLAY_HOUR, 6);
      expect(after.hour).toBeCloseTo(PLAY_HOUR, 6);
    }
  });

  it('changes smoothly, and never flickers fast enough to be uncomfortable', () => {
    for (const calm of [false, true]) {
      let last: SeasonLook | null = null;
      const nights: number[] = [];
      for (const [t, look] of year(calm)) {
        for (const key of ['light', 'autumn', 'cold', 'snow', 'growth', 'brown'] as const) {
          expect(look[key]).toBeGreaterThanOrEqual(0);
          expect(look[key]).toBeLessThanOrEqual(1);
          if (last) expect(Math.abs(look[key] - last[key])).toBeLessThan(0.2);
        }
        if (last && look.hour < last.hour) nights.push(t);
        last = look;
      }
      expect(nights).toHaveLength(calm ? 3 : 13);
      // Flashing becomes a risk at three a second. Stay near one.
      nights.slice(1).forEach((t, i) => expect(t - nights[i]).toBeGreaterThan(0.9));
    }
  });

  it('swaps in the new plants only while they are gone and snow lies', () => {
    const look = seasonsAt(REGROW_AT);
    expect(look.growth).toBe(0);
    expect(look.snow).toBeGreaterThan(0.95);
    expect(look.season).toBe('winter');
  });

  it('brings her out only once the snow has gone and it is day for good', () => {
    expect(EMERGE_AT).toBeGreaterThan(SEASON_STARTS.spring);
    for (const [t, look] of year()) {
      if (t < EMERGE_AT) expect(look.emerging).toBe(0);
      else expect(look.snow + look.snowfall).toBe(0);
      if (look.emerging > 0.15) expect(look.light).toBe(1);
    }
  });
});
