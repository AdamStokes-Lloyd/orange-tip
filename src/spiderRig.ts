// Bends the legs of a stretch-spider. Each leg has a hip and a knee, and is told
// only where its foot should be: on the stem, on the ground, or up in the air.
// While it runs, a foot that is down moves back exactly as fast as the body moves
// on, so the steps always match the distance it covers.

import { type Bone, Matrix4, type Object3D, Quaternion, Sphere, SkinnedMesh, Vector3 } from 'three';
import type { Spider } from './game/spiders';

// Everything here is in the spider's own directions, as in Blender: x to its
// right, y the way it faces, and z away from what it stands on. That lies this
// far below the middle of its body, whether it is the ground or a stem.
const FLOOR = -0.12;

type Spot = readonly [x: number, y: number, z: number];
/** Where the feet of the right-hand legs go, front to back. */
type Pose = readonly [Spot, Spot, Spot, Spot];

const STAND: Pose = [[0.34, 0.74, FLOOR], [0.53, 0.46, FLOOR], [0.28, 0.02, FLOOR], [0.4, -0.42, FLOOR]];
/** Running up or down a stem. */
const CLIMB: Pose = [[0.03, 0.66, FLOOR], [0.035, 0.42, FLOOR], [0.035, -0.02, FLOOR], [0.03, -0.42, FLOOR]];
/** Four legs forward and four back, in line with the stem. */
const STRETCH: Pose = [[0.014, 1.06, FLOOR], [0.03, 0.915, FLOOR], [0.03, -0.325, FLOOR], [0.016, -0.68, FLOOR]];
/** Woken: the front legs open out, and the back ones hold on. */
const SPREAD: Pose = [[0.36, 0.78, 0.1], [0.5, 0.4, 0.02], [0.05, -0.1, FLOOR], [0.045, -0.5, FLOOR]];
const REAR: Pose = [[0.34, 0.58, 0.86], [0.56, 0.46, 0.62], [0.27, 0.04, FLOOR], [0.4, -0.36, FLOOR]];
const LEAP: Pose = [[0.2, 0.92, 0.02], [0.36, 0.7, 0], [0.32, -0.16, -0.08], [0.24, -0.62, -0.04]];
/** Front legs drawn in over its face. */
const FLINCH: Pose = [[0.13, 0.42, 0.24], [0.24, 0.36, 0.16], [0.33, -0.06, FLOOR], [0.36, -0.42, FLOOR]];

/** How far it runs while each foot steps once, and the share of that with the foot down. */
const CYCLE = 0.6;
const DOWN = 0.56;
const STEP_HIGH = 0.1;
/** Seconds that it shrinks from the horn before it is mostly legs again. */
export const FLINCHES = 0.3;
/** How high it carries its body on the ground: over the moss, where it can be seen. */
const TALL = 0.16;
/** Legs never quite straighten. */
const SLACK = 0.004;
/** Its front feet do not reach past the flower head of its plant. */
const STEM_TOP = 2.14;
export const HIGHEST_ON_STEM = STEM_TOP - STRETCH[0][1];

interface Leg {
  hip: Object3D;
  knee: Object3D;
  at: Vector3;
  thigh: number;
  shin: number;
  side: number;
  row: number;
  /** When it steps: two legs next to each other are never both in the air. */
  beat: number;
}

export interface SpiderRig {
  /** `body` is where the whole spider has just been put. */
  pose(spider: Readonly<Spider>, body: Object3D, time: number, dt: number): void;
}

const smooth = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const X = new Vector3(1, 0, 0);
const foot = new Vector3();
const line = new Vector3();
const up = new Vector3();
const thighWay = new Vector3();
const hinge = new Vector3();
const above = new Vector3();
const frame = new Matrix4();
const tilt = new Quaternion();
const back = new Quaternion();
const turnTo = new Quaternion();
const moved = new Vector3();

