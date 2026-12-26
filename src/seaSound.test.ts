import { expect, it } from 'vitest';
import { SEAWARD } from './coast';
import { mulberry32 } from './game/worldLayout';
import { fillWithAir, fillWithSurf, seaHeard } from './seaSound';

const RATE = 8000;

function loudness(data: Float32Array, from = 0, to = data.length) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / (to - from));
}

it.each([
  ['waves', fillWithSurf, 23],
  ['wind', fillWithAir, 7],
])('makes a loop of %s that never clips and has no click where it joins', (_, fill, seconds) => {
  const data = new Float32Array(RATE * seconds);
  fill(data, RATE, mulberry32(4));
  const peak = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  expect(peak).toBeLessThan(0.95);
  expect(loudness(data)).toBeGreaterThan(0.03);
  expect(loudness(data)).toBeLessThan(0.2);
  expect(Math.abs(data[0] - data[data.length - 1])).toBeLessThan(0.3);
});

it('swells and falls away with each wave', () => {
  const data = new Float32Array(RATE * 23);
  fillWithSurf(data, RATE, mulberry32(4));
  const halves = Array.from({ length: 46 }, (_, i) => loudness(data, (i * RATE) / 2, ((i + 1) * RATE) / 2));
  expect(Math.max(...halves)).toBeGreaterThan(3 * Math.min(...halves));
  const breaks = halves.filter((now, i) => {
    const at = (step: number) => halves[(i + step + halves.length) % halves.length];
    return now > at(-1) && now >= at(1) && now > at(-3) * 1.4;
  });
  expect(breaks.length).toBeGreaterThanOrEqual(3);
  expect(breaks.length).toBeLessThanOrEqual(5);
});

it('hears the sea from the side the cliff is on, and louder near the edge', () => {
  const towards = seaHeard(SEAWARD.x * 40, SEAWARD.z * 40, SEAWARD);
  const inland = seaHeard(-SEAWARD.x * 40, -SEAWARD.z * 40, { x: -SEAWARD.x, z: -SEAWARD.z });
  expect(towards.side).toBeGreaterThan(0.6);
  expect(inland.side).toBeLessThan(-0.6);
  expect(towards.level).toBeGreaterThan(inland.level + 0.3);
  expect(inland.level).toBeGreaterThan(0);
});
