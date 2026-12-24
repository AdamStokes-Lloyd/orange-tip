import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PHRASES } from './game/birds';

it('has a recording for every phrase', () => {
  for (const [bird, count] of Object.entries(PHRASES)) {
    for (let i = 1; i <= count; i++) {
      expect(existsSync(`public/sounds/birds/${bird}-${i}.mp3`), `${bird}-${i}`).toBe(true);
    }
  }
});
