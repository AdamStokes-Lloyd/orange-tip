// Which bird sings next, how far off, and after how long a wait. Pure rules,
// like the rest of src/game: the sound itself is in src/birdsong.ts.

import type { HabitatConfig } from '../data/species';
import type { SeasonName } from './seasons';

/** The kind of country the birds live in. */
export type Haunt = HabitatConfig['scenery'];

export type Bird =
  | 'blackbird'
  | 'robin'
  | 'chiffchaff'
  | 'wren'
  | 'song-thrush'
  | 'blue-tit'
  | 'tawny-owl'
  | 'skylark'
  | 'meadow-pipit'
  | 'curlew'
  | 'cuckoo'
  | 'yellowhammer'
  | 'reed-warbler'
  | 'sedge-warbler'
  | 'reed-bunting'
  | 'cettis-warbler';

/** How many recordings there are of each. */
export const PHRASES: Readonly<Record<Bird, number>> = {
  blackbird: 3,
  robin: 3,
  chiffchaff: 2,
  wren: 2,
  'song-thrush': 2,
  'blue-tit': 2,
  'tawny-owl': 2,
  skylark: 2,
  'meadow-pipit': 2,
  curlew: 2,
  cuckoo: 2,
  yellowhammer: 2,
  'reed-warbler': 2,
  'sedge-warbler': 2,
  'reed-bunting': 2,
  'cettis-warbler': 2,
};

/**
 * Who is singing in each place and season by day. In the wood most fall quiet after
 * midsummer, and the robin sings on all winter. Open country is silent by then,
 * but for Cetti's warbler in the fen. The cuckoo has gone by July.
 */
const SINGERS: Readonly<Record<Haunt, Readonly<Record<SeasonName, readonly Bird[]>>>> = {
  woodland: {
    spring: ['blackbird', 'robin', 'chiffchaff', 'wren', 'song-thrush', 'blue-tit'],
    summer: ['wren', 'chiffchaff'],
    autumn: ['robin'],
    winter: ['robin'],
  },
  moor: {
    spring: ['curlew', 'skylark', 'meadow-pipit', 'cuckoo'],
    summer: ['skylark', 'meadow-pipit'],
    autumn: [],
    winter: [],
  },
  downland: {
    spring: ['skylark', 'yellowhammer', 'meadow-pipit', 'blackbird', 'song-thrush'],
    summer: ['skylark', 'yellowhammer'],
    autumn: [],
    winter: [],
  },
  fen: {
    spring: ['reed-warbler', 'sedge-warbler', 'cuckoo', 'reed-bunting', 'cettis-warbler'],
    summer: ['reed-warbler', 'sedge-warbler', 'reed-bunting'],
    autumn: ['cettis-warbler'],
    winter: ['cettis-warbler'],
  },
  coast: {
    spring: ['skylark', 'meadow-pipit'],
    summer: ['skylark', 'meadow-pipit'],
    autumn: [],
    winter: [],
  },
};

/** The owl needs trees. */
const OWLS_IN: readonly Haunt[] = ['woodland', 'downland'];

/** Every bird that is ever heard in this place. */
export function birdsOf(haunt: Haunt): Bird[] {
  const birds = new Set(Object.values(SINGERS[haunt]).flat());
  if (OWLS_IN.includes(haunt)) birds.add('tawny-owl');
  return [...birds];
}

/** Seconds of quiet between one song and the next. */
const WAIT = { least: 2, most: 7 };
/** The year in the chrysalis takes under half a minute, so its birds wait less. */
const WAIT_IN_THE_YEAR = { least: 1, most: 2 };
/** At dawn one starts before the last has finished. */
const WAIT_AT_DAWN = { least: 0.25, most: 1.1 };
const DUSK = 0.4;

export interface BirdMoment {
  season: SeasonName;
  /** 0 in the night, 1 in full daylight. */
  light: number;
  /** True while the year is passing over the chrysalis. */
  yearPassing: boolean;
  /** How many are singing at once as it gets light, from none (0) to all of them (1). */
  chorus?: number;
}

export interface BirdCall {
  bird: Bird;
  /** Which recording, from 1. */
  phrase: number;
  /** 0 close by, 1 far off in the wood. */
  distance: number;
  /** Where its perch is, in radians round the clearing. */
  bearing: number;
}

export interface BirdRules {
  /** Call every frame. `seconds` says how long a recording is, or 0 while it is not ready. */
  next(
    now: number,
    moment: BirdMoment,
    seconds: (bird: Bird, phrase: number) => number,
  ): BirdCall | null;
}

export function createBirdRules(
  haunt: Haunt = 'woodland',
  random: () => number = Math.random,
): BirdRules {
  const singers = SINGERS[haunt];
  let quietUntil = 0;
  let last: Bird | null = null;
  let season: SeasonName | null = null;
  let owlDue = false;
  let chorusBegan = false;
  const lastPhrase = new Map<Bird, number>();
  /** Each bird keeps to its own perch, as a singing male does. */
  const perches = new Map<Bird, { bearing: number; distance: number }>();

  const between = (least: number, most: number) => least + random() * (most - least);

  return {
    next(now, moment, seconds) {
      const wait = moment.yearPassing ? WAIT_IN_THE_YEAR : WAIT;
      if (season !== moment.season) {
        // The birds of last season do not hold up the first of this one.
        season = moment.season;
        quietUntil = Math.min(quietUntil, now + between(0.5, 1.5));
      }

      const chorus = moment.chorus ?? 0;
      if (chorus > 0 && !chorusBegan) quietUntil = now;
      chorusBegan = chorus > 0;
      const night = moment.light < DUSK && chorus === 0;
      if (!night) owlDue = OWLS_IN.includes(haunt);
      // One owl a night, as it gets dark. The last night, before spring, is left to the dawn birds.
      if (night && moment.season === 'winter') owlDue = false;
      const owl = night && owlDue;
      if (night && !owl) return null;
      if (!owl && now < quietUntil) return null;

      const ready = (owl ? (['tawny-owl'] as const) : singers[chorus > 0 ? 'spring' : moment.season]).filter(
        (bird) => phrasesReady(bird, seconds).length > 0,
      );
      if (ready.length === 0) return null;
      const fresh = ready.filter((bird) => bird !== last);
      const bird = pick(fresh.length > 0 ? fresh : ready, random);

      const phrases = phrasesReady(bird, seconds);
      const unheard = phrases.filter((phrase) => phrase !== lastPhrase.get(bird));
      const phrase = pick(unheard.length > 0 ? unheard : phrases, random);

      let perch = perches.get(bird);
      if (!perch) {
        perch = { bearing: random() * Math.PI * 2, distance: between(0.15, 1) };
        perches.set(bird, perch);
      }
      if (owl) owlDue = false;
      last = bird;
      lastPhrase.set(bird, phrase);
      quietUntil =
        chorus > 0
          ? now + between(WAIT_AT_DAWN.least, WAIT_AT_DAWN.most) / chorus
          : now + seconds(bird, phrase) + between(wait.least, wait.most);
      return { bird, phrase, ...perch };
    },
  };
}

function phrasesReady(bird: Bird, seconds: (bird: Bird, phrase: number) => number): number[] {
  return Array.from({ length: PHRASES[bird] }, (_, i) => i + 1).filter(
    (phrase) => seconds(bird, phrase) > 0,
  );
}

function pick<T>(from: readonly T[], random: () => number): T {
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))];
}
