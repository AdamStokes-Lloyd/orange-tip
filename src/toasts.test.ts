import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createToasts, WARNING_HOLD } from './toasts';

const RAIN = 'Rain! The spiders cannot feel you walk.';
const HIT = 'Close call! Hold Hide and let go of the stick.';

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

it('lets a newer warning straight in', () => {
  const { toasts, seen } = watch();
  toasts.show('First', 'warn');
  vi.advanceTimersByTime(300);
  toasts.show('Second', 'warn');
  vi.advanceTimersByTime(20_000);
  expect(seen.map(({ text }) => text)).toEqual(['First', 'Second', null]);
});
