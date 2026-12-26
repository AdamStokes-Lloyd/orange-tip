// The skinned Orange-tip and procedural fallback share one path and camera anchor.

import {
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CustomBlending,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  type Scene,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { wearEmperorCoat, wearSwallowtailCoats } from './caterpillarCoat';
import type { SpeciesConfig } from './data/species';
import { createBodyTrail, type Hold } from './bodyTrail';
import type { BitePoint } from './floraBite';
import { isLarvaVisible, type CaterpillarState } from './game/simulation';
import { createStrideAnimator, isStrideRig } from './stride';
import type { PhotoSubject } from './viewfinder';

const BODY_COLOUR = 0x5ecfc0;
const STRIPE_COLOUR = 0xfff6e8;
const EYE_COLOUR = 0x163028;
const FOOT_COLOUR = 0x2c7a68;

/** Base distance between the centres of neighbouring body spheres (scaled by instar). */
const BASE_SEGMENT_GAP = 0.27;

/** Head first, then the body, tapering to the tail (wider tail avoids crawl-wave gaps). */
const RADII = [0.24, 0.22, 0.25, 0.26, 0.24, 0.2, 0.17, 0.145];

/** Flatten the spheres a little so they look more like segments than marbles. */
const SQUASH = 0.86;

/** Pre-populate initial trail to full L5 length so growing never exhausts trail points. */
const MAX_INSTAR_SCALE = 1.25;

/** Front-segment lift weights while feeding; rear feet stay planted. */
const FEED_LIFT_WEIGHTS = [1, 0.64, 0.3, 0.08];

/** How long it shakes its head for (s), how many times, and how far. */
export const HEAD_SHAKE = 0.9;
const SHAKES = 2.5;
const SHAKE_ANGLE = 0.62;

export interface CaterpillarVisual {
  /** The live head position in world space (read by the follow camera). */
  readonly position: Vector3;
  /** Six points on the trail where vegetation yields under the body. */
  readonly groundTrail: readonly Vector3[];
  /** Current jaw tip for visual contact with the food. */
  readonly mouth?: Vector3;
  getYaw(): number;
  /** What a photo taken now would be of. */
  subject(): PhotoSubject;
  /** How far the tail sits to the side of the way the head is facing. */
  getSideReach(): number;
  resetTrail(x: number, z: number, bodyScale?: number): void;
  /** It will not eat this. */
  shakeHead(): void;
  /** Shows the body through leaves that cover it: none (0) to clear (1). */
  setShowThrough(strength: number, safe: boolean): void;
  update(
    dt: number,
    time: number,
    state: Readonly<CaterpillarState>,
    pupationProgress: number,
    biteTarget?: BitePoint | null,
    /** The stems it can climb, for one that does. */
    stems?: Hold['stems'],
  ): void;
  dispose(): void;
}

export function createCaterpillarVisual(
  scene: Scene,
  assets: AssetManager,
  species?: Pick<SpeciesConfig, 'caterpillarModelKey' | 'coat' | 'horn'>,
): CaterpillarVisual {
  const root = new Group();
  scene.add(root);

  const own = species && assets.instantiate(species.caterpillarModelKey);
  const customModel = own ?? assets.instantiate('caterpillar.orange_tip');
  const paint = own && species?.coat === 'emperor' ? wearEmperorCoat(own) : null;
  const skins = own && species?.coat === 'swallowtail' ? wearSwallowtailCoats(own) : null;
  const oldSkin = own?.getObjectByName('OldSkin');
  // It lies where it was dropped, so it cannot belong to the body.
  if (oldSkin) {
    scene.add(oldSkin);
    oldSkin.visible = false;
  }
  const motion = customModel && isStrideRig(customModel) ? createStrideAnimator(customModel) : null;
  let customPivot: Group | null = null;
  const segments: Group[] = [];
  const jaws: Mesh[] = [];
  const ownedDisposables: { dispose(): void }[] = [];

  if (customModel) {
    // Keep customModel inside a pivot so manifest rotationY is preserved when turning.
    customPivot = new Group();
    customPivot.add(customModel);
    root.add(customPivot);
  } else {
    const bodyMaterial = new MeshLambertMaterial({
      color: BODY_COLOUR,
      flatShading: true,
      emissive: 0x14584c,
      emissiveIntensity: 0.45,
    });
    const stripeMaterial = new MeshLambertMaterial({
      color: STRIPE_COLOUR,
      flatShading: true,
    });
    const eyeMaterial = new MeshLambertMaterial({
      color: EYE_COLOUR,
      flatShading: true,
    });
    const footMaterial = new MeshLambertMaterial({
      color: FOOT_COLOUR,
      flatShading: true,
    });

    const sphere = new SphereGeometry(1, 8, 6);
    const smallSphere = new SphereGeometry(1, 6, 5);
    ownedDisposables.push(
      bodyMaterial,
      stripeMaterial,
      eyeMaterial,
      footMaterial,
      sphere,
      smallSphere,
    );

    RADII.forEach((radius, index) => {
      const segment = new Group();

      const body = new Mesh(sphere, bodyMaterial);
      body.scale.set(radius, radius * SQUASH, radius * (index === 0 ? 1.08 : 1));
      segment.add(body);

      const stripeSize = radius * 0.42;
      for (const side of [-1, 1]) {
        const stripe = new Mesh(smallSphere, stripeMaterial);
        stripe.scale.set(stripeSize * 0.7, stripeSize * 0.55, stripeSize * 1.85);
        stripe.position.set(side * radius * 0.86, radius * 0.02, 0);
        segment.add(stripe);
      }

      if (index === 0) {
        for (const side of [-1, 1]) {
          const eye = new Mesh(smallSphere, eyeMaterial);
          eye.scale.setScalar(radius * 0.2);
          eye.position.set(side * radius * 0.4, radius * 0.2, -radius * 0.8);
          segment.add(eye);
        }
        for (const side of [-1, 1]) {
          const jaw = new Mesh(smallSphere, bodyMaterial);
          jaw.scale.set(radius * 0.22, radius * 0.16, radius * 0.34);
          jaw.position.set(side * radius * 0.16, -radius * 0.18, -radius * 0.92);
          segment.add(jaw);
          jaws.push(jaw);
        }
      } else if (index > 1 && index < RADII.length - 1) {
        for (const side of [-1, 1]) {
          const foot = new Mesh(smallSphere, footMaterial);
          foot.scale.set(radius * 0.22, radius * 0.18, radius * 0.28);
          foot.position.set(side * radius * 0.78, -radius * SQUASH * 0.42, 0);
          segment.add(foot);
        }
      }

      root.add(segment);
      segments.push(segment);
    });
  }

  const showThrough = addShowThrough(root);
  ownedDisposables.push(showThrough.material);
  if (paint) ownedDisposables.push(paint);
  if (skins) ownedDisposables.push(skins);

  const shadowGeo = new CircleGeometry(1.0, 20);
  const shadowMat = createShadowMaterial();
  const shadow = new Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  root.add(shadow);

  const trail = createBodyTrail();
  let climbs = false;
  let headX = 0;
  let headY = 0;
  let headZ = 0;
  let yaw = 0;
  let sideReach = 0;
  let smoothScale = 0.72;
  let coatAge = 0;
  let hideBlend = 0;
  let feedBlend = 0;
  let crawlPhase = 0;
  const biteTarget: BitePoint = { x: 0, y: 0, z: 0 };
  let hasBiteTarget = false;
  let biteProgress = 0;
  let shaking = 0;
  function shakeAngle() {
    const t = 1 - shaking / HEAD_SHAKE;
    return shaking > 0 ? SHAKE_ANGLE * Math.sin(t * SHAKES * 2 * Math.PI) * Math.sin(t * Math.PI) ** 0.6 : 0;
  }

  const groundTrail = Array.from({length: 6}, () => new Vector3());
  const position = new Vector3();
  const here = new Vector3();
  const mouth = new Vector3();
  const headBone = motion && customModel?.getObjectByName('Head');
  const ahead = new Vector3();
  const back = new Vector3();
  const horn = species?.horn ? raiseHorn(own?.getObjectByName('Horn')) : null;
  /** Rearing up with its horn out, or lying like a dropping while it has none. */
  const pose = { rear: 0, slump: 0 };
  if (horn) {
    if (!horn.object.parent) (headBone || segments[0] || root).add(horn.object);
    ownedDisposables.push(horn);
  }

  resetTrail(0, 0, 0.72);

  function resetTrail(x: number, z: number, bodyScale = 0.72) {
    headX = x;
    headY = 0;
    headZ = z;
    yaw = 0;
    smoothScale = bodyScale;
    hideBlend = 0;
    feedBlend = 0;
    crawlPhase = 0;
    coatAge = 0;
    pose.rear = pose.slump = 0;
    motion?.reset();
    motion?.animate(0, 0, smoothScale, 0, null);
    root.visible = true;
    hasBiteTarget = false;
    biteProgress = 0;
    shaking = 0;
    trail.reset(x, z, (RADII.length - 1) * BASE_SEGMENT_GAP * MAX_INSTAR_SCALE);
    layout(null);
  }

  function waveHeight(index: number): number {
    if (index <= 0 || index >= segments.length - 1) return 0;
    return (
      Math.max(0, Math.sin(crawlPhase - index * 0.85)) *
      0.048 *
      smoothScale *
      (1 - hideBlend)
    );
  }

  function feedLift(index: number): number {
    if (feedBlend <= 0.001) return 0;
    const weight = FEED_LIFT_WEIGHTS[index] ?? 0;
    return weight * 0.26 * smoothScale * feedBlend;
  }

  function layout(bite: number | null) {
    const gap = BASE_SEGMENT_GAP * smoothScale;
    const bodyLength = (RADII.length - 1) * gap;
    for (let i = 0; i < groundTrail.length; i++) {
      trail.at(bodyLength * i / (groundTrail.length - 1), groundTrail[i]);
    }
    const squashFactor = 1 - hideBlend * 0.26;
    const feeding = feedBlend > 0.02 && hasBiteTarget;

    if (customPivot) {
      customPivot.position.set(headX, headY, headZ);
      if (motion) {
        customPivot.scale.setScalar(smoothScale);
        sideReach = motion.bend(
          smoothScale,
          yaw,
          trail.along,
          feeding ? biteTarget : null,
          feedBlend,
          climbs ? trail.normal : undefined,
          horn ? pose : undefined,
        );
        if (shaking > 0) motion.shake(shakeAngle());
        // The way its back faces: up, unless it is holding on to a stem.
        if (climbs) trail.normal(0, back);
        else back.set(0, 1, 0);
        position.set(headX, headY, headZ).addScaledVector(back, 0.21 * smoothScale);
        trail.at(bodyLength * 0.45, here);
        shadow.position.set(here.x, 0.005, here.z);
        shadow.scale.setScalar(smoothScale);
        shadow.visible = here.y < 0.2;
        return;
      }
      const lift = feedLift(0);
      customPivot.position.set(headX, headY + lift, headZ);
      customPivot.rotation.set(feeding ? -0.28 * feedBlend : 0, -yaw, 0);
      customPivot.scale.set(
        smoothScale,
        smoothScale * squashFactor,
        smoothScale,
      );
      position.set(headX, headY + 0.22 * smoothScale + lift, headZ);
      shadow.position.set(headX, 0.005, headZ);
      shadow.scale.setScalar(smoothScale);
      shadow.visible = headY < 0.35;
      sideReach = 0;
      return;
    }

    let leanX = 0;
    let leanZ = 0;
    if (feeding) {
      const dx = biteTarget.x - headX;
      const dz = biteTarget.z - headZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4) {
        const lean = Math.min(0.3, dist * 0.7) * feedBlend;
        leanX = (dx / dist) * lean;
        leanZ = (dz / dist) * lean;
      }
    }

    const jawClose = feeding ? Math.min(1, biteProgress) : 1;
    if (jaws.length === 2) {
      const open = (1 - jawClose) * 0.11 * RADII[0];
      jaws[0].position.x = -RADII[0] * 0.16 - open;
      jaws[1].position.x = RADII[0] * 0.16 + open;
      jaws[0].rotation.z = open * 1.8;
      jaws[1].rotation.z = -open * 1.8;
    }

    for (let i = 0; i < segments.length; i++) {
      const distance = i * gap;
      trail.along(distance, here);

      const wave = waveHeight(i);
      const lift = feedLift(i);
      const munchBob =
        i === 0 && bite !== null ? Math.sin(Math.PI * bite) * 0.025 * smoothScale * feedBlend : 0;

      // Rest belly cleanly above y = 0.006 so ground decals never slice lower flanks.
      const baseY =
        here.y + RADII[i] * SQUASH * smoothScale * squashFactor + 0.006;
      const y = baseY + wave + lift + munchBob;

      const segment = segments[i];
      const frontLean = i === 0 ? 1 : i === 1 ? 0.45 : 0;
      segment.position.set(
        here.x + leanX * frontLean,
        y,
        here.z + leanZ * frontLean,
      );
      segment.scale.set(smoothScale, smoothScale * squashFactor, smoothScale);

      if (i === 0) {
        const pitch = feeding
          ? -0.55 * feedBlend + Math.sin((bite ?? 0) * Math.PI * 2) * 0.06 * feedBlend
          : 0;
        segment.rotation.set(pitch, -yaw + shakeAngle(), 0);
        position.set(segment.position.x, y, segment.position.z);
      } else {
        trail.along(Math.max(0, distance - 0.16 * smoothScale), ahead);
        const aheadWave = waveHeight(Math.max(0, i - 1));
        ahead.y =
          ahead.y +
          RADII[i - 1] * SQUASH * smoothScale * squashFactor +
          0.006 +
          aheadWave +
          feedLift(Math.max(0, i - 1));
        if (i === 1) {
          ahead.x += leanX;
          ahead.z += leanZ;
        }
        segment.lookAt(ahead);
      }
    }

    trail.at(bodyLength * 0.45, here);
    shadow.position.x = here.x;
    shadow.position.z = here.z;
    shadow.scale.setScalar(smoothScale * (1 + hideBlend * 0.12));
    shadow.visible = headY < 0.35;

    const tail = segments[segments.length - 1];
    const dx = tail.position.x - headX;
    const dz = tail.position.z - headZ;
    sideReach = Math.abs(dx * Math.cos(yaw) + dz * Math.sin(yaw));
  }

  /** Leaves its old skin on the ground, just behind its tail. */
  function dropSkin() {
    if (!oldSkin) return;
    const tail = groundTrail[groundTrail.length - 1];
    back.subVectors(tail, groundTrail[groundTrail.length - 2]).setY(0).normalize();
    oldSkin.position.copy(tail).addScaledVector(back, 0.3 * smoothScale);
    oldSkin.rotation.y = Math.atan2(back.x, back.z);
    oldSkin.scale.setScalar(smoothScale);
    oldSkin.visible = tail.y < 0.05;
  }

  return {
    position,
    groundTrail,
    mouth,
    getYaw: () => yaw,
    subject() {
      // It blinks after a sting. Nobody wants a photo of the gap.
      root.visible = true;
      const tail = groundTrail[groundTrail.length - 1];
      const centre = groundTrail[0].clone().lerp(tail, 0.4);
      centre.y += 0.22 * smoothScale;
      return { centre, yaw, size: Math.max(1.5, 1.9 * smoothScale) };
    },
    getSideReach: () => sideReach,
    resetTrail,
    setShowThrough: showThrough.set,
    shakeHead() {
      shaking = HEAD_SHAKE;
    },
    update(dt, time, state, pupationProgress, nextBiteTarget = null, stems) {
      // A swaying stem carries it about, and so does a fall, but it is not walking.
      const travel = state.posture
        ? state.speed * dt
        : Math.hypot(state.x - headX, state.y - headY, state.z - headZ);
      climbs = !!state.posture;
      headX = state.x;
      headY = state.y;
      headZ = state.z;
      yaw = state.yaw;
      biteProgress = state.munchProgress;
      // Eating or hiding, it has better things to do.
      shaking = state.isMunching || state.isHiding ? 0 : Math.max(0, shaking - dt);

      // It moults into each new coat, rather than changing by the bite.
      coatAge += ((state.instar - 1) / 4 - coatAge) * (1 - Math.exp(-2.5 * dt));
      paint?.setAge(coatAge);
      if (skins?.wear(dt, state.instar)) dropSkin();
      if (oldSkin && state.instar === 1) oldSkin.visible = false;

      const scaleEase = 1 - Math.exp(-5 * dt);
      smoothScale += (state.bodyScale - smoothScale) * scaleEase;

      const targetHide = state.isHiding ? 1 : 0;
      hideBlend += (targetHide - hideBlend) * (1 - Math.exp(-10 * dt));
      if (horn) {
        horn.update(dt, time, !!state.hornOut);
        // Up in a flash, and down again without hurry.
        pose.rear += (Number(!!state.hornOut) - pose.rear) * (1 - Math.exp(-(state.hornOut ? 13 : 5) * dt));
        pose.slump = hideBlend;
      }

      // Hide eases out of the feeding pose; walking off the plant drops it at once.
      if (state.isMunching && nextBiteTarget) {
        biteTarget.x = nextBiteTarget.x;
        biteTarget.y = nextBiteTarget.y;
        biteTarget.z = nextBiteTarget.z;
        hasBiteTarget = true;
        feedBlend += (1 - feedBlend) * (1 - Math.exp(-12 * dt));
      } else if (state.isHiding && state.munchTargetId && hasBiteTarget) {
        if (nextBiteTarget) {
          biteTarget.x = nextBiteTarget.x;
          biteTarget.y = nextBiteTarget.y;
          biteTarget.z = nextBiteTarget.z;
        }
        feedBlend += (0 - feedBlend) * (1 - Math.exp(-10 * dt));
        if (feedBlend < 0.02) {
          feedBlend = 0;
          hasBiteTarget = false;
        }
      } else {
        feedBlend = 0;
        hasBiteTarget = false;
      }

      if (!motion && state.speed > 0.04) {
        crawlPhase += dt * (4.5 + state.speed * 4.2);
      }

      const bodyLength = (RADII.length - 1) * BASE_SEGMENT_GAP * smoothScale;
      if (!isLarvaVisible(pupationProgress)) {
        for (const p of groundTrail) p.set(0, 100, 0);
        if (oldSkin) oldSkin.visible = false;
        root.visible = false;
        return;
      }
      const bite = state.isMunching ? state.munchProgress : null;
      motion?.animate(dt, travel, smoothScale, hideBlend, bite);
      trail.follow(
        state,
        smoothScale,
        bodyLength,
        state.posture && stems ? { posture: state.posture, stems } : null,
      );
      layout(bite);
      if (bite !== null) {
        if (headBone) {
          // Blender's +Y is forward in the head bone's local coordinates.
          headBone.localToWorld(mouth.set(0, 0.185, -0.074));
        } else {
          mouth.set(Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.24 * smoothScale).add(position);
        }
      }

      if (state.graceTimer > 0) {
        root.visible = Math.floor(time * 14) % 2 === 0;
      } else {
        root.visible = true;
      }
    },
    dispose() {
      motion?.dispose();
      scene.remove(root);
      if (oldSkin) scene.remove(oldSkin);
      for (const item of ownedDisposables) item.dispose();
      shadowGeo.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
    },
  };
}

