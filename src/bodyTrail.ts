// The path the head has taken, which the rest of the body follows: over the
// ground, up and down a stem that sways, and through the air rolled in a ring.

import { Vector3 } from 'three';
import type { Posture } from './game/nightSimulation';
import { placeOnStem, type GrassStem, type Grip } from './game/stems';

/** How far the head moves before we store another point on its path. */
const TRAIL_STEP = 0.045;
/** How far either side of a bend the body starts to round it off, at full scale 1. */
const BRIDGE = 0.55;
const BRIDGE_SAMPLES = 5;
/** The gap left between head and tail when it is rolled up. */
const RING_GAP = 1.12;
/** How far its side is from the ground when it lies on it, at full scale 1. */
const LYING_HEIGHT = 0.2;

interface Step {
  at: Vector3;
  /** The way its back faces there. */
  normal: Vector3;
  /** The hold it had on a stem there. The point moves as the stem does. */
  grip: Grip | null;
}

export interface Hold {
  posture: Readonly<Posture>;
  stems: readonly GrassStem[];
}

export interface BodyTrail {
  /** Lays a gently curved path behind the head, `length` long. */
  reset(x: number, z: number, length: number): void;
  /** The head has moved here. `hold` is for one that climbs. */
  follow(
    head: Readonly<{ x: number; y: number; z: number; yaw: number }>,
    scale: number,
    bodyLength: number,
    hold?: Hold | null,
  ): void;
  /** The path itself, this far behind the head. */
  at(distance: number, target: Vector3): void;
  /** Where the body is, this far behind the head: it cuts the corners of its path. */
  along(distance: number, target: Vector3): void;
  /** The way its back faces, this far behind the head. */
  normal(distance: number, target: Vector3): void;
}

