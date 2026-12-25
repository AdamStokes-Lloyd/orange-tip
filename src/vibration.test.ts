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
  first.toggle();
  first.play('wasp');
  expect(vibrate).toHaveBeenCalledTimes(1);
  expect(createVibration().isOn()).toBe(false);
});

it('stays out of the way where there is nothing to shake', () => {
  phone({ vibrate: null });
  expect(createVibration().available).toBe(false);
  createVibration().play('bite');
  const desktop = phone({ touch: false });
  createVibration().play('bite');
  expect(desktop).not.toHaveBeenCalled();
});
