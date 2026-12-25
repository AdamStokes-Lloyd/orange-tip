import { expect, it } from 'vitest';
import { mulberry32 } from './game/worldLayout';
import { fillWithRain } from './rainSound';

it('makes a loop of rain that never clips and has no click where it joins', () => {
  const rate = 24000;
  const data = new Float32Array(rate * 5);
  fillWithRain(data, rate, mulberry32(4));
  let peak = 0;
  let sum = 0;
  for (const value of data) {
    peak = Math.max(peak, Math.abs(value));
    sum += value * value;
  }
  expect(peak).toBeLessThan(0.95);
  expect(peak).toBeGreaterThan(0.2);
  const loudness = Math.sqrt(sum / data.length);
  expect(loudness).toBeGreaterThan(0.03);
  expect(loudness).toBeLessThan(0.12);
  expect(Math.abs(data[0] - data[data.length - 1])).toBeLessThan(0.3);
});
