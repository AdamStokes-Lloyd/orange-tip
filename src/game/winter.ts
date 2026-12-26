// A caterpillar that lives through the winter awake. It feeds in the mild spells,
// where there is sun to warm it, and must be tucked into a tussock before each
// frost. By spring the cold is over, and a bird is watching instead. Pure rules:
// no Three.js and no page.

import type { WinterRules } from '../data/species';
import { ramp } from './seasons';
import type { CaterpillarState } from './simulation';
import { createSunlight, type Sunlight } from './sunlight';
import { createSwoop, type SwoopState } from './swoop';

export type WinterAct = 'autumn' | 'winter' | 'spring';

export interface WinterState {
  readonly act: WinterAct;
  /** 0 frozen, 100 as warm as can be. */
  readonly warmth: number;
  /** How much sun falls on it, from 0 to 1. */
  readonly sun: number;
  readonly light: Sunlight;
  /** Tucked into a tussock, out of the wind. */
  readonly sheltered: boolean;
  /** How far autumn, winter and spring have each come on, from 0 to 1. */
  readonly autumn: number;
  readonly cold: number;
  readonly spring: number;
  readonly spell: 'mild' | 'coming' | 'frost';
  /** How hard it is freezing now, from 0 to 1. The sun goes in as it comes. */
  readonly frost: number;
  readonly bird: Readonly<SwoopState>;
  readonly caughtBy: 'cold' | 'bird' | null;
}

export type WinterNews =
  | { type: 'act'; act: WinterAct }
  | { type: 'frost_coming' }
  /** The frost is over. `safe` if it never bit. */
  | { type: 'thaw'; safe: boolean }
  /** Warmth is running out. */
  | { type: 'chilled' }
  | { type: 'hurt'; by: 'cold' | 'bird' }
  | { type: 'bird_seen' }
  | { type: 'bird_missed' };

export interface Winter {
  readonly state: WinterState;
  /** How fast it can crawl and bite, from its slowest up to 1. */
  readonly pace: number;
  step(
    dt: number,
    caterpillar: Readonly<CaterpillarState>,
    hunted: boolean,
    tell: (news: WinterNews) => void,
  ): void;
  reset(seed: number): void;
}

/** Below this it is time to think about the sun. */
export const CHILLY = 34;
/** Seconds for one season to give way to the next. */
const TURN = 7;
/** Below this speed it counts as still. */
const STILL = 0.08;

