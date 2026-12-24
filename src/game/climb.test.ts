import { describe, expect, it } from 'vitest';
import { planClimb, type ClimbPoint } from './climb';

const stem = { side: 0, x: 6, z: -4, radius: 0.7, solidRadius: 0.16 };
const TOP = 1.5;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Every side it could arrive from, straight on and at glancing angles. */
function* arrivals() {
  for (let k = 0; k < 24; k++) {
    for (const slant of [-1.4, -0.7, 0, 0.7, 1.4]) {
      for (const far of [0.45, 0.7]) {
        const angle = (k / 24) * Math.PI * 2;
        const x = stem.x + Math.cos(angle) * far;
        const z = stem.z + Math.sin(angle) * far;
        const inward = Math.atan2(stem.x - x, -(stem.z - z));
        yield { x, z, yaw: inward + slant, angle, slant };
      }
    }
  }
}

describe('the climb', () => {
  it('starts where the caterpillar is and ends upright at the top, facing the bark', () => {
    for (const start of arrivals()) {
      const climb = planClimb(stem, start, TOP);
      const at: ClimbPoint = { x: 0, y: 0, z: 0, yaw: 0 };
      climb.at(0, at);
      expect(at.x).toBeCloseTo(start.x, 6);
      expect(at.y).toBe(0);
      expect(at.z).toBeCloseTo(start.z, 6);
      expect(wrap(at.yaw - start.yaw)).toBeCloseTo(0, 6);
      climb.at(climb.length, at);
      expect(at.y).toBeCloseTo(TOP, 6);
      expect(Math.hypot(at.x - stem.x, at.z - stem.z)).toBeCloseTo(stem.solidRadius, 6);
      const inward = Math.atan2(stem.x - at.x, -(stem.z - at.z));
      expect(wrap(at.yaw - inward)).toBeCloseTo(0, 6);
    }
  });

  it('never turns a sharp corner, so the body behind it cannot crease', () => {
    const step = 0.05;
    for (const start of arrivals()) {
      const climb = planClimb(stem, start, TOP);
      const from: ClimbPoint = { x: 0, y: 0, z: 0, yaw: 0 };
      const mid = { ...from };
      const to = { ...from };
      for (let s = 0; s + 2 * step < climb.length; s += step / 2) {
        climb.at(s, from);
        climb.at(s + step, mid);
        climb.at(s + 2 * step, to);
        const a = [mid.x - from.x, mid.y - from.y, mid.z - from.z];
        const b = [to.x - mid.x, to.y - mid.y, to.z - mid.z];
        const cos =
          (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
        // The old path turned a full right angle (1.57) at one point.
        const most = Math.abs(start.slant) > 1 ? 0.75 : 0.45;
        expect(Math.acos(Math.min(1, cos))).toBeLessThan(most);
      }
    }
  });

  it('can move the very caterpillar it was planned from', () => {
    for (const start of arrivals()) {
      const larva = { ...start, y: 0 };
      const climb = planClimb(stem, larva, TOP);
      const before = { ...larva };
      for (let i = 0; i <= 100; i++) climb.at((climb.length * i) / 100, larva);
      climb.at(0, larva);
      expect(larva.yaw).toBeCloseTo(before.yaw, 6);
      expect(larva.x).toBeCloseTo(before.x, 6);
    }
  });

  it('goes up the side it arrived at, and keeps clear of the twig', () => {
    for (const start of arrivals()) {
      const { side } = planClimb(stem, start, TOP);
      expect(Math.abs(wrap(side - start.angle))).toBeLessThan(1.51);
      expect(Math.abs(wrap(side - Math.PI))).toBeGreaterThan(0.79);
    }
  });
});
