import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createProgress, localDay, longDate } from './progress';

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it('remembers each stage by the day it was first finished', () => {
  createProgress(() => '2026-12-25').finish('orange_tip', 'caterpillar');
  const later = createProgress(() => '2027-01-02');
  later.finish('orange_tip', 'caterpillar');
  later.finish('orange_tip', 'adult');
  later.setLastPlayed('orange_tip');
  const next = createProgress();
  expect(next.of('orange_tip')).toEqual({ caterpillar: '2026-12-25', adult: '2027-01-02' });
  expect(next.of('emperor_moth')).toEqual({});
  expect(next.lastPlayed()).toBe('orange_tip');
});

it('keeps what was finished in another tab', () => {
  const old = createProgress(() => '2026-12-27');
  const other = createProgress(() => '2026-12-26');
  other.finish('emperor_moth', 'adult');
  other.finish('orange_tip', 'caterpillar');
  old.finish('orange_tip', 'caterpillar');
  old.setLastPlayed('swallowtail');
  const next = createProgress();
  expect(next.of('emperor_moth')).toEqual({ adult: '2026-12-26' });
  expect(next.of('orange_tip')).toEqual({ caterpillar: '2026-12-26' });
  expect(next.lastPlayed()).toBe('swallowtail');
});

it('keeps what it can read of a damaged save', () => {
  for (const text of ['{oops', '7', '[]', '{"levels":3}', 'null']) {
    saved.set('orange-tip.progress', text);
    expect(createProgress().of('orange_tip')).toEqual({});
  }
  saved.set(
    'orange-tip.progress',
    JSON.stringify({ last: 4, levels: { a: { adult: '2026-12-25', caterpillar: 9 }, b: null } }),
  );
  const progress = createProgress();
  expect(progress.lastPlayed()).toBeNull();
  expect(progress.of('a')).toEqual({ adult: '2026-12-25' });
});

it('plays on without storage', () => {
  vi.stubGlobal('window', {
    get localStorage() {
      throw new Error('denied');
    },
  });
  const progress = createProgress(() => '2026-12-25');
  progress.finish('orange_tip', 'adult');
  expect(progress.of('orange_tip').adult).toBe('2026-12-25');
});

it('uses the day where the player is', () => {
  expect(localDay(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  expect(longDate('2026-12-25')).toBe('25 December 2026');
});
