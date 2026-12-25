// Draws the hunting wasp: the Blender model or its fallback, a
// small ground shadow, and the amber ring that closes on its target.

import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  SphereGeometry,
  type Scene,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import type { PredatorSimState } from './game/wasp';
import { createHunterShadow, createTargetRing } from './hunterMarks';

export interface WaspVisual {
  update(state: Readonly<PredatorSimState>, time: number): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

/** Wings beat far faster than the screen refreshes, so a quick shiver reads as a blur. */
const WING_RATE = 91;
const WING_SWEEP = 0.75;
const HUM_RANGE = 8;

/** How loud the hum should be for a listener at the caterpillar, from 0 to 1. */
export function humLevel(
  wasp: Readonly<PredatorSimState>,
  listener: Readonly<{ x: number; z: number }>,
): number {
  if (wasp.state === 'warning') return 0.55 + 0.45 * wasp.warningProgress;
  if (wasp.state === 'strike') return 1;
  const distance = Math.hypot(wasp.x - listener.x, wasp.z - listener.z);
  return 0.5 * Math.max(0, 1 - distance / HUM_RANGE) ** 2;
}

export function createWaspVisual(
  scene: Scene,
  assets: AssetManager,
  modelKey: string,
): WaspVisual {
  const root = new Group();
  root.rotation.order = 'YXZ';
  scene.add(root);

  const placeholder = assets.hasCustomModel(modelKey) ? null : buildPlaceholder();
  root.add(placeholder?.body ?? assets.instantiate(modelKey)!);
  // The modelled wasp only needs these two names for its wings to beat.
  const wings = [
    { part: root.getObjectByName('WingLeft'), side: 1 },
    { part: root.getObjectByName('WingRight'), side: -1 },
  ].flatMap(({ part, side }) =>
    part ? [{ part, side, rest: (part as Object3D).rotation.z }] : [],
  );

  // These thin, double-sided membranes need only one transparent pass each.
  for (const { part } of wings) {
    if (part instanceof Mesh && part.material.transparent) {
      part.material.forceSinglePass = true;
      part.material.depthWrite = false;
    }
  }

  const shadow = createHunterShadow(scene, 0.62);
  // Closes on the target during the warning.
  const ring = createTargetRing(scene);

  return {
    update(state, time) {
      root.position.set(state.x, state.y, state.z);
      root.rotation.set(state.pitch, -state.yaw, state.roll);
      for (const { part, side, rest } of wings) {
        part.rotation.z = rest + side * Math.sin(time * WING_RATE) * WING_SWEEP;
      }

      shadow.mesh.position.x = state.x;
      shadow.mesh.position.z = state.z;
      const height = Math.max(0, Math.min(1, state.y / 2.6));
      shadow.mesh.scale.setScalar(0.85 + height * 0.5);
      shadow.material.opacity = 0.9 - height * 0.4;

      if (state.state === 'warning') {
        ring.show(state.targetX, 0, state.targetZ, state.warningProgress, time);
      } else ring.hide();
    },
    setVisible(visible) {
      root.visible = shadow.mesh.visible = visible;
      if (!visible) ring.hide();
    },
    dispose() {
      scene.remove(root);
      placeholder?.dispose();
      shadow.dispose();
      ring.dispose();
    },
  };
}

/** A low-poly stand-in, about 1.2 units long and facing -Z. */
function buildPlaceholder() {
  const body = new Group();
  const dark = new MeshLambertMaterial({ color: 0x1d1a16, flatShading: true });
  const yellow = new MeshLambertMaterial({
    color: 0xf2c21b,
    emissive: 0x4a3500,
    emissiveIntensity: 0.4,
    flatShading: true,
  });
  const membrane = new MeshBasicMaterial({
    color: 0xfff3d6,
    transparent: true,
    opacity: 0.38,
    side: DoubleSide,
    depthWrite: false,
  });
  const ball = new SphereGeometry(1, 10, 7);
  const sting = new ConeGeometry(0.075, 0.2, 7);
  const limb = new CylinderGeometry(0.011, 0.016, 1, 4);

  function blob(
    material: MeshLambertMaterial | MeshBasicMaterial,
    size: [number, number, number],
    at: [number, number, number],
    parent: Group = body,
  ) {
    const mesh = new Mesh(ball, material);
    mesh.scale.set(...size);
    mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  }

  blob(yellow, [0.13, 0.13, 0.09], [0, 0.0, -0.4]);
  for (const side of [-1, 1]) blob(dark, [0.05, 0.085, 0.055], [side * 0.105, 0.03, -0.42]);
  blob(dark, [0.165, 0.165, 0.2], [0, 0.03, -0.16]);
  for (const side of [-1, 1]) blob(yellow, [0.03, 0.03, 0.13], [side * 0.12, 0.12, -0.17]);
  // Narrow waist, then yellow and black bands tapering to the sting.
  blob(dark, [0.04, 0.04, 0.06], [0, 0.01, 0.055]);
  const bands: [number, number][] = [
    [0.13, 0.14], [0.17, 0.22], [0.18, 0.3], [0.17, 0.38], [0.145, 0.46], [0.11, 0.53],
  ];
  bands.forEach(([radius, z], i) =>
    blob(i % 2 ? dark : yellow, [radius, radius, 0.075], [0, -0.01 - i * 0.012, z]),
  );
  const tip = new Mesh(sting, yellow);
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, -0.085, 0.64);
  body.add(tip);

  for (const side of [-1, 1]) {
    const antenna = new Mesh(limb, dark);
    antenna.scale.y = 0.26;
    antenna.position.set(side * 0.09, 0.13, -0.53);
    antenna.rotation.set(-0.95, 0, -side * 0.4);
    body.add(antenna);
    for (let i = 0; i < 3; i++) {
      const leg = new Mesh(limb, yellow);
      leg.scale.y = 0.27 + i * 0.05;
      leg.position.set(side * 0.13, -0.19, -0.25 + i * 0.13);
      leg.rotation.set(0.3 + i * 0.25, 0, side * 0.35);
      body.add(leg);
    }
    const wing = new Group();
    wing.name = side < 0 ? 'WingLeft' : 'WingRight';
    wing.position.set(side * 0.1, 0.15, -0.14);
    blob(membrane, [0.34, 0.012, 0.12], [side * 0.34, 0, 0.1], wing).rotation.y = -side * 0.42;
    blob(membrane, [0.22, 0.012, 0.09], [side * 0.22, 0, 0.22], wing).rotation.y = -side * 0.75;
    body.add(wing);
  }

  return {
    body,
    dispose() {
      for (const item of [dark, yellow, membrane, ball, sting, limb]) item.dispose();
    },
  };
}
