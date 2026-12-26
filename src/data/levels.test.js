import { expect, it } from 'vitest';
import manifest from '../../public/models/manifest.json';
import { readFileSync } from 'node:fs';
import { findLevel, LEVELS, modelKeys, UPCOMING_LEVELS } from './levels';

it('gives every level its own id and a place in the order', () => {
  const ids = LEVELS.map((level) => level.id);
  expect(new Set(ids).size).toBe(ids.length);
  const numbers = [...LEVELS, ...UPCOMING_LEVELS].map((level) => level.number);
  expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  expect(findLevel('orange_tip')?.species.commonName).toBe('Orange-tip');
  expect(findLevel('no_such_level')).toBeUndefined();
});

/** Models of the newest level that are still being made. The game draws a plain stand-in for each. */
const NOT_YET_MADE = [
  'chrysalis.wall_brown',
  'predator.stonechat',
  'plant.cocks_foot',
  'plant.yorkshire_fog',
  'plant.hawkweed',
];

// A model left out of its level would never be downloaded, and nothing would say so.
it('asks for every model in the manifest somewhere, and for nothing that is not there', () => {
  const asked = new Set(LEVELS.flatMap((level) => [...modelKeys(level)]));
  for (const level of UPCOMING_LEVELS) {
    for (const key of Object.values(level.preview ?? {})) {
      expect(asked.has(key)).toBe(false);
      asked.add(key);
    }
  }
  expect([...asked].filter((key) => !NOT_YET_MADE.includes(key)).sort()).toEqual(
    Object.keys(manifest.assets).sort(),
  );
});

it('has a colour spot for every line of the Field Guide', () => {
  const css = readFileSync('src/style.css', 'utf8');
  for (const note of LEVELS.flatMap((level) => level.guide)) {
    expect(css).toContain(`.swatch-${note.swatch} `);
  }
});