export function createBodyTrail(): BodyTrail {
  const steps: Step[] = [];
  const head = new Vector3();
  const headNormal = new Vector3(0, 1, 0);
  const sample = new Vector3();
  const sum = new Vector3();
  const centre = new Vector3();
  const out = new Vector3();
  let scale = 1;
  let climber = false;
  let curl = 0;
  let tumble = 0;
  let yaw = 0;
  let radius = 1;
  let lying = 0;
  /** The highest that any part of the body is. */
  let raised = 0;

  function reset(x: number, z: number, length: number) {
    head.set(x, 0, z);
    headNormal.set(0, 1, 0);
    curl = lying = raised = 0;
    climber = false;
    steps.length = 0;
    const count = Math.max(12, Math.round(length / TRAIL_STEP));
    let lastBend = 0;
    let depth = z;
    for (let i = 1; i <= count; i++) {
      const bend = Math.sin((i / count) * Math.PI) * 0.16;
      depth += Math.sqrt(TRAIL_STEP ** 2 - (bend - lastBend) ** 2);
      steps.push({ at: new Vector3(x + bend, 0, depth), normal: new Vector3(0, 1, 0), grip: null });
      lastBend = bend;
    }
    steps.reverse();
  }

  function follow(
    now: Readonly<{ x: number; y: number; z: number; yaw: number }>,
    bodyScale: number,
    bodyLength: number,
    hold?: Hold | null,
  ) {
    scale = bodyScale;
    yaw = now.yaw;
    climber = !!hold;
    const posture = hold?.posture;
    const wasFalling = curl > 0;
    curl = posture?.curl ?? 0;
    tumble = posture?.tumble ?? 0;
    lying = posture?.lying ?? 0;
    radius = (bodyLength * RING_GAP) / (2 * Math.PI);
    if (curl > 0) {
      // It falls all in one piece, and lets go of everything.
      sample.set(now.x, now.y, now.z).sub(head);
      for (const step of steps) {
        step.at.add(sample);
        step.grip = null;
      }
      head.set(now.x, now.y, now.z);
      return;
    }
    head.set(now.x, now.y, now.z);
    if (posture) headNormal.set(posture.normal.x, posture.normal.y, posture.normal.z);
    if (wasFalling) layRing(bodyLength);
    if (lying > 0 || wasFalling) {
      settle();
      return;
    }
    if (hold) {
      for (const step of steps) {
        if (step.grip) placeOnStem(hold.stems[step.grip.stem], step.grip, step.at, step.normal);
      }
    }
    record(posture?.grip ?? null);
    const keep = Math.ceil((bodyLength * 1.45) / TRAIL_STEP) + 16;
    if (steps.length > keep) steps.splice(0, steps.length - keep);
    if (!climber) return;
    raised = head.y;
    const used = Math.ceil(bodyLength / TRAIL_STEP) + 1;
    for (let i = Math.max(0, steps.length - used); i < steps.length; i++) {
      raised = Math.max(raised, steps[i].at.y);
    }
  }

  function record(grip: Grip | null) {
    let last = steps[steps.length - 1];
    let distance = last.at.distanceTo(head);
    while (distance >= TRAIL_STEP) {
      const t = TRAIL_STEP / distance;
      last = {
        at: last.at.clone().lerp(head, t),
        normal: last.normal.clone().lerp(headNormal, t),
        grip: grip && last.grip?.stem === grip.stem ? between(last.grip, grip, t) : null,
      };
      steps.push(last);
      distance = last.at.distanceTo(head);
    }
    // It has just taken hold, on its way up from the ground.
    if (grip && !last.grip) last.grip = { ...grip, height: grip.height - distance };
  }

  /** The ring it is lying in becomes the path it has just come along. */
  function layRing(bodyLength: number) {
    const count = Math.ceil((bodyLength * 1.45) / TRAIL_STEP);
    steps.length = 0;
    const turn = tumble;
    tumble = 0;
    for (let i = count; i >= 1; i--) {
      const at = new Vector3();
      ringPoint(i * TRAIL_STEP, at);
      steps.push({ at, normal: new Vector3(), grip: null });
    }
    tumble = turn;
  }

  /** On its side in the ring, and rolling back on to its feet as `lying` falls. */
  function settle() {
    ringCentre(0);
    raised = LYING_HEIGHT * scale * lying;
    for (const step of steps) {
      out.subVectors(step.at, centre).setY(0).normalize();
      step.normal.set(out.x * lying, 1 - lying, out.z * lying).normalize();
      step.at.y = raised;
    }
    out.subVectors(head, centre).setY(0).normalize();
    headNormal.set(out.x * lying, 1 - lying, out.z * lying).normalize();
    head.y = raised;
  }

  function ringCentre(roll: number) {
    const flat = Math.cos(roll) * radius;
    centre.set(
      head.x + Math.cos(yaw) * flat,
      // It rolls over the top of its head, so it never dips under the ground.
      head.y - Math.sin(roll) * radius,
      head.z + Math.sin(yaw) * flat,
    );
  }

  /** Round the ring from the head, with the belly inside. */
  function ringPoint(distance: number, target: Vector3) {
    ringCentre(tumble);
    const angle = distance / radius;
    out.subVectors(head, centre).multiplyScalar(Math.cos(angle));
    const back = Math.sin(angle) * radius;
    target.set(
      centre.x + out.x - Math.sin(yaw) * back,
      centre.y + out.y,
      centre.z + out.z + Math.cos(yaw) * back,
    );
  }

  /** Finds the two stored points either side of this distance, and how far between them it is. */
  function find(distance: number): { near: Step | null; far: Step; t: number } {
    // Only the span to the newest point is partial. All previous spans are
    // TRAIL_STEP long, so each joint can sample the path in constant time.
    const last = steps.length - 1;
    const firstSpan = head.distanceTo(steps[last].at);
    if (distance <= firstSpan) {
      return { near: null, far: steps[last], t: firstSpan > 0 ? distance / firstSpan : 0 };
    }
    const spans = (distance - firstSpan) / TRAIL_STEP;
    const whole = Math.floor(spans);
    const index = last - whole;
    if (index <= 0) return { near: steps[0], far: steps[0], t: 0 };
    return { near: steps[index], far: steps[index - 1], t: spans - whole };
  }

  function at(distance: number, target: Vector3) {
    const { near, far, t } = find(distance);
    target.lerpVectors(near ? near.at : head, far.at, t);
    if (curl <= 0) return;
    ringPoint(distance, sample);
    target.lerp(sample, curl);
  }

  function normalAt(distance: number, target: Vector3) {
    const { near, far, t } = find(distance);
    target.lerpVectors(near ? near.normal : headNormal, far.normal, t);
    if (curl <= 0) return;
    ringPoint(distance, sample);
    target.lerp(sample.sub(centre).normalize(), curl);
  }

  /**
   * On the way up the stem, the body cuts the corner as a real one does: it
   * bridges the bend instead of being pressed into it.
   */
  function bridge(distance: number) {
    if (!climber) return Math.min(BRIDGE * scale * Math.min(1, head.y / 0.4), distance);
    if (curl > 0 || lying > 0) return 0;
    // The corner is at the foot of the stem. Higher up it is close to the stem.
    at(distance, sample);
    const height = Math.max(0, Math.min(1, (sample.y - 0.6) / 0.7));
    const corner = 1 - 0.8 * height * height * (3 - 2 * height);
    return Math.min(BRIDGE * scale * corner * Math.min(1, raised / 0.4), distance);
  }

  function average(
    distance: number,
    target: Vector3,
    read: (distance: number, target: Vector3) => void,
  ) {
    const reach = bridge(distance);
    if (reach < 0.001) return read(distance, target);
    sum.set(0, 0, 0);
    for (let i = -BRIDGE_SAMPLES; i <= BRIDGE_SAMPLES; i++) {
      read(distance + (reach * i) / BRIDGE_SAMPLES, target);
      sum.add(target);
    }
    target.copy(sum).divideScalar(2 * BRIDGE_SAMPLES + 1);
  }

  return {
    reset,
    follow,
    at,
    along: (distance, target) => average(distance, target, at),
    normal: (distance, target) => average(distance, target, normalAt),
  };
}

function between(a: Readonly<Grip>, b: Readonly<Grip>, t: number): Grip {
  const turn = Math.atan2(Math.sin(b.side - a.side), Math.cos(b.side - a.side));
  return {
    stem: b.stem,
    height: a.height + (b.height - a.height) * t,
    side: a.side + turn * t,
    out: a.out + (b.out - a.out) * t,
  };
}
