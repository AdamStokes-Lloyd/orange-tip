// The Swallowtail caterpillar's horn: when it is big enough to have one worth
// raising, how long it stays out, and how long before it can be raised again.
// Pure rules: no Three.js and no page.

import type { HornRules } from '../data/species';

export interface HornState {
  /** False while the caterpillar is small, and lies still instead. */
  grown: boolean;
  /** Seconds it will stay out, or 0 while it is tucked away. */
  out: number;
  /** Seconds before it can be raised again, or 0 when it is ready. */
  rest: number;
}

export interface Horn {
  readonly state: Readonly<HornState>;
  reset(): void;
  /** `held` is the button. The horn comes out on the press, however long that lasts. */
  step(dt: number, held: boolean, instar: number): 'raised' | 'tired' | null;
}

export function createHorn(rules: HornRules): Horn {
  const state: HornState = { grown: false, out: 0, rest: 0 };
  let wasHeld = false;

  return {
    state,
    reset() {
      Object.assign(state, { grown: false, out: 0, rest: 0 });
      wasHeld = false;
    },
    step(dt, held, instar) {
      // A button already held through the moult was held to lie still.
      const pressed = held && !wasHeld;
      wasHeld = held;
      state.grown = instar >= rules.fromInstar;

      if (state.out > 0) {
        state.out = Math.max(0, state.out - dt);
        if (state.out === 0) state.rest = rules.rest;
        return null;
      }
      state.rest = Math.max(0, state.rest - dt);
      if (!state.grown || !pressed) return null;
      if (state.rest > 0) return 'tired';
      state.out = rules.out;
      return 'raised';
    },
  };
}
