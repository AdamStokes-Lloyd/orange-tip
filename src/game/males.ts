// Male Orange-tips patrolling the clearing for company and colour. They turn
// aside to look at the player now and then, and never affect the outcome.

export interface MaleState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  turnRate: number;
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
      },
      /** Males work round the woodland edge, each his own way. */
      way: i % 2 ? 1 : -1,
      goalX: 0,
      goalZ: 0,
      goalY: 2.6,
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
        state.x += Math.sin(state.yaw) * PATROL_SPEED * dt;
        state.z -= Math.cos(state.yaw) * PATROL_SPEED * dt;
        const height = patrol.goalY + Math.sin(patrol.phase * 2.2) * 0.3;
        state.y += (height - state.y) * (1 - Math.exp(-1.6 * dt));
      }
    },
  };
}