/** Shapes of the modelled horn a quarter, half and three quarters of the way out. */
const HORN_STAGES = ['Quarter', 'Half', 'ThreeQuarters'];

/**
 * The horn that a Swallowtail raises from behind its head: the model's own, if it
 * has one, or a plain fork. In the head bone's space, +Y is forward and +Z is up.
 */
function raiseHorn(modelled?: Object3D) {
  const object = modelled ?? new Group();
  const owned: { dispose(): void }[] = [];
  if (!modelled) {
    const prong = new ConeGeometry(0.035, 0.34, 7);
    prong.translate(0, 0.17, 0);
    const orange = new MeshLambertMaterial({ color: 0xff8a1f, emissive: 0x7a3000 });
    owned.push(prong, orange);
    for (const side of [-1, 1]) {
      const mesh = new Mesh(prong, orange);
      mesh.quaternion.setFromUnitVectors(
        new Vector3(0, 1, 0),
        new Vector3(side * 0.5, -0.25, 1).normalize(),
      );
      object.add(mesh);
    }
    object.position.set(0, -0.02, 0.1);
  }
  const stages =
    object instanceof Mesh && object.morphTargetDictionary
      ? HORN_STAGES.map((name) => object.morphTargetDictionary![name])
      : null;
  const turn = object.rotation.clone();
  let out = 0;
  object.visible = false;
  return {
    object,
    update(dt: number, time: number, raised: boolean) {
      // It springs out, and is drawn in again more slowly.
      out += (Number(raised) - out) * (1 - Math.exp(-(raised ? 15 : 7) * dt));
      object.visible = out > 0.02;
      if (!object.visible) return;
      if (!stages || !(object instanceof Mesh)) {
        object.scale.setScalar(out);
        return;
      }
      // Each stage gives way to the next, so that it unrolls from the base outwards.
      const reached = out * 4;
      stages.forEach((stage, i) => {
        object.morphTargetInfluences![stage] = Math.max(0, 1 - Math.abs(reached - (i + 1)));
      });
      object.scale.setScalar(Math.min(1, reached));
      // It quivers, and glistens as it does.
      object.rotation.z = turn.z + Math.sin(time * 31) * 0.035 * out;
      object.rotation.x = turn.x + Math.sin(time * 23) * 0.03 * out;
    },
    dispose() {
      for (const item of owned) item.dispose();
    },
  };
}

