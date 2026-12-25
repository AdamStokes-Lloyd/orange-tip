import { expect, it } from 'vitest';
import { coverOf, isUnder, WELL_COVERED } from './cover';
import type { ShelterInstance } from './worldLayout';

const fern: ShelterInstance = { id: 'f', kind: 'fern', x: 0, z: 0, rotation: 0, coverRadius: 1.85 };
const leaf: ShelterInstance = { id: 'l', kind: 'oak_leaf', x: 10, z: 0, rotation: 0, coverRadius: 1.65 };
/** A straight body, `length` long, trailing away from the shelter behind its head. */
const body = (headZ: number, length: number, x = 0) =>
  Array.from({ length: 6 }, (_, i) => ({ x, z: headZ + (length * i) / 5 }));

it('counts the whole body, not just the head', () => {
  // Fully grown and stopped at the rim: the head is in, the rest is not.
  const atRim = body(1.8, 2.27);
  expect(isUnder(fern, atRim[0].x, atRim[0].z)).toBe(true);
  expect(coverOf([fern, leaf], atRim)).toBeLessThan(0.2);
  // It can always reach full cover by crawling on.
  expect(coverOf([fern, leaf], body(-1, 2.27))).toBe(1);
  expect(coverOf([fern, leaf], body(-1, 2.27, 10))).toBe(1);
  expect(coverOf([fern, leaf], body(4, 2.27))).toBe(0);
});

it('does not add two shelters together', () => {
  const near: ShelterInstance = { ...fern, id: 'g', z: 5 };
  // Head under one, tail under the other, middle in the open.
  const across = body(1.5, 2);
  expect(coverOf([fern, near], across)).toBeLessThan(WELL_COVERED);
});

it('keeps the closed ends of a fallen leaf out', () => {
  expect(isUnder(leaf, 10, 1.5)).toBe(true);
  expect(isUnder(leaf, 11.4, 0)).toBe(false);
});
