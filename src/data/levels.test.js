import { expect, it } from 'vitest';
import manifest from '../../public/models/manifest.json';
import { readFileSync } from 'node:fs';
import { captionParts } from '../toasts';
import { findLevel, LEVELS, modelKeys, UPCOMING_LEVELS } from './levels';

it('gives every level its own id and a place in the order', () => {
  const ids = LEVELS.map((level) => level.id);
  expect(new Set(ids).size).toBe(ids.length);
  const numbers = [...LEVELS, ...UPCOMING_LEVELS].map((level) => level.number);
  expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  expect(findLevel('orange_tip')?.species.commonName).toBe('Orange-tip');
  expect(findLevel('no_such_level')).toBeUndefined();
});

// A model left out of its level would never be downloaded, and nothing would say so.
it('asks for every model in the manifest somewhere, and for nothing that is not there', () => {
  const asked = new Set(LEVELS.flatMap((level) => [...modelKeys(level)]));
  for (const level of UPCOMING_LEVELS) {
    for (const key of Object.values(level.preview ?? {})) {
      expect(asked.has(key)).toBe(false);
      asked.add(key);
    }
  }
  expect([...asked].sort()).toEqual(Object.keys(manifest.assets).sort());
});

// They lie over the view, so they have to be short, and to name the food.
it('begins every life, and turns down every wrong plant, in a few words', () => {
  const count = (words) => words.split(/\s+/).length;
  for (const { species } of LEVELS) {
    const opening = species.instarNotes[0];
    expect(count(opening), opening).toBeLessThanOrEqual(18);
    expect(captionParts(opening).text.some(({ picked }) => picked), opening).toBe(true);
    for (const { id, refusal } of species.distractorPlants) {
      expect(refusal, id).toBeTruthy();
      expect(count(refusal), refusal).toBeLessThanOrEqual(8);
      expect(captionParts(refusal).text.some(({ picked }) => picked), refusal).toBe(true);
    }
  }
});

it('has a colour spot for every line of the Field Guide', () => {
  const css = readFileSync('src/style.css', 'utf8');
  for (const note of LEVELS.flatMap((level) => level.guide)) {
    expect(css).toContain(`.swatch-${note.swatch} `);
  }
});