export function createWinter(rules: WinterRules, reach: number, firstSeed: number): Winter {
  let light = createSunlight(rules.sunlight, reach, firstSeed);
  const bird = createSwoop({ first: 5, next: 8, circle: 3.4 });
  let act: WinterAct = 'autumn';
  let warmth = rules.start;
  let sun = 1;
  let sheltered = false;
  let autumn = 0.35;
  let cold = 0;
  let spring = 0;
  let warned = false;
  let caughtBy: 'cold' | 'bird' | null = null;
  let spell: WinterState['spell'] = 'mild';
  let spellLeft = rules.frosts.first;
  let frost = 0;
  let bitten = false;

  const actAt = (growth: number): WinterAct =>
    growth >= rules.springFrom ? 'spring' : growth >= rules.winterFrom ? 'winter' : 'autumn';
  const towards = (now: number, goal: number, dt: number) =>
    now + Math.max(-dt / TURN, Math.min(dt / TURN, goal - now));

  function drift(dt: number) {
    const { autumn: wide, winter: small } = rules.size;
    light.step(
      dt,
      (wide + (small - wide) * cold) * (1 - ramp(frost, 0, 0.8)),
      wide * 0.85 * (1 - ramp(cold, 0, 0.8)),
      ramp(spring, 0.1, 1),
    );
  }

  /** Mild weather, then a warning as the sun goes in, and then the frost itself. */
  function turnWeather(dt: number, tell: (news: WinterNews) => void) {
    if (act !== 'winter' && spell !== 'frost') spell = 'mild';
    const { mild, coming, lasts } = rules.frosts;
    frost = Math.max(0, Math.min(1, spell === 'mild' ? frost - dt / 2.5 : frost + dt / coming));
    if (act !== 'winter' && spell === 'mild') return;
    spellLeft -= dt;
    if (spellLeft > 0) return;
    if (spell === 'mild') {
      spell = 'coming';
      spellLeft = coming;
      bitten = false;
      tell({ type: 'frost_coming' });
    } else if (spell === 'coming') {
      spell = 'frost';
      spellLeft = lasts;
    } else {
      spell = 'mild';
      spellLeft = mild;
      tell({ type: 'thaw', safe: !bitten });
      bitten = false;
    }
  }
  drift(0);

  const state: WinterState = {
    get act() {
      return act;
    },
    get warmth() {
      return warmth;
    },
    get sun() {
      return sun;
    },
    get light() {
      return light;
    },
    get sheltered() {
      return sheltered;
    },
    get autumn() {
      return autumn;
    },
    get cold() {
      return cold;
    },
    get spring() {
      return spring;
    },
    get spell() {
      return spell;
    },
    get frost() {
      return frost;
    },
    bird: bird.state,
    get caughtBy() {
      return caughtBy;
    },
  };

  return {
    state,
    get pace() {
      return rules.slowest + (1 - rules.slowest) * ramp(warmth, 4, 46);
    },
    step(dt, caterpillar, hunted, tell) {
      const next = actAt(caterpillar.growth);
      if (next !== act) {
        act = next;
        tell({ type: 'act', act });
      }
      autumn = towards(autumn, act === 'autumn' ? 0.35 + 0.65 * ramp(caterpillar.growth, 4, rules.winterFrom) : act === 'winter' ? 0.5 : 0, dt);
      cold = towards(cold, act === 'winter' ? 1 : 0, dt);
      spring = towards(spring, act === 'spring' ? 1 : 0, dt);
      if (hunted) turnWeather(dt, tell);
      drift(dt);

      sun = light.at(caterpillar.x, caterpillar.z);
      sheltered = caterpillar.inShelter;
      if (!hunted) return;

      const { mild, winter, frost: bite } = rules.shade;
      const usual = mild + (winter - mild) * cold;
      // Each frost bites only once.
      const shade = bitten ? usual : usual + (bite - usual) * ramp(frost, 0.6, 1);
      if (sheltered && sun < 0.5) {
        // Out of the wind it hardly cools, and curled up it even warms a little.
        if (caterpillar.isHidden) warmth = Math.max(warmth, Math.min(rules.huddle, warmth + 5 * dt));
        else warmth -= shade * 0.3 * dt;
      } else warmth += (rules.sun * sun - shade * (1 - sun)) * dt;
      warmth = Math.max(0, Math.min(100, warmth));

      if (warmth >= CHILLY + 12) warned = false;
      else if (warmth < CHILLY && !warned) {
        warned = true;
        tell({ type: 'chilled' });
      }
      if (warmth <= 0 && caterpillar.graceTimer <= 0) {
        warmth = rules.afterFrost;
        caughtBy = 'cold';
        bitten = true;
        tell({ type: 'hurt', by: 'cold' });
      }

      const still = caterpillar.isHiding && caterpillar.speed < STILL;
      const out = spring > 0.8 && caterpillar.graceTimer <= 0;
      const seen = out && !caterpillar.isHidden && !(still && caterpillar.isBlending);
      bird.step(dt, caterpillar, seen, (outcome) => {
        if (outcome === 'noticed') tell({ type: 'bird_seen' });
        else if (outcome === 'dodged') tell({ type: 'bird_missed' });
        else {
          caughtBy = 'bird';
          tell({ type: 'hurt', by: 'bird' });
        }
      });
    },
    reset(seed) {
      light = createSunlight(rules.sunlight, reach, seed);
      bird.reset();
      act = 'autumn';
      warmth = rules.start;
      sun = 1;
      sheltered = false;
      autumn = 0.35;
      cold = spring = 0;
      warned = false;
      caughtBy = null;
      spell = 'mild';
      spellLeft = rules.frosts.first;
      frost = 0;
      bitten = false;
      drift(0);
    },
  };
}
