import { expect, it } from 'vitest';
import { CASE_HALF, MOSS_OUT, planBurrow } from './burrow';

it('walks into the moss in one smooth curve, and ends side on to the stem', () => {
  const stem = { x: 3, z: -2, side: 0, radius: 1.4, solidRadius: 0.2 };
  for (let i = 0; i < 24; i++) {
    const bearing = (i / 24) * Math.PI * 2;
    const start = {
      x: stem.x + Math.cos(bearing) * 1.35,
      z: stem.z + Math.sin(bearing) * 1.35,
      // Straight in, or up to a right angle to one side.
      yaw: Math.atan2(-Math.cos(bearing), Math.sin(bearing)) + ((i % 5) - 2) * 0.4,
    };
    const { length, side, turn, at } = planBurrow(stem, start);
    const here = { x: 0, y: 0, z: 0, yaw: 0 };
    let last = { ...start, y: 0 };
    for (let s = 0; s <= length; s += 0.02) {
      at(s, here);
      const bend = Math.atan2(Math.sin(here.yaw - last.yaw), Math.cos(here.yaw - last.yaw));
      expect(Math.abs(bend)).toBeLessThan(0.45);
      expect(Math.hypot(here.x - stem.x, here.z - stem.z)).toBeGreaterThan(0.45);
      last = { ...here };
    }
    at(length, here);
    const outX = Math.cos(side);
    const outZ = Math.sin(side);
    const dx = here.x - stem.x;
    const dz = here.z - stem.z;
    expect(dx * outX + dz * outZ).toBeCloseTo(MOSS_OUT);
    expect((dx * -outZ + dz * outX) * turn).toBeCloseTo(CASE_HALF);
  }
});