/** Null when the model has no legs to bend, like the plain stand-in. */
export function rigSpider(model: Object3D, feeler: number): SpiderRig | null {
  const trunk = model.getObjectByName('Body');
  const legs: Leg[] = [];
  for (const [hand, side] of [['L', -1], ['R', 1]] as const) {
    for (let row = 0; row < 4; row++) {
      const hip = model.getObjectByName(`Leg${hand}${row + 1}`);
      const knee = model.getObjectByName(`Knee${hand}${row + 1}`);
      const toe = model.getObjectByName(`Toe${hand}${row + 1}`);
      if (!hip || !knee || !toe) return null;
      const beat = ((row + Number(side === 1)) % 2) * 0.5 + row * 0.06;
      const thigh = knee.position.length();
      legs.push({ hip, knee, at: hip.position.clone(), thigh, shin: toe.position.length(), side, row, beat });
    }
  }
  if (!(trunk as Bone | undefined)?.isBone) return null;
  const body = trunk!;
  const rest = body.quaternion.clone();
  const place = body.position.clone();
  const jaws = [['JawL', -1], ['JawR', 1]].flatMap(([name, side]) => {
    const part = model.getObjectByName(name as string);
    return part ? [{ part, side: side as number, still: part.quaternion.clone() }] : [];
  });
  const tail = model.getObjectByName('Tail');
  const tailStill = tail?.quaternion.clone();
  model.traverse((part) => {
    // Room for every pose, so that it is never left out while a leg is still in view.
    if (part instanceof SkinnedMesh) part.boundingSphere = new Sphere(new Vector3(), 1.4);
  });

  // How far it is into each pose, eased so that nothing ever jumps.
  const now = { stretch: 1, spread: 0, feel: 0, rear: 0, leap: 0, flinch: 0, moving: 0 };
  const last = new Vector3(Number.NaN, 0, 0);
  const heading = new Vector3(0, 1, 0);
  let steps = 0;
  let scared = false;
  let flinching = 0;

  function ease(key: keyof typeof now, to: number, rate: number, dt: number) {
    now[key] += (to - now[key]) * (1 - Math.exp(-rate * dt));
  }

  function mix(pose: Pose, leg: Leg, amount: number, top = 9) {
    if (amount < 0.002) return;
    const [x, y, z] = pose[leg.row];
    foot.x += (x * leg.side - foot.x) * amount;
    foot.y += (Math.min(y, top) - foot.y) * amount;
    foot.z += (z - foot.z) * amount;
  }

  /** Turns the hip and the knee so that the foot is where `foot` says. */
  function reach({ hip, knee, at, thigh, shin, side }: Leg, flat: number) {
    line.subVectors(foot, at);
    const far = Math.min(thigh + shin - SLACK, Math.max(Math.abs(thigh - shin) + 0.05, line.length()));
    line.normalize();
    // The knee stands above the line from hip to foot, and a little to the outside. Stretched
    // along a stem, the legs lie flat against it instead.
    up.set(side * (0.35 + 0.4 * flat), 0, 1 - 0.85 * flat);
    up.addScaledVector(line, -up.dot(line)).normalize();
    const lift = Math.acos((thigh * thigh + far * far - shin * shin) / (2 * thigh * far));
    const bend = Math.acos((thigh * thigh + shin * shin - far * far) / (2 * thigh * shin));
    thighWay.copy(line).multiplyScalar(Math.cos(lift)).addScaledVector(up, Math.sin(lift));
    above.copy(up).multiplyScalar(Math.cos(lift)).addScaledVector(line, -Math.sin(lift));
    hinge.crossVectors(thighWay, above);
    hip.quaternion.setFromRotationMatrix(frame.makeBasis(hinge, thighWay, above));
    knee.quaternion.setFromAxisAngle(X, bend - Math.PI);
  }

  return {
    pose(spider, root, time, dt) {
      const { state, alert, grip, warningProgress } = spider;
      const waiting = state === 'patrol';
      const spread = waiting ? smooth(0.5, 0.95, alert) : 0;
      // It wakes at once, and takes its time to lie down again.
      ease('stretch', waiting ? 1 : 0, waiting ? 3.2 : 16, dt);
      ease('spread', spread, 9, dt);
      ease('feel', waiting ? smooth(0.1, 0.34, alert) * (1 - spread) : 0, 8, dt);
      ease('rear', state === 'warning' ? smooth(0.5, 0.64, warningProgress) : 0, 13, dt);
      ease('leap', state === 'strike' ? 1 : 0, 22, dt);
      if (spider.scared && !scared) flinching = FLINCHES;
      scared = spider.scared;
      flinching = Math.max(0, flinching - dt);
      ease('flinch', flinching > 0 ? 1 : 0, flinching > 0 ? 26 : 4.5, dt);

      if (Number.isNaN(last.x)) last.copy(root.position);
      moved.subVectors(root.position, last);
      last.copy(root.position);
      const far = Math.min(0.5, moved.length());
      steps += far / CYCLE;
      ease('moving', state === 'strike' ? 0 : smooth(0.1, 0.7, far / Math.max(dt, 1e-3)), 14, dt);
      if (far > 1e-4) {
        // The way it is going, seen from the spider: it often runs sideways to keep facing its prey.
        moved.applyQuaternion(back.copy(root.quaternion).invert());
        heading.set(moved.x, -moved.z, 0);
        if (heading.lengthSq() > 1e-10) heading.normalize();
      }

      const nod = now.rear * 0.55 + now.leap * 0.12 + now.flinch * 0.42;
      const bob = Math.sin(steps * Math.PI * 4) * 0.012 * now.moving;
      const high = (1 - grip) * TALL + now.rear * 0.08 - now.flinch * 0.05 - grip * 0.03 + bob;
      tilt.setFromAxisAngle(X, nod);
      body.quaternion.copy(rest).multiply(tilt);
      body.position.set(0, 0, high).applyQuaternion(rest).add(place);
      back.copy(tilt).invert();

      const top = STEM_TOP - root.position.y;
      const flat = now.stretch * grip * (1 - now.spread);
      const step = CYCLE * DOWN;
      for (const leg of legs) {
        const [x, y, z] = STAND[leg.row];
        foot.set(x * leg.side, y, z);
        mix(CLIMB, leg, grip);
        if (now.moving > 0.01) {
          const beat = (((steps + leg.beat) % 1) + 1) % 1;
          const swing = Math.max(0, (beat - DOWN) / (1 - DOWN));
          const along = (beat < DOWN ? 0.5 - beat / DOWN : swing - 0.5) * step * now.moving;
          foot.x += heading.x * along;
          foot.y += heading.y * along;
          foot.z += Math.sin(swing * Math.PI) * STEP_HIGH * now.moving;
        }
        mix(STRETCH, leg, now.stretch * grip, top);
        mix(SPREAD, leg, now.spread, top);
        if (leg.row === 0 && leg.side === feeler && now.feel > 0.01) {
          // One long front leg comes off the stem and feels about.
          const sweep = Math.sin(time * 3.1) * 0.16 + Math.sin(time * 7.3) * 0.05;
          foot.x += (leg.side * (0.36 + sweep) - foot.x) * now.feel;
          foot.y += (0.7 - 0.05 * Math.sin(time * 4.3) - foot.y) * now.feel;
          foot.z += (0.34 + 0.12 * Math.sin(time * 5.1 + 1) - foot.z) * now.feel;
        }
        mix(REAR, leg, now.rear);
        if (leg.row < 2 && now.rear > 0.02) {
          foot.x += Math.sin(time * 21 + leg.row * 2 + leg.side) * 0.022 * now.rear;
          foot.z += Math.sin(time * 17 + leg.row + leg.side * 2) * 0.03 * now.rear;
        }
        mix(LEAP, leg, now.leap);
        mix(FLINCH, leg, now.flinch);
        foot.z -= high;
        foot.applyQuaternion(back);
        reach(leg, leg.row === 0 && leg.side === feeler ? flat * (1 - now.feel) : flat);
      }
      const open = 0.06 * spread + 0.42 * now.rear + 0.5 * now.leap;
      for (const { part, side, still } of jaws) {
        part.quaternion.copy(still).premultiply(turnTo.setFromAxisAngle(above.set(0, 0, 1), -side * open));
      }
      if (tail && tailStill) {
        // Clear of the ground when the front goes up.
        const curl = -0.3 * now.rear - 0.22 * now.flinch + 0.03 * now.moving * Math.sin(steps * Math.PI * 2);
        tail.quaternion.copy(tailStill).premultiply(turnTo.setFromAxisAngle(X, curl));
      }
    },
  };
}
