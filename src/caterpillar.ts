// The skinned Orange-tip and procedural fallback share one path and camera anchor.

import {
  CanvasTexture,
  CircleGeometry,
  CustomBlending,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  type Scene,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { wearEmperorCoat } from './caterpillarCoat';
import type { SpeciesConfig } from './data/species';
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

/** How far the head moves before we store another point on its path. */
const TRAIL_STEP = 0.045;
/** How far either side of a bend the body starts to round it off, at full scale 1. */
const BRIDGE = 0.55;
const BRIDGE_SAMPLES = 5;

/** Pre-populate initial trail to full L5 length so growing never exhausts trail points. */
const MAX_INSTAR_SCALE = 1.25;

/** Front-segment lift weights while feeding; rear feet stay planted. */
const FEED_LIFT_WEIGHTS = [1, 0.64, 0.3, 0.08];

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
  /** Shows the body through leaves that cover it: none (0) to clear (1). */
  setShowThrough(strength: number, safe: boolean): void;
  update(
    dt: number,
    time: number,
    state: Readonly<CaterpillarState>,
    pupationProgress: number,
    biteTarget?: BitePoint | null,
  ): void;
  dispose(): void;
}

export function createCaterpillarVisual(
  scene: Scene,
  assets: AssetManager,
  coat?: SpeciesConfig['coat'],
): CaterpillarVisual {
  const root = new Group();
  scene.add(root);

  const customModel = assets.instantiate('caterpillar.orange_tip');
  const paint = customModel && coat === 'emperor' ? wearEmperorCoat(customModel) : null;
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

  const shadowGeo = new CircleGeometry(1.0, 20);
  const shadowMat = createShadowMaterial();
  const shadow = new Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  root.add(shadow);

  const trail: Vector3[] = [];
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

  const groundTrail = Array.from({length: 6}, () => new Vector3());
  const position = new Vector3();
  const here = new Vector3();
  const mouth = new Vector3();
  const headBone = motion && customModel?.getObjectByName('Head');
  const ahead = new Vector3();
  const bridged = new Vector3();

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
    motion?.reset();
    motion?.animate(0, 0, smoothScale, 0, null);
    root.visible = true;
    hasBiteTarget = false;
    biteProgress = 0;
    trail.length = 0;
    const maxLength = (RADII.length - 1) * BASE_SEGMENT_GAP * MAX_INSTAR_SCALE;
    const steps = Math.max(12, Math.round(maxLength / TRAIL_STEP));
    let lastBend = 0;
    let depth = z;
    for (let i = 1; i <= steps; i++) {
      const bend = Math.sin((i / steps) * Math.PI) * 0.16;
      depth += Math.sqrt(TRAIL_STEP ** 2 - (bend - lastBend) ** 2);
      trail.push(new Vector3(x + bend, 0, depth));
      lastBend = bend;
    }
    trail.reverse();
    layout(null);
  }

  function recordHead(bodyLength: number) {
    let lastX = trail.length > 0 ? trail[trail.length - 1].x : headX;
    let lastY = trail.length > 0 ? trail[trail.length - 1].y : headY;
    let lastZ = trail.length > 0 ? trail[trail.length - 1].z : headZ;
    let dx = headX - lastX;
    let dy = headY - lastY;
    let dz = headZ - lastZ;
    let distance = Math.hypot(dx, dy, dz);

    while (distance >= TRAIL_STEP) {
      lastX += (dx / distance) * TRAIL_STEP;
      lastY += (dy / distance) * TRAIL_STEP;
      lastZ += (dz / distance) * TRAIL_STEP;
      trail.push(new Vector3(lastX, lastY, lastZ));
      dx = headX - lastX;
      dy = headY - lastY;
      dz = headZ - lastZ;
      distance = Math.hypot(dx, dy, dz);
    }

    const keep = Math.ceil((bodyLength * 1.45) / TRAIL_STEP) + 16;
    if (trail.length > keep) trail.splice(0, trail.length - keep);
  }

  function pointBehind(distance: number, target: Vector3) {
    // Only the span to the newest point is partial. All previous spans are
    // TRAIL_STEP long, so each joint can sample the path in constant time.
    const last = trail.length - 1;
    target.set(headX, headY, headZ);
    const firstSpan = target.distanceTo(trail[last]);
    if (distance <= firstSpan) {
      if (firstSpan > 0) target.lerp(trail[last], distance / firstSpan);
      return;
    }
    const steps = (distance - firstSpan) / TRAIL_STEP;
    const whole = Math.floor(steps);
    const index = last - whole;
    if (index <= 0) target.copy(trail[0]);
    else target.lerpVectors(trail[index], trail[index - 1], steps - whole);
  }

  /**
   * On the way up the stem, the body cuts the corner as a real one does: it
   * bridges the bend instead of being pressed into it.
   */
  function alongBody(distance: number, target: Vector3) {
    const reach = Math.min(BRIDGE * smoothScale * Math.min(1, headY / 0.4), distance);
    if (reach < 0.001) return pointBehind(distance, target);
    bridged.set(0, 0, 0);
    for (let i = -BRIDGE_SAMPLES; i <= BRIDGE_SAMPLES; i++) {
      pointBehind(distance + (reach * i) / BRIDGE_SAMPLES, target);
      bridged.add(target);
    }
    target.copy(bridged).divideScalar(2 * BRIDGE_SAMPLES + 1);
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
      pointBehind(bodyLength * i / (groundTrail.length - 1), groundTrail[i]);
    }
    const squashFactor = 1 - hideBlend * 0.26;
    const feeding = feedBlend > 0.02 && hasBiteTarget;

    if (customPivot) {
      customPivot.position.set(headX, headY, headZ);
      if (motion) {
        customPivot.scale.setScalar(smoothScale);
        sideReach = motion.bend(smoothScale, yaw, alongBody, feeding ? biteTarget : null, feedBlend);
        position.set(headX, headY + 0.21 * smoothScale, headZ);
        pointBehind(bodyLength * 0.45, here);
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
      alongBody(distance, here);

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
        segment.rotation.set(pitch, -yaw, 0);
        position.set(segment.position.x, y, segment.position.z);
      } else {
        alongBody(Math.max(0, distance - 0.16 * smoothScale), ahead);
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

    pointBehind(bodyLength * 0.45, here);
    shadow.position.x = here.x;
    shadow.position.z = here.z;
    shadow.scale.setScalar(smoothScale * (1 + hideBlend * 0.12));
    shadow.visible = headY < 0.35;

    const tail = segments[segments.length - 1];
    const dx = tail.position.x - headX;
    const dz = tail.position.z - headZ;
    sideReach = Math.abs(dx * Math.cos(yaw) + dz * Math.sin(yaw));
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
      centre.y = 0.22 * smoothScale;
      return { centre, yaw, size: Math.max(1.5, 1.9 * smoothScale) };
    },
    getSideReach: () => sideReach,
    resetTrail,
    setShowThrough: showThrough.set,
    update(dt, time, state, pupationProgress, nextBiteTarget = null) {
      const travel = Math.hypot(state.x - headX, state.y - headY, state.z - headZ);
      headX = state.x;
      headY = state.y;
      headZ = state.z;
      yaw = state.yaw;
      biteProgress = state.munchProgress;

      // It moults into each new coat, rather than changing by the bite.
      coatAge += ((state.instar - 1) / 4 - coatAge) * (1 - Math.exp(-2.5 * dt));
      paint?.setAge(coatAge);

      const scaleEase = 1 - Math.exp(-5 * dt);
      smoothScale += (state.bodyScale - smoothScale) * scaleEase;

      const targetHide = state.isHiding ? 1 : 0;
      hideBlend += (targetHide - hideBlend) * (1 - Math.exp(-10 * dt));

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
        root.visible = false;
        return;
      }
      const bite = state.isMunching ? state.munchProgress : null;
      motion?.animate(dt, travel, smoothScale, hideBlend, bite);
      recordHead(bodyLength);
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
      for (const item of ownedDisposables) item.dispose();
      shadowGeo.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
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
