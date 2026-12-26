import { expect, it } from 'vitest';
import { createHeldWords } from './heldWords';

it('says each thing once, when its moment comes, and drops what no longer matters', () => {
  const said: string[] = [];
  const words = createHeldWords((text) => said.push(text));
  let hunted = true;
  let seen = false;
  words.keep('grown', 'good', () => !hunted);
  words.keep('look from above', 'info', () => (seen ? null : false));
  words.keep('gone', 'good', (waited) => waited > 1);
  words.step(0.6);
  expect(said).toEqual([]);
  words.step(0.6);
  expect(said).toEqual(['gone']);
  hunted = false;
  seen = true;
  words.step(0.1);
  words.step(5);
  expect(said).toEqual(['gone', 'grown']);
});

it('keeps nothing for the next life', () => {
  const said: string[] = [];
  const words = createHeldWords((text) => said.push(text));
  words.keep('gone', 'good', () => true);
  words.forget();
  words.step(1);
  expect(said).toEqual([]);
});
