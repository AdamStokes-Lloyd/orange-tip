// Side winds that drift across the butterfly's path. One wing press at the right
// moment catches one. Pure rules: nothing here draws anything or touches the page.

export type WingSide = 'left' | 'right';

export interface GustState {
  /** Changes with every new gust, so the drawing knows when to start afresh. */
  id: number;
  active: boolean;
  x: number;
  z: number;
  /** The way the air is moving. */
  dirX: number;
  dirZ: number;
  /** The wing it will reach first. */
  side: WingSide;
  /** From far off (0) to close enough to catch (1). */
  approach: number;
  /** True while a press on the matching wing will catch it. */
  ripe: boolean;
}

export interface Flier {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  turnRate: number;
}

export type PressResult = 'clean' | 'caught' | 'wrong_wing' | 'empty';

export interface Gusts {
  readonly state: Readonly<GustState>;
  reset(): void;
  /**
   * Moves the air on. Returns true at the moment a gust slips by uncaught.
   * `haste` shortens or draws out the lull before the next one.
   */
  update(dt: number, flier: Readonly<Flier>, gladeRadius: number, haste?: number): boolean;
  press(side: WingSide): PressResult;
}

/** How long a new gust takes to reach a butterfly that keeps flying straight. */
const LEAD_TIME = 2.3;
/** How far to the side it starts. Near enough to be on a phone screen the whole way. */
const START_OFFSET = 5;
export const CATCH_RADIUS = 2.3;
export const CLEAN_RADIUS = 1.15;
/** A gust that only brushes past in less time than this is nobody's miss. */
const FAIR_WINDOW = 0.45;
/** Beyond this it is behind her or she has turned away. */
const LOST_RADIUS = 18;
const MAX_AGE = 5;
const FIRST_DELAY = 2;
/** How fast it may slide to stay on course for her while she curves or changes speed. */
const KEEP_UP_SPEED = 4.5;
/** Turned further than this from where it was aimed, and the side would be wrong. */
const MAX_COURSE_CHANGE = 1.2;

export function createGusts(rand: () => number): Gusts {
  const state: GustState = {
    id: 0,
    active: false,
    x: 0,
    z: 0,
    dirX: 1,
    dirZ: 0,
    side: 'left',
    approach: 0,
    ripe: false,
  };
  let wait = FIRST_DELAY;
  let age = 0;
  let distance = Infinity;
  let ripeFor = 0;
  let aimedYaw = 0;
  let sameSideRun = 0;

  function rest(seconds: number) {
    state.active = false;
    state.ripe = false;
    state.approach = 0;
    wait = seconds;
  }

  function begin(flier: Readonly<Flier>, gladeRadius: number) {
    const aheadX = Math.sin(flier.yaw);
    const aheadZ = -Math.cos(flier.yaw);
    const meetX = flier.x + aheadX * flier.speed * LEAD_TIME;
    const meetZ = flier.z + aheadZ * flier.speed * LEAD_TIME;
    // Heading for the edge. She is about to turn, so wait for that.
    if (Math.hypot(meetX, meetZ) > gladeRadius - 1.6) return;

    let side: WingSide = rand() < 0.5 ? 'left' : 'right';
    if (side === state.side && ++sameSideRun >= 2) {
      side = side === 'left' ? 'right' : 'left';
    }
    if (side !== state.side) sameSideRun = 0;
    const sign = side === 'left' ? -1 : 1;
    // Across her path, leaning a little with or against her.
    const lean = (rand() - 0.4) * 0.5;
    state.dirX = Math.cos(flier.yaw) * -sign * Math.cos(lean) + aheadX * Math.sin(lean);
    state.dirZ = Math.sin(flier.yaw) * -sign * Math.cos(lean) + aheadZ * Math.sin(lean);
    state.x = meetX - state.dirX * START_OFFSET;
    state.z = meetZ - state.dirZ * START_OFFSET;
    state.side = side;
    state.id += 1;
    state.active = true;
    state.ripe = false;
    state.approach = 0;
    age = 0;
    ripeFor = 0;
    aimedYaw = flier.yaw;
    distance = Infinity;
  }

  return {
    state,
    reset() {
      rest(FIRST_DELAY);
      sameSideRun = 0;
    },
    update(dt, flier, gladeRadius, haste = 1) {
      if (!state.active) {
        wait -= dt * haste;
        // A gust aimed at a tight turn or a landing would never arrive.
        if (wait <= 0 && flier.speed > 1.5 && Math.abs(flier.turnRate) < 0.8) {
          begin(flier, gladeRadius);
        }
        return false;
      }

      age += dt;
      const pace = START_OFFSET / LEAD_TIME;
      state.x += state.dirX * pace * dt;
      state.z += state.dirZ * pace * dt;
      if (age < LEAD_TIME) {
        const aheadX = Math.sin(flier.yaw);
        const aheadZ = -Math.cos(flier.yaw);
        const left = LEAD_TIME - age;
        const lead = flier.speed * left;
        const offX = flier.x + aheadX * lead - state.dirX * pace * left - state.x;
        const offZ = flier.z + aheadZ * lead - state.dirZ * pace * left - state.z;
        const off = Math.hypot(offX, offZ);
        const shift = Math.min(1, dt * 3, (KEEP_UP_SPEED * dt) / Math.max(off, 1e-6));
        state.x += offX * shift;
        state.z += offZ * shift;
      }
      const previous = distance;
      distance = Math.hypot(state.x - flier.x, state.z - flier.z);
      const passing = distance > previous;
      state.approach = Math.max(
        state.approach,
        Math.min(1, Math.max(0, 1 - (distance - CATCH_RADIUS) / 7)),
      );

      const wasRipe = state.ripe;
      state.ripe = distance <= (passing ? CLEAN_RADIUS * 1.4 : CATCH_RADIUS);
      if (state.ripe) ripeFor += dt;
      if (wasRipe && !state.ripe) {
        rest(1.3 + rand() * 1.5);
        return ripeFor >= FAIR_WINDOW;
      }
      const course = Math.abs(
        Math.atan2(Math.sin(flier.yaw - aimedYaw), Math.cos(flier.yaw - aimedYaw)),
      );
      if (
        age > MAX_AGE ||
        distance > LOST_RADIUS ||
        (!state.ripe && course > MAX_COURSE_CHANGE)
      ) {
        rest(0.2 + rand() * 0.6);
      }
      return false;
    },
    press(side) {
      if (!state.active || !state.ripe) return 'empty';
      if (side !== state.side) return 'wrong_wing';
      const clean = distance <= CLEAN_RADIUS;
      // Soon enough that the next one can be caught before this glide ends.
      rest(0.5 + rand() * 1.6);
      return clean ? 'clean' : 'caught';
    },
  };
}
