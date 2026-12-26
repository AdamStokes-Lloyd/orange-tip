import { expect, it } from 'vitest';
import { createCrawlHints, EATING_HINT, EDGE_HINT, type CrawlMoment } from './crawlHints';

const calm: CrawlMoment = { atEdge: false, munching: false, bites: 0, busy: false };
/** What is said over this many seconds. */
function during(hints: ReturnType<typeof createCrawlHints>, seconds: number, now: Partial<CrawlMoment>) {
  const said: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const words = hints.step(0.05, { ...calm, ...now });
    if (words) said.push(words);
  }
  return said;
}

it('says so at the edge, but not at a brush with it, and not all the time', () => {
  const hints = createCrawlHints();
  expect(during(hints, 1, { atEdge: true })).toEqual([]);
  expect(during(hints, 1, {})).toEqual([]);
  expect(during(hints, 6, { atEdge: true })).toEqual([EDGE_HINT]);
  expect(during(hints, 6, { atEdge: true })).toEqual([EDGE_HINT]);
});

it('tells one that runs past its food to stop, once', () => {
  const hints = createCrawlHints();
  const pass = () => [...during(hints, 0.3, { munching: true }), ...during(hints, 1, {})];
  expect(pass()).toEqual([EATING_HINT]);
  expect(pass()).toEqual([]);
});

it('has nothing to teach one that has eaten, and is silent in danger', () => {
  const eaten = createCrawlHints();
  for (let i = 0; i < 4; i++) {
    expect(during(eaten, 0.3, { munching: true, bites: 1 })).toEqual([]);
    expect(during(eaten, 1, { bites: 1 })).toEqual([]);
  }
  expect(during(createCrawlHints(), 5, { atEdge: true, busy: true })).toEqual([]);
});
