import type { BitePoint } from './floraBite';
import {
  AnimationMixer,
  AnimationUtils,
  Bone,
  Group,
  Matrix4,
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
    const tail = spine[last].point;
    return Math.abs(
      (tail.x - head.x) * Math.cos(yaw) + (tail.z - head.z) * Math.sin(yaw),
    );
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
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      skin.skeleton.dispose();
    },
  };
}
