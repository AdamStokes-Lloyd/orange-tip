import { afterEach, expect, it, vi } from 'vitest';
import { createVibration } from './vibration';

function phone({ touch = true, vibrate = vi.fn(() => true) as unknown } = {}) {
  const saved = new Map<string, string>();
  vi.stubGlobal('navigator', { vibrate });
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: touch }),
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
  return vibrate as ReturnType<typeof vi.fn>;
}
afterEach(() => vi.unstubAllGlobals());

it('buzzes on a phone until it is turned off, and remembers', () => {
  const vibrate = phone();
  const first = createVibration();
  first.play('bite');
  expect(vibrate).toHaveBeenCalledTimes(1);
  first.setLevel('off');
  first.play('wasp');
  expect(vibrate).toHaveBeenCalledTimes(1);
  expect(createVibration().level()).toBe('off');
});

it('plays strong beats as long ones cut short', () => {
  vi.useFakeTimers();
  const vibrate = phone();
  const strong = createVibration();
  const beats: [number, number][] = [];
  const start = Date.now();
  vibrate.mockImplementation((length: number) => {
    beats.push([Date.now() - start, length]);
    return true;
  });
  strong.setLevel('strong');
  vi.advanceTimersByTime(3000);
  // On at once, off at 110, on again at 190 and off at 300.
  expect(beats.filter(([, length]) => length > 1000).map(([at]) => at)).toEqual([0, 190]);
  expect(beats.filter(([, length]) => length === 0).map(([at]) => at)).toContain(110);
  expect(beats.at(-1)).toEqual([300, 0]);
  // A new one takes over from one that is still playing.
  beats.length = 0;
  strong.play('wasp');
  vi.advanceTimersByTime(20);
  strong.play('bite');
  vi.advanceTimersByTime(3000);
  expect(beats.filter(([, length]) => length > 1000)).toHaveLength(2);
  vi.useRealTimers();
});

it('stays out of the way where there is nothing to shake', () => {
  phone({ vibrate: null });
  expect(createVibration().available).toBe(false);
  createVibration().play('bite');
  const desktop = phone({ touch: false });
  createVibration().play('bite');
  expect(desktop).not.toHaveBeenCalled();
});
