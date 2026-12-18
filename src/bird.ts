// A low-poly European Robin patrolling the woodland edge, with wing banking on
// turns, a continuous altitude-scaled ground shadow, and an organic amber ring
// marking the spotted zone during telegraph.

import {
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Scene,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import type { BirdSimState } from './game/simulation';

export interface BirdVisual {
  update(state: Readonly<BirdSimState>, time: number): void;
  dispose(): void;
}

export function createBirdVisual(
  scene: Scene,
  assets: AssetManager,
): BirdVisual {
  const birdRoot = new Group();
  birdRoot.rotation.order = 'YXZ';
  scene.add(birdRoot);

  let leftWingPivot: Group | null = null;
  let rightWingPivot: Group | null = null;
  const ownedDisposables: { dispose(): void }[] = [];

  const custom = assets.instantiate('bird.robin');
  if (custom) {
    birdRoot.add(custom);
  } else {
    const backMat = new MeshLambertMaterial({ color: 0x735940, flatShading: true });
    const breastMat = new MeshLambertMaterial({
      color: 0xd95826,
      emissive: 0x4f1a06,
      emissiveIntensity: 0.22,
      flatShading: true,
    });
    const bellyMat = new MeshLambertMaterial({ color: 0xf2ece1, flatShading: true });
    const beakMat = new MeshLambertMaterial({ color: 0x2a241f, flatShading: true });

    const bodyGeo = new SphereGeometry(0.32, 8, 6);
    const body = new Mesh(bodyGeo, backMat);
    body.scale.set(0.82, 0.78, 1.35);
    birdRoot.add(body);

    const breastGeo = new SphereGeometry(0.24, 7, 5);
    const breast = new Mesh(breastGeo, breastMat);
    breast.scale.set(0.88, 0.85, 0.92);
    breast.position.set(0, -0.05, -0.22);
    birdRoot.add(breast);

    const bellyGeo = new SphereGeometry(0.22, 6, 5);
    const belly = new Mesh(bellyGeo, bellyMat);
    belly.scale.set(0.85, 0.65, 1.1);
    belly.position.set(0, -0.14, 0.04);
    birdRoot.add(belly);

    const headGeo = new SphereGeometry(0.19, 7, 5);
    const head = new Mesh(headGeo, backMat);
    head.position.set(0, 0.14, -0.34);
    birdRoot.add(head);

    const beakGeo = new ConeGeometry(0.045, 0.16, 5);
    const beak = new Mesh(beakGeo, beakMat);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.11, -0.54);
    birdRoot.add(beak);

    const tailGeo = new ConeGeometry(0.14, 0.44, 4);
    const tail = new Mesh(tailGeo, backMat);
    tail.scale.set(1, 1, 0.25);
    tail.rotation.x = Math.PI / 2 + 0.15;
    tail.position.set(0, 0.06, 0.56);
    birdRoot.add(tail);

    const wingGeo = new SphereGeometry(0.28, 6, 4);
    leftWingPivot = new Group();
    leftWingPivot.position.set(-0.22, 0.04, -0.02);
    const leftWing = new Mesh(wingGeo, backMat);
    leftWing.scale.set(2.1, 0.14, 0.85);
    leftWing.position.set(-0.48, 0, 0.04);
    leftWingPivot.add(leftWing);
    birdRoot.add(leftWingPivot);

    rightWingPivot = new Group();
    rightWingPivot.position.set(0.22, 0.04, -0.02);
    const rightWing = new Mesh(wingGeo, backMat);
    rightWing.scale.set(2.1, 0.14, 0.85);
    rightWing.position.set(0.48, 0, 0.04);
    rightWingPivot.add(rightWing);
    birdRoot.add(rightWingPivot);

    ownedDisposables.push(
      backMat,
      breastMat,
      bellyMat,
      beakMat,
      bodyGeo,
      breastGeo,
      bellyGeo,
      headGeo,
      beakGeo,
      tailGeo,
      wingGeo,
    );
  }

  // Continuous ground shadow directly beneath the Robin (polygonOffset avoids z-fighting).
  const shadowGeo = new CircleGeometry(1.35, 22);
  const shadowMat = createBirdShadowMaterial();
  const shadow = new Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  scene.add(shadow);

  // Subtle amber warning ring that contracts towards the target during telegraph.
  const warningGeo = new RingGeometry(0.86, 1.0, 28);
  const warningMat = new MeshBasicMaterial({
    color: 0xe6843c,
    transparent: true,
    opacity: 0.65,
    side: DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const warningRing = new Mesh(warningGeo, warningMat);
  warningRing.rotation.x = -Math.PI / 2;
  warningRing.position.y = 0.008;
  warningRing.visible = false;
  scene.add(warningRing);

  return {
    update(state, time) {
      birdRoot.position.set(state.x, state.y, state.z);
      birdRoot.rotation.y = -state.yaw;
      birdRoot.rotation.x = state.pitch;
      birdRoot.rotation.z = state.roll;

      if (leftWingPivot && rightWingPivot) {
        const flapAmp = state.state === 'swoop' ? 0.16 : 0.62;
        const flap = Math.sin(state.wingPhase) * flapAmp;
        leftWingPivot.rotation.z = flap;
        rightWingPivot.rotation.z = -flap;
      }

      shadow.position.x = state.shadowX;
      shadow.position.z = state.shadowZ;
      // Near ground: crisp shadow matching ~2.4 wingspan; high up: softer, wider penumbra.
      const heightNorm = Math.max(0, Math.min(1, state.y / 6.5));
      shadow.scale.setScalar(0.95 + heightNorm * 0.55);
      shadowMat.opacity = 0.85 - heightNorm * 0.32;

      if (state.state === 'telegraph') {
        warningRing.visible = true;
        warningRing.position.x = state.targetX;
        warningRing.position.z = state.targetZ;
        const radius =
          (2.4 - state.telegraphProgress * 1.05) *
          (0.95 + Math.sin(time * 12) * 0.05);
        warningRing.scale.setScalar(Math.max(0.95, radius));
        warningMat.opacity = 0.35 + state.telegraphProgress * 0.52;
      } else {
        warningRing.visible = false;
      }
    },
    dispose() {
      scene.remove(birdRoot);
      scene.remove(shadow);
      scene.remove(warningRing);
      for (const item of ownedDisposables) item.dispose();
      shadowGeo.dispose();
      shadowMat.map?.dispose();
      shadowMat.dispose();
      warningGeo.dispose();
      warningMat.dispose();
    },
  };
}

function createBirdShadowMaterial(): MeshBasicMaterial {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint bird shadow');

  const grad = ctx.createRadialGradient(32, 32, 5, 32, 32, 30);
  grad.addColorStop(0, 'rgba(20, 26, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(20, 26, 14, 0.32)');
  grad.addColorStop(1, 'rgba(20, 26, 14, 0)');
  ctx.fillStyle = grad;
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
