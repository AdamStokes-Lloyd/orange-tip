// Renders the Orange-tip caterpillar: blue-green with a pale stripe along each side.
// The body is a chain of spheres following the path the head has walked, so it bends
// naturally around curves. Supports instar growth scaling, inchworm crawl waves,
// munching head-bobs, hiding tuck poses, and optional Blender .glb replacement.

import {
  CanvasTexture,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Scene,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import type { CaterpillarState } from './game/simulation';

const BODY_COLOUR = 0x5ecfc0;
const STRIPE_COLOUR = 0xfff6e8;
const EYE_COLOUR = 0x163028;
const FOOT_COLOUR = 0x2c7a68;

/** Base distance between the centres of neighbouring body spheres (scaled by instar). */
const BASE_SEGMENT_GAP = 0.28;

/** Head first, then the body, tapering to the tail. */
const RADII = [0.24, 0.22, 0.25, 0.26, 0.24, 0.2, 0.16, 0.12];

/** Flatten the spheres a little so they look more like segments than marbles. */
const SQUASH = 0.86;

/** How far the head moves before we store another point on its path. */
const TRAIL_STEP = 0.045;

export interface CaterpillarVisual {
  /** The live head position in world space (read by the follow camera). */
  readonly position: Vector3;
  getYaw(): number;
  /** How far the tail sits to the side of the way the head is facing. */
  getSideReach(): number;
  resetTrail(x: number, z: number, bodyScale?: number): void;
  update(
    dt: number,
    time: number,
    state: Readonly<CaterpillarState>,
    pupationProgress: number,
  ): void;
  dispose(): void;
}

export function createCaterpillarVisual(
  scene: Scene,
  assets: AssetManager,
): CaterpillarVisual {
  const root = new Group();
  scene.add(root);

  const customModel = assets.instantiate('caterpillar.orange_tip');
  let customPivot: Group | null = null;
  const segments: Group[] = [];
  const ownedDisposables: { dispose(): void }[] = [];

  if (customModel) {
    // Keep customModel inside a pivot so manifest rotationY is preserved when turning.
    customPivot = new Group();
    customPivot.add(customModel);
    root.add(customPivot);
  } else {
    // A little colour in the shadows, so the unlit side stays blue-green rather than black.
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

  const shadowGeo = new CircleGeometry(1.05, 20);
  const shadowMat = createShadowMaterial();
  const shadow = new Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const trail: Vector3[] = [];
  let headX = 0;
  let headZ = 0;
  let yaw = 0;
  let sideReach = 0;
  let smoothScale = 0.72;
  let hideBlend = 0;
  let crawlPhase = 0;

  const position = new Vector3();
  const here = new Vector3();
  const ahead = new Vector3();

  resetTrail(0, 0);

  function resetTrail(x: number, z: number, bodyScale = 0.72) {
    headX = x;
    headZ = z;
    yaw = 0;
    smoothScale = bodyScale;
    hideBlend = 0;
    crawlPhase = 0;
    trail.length = 0;
    const baseLength = (RADII.length - 1) * BASE_SEGMENT_GAP * smoothScale;
    const steps = Math.max(8, Math.round(baseLength / TRAIL_STEP));
    for (let i = steps; i >= 1; i--) {
      const distance = i * TRAIL_STEP;
      const bend = Math.sin((distance / baseLength) * Math.PI) * 0.18;
      trail.push(new Vector3(x + bend, 0, z + distance));
    }
    layout(0, false);
  }

  function recordHead(bodyLength: number) {
    let lastX = trail.length > 0 ? trail[trail.length - 1].x : headX;
    let lastZ = trail.length > 0 ? trail[trail.length - 1].z : headZ;
    let dx = headX - lastX;
    let dz = headZ - lastZ;
    let distance = Math.hypot(dx, dz);

    while (distance >= TRAIL_STEP) {
      lastX += (dx / distance) * TRAIL_STEP;
      lastZ += (dz / distance) * TRAIL_STEP;
      trail.push(new Vector3(lastX, 0, lastZ));
      dx = headX - lastX;
      dz = headZ - lastZ;
      distance = Math.hypot(dx, dz);
    }

    const keep = Math.ceil(bodyLength / TRAIL_STEP) + 12;
    if (trail.length > keep) trail.splice(0, trail.length - keep);
  }

  function pointBehind(distance: number, target: Vector3) {
    let remaining = distance;
    let newerX = headX;
    let newerZ = headZ;

    for (let i = trail.length - 1; i >= 0; i--) {
      const older = trail[i];
      const span = Math.hypot(newerX - older.x, newerZ - older.z);
      if (span >= remaining && span > 0) {
        const t = remaining / span;
        target.set(
          newerX + (older.x - newerX) * t,
          0,
          newerZ + (older.z - newerZ) * t,
        );
        return;
      }
      remaining -= span;
      newerX = older.x;
      newerZ = older.z;
    }

    target.set(newerX, 0, newerZ);
  }

  function layout(time: number, isMunching: boolean) {
    const gap = BASE_SEGMENT_GAP * smoothScale;
    const bodyLength = (RADII.length - 1) * gap;
    const squashFactor = 1 - hideBlend * 0.28;

    if (customPivot) {
      customPivot.position.set(headX, 0, headZ);
      customPivot.rotation.set(0, -yaw, 0);
      customPivot.scale.set(
        smoothScale,
        smoothScale * squashFactor,
        smoothScale,
      );
      position.set(headX, 0.22 * smoothScale, headZ);
      shadow.position.set(headX, 0.02, headZ);
      shadow.scale.setScalar(smoothScale);
      sideReach = 0;
      return;
    }

    for (let i = 0; i < segments.length; i++) {
      const distance = i * gap;
      pointBehind(distance, here);

      // Gentle inchworm arch rippling back-to-front while crawling.
      const wave =
        i > 0 && i < segments.length - 1
          ? Math.max(0, Math.sin(crawlPhase - i * 0.85)) *
            0.055 *
            smoothScale *
            (1 - hideBlend)
          : 0;
      const munchBob =
        i === 0 && isMunching
          ? Math.abs(Math.sin(time * 13)) * 0.065 * smoothScale
          : 0;

      const y =
        RADII[i] * SQUASH * smoothScale * squashFactor -
        0.014 +
        wave +
        munchBob;

      const segment = segments[i];
      segment.position.set(here.x, y, here.z);
      segment.scale.set(smoothScale, smoothScale * squashFactor, smoothScale);

      if (i === 0) {
        // Three.js rotates +Y counter-clockwise, while +yaw turns clockwise towards +X.
        segment.rotation.set(
          isMunching ? Math.sin(time * 13) * 0.2 : 0,
          -yaw,
          0,
        );
        position.set(here.x, y, here.z);
      } else {
        pointBehind(Math.max(0, distance - 0.16 * smoothScale), ahead);
        ahead.y = y;
        segment.lookAt(ahead);
      }
    }

    pointBehind(bodyLength * 0.45, here);
    shadow.position.x = here.x;
    shadow.position.z = here.z;
    shadow.scale.setScalar(smoothScale * (1 + hideBlend * 0.12));

    const tail = segments[segments.length - 1];
    const dx = tail.position.x - headX;
    const dz = tail.position.z - headZ;
    sideReach = Math.abs(dx * Math.cos(yaw) + dz * Math.sin(yaw));
  }

  return {
    position,
    getYaw: () => yaw,
    getSideReach: () => sideReach,
    resetTrail,
    update(dt, time, state, pupationProgress) {
      headX = state.x;
      headZ = state.z;
      yaw = state.yaw;

      const scaleEase = 1 - Math.exp(-5 * dt);
      smoothScale += (state.bodyScale - smoothScale) * scaleEase;

      const targetHide = state.isHiding ? 1 : 0;
      hideBlend += (targetHide - hideBlend) * (1 - Math.exp(-10 * dt));

      if (state.speed > 0.04) {
        crawlPhase += dt * (4.5 + state.speed * 4.2);
      }

      const bodyLength = (RADII.length - 1) * BASE_SEGMENT_GAP * smoothScale;
      recordHead(bodyLength);
      layout(time, state.isMunching);

      // During pupation, fade out the caterpillar as the chrysalis emerges on the stem.
      if (pupationProgress > 0.35) {
        root.visible = false;
      } else if (state.graceTimer > 0) {
        // Brief flash during post-hit invulnerability so the close call reads clearly.
        root.visible = Math.floor(time * 14) % 2 === 0;
      } else {
        root.visible = true;
      }
    },
    dispose() {
      scene.remove(root);
      for (const item of ownedDisposables) item.dispose();
      shadowGeo.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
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
  fade.addColorStop(0, 'rgba(24, 36, 16, 0.55)');
  fade.addColorStop(0.45, 'rgba(24, 36, 16, 0.22)');
  fade.addColorStop(1, 'rgba(24, 36, 16, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
}
