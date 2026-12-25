import { describe, expect, it } from 'vitest';
import {
  EMERGE_AT,
  PLAY_HOUR,
  REGROW_AT,
  SEASON_STARTS,
  SEASONS_LENGTH,
  seasonsAt,
  type SeasonLook,
  WEEKS,
} from './seasons';

const DT = 1 / 60;
function* year(): Generator<[number, SeasonLook]> {
  for (let t = 0; t <= SEASONS_LENGTH + DT; t += DT) yield [t, seasonsAt(t)];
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
    const before = seasonsAt(0);
    const after = seasonsAt(SEASONS_LENGTH);
    expect(before).toMatchObject({ ...green, brown: 0, emerging: 0 });
    expect(after).toMatchObject({ ...green, brown: 1, emerging: 1 });
    expect(before.hour).toBeCloseTo(PLAY_HOUR, 6);
    expect(after.hour).toBeCloseTo(PLAY_HOUR, 6);
  });

  it('has one slow night for each change of season, and nothing like flashing', () => {
    let last: SeasonLook | null = null;
    const sunJumps: number[] = [];
    for (const [t, look] of year()) {
      for (const key of ['light', 'autumn', 'cold', 'snow', 'growth', 'brown'] as const) {
        expect(look[key]).toBeGreaterThanOrEqual(0);
        expect(look[key]).toBeLessThanOrEqual(1);
        // Full day to full dark takes well over a second at its very fastest.
        if (last) expect(Math.abs(look[key] - last[key]) / DT).toBeLessThan(1.4);
      }
      if (last && look.hour < last.hour) {
        sunJumps.push(t);
        // The sun goes back to the east only while nobody can see it.
        expect(last.light + look.light).toBe(0);
      }
      last = look;
    }
    const changes = [SEASON_STARTS.autumn, SEASON_STARTS.winter, SEASON_STARTS.spring];
    expect(sunJumps).toHaveLength(changes.length);
    changes.forEach((t, i) => expect(sunJumps[i]).toBeCloseTo(t, 1));
  });

  it('swaps in the new plants in the dark, while the old ones are gone', () => {
    const look = seasonsAt(REGROW_AT);
    expect(look.growth).toBe(0);
    expect(look.light).toBe(0);
  });

  it('stays in the summer for one that waits only weeks', () => {
    const titles = new Set<string>();
    let last = WEEKS.look(0);
    for (let t = 0; t <= WEEKS.length + DT; t += DT) {
      const look = WEEKS.look(t);
      titles.add(WEEKS.title(t));
      expect(look).toMatchObject({ season: 'summer', autumn: 0, cold: 0, snow: 0, growth: 1 });
      expect(Math.abs(look.light - last.light) / DT).toBeLessThan(1.4);
      if (look.emerging > 0.15) expect(look.light).toBe(1);
      last = look;
    }
    expect([...titles]).toEqual(['June', 'July']);
    expect(WEEKS.look(0).hour).toBeCloseTo(PLAY_HOUR, 6);
    expect(last.hour).toBeCloseTo(PLAY_HOUR, 6);
    expect(last.emerging).toBe(1);
    expect(WEEKS.look(WEEKS.regrowAt).light).toBe(0);
  });

  it('floods only in the cold half, without a leap, and is dry again before she comes out', () => {
    let last = 0;
    for (const [t, look] of year()) {
      expect(Math.abs(look.flood - last) / DT).toBeLessThan(0.7);
      if (look.season === 'summer' || t >= EMERGE_AT) expect(look.flood).toBe(0);
      last = look.flood;
    }
    expect(seasonsAt(12.5).flood).toBe(1);
    expect(WEEKS.look(4).flood).toBe(0);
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
