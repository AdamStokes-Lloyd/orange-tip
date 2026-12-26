import type { BitePoint } from './floraBite';
import {
  AnimationMixer,
  AnimationUtils,
  Bone,
  Group,
  Matrix4,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from 'three';

const actions = ['Idle', 'Crawl', 'Feed', 'Hide'];
const stations = [
  'Head',
  'T1',
  'T2',
  'T3',
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  'A7',
  'A8',
  'A9',
  'A10',
];

/** Where its jaws are from the ground contact under its head, at full scale 1. */
const JAW_AHEAD = 0.2;
const JAW_ABOVE = 0.14;
/** How far it can reach out from a stem. */
const LEAN = 0.36;
/** Rearing up: how much of the front leaves the ground, and how far back the head tips. */
const REARS = 0.92;
const REAR_ANGLE = 1.25;
/** Slumped like a dropping: how far its two ends turn, and how thick each part of it lies. */
const SLUMP_ANGLE = 0.65;
const SLUMP_LUMPS = [0.92, 1.18, 1.04, 0.96, 1.2, 1.06, 0.94, 1.16, 1.02, 0.92, 1.14, 1, 0.9, 0.8];

/** Poses that only some caterpillars take, each from 0 to 1. */
export interface Pose {
  /** The head and front feet are thrown up and back. */
  rear: number;
  /** It lies bent and lumpy, like something a bird has dropped. */
  slump: number;
}

/** Stride is exported at game scale with the origin on the ground below the head. */
export function isStrideRig(model: Object3D): boolean {
  const rig = model.getObjectByName('OrangeTipRig');
  return (
    !!rig &&
    model.getObjectByName('OrangeTip') instanceof SkinnedMesh &&
    rig.userData.stride > 0 &&
    actions.every((name) =>
      model.animations.some((clip) => clip.name === name),
    ) &&
    stations.every((name) =>
      rig.children.some(
        (child) => child instanceof Bone && child.name === name,
      ),
    )
  );
}

export function createStrideAnimator(model: Group) {
  const rig = model.getObjectByName('OrangeTipRig')!;
  const stride: number = rig.userData.stride;
  // The mixer writes absolute local keys. Steer a separate parent so steering
  // never overwrites a key or accumulates drift on an unkeyed channel.
  const spine = stations.map((name) => {
    const bone = rig.getObjectByName(name)!;
    const pivot = new Group();
    rig.add(pivot);
    pivot.add(bone);
    return { pivot, distance: bone.position.z, point: new Vector3() };
  });
  const skin = model.getObjectByName('OrangeTip') as SkinnedMesh;
  // The player's bent tail can leave its straight bind-pose bounding sphere.
  // Avoid re-skinning the mesh on the CPU to recompute bounds each frame.
  skin.frustumCulled = false;
  const mixer = new AnimationMixer(model);
  // Hide starts in the bind pose and keys the same channels as Crawl. Subtract
  // that pose once so foot motion can continue during a bite or a quiet creep.
  const rest = model.animations.find((a) => a.name === 'Hide')!;
  const clips = actions.map((name) => {
    const clip = model.animations.find((a) => a.name === name)!;
    const action = mixer.clipAction(
      name === 'Crawl'
        ? AnimationUtils.makeClipAdditive(clip.clone(), 0, rest)
        : clip,
    );
    action.paused = true;
    return action.play();
  });
  const [idle, crawl, feed, hide] = clips;
  let phase = 0;
  let moving = 0;
  let eating = 0;
  const tangent = new Vector3();
  const offset = new Vector3();
  const up = new Vector3();
  const across = new Vector3();
  const basis = new Matrix4();
  const origin = new Vector3();
  const carry = new Vector3();
  const turned = new Quaternion();
  const right = new Vector3(1, 0, 0);
  const upwards = new Vector3(0, 1, 0);
  let slumped = false;

  function reset() {
    phase = moving = eating = 0;
    idle.time = feed.time = 0;
  }

  function animate(
    dt: number,
    travel: number,
    scale: number,
    hiding: number,
    bite: number | null,
  ) {
    const ease = 1 - Math.exp(-18 * dt);
    const speed = dt > 0 ? travel / dt : 0;
    moving += (Math.min(1, speed / 0.25) - moving) * ease;
    eating += (Number(bite !== null) - eating) * ease;
    phase = (phase + travel / (stride * scale)) % 1;
    idle.time = (idle.time + dt) % idle.getClip().duration;
    crawl.time = phase * crawl.getClip().duration;
    // The jaws close halfway through the Blender cycle. Align that with
    // the simulation's bite event, independent of frame rate and clip length.
    if (bite !== null) feed.time = ((bite + 0.5) % 1) * feed.getClip().duration;
    hide.time = hide.getClip().duration;

    const free = (1 - hiding) * (1 - eating);
    idle.weight = free * (1 - moving);
    crawl.weight = moving;
    feed.weight = (1 - hiding) * eating;
    hide.weight = hiding;
    for (const action of clips) {
      action.enabled = action.weight > 0.001;
    }
    mixer.update(0);
  }

  function bend(
    scale: number,
    yaw: number,
    pointBehind: (distance: number, target: Vector3) => void,
    target: BitePoint | null,
    reach: number,
    /** The way its back faces, for one that climbs up, over and down again. */
    normalBehind?: (distance: number, target: Vector3) => void,
    pose?: Readonly<Pose>,
  ) {
    for (const joint of spine) pointBehind(joint.distance * scale, joint.point);
    const head = origin.copy(spine[0].point);
    const last = spine.length - 1;
    // Bend only the front third. A3 and the remaining prolegs retain their
    // original ground contacts, even when the plant is beside the head.
    let turn = 0;
    let lift = 0;
    // Off the ground, the path bends upwards and may turn at the same time.
    const climbing = spine[0].point.y > 0.001;
    if (target) {
      const angle = Math.atan2(target.x - head.x, head.z - target.z) - yaw;
      turn = Math.max(-1.05, Math.min(1.05, Math.atan2(Math.sin(angle), Math.cos(angle)))) * reach;
      lift = Math.max(0, Math.min(0.29, (target.y - head.y) / scale - 0.13)) * reach;
    }
    if (normalBehind && target) lean(scale, target, reach, normalBehind);
    for (let i = 0; i <= last; i++) {
      const { pivot, point, distance } = spine[i];
      const front = spine[Math.max(0, i - 1)].point;
      const back = spine[Math.min(last, i + 1)].point;
      tangent.subVectors(front, back);
      if (normalBehind) {
        // On the ground the head goes round first, and the body follows.
        if (i === 0 && head.y < 0.001) tangent.set(Math.sin(yaw), 0, -Math.cos(yaw));
        tangent.normalize();
        normalBehind(distance * scale, up);
        across.crossVectors(tangent, up).normalize();
        up.crossVectors(across, tangent);
        pivot.quaternion.setFromRotationMatrix(
          basis.makeBasis(across, up, tangent.negate()),
        );
        offset.set(0, 0, distance).applyQuaternion(pivot.quaternion);
        pivot.position.subVectors(point, head).divideScalar(scale).sub(offset);
        continue;
      }
      const horizontal = Math.hypot(tangent.x, tangent.z);
      const pitch = Math.atan2(tangent.y, horizontal);
      const heading =
        i === 0 || horizontal < 0.001 ? yaw : Math.atan2(tangent.x, -tangent.z);
      const weight = Math.max(0, 1 - distance / 0.84) ** 2;
      if (climbing) {
        // Belly down on the ground, belly to the bark on the stem, and an even
        // roll in between. Working from the heading alone flips at the bend.
        tangent.normalize();
        const steep = Math.max(0, tangent.y);
        up.set(-Math.sin(yaw) * steep, Math.sqrt(1 - steep * steep), Math.cos(yaw) * steep);
        across.crossVectors(tangent, up).normalize();
        up.crossVectors(across, tangent);
        pivot.quaternion.setFromRotationMatrix(
          basis.makeBasis(across, up, tangent.negate()),
        );
      } else {
        pivot.rotation.set(pitch + lift * weight, -heading - turn * weight, 0, 'YXZ');
      }
      // Rotate about this segment's ground contact, preserving the authored
      // vertical clearance as the trail turns up the pupation stem.
      offset.set(0, 0, distance).applyQuaternion(pivot.quaternion);
      pivot.position.subVectors(point, head).divideScalar(scale).sub(offset);
      pivot.position.y += lift * weight;
      pivot.position.x += Math.cos(yaw) * turn * weight * 0.18;
      pivot.position.z += Math.sin(yaw) * turn * weight * 0.18;
    }
    if (pose) {
      if (pose.slump > 0.001 || slumped) slump(pose.slump * (1 - moving));
      if (pose.rear > 0.001) rearUp(pose.rear);
    }
    const tail = spine[last].point;
    return Math.abs(
      (tail.x - head.x) * Math.cos(yaw) + (tail.z - head.z) * Math.sin(yaw),
    );
  }

  /** Turns one joint about the ground under it, and carries it sideways, up or along. */
  function place(joint: (typeof spine)[number], turn: Quaternion, by: Vector3) {
    const { pivot, distance } = joint;
    offset.set(0, 0, distance).applyQuaternion(pivot.quaternion);
    pivot.position.add(offset).add(by.applyQuaternion(pivot.quaternion));
    pivot.quaternion.multiply(turn);
    offset.set(0, 0, distance).applyQuaternion(pivot.quaternion);
    pivot.position.sub(offset);
  }

  /** Turns the head to one side, and the front of the body a little way after it. */
  function shake(angle: number) {
    for (const joint of spine) {
      const share = Math.max(0, 1 - joint.distance / 0.5) ** 1.5;
      if (share > 0) place(joint, turned.setFromAxisAngle(upwards, angle * share), carry.set(0, 0.05 * share, 0));
    }
  }

  /** From the last foot on the ground forwards, each part tips back a little more. */
  function rearUp(amount: number) {
    let up = 0;
    let along = 0;
    let from = REARS;
    for (let i = spine.length - 1; i >= 0; i--) {
      const joint = spine[i];
      if (joint.distance >= REARS) continue;
      const step = from - joint.distance;
      from = joint.distance;
      const share = 1 - joint.distance / REARS;
      const angle = REAR_ANGLE * amount * share ** 1.2;
      up += Math.sin(angle) * step;
      along += (1 - Math.cos(angle)) * step;
      place(joint, turned.setFromAxisAngle(right, angle), carry.set(0, up, along));
    }
  }

  /** Its two ends bend round to the same side, and it draws itself together in lumps. */
  function slump(amount: number) {
    slumped = amount > 0.001;
    const length = spine[spine.length - 1].distance;
    const middle = length * 0.48;
    spine.forEach((joint, i) => {
      const away = (joint.distance - middle) / length;
      const angle = SLUMP_ANGLE * 2 * away * amount;
      // Along a gentle arc the sideways step grows with the square of the distance.
      const aside = SLUMP_ANGLE * away * away * length * amount;
      const inwards = -away * length * 0.16 * amount;
      place(joint, turned.setFromAxisAngle(upwards, angle), carry.set(aside, 0, inwards));
      const thick = 1 + (SLUMP_LUMPS[i] - 1) * amount;
      joint.pivot.scale.set(thick, 1 + (thick - 1) * 0.6, 1);
    });
  }

  /** The front of the body reaches off the stem, until the jaws are at the leaf. */
  function lean(
    scale: number,
    target: BitePoint,
    reach: number,
    normalBehind: (distance: number, target: Vector3) => void,
  ) {
    normalBehind(0, up);
    tangent.subVectors(spine[0].point, spine[1].point).normalize();
    offset
      .set(target.x, target.y, target.z)
      .sub(spine[0].point)
      .addScaledVector(tangent, -JAW_AHEAD * scale)
      .addScaledVector(up, -JAW_ABOVE * scale)
      .clampLength(0, LEAN * scale)
      .multiplyScalar(reach);
    for (const { point, distance } of spine) {
      const weight = Math.max(0, 1 - distance / 0.84) ** 2;
      point.addScaledVector(offset, weight);
    }
  }

  return {
    reset,
    animate,
    bend,
    shake,
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      skin.skeleton.dispose();
    },
  };
}
