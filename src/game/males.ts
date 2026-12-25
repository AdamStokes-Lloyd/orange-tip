// Male Orange-tips patrolling the clearing for company and colour. They turn
// aside to look at the player now and then, and never affect the outcome.

import type { FlowerState } from './flight';

export interface MaleState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  turnRate: number;
  /** Begin folding the wings and extending the legs on final approach. */
  landing: number;
  targetId: string | null;
  /** Only set once his feet reach the bloom. */
  feedingAt: string | null;
}

const PATROL_SPEED = 2.7;
const TURN_SPEED = 2.4;
const NOTICE_RADIUS = 4;
/** Kept clear around a female at rest. */
const RESPECT_RADIUS = 4.5;
const INTEREST_TIME = 2.6;
const BOREDOM_TIME = 11;

export interface Males {
  readonly states: readonly Readonly<MaleState>[];
  /** They only turn aside to see her while she is on the wing. */
  update(dt: number, female: Readonly<{ x: number; z: number }>, onTheWing: boolean): void;
}

export function createMales(
  count: number,
  gladeRadius: number,
  rand: () => number,
  flowers: readonly Readonly<FlowerState>[],
): Males {
  const patrols = Array.from({ length: count }, (_, i) => {
    const angle = ((i + rand() * 0.6) / Math.max(1, count)) * Math.PI * 2;
    const radius = gladeRadius * (0.4 + rand() * 0.35);
    return {
      state: {
        x: Math.cos(angle) * radius,
        y: 2.6,
        z: Math.sin(angle) * radius,
        yaw: rand() * Math.PI * 2,
        turnRate: 0,
        landing: 0,
        targetId: null as string | null,
        feedingAt: null as string | null,
      },
      /** Males work round the woodland edge, each his own way. */
      way: i % 2 ? 1 : -1,
      goalX: 0,
      goalZ: 0,
      goalY: 2.6,
      visit: null as Readonly<FlowerState> | null,
      wait: 3 + i * 6 + 2 * rand(),
      sip: 0,
      lift: 0,
      interest: 0,
      boredom: 4 + rand() * 5,
      phase: rand() * 6,
    };
  });

  function chooseNext(patrol: (typeof patrols)[number]) {
    const { state } = patrol;
    const angle = Math.atan2(state.z, state.x) + patrol.way * (0.5 + rand() * 0.7);
    const radius = gladeRadius * (0.35 + rand() * 0.5);
    patrol.goalX = Math.cos(angle) * radius;
    patrol.goalZ = Math.sin(angle) * radius;
    patrol.goalY = 2.2 + rand() * 1.2;
  }
  patrols.forEach(chooseNext);

  type Patrol = (typeof patrols)[number];
  function seekNectar(p: Patrol, female: Readonly<{ x: number; z: number }>) {
    const { state } = p;
    let best = 9;
    for (const flower of flowers) {
      if (flower.nectar <= 0 || patrols.some(other => other.visit === flower)) continue;
      if (Math.hypot(flower.x - female.x, flower.z - female.z) < RESPECT_RADIUS) continue;
      const dx = flower.x - state.x;
      const dz = flower.z - state.z;
      const range = Math.hypot(dx, dz);
      // Prefer a bloom along the patrol route, with room to turn and descend.
      const ahead = dx * Math.sin(state.yaw) - dz * Math.cos(state.yaw);
      const score = range - 0.4 * ahead;
      if (range > 1.6 && range < 8 && score < best) {
        best = score;
        p.visit = flower;
      }
    }
    p.wait = 2;
    p.sip = 5 + rand() * 3;
  }

  function visitFlower(p: Patrol, flower: Readonly<FlowerState>, dt: number) {
    const { state } = p;
    if (state.feedingAt !== null) {
      p.sip -= dt;
      return;
    }
    const dx = flower.x - state.x;
    const dz = flower.z - state.z;
    const range = Math.hypot(dx, dz);
    // Turn broadside to the clearing as he alights. Keep the angle continuous
    // across the wrap and choose the nearer of the two possible headings.
    const bearing = Math.atan2(dx, -dz);
    const tangent = Math.atan2(flower.z, flower.x);
    const side = Math.cos(tangent - bearing) < 0 ? tangent + Math.PI : tangent;
    const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const yaw = bearing + turn(side - bearing) * Math.max(0, 1 - range / 1.8);
    const off = turn(yaw - state.yaw);
    state.turnRate = Math.max(-TURN_SPEED, Math.min(TURN_SPEED, 6 * off));
    state.yaw += state.turnRate * dt;
    const speed = PATROL_SPEED * Math.max(0.12, Math.cos(bearing - state.yaw));
    const advance = Math.min(dt * 4, dt * speed / Math.max(range, 0.001));
    state.x += dx * advance;
    state.z += dz * advance;
    const height = flower.top + Math.min(0.7, range * 0.36);
    state.y += (height - state.y) * (1 - Math.exp(-6 * dt));
    state.targetId = flower.id;
    state.landing = 0.85 * Math.max(0, 1 - range / 0.48);
    if (range < 0.015 && Math.abs(off) < 0.06) {
      state.x = flower.x;
      state.y = flower.top;
      state.z = flower.z;
      state.turnRate = 0;
      state.landing = 1;
      state.feedingAt = flower.id;
    }
  }

  return {
    states: patrols.map((patrol) => patrol.state),
    update(dt, female, onTheWing) {
      for (const patrol of patrols) {
        const { state } = patrol;
        patrol.phase += dt;
        patrol.boredom = Math.max(0, patrol.boredom - dt);
        const awayX = state.x - female.x;
        const awayZ = state.z - female.z;
        const away = Math.max(0.01, Math.hypot(awayX, awayZ));
        patrol.wait -= dt;
        if (!patrol.visit && patrol.wait <= 0 && patrol.interest <= 0) {
          seekNectar(patrol, female);
        }
        if (patrol.visit) {
          const flower = patrol.visit;
          const clearance = onTheWing ? 1.9 : RESPECT_RADIUS;
          if (patrol.sip > 0 && flower.nectar > 0 &&
              Math.hypot(female.x - flower.x, female.z - flower.z) > clearance &&
              (onTheWing || away >= RESPECT_RADIUS)) {
            visitFlower(patrol, flower, dt);
            continue;
          }
          // The player always has priority, including during her approach.
          patrol.visit = null;
          state.targetId = null;
          state.landing = 0;
          patrol.lift = state.feedingAt !== null ? 1 : 0;
          state.feedingAt = null;
          patrol.wait = 13 + 10 * rand();
          patrol.boredom = 4;
          chooseNext(patrol);
        }
        if (onTheWing && away < NOTICE_RADIUS && patrol.boredom === 0) {
          patrol.interest = INTEREST_TIME;
          patrol.boredom = BOREDOM_TIME;
        }
        if (patrol.interest > 0 && onTheWing) {
          patrol.interest -= dt;
          // Circle beside her rather than flying through her.
          patrol.goalX = female.x + Math.cos(patrol.phase * 2.4) * 1.5;
          patrol.goalZ = female.z + Math.sin(patrol.phase * 2.4) * 1.5;
          if (patrol.interest <= 0) chooseNext(patrol);
        } else if (Math.hypot(patrol.goalX - state.x, patrol.goalZ - state.z) < 1.4) {
          chooseNext(patrol);
        }

        if (!onTheWing && away < RESPECT_RADIUS) {
          patrol.interest = 0;
          patrol.goalX = female.x + (awayX / away) * RESPECT_RADIUS * 1.6;
          patrol.goalZ = female.z + (awayZ / away) * RESPECT_RADIUS * 1.6;
        }

        const bearing = Math.atan2(patrol.goalX - state.x, state.z - patrol.goalZ);
        const off = Math.atan2(Math.sin(bearing - state.yaw), Math.cos(bearing - state.yaw));
        // Orange-tips never fly quite straight.
        const wander = Math.sin(patrol.phase * 3.1) * 0.9 + Math.sin(patrol.phase * 5.3) * 0.6;
        const turn = Math.max(-1, Math.min(1, off * 1.6)) * TURN_SPEED + wander;
        state.turnRate += (turn - state.turnRate) * (1 - Math.exp(-6 * dt));
        state.yaw += state.turnRate * dt;
        // Rise clear of the petals before gathering forward speed.
        const speed = PATROL_SPEED * (1 - 0.8 * patrol.lift);
        state.x += Math.sin(state.yaw) * speed * dt;
        state.z -= Math.cos(state.yaw) * speed * dt;
        const height = patrol.goalY + Math.sin(patrol.phase * 2.2) * 0.3;
        state.y += (height - state.y) * (1 - Math.exp(-1.6 * dt)) + 1.8 * patrol.lift * dt;
        patrol.lift = Math.max(0, patrol.lift - dt / 0.45);
      }
    },
  };
}
