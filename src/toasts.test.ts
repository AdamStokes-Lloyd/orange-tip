import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { captionParts, createToasts, WARNING_HOLD } from './toasts';

const RAIN = 'Rain! The spiders cannot feel you walk.';
const HIT = 'Bitten! Hold Hide and let go of the stick.';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function watch() {
  const seen: { text: string | null; at: number }[] = [];
  const start = Date.now();
  const toasts = createToasts((toast) =>
    seen.push({ text: toast?.message ?? null, at: Date.now() - start }),
  );
  return { toasts, seen };
}

it('keeps a warning up long enough to read, and says the rest afterwards', () => {
  const { toasts, seen } = watch();
  toasts.show(HIT, 'warn');
  vi.advanceTimersByTime(100);
  toasts.show(RAIN, 'good');
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual([HIT, RAIN, null]);
  expect(seen[1].at).toBe(WARNING_HOLD);
});

it('brings back a message that a warning cut short', () => {
  const { toasts, seen } = watch();
  toasts.show(RAIN, 'good');
  vi.advanceTimersByTime(50);
  toasts.show(HIT, 'warn');
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual([RAIN, HIT, RAIN, null]);
});

it('does not repeat one that was up long enough', () => {
  const { toasts, seen } = watch();
  toasts.show(RAIN, 'good');
  vi.advanceTimersByTime(3000);
  toasts.show(HIT, 'warn');
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual([RAIN, HIT, null]);
});

it('keeps an opening up long enough to read, and only a warning may cut it short', () => {
  const { toasts, seen } = watch();
  toasts.show('Hatched! Eat *grass*', 'info', { near: true, hold: 3500, stay: 6500 });
  vi.advanceTimersByTime(1000);
  toasts.show(RAIN, 'good');
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual(['Hatched! Eat *grass*', RAIN, null]);
  expect(seen[1].at).toBe(3500);
});

it('puts an opening back where it was if a warning cut it short', () => {
  const put = vi.fn();
  const toasts = createToasts(put);
  const opening = { message: 'Hatched! Eat *grass*', tone: 'info', near: true, stay: 6500 } as const;
  toasts.show(opening.message, opening.tone, { near: true, stay: 6500 });
  toasts.show(HIT, 'warn');
  vi.advanceTimersByTime(WARNING_HOLD);
  expect(put).toHaveBeenLastCalledWith(opening);
});

it('takes down what has done its work, and goes on to what was waiting', () => {
  const { toasts, seen } = watch();
  toasts.show('Hatched! Eat *grass*', 'info', { near: true, hold: 3500, stay: 6500 });
  vi.advanceTimersByTime(1000);
  toasts.drop(({ near }, age) => !!near && age > 2500);
  toasts.show(RAIN, 'good');
  vi.advanceTimersByTime(2000);
  toasts.drop(({ near }, age) => !!near && age > 2500);
  vi.advanceTimersByTime(20_000);
  expect(seen).toEqual([
    { text: 'Hatched! Eat *grass*', at: 0 },
    { text: RAIN, at: 3000 },
    { text: null, at: 6400 },
  ]);
});

it('never lets words about a plant push out a warning, or an opening come back once it is no use', () => {
  const { toasts, seen } = watch();
  toasts.show('Hatched! Eat *grass*', 'info', { near: true, hold: 3500, stay: 6500 });
  vi.advanceTimersByTime(500);
  toasts.show(HIT, 'warn');
  vi.advanceTimersByTime(100);
  toasts.show('Not hawkweed! Find *grass*', 'warn', { near: true, stay: 3000 });
  toasts.drop(({ near }, age) => !!near && age > 2500);
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual(['Hatched! Eat *grass*', HIT, null]);
});

it('can be cleared of everything for a new life', () => {
  const { toasts, seen } = watch();
  toasts.show(HIT, 'warn');
  toasts.show(RAIN, 'good');
  toasts.drop(() => true);
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual([HIT, null]);
});

it('splits a caption into a bold start, the rest, and the words to pick out', () => {
  expect(captionParts('Not buttercup! Find lilac *Cuckooflower*')).toEqual({
    title: 'Not buttercup!',
    text: [
      { part: 'Find lilac ', picked: false },
      { part: 'Cuckooflower', picked: true },
    ],
  });
  expect(captionParts('One line').title).toBe('');
});

it('lets a newer warning straight in', () => {
  const { toasts, seen } = watch();
  toasts.show('First', 'warn');
  vi.advanceTimersByTime(300);
  toasts.show('Second', 'warn');
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual(['First', 'Second', null]);
});
