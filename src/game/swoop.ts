// The birds that hunt by sight once the sun is up. One circles where it has seen
// something move, and then drops on it. Pure rules: no Three.js and no page.

export interface SwoopState {
  state: 'away' | 'circling' | 'diving' | 'leaving';
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 0 when it first sees something, 1 when it drops. */
  progress: number;
}

export interface Swoop {
  readonly state: Readonly<SwoopState>;
  /** `seen` while there is something to hunt out in the open. */
  step(
    dt: number,
    target: Readonly<{ x: number; y: number; z: number }>,
    seen: boolean,
    report: (outcome: 'noticed' | 'hit' | 'dodged') => void,
  ): void;
  reset(): void;
}

/** From sunrise to the first one overhead, and between one and the next. */
export const FIRST_SWOOP = 2.4;
const NEXT_SWOOP = 2;
const CIRCLE_TIME = 2.4;
const DIVE_TIME = 0.55;
const LEAVE_TIME = 1.6;
const HIGH = 6.5;
const WIDE = 5;

/**
 * `first` is the wait before the first one overhead, `next` the wait between one
 * and the next, and `circle` how long it looks for before it drops.
 */
export function createSwoop({
  first = FIRST_SWOOP,
  next = NEXT_SWOOP,
  circle = CIRCLE_TIME,
} = {}): Swoop {
  const bird: SwoopState = { state: 'away', x: 0, y: HIGH, z: 0, yaw: 0, progress: 0 };
  let wait = first;
  let clock = 0;
  let bearing = 0;
  /** Where it was when it dived or turned away, and which way it faced. */
  let from = { x: 0, y: 0, z: 0, yaw: 0 };
  let hiddenFor = 0;

  function enter(state: SwoopState['state']) {
    bird.state = state;
    clock = 0;
  }

  function moveTo(x: number, y: number, z: number) {
    const dx = x - bird.x;
    const dz = z - bird.z;
    if (Math.hypot(dx, dz) > 1e-4) bird.yaw = Math.atan2(dx, -dz);
    bird.x = x;
    bird.y = y;
    bird.z = z;
  }

  return {
    state: bird,
    step(dt, target, seen, report) {
      clock += dt;
      switch (bird.state) {
        case 'away':
          bird.progress = 0;
          wait = seen ? wait - dt : Math.max(wait, NEXT_SWOOP * 0.5);
          if (wait > 0) return;
          bearing += 2.1;
          bird.x = target.x + Math.cos(bearing) * WIDE * 1.6;
          bird.z = target.z + Math.sin(bearing) * WIDE * 1.6;
          bird.y = target.y + HIGH;
          hiddenFor = 0;
          enter('circling');
          report('noticed');
          return;
        case 'circling': {
          const t = Math.min(1, clock / circle);
          bird.progress = t;
          hiddenFor = seen ? 0 : hiddenFor + dt;
          if (hiddenFor > 0.35) {
            wait = next;
            enter('leaving');
            from = { ...bird };
            report('dodged');
            return;
          }
          bearing += (1.5 + 0.9 * t) * dt;
          const wide = WIDE * (1.6 - 0.95 * t);
          moveTo(
            target.x + Math.cos(bearing) * wide,
            target.y + HIGH - 2.2 * t,
            target.z + Math.sin(bearing) * wide,
          );
          if (t < 1) return;
          from = { ...bird };
          enter('diving');
          return;
        }
        case 'diving': {
          const t = Math.min(1, clock / DIVE_TIME);
          moveTo(
            from.x + (target.x - from.x) * t,
            from.y + (target.y + 0.4 - from.y) * t * t,
            from.z + (target.z - from.z) * t,
          );
          if (t < 1) return;
          report(seen ? 'hit' : 'dodged');
          wait = next;
          from = { ...bird };
          enter('leaving');
          return;
        }
        case 'leaving': {
          // Straight on, and up and away.
          const t = Math.min(1, clock / LEAVE_TIME);
          const far = 13 * t;
          moveTo(
            from.x + Math.sin(from.yaw) * far,
            from.y + 7 * t * t,
            from.z - Math.cos(from.yaw) * far,
          );
          bird.progress = 0;
          if (t >= 1) enter('away');
        }
      }
    },
    reset() {
      wait = first;
      clock = 0;
      enter('away');
      bird.progress = 0;
    },
  };
}