const COVERED = 0xffe9a8;
const SAFE = 0xb9f5a0;

/**
 * Draws a flat copy of the body wherever something hides it. Both share the
 * same geometry and skeleton. The copy is drawn after the plants but before
 * the body, so the caterpillar never shows through itself.
 */
function addShowThrough(root: Group) {
  const material = new MeshBasicMaterial({
    color: COVERED,
    depthFunc: GreaterDepth,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    // Custom blending keeps it in the opaque queue, where renderOrder applies.
    blending: CustomBlending,
    opacity: 0,
  });
  const bodies: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) bodies.push(object);
  });
  const copies = bodies.map((body) => {
    let copy: Mesh;
    if (body instanceof SkinnedMesh) {
      const skinned = new SkinnedMesh(body.geometry, material);
      skinned.bind(body.skeleton, body.bindMatrix);
      copy = skinned;
    } else {
      copy = new Mesh(body.geometry, material);
      // A shape that changes takes its flat copy with it.
      if (body.morphTargetInfluences) copy.morphTargetInfluences = body.morphTargetInfluences;
    }
    copy.name = 'Show through';
    copy.userData.playOnly = true;
    copy.frustumCulled = body.frustumCulled;
    copy.visible = false;
    copy.renderOrder = 1;
    body.renderOrder = 2;
    body.add(copy);
    return copy;
  });
  return {
    material,
    set(strength: number, safe: boolean) {
      for (const copy of copies) copy.visible = strength > 0.01;
      material.opacity = strength * 0.85;
      material.color.setHex(safe ? SAFE : COVERED);
    },
  };
}

function createShadowMaterial(): MeshBasicMaterial {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the shadow');

  const fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgba(24, 36, 16, 0.5)');
  fade.addColorStop(0.45, 'rgba(24, 36, 16, 0.2)');
  fade.addColorStop(1, 'rgba(24, 36, 16, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}
