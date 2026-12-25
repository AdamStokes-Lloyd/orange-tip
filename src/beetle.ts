// Draws the hunting beetle: the Blender model or a plain stand-in, with legs
// that step as far as it walks, its shadow, and the ring that closes on its target.

import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  type Scene,
  SphereGeometry,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { createHunterShadow, createTargetRing } from './hunterMarks';
import type { WaspVisual } from './wasp';

/** How far it walks for one full turn of its legs. */
const STRIDE = 0.72;
const LEG_SWING = 0.34;
const LEG_LIFT = 0.2;

export function createBeetleVisual(
  scene: Scene,
  assets: AssetManager,
  modelKey: string,
): WaspVisual {
  const root = new Group();
  root.name = 'Hunting beetle';
  scene.add(root);
  const placeholder = assets.hasCustomModel(modelKey) ? null : buildPlaceholder();
  root.add(placeholder?.body ?? assets.instantiate(modelKey)!);

  const rest = (name: string) => {
    const part = root.getObjectByName(name);
    return part ? [{ part, x: part.rotation.x, y: part.rotation.y, z: part.rotation.z }] : [];
  };
  // Three feet are always down: the front and back on one side, and the middle on the other.
  const legs = [1, 2, 3].flatMap((row) =>
    (['L', 'R'] as const).flatMap((side) =>
      rest(`Leg${side}${row}`).map((leg) => ({
        ...leg,
        side: side === 'L' ? -1 : 1,
        beat: (row + Number(side === 'R')) % 2 ? 0 : Math.PI,
      })),
    ),
  );
  const feelers = [
    ...rest('AntennaLeft').map((one) => ({ ...one, side: -1 })),
    ...rest('AntennaRight').map((one) => ({ ...one, side: 1 })),
  ];
  const jaws = [
    ...rest('JawLeft').map((one) => ({ ...one, side: -1 })),
    ...rest('JawRight').map((one) => ({ ...one, side: 1 })),
  ];

  const shadow = createHunterShadow(scene, 1.05);
  const ring = createTargetRing(scene);
  let step = 0;
  let lastX = 0;
  let lastZ = 0;

  return {
    update(state, time) {
      step += (Math.min(0.5, Math.hypot(state.x - lastX, state.z - lastZ)) / STRIDE) * Math.PI * 2;
      lastX = state.x;
      lastZ = state.z;
      root.position.set(state.x, state.y, state.z);
      root.rotation.y = -state.yaw;
      for (const { part, side, beat, y, z } of legs) {
        part.rotation.y = y + side * Math.sin(step + beat) * LEG_SWING;
        part.rotation.z = z + side * Math.max(0, Math.cos(step + beat)) * LEG_LIFT;
      }
      const alert = state.state === 'warning' || state.state === 'strike' ? 1 : 0;
      for (const { part, side, x, y } of feelers) {
        part.rotation.x = x + Math.sin(time * (6 + 5 * alert) + side) * 0.16;
        part.rotation.y = y + side * Math.sin(time * 4.3 + side * 2) * 0.14;
      }
      const open = state.state === 'strike' ? 0.5 : 0.3 * state.warningProgress;
      for (const { part, side, y } of jaws) part.rotation.y = y - side * open;

      shadow.mesh.position.set(state.x, 0.006, state.z);
      if (state.state === 'warning' && root.visible) {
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

/** A plain stand-in, about 1.7 units long and facing -Z. */
function buildPlaceholder() {
  const body = new Group();
  const shell = new MeshLambertMaterial({ color: 0x17151f, emissive: 0x1c1030 });
  const edge = new MeshLambertMaterial({ color: 0x4a2f86, emissive: 0x1c1040 });
  const ball = new SphereGeometry(1, 14, 9);
  const limb = new CylinderGeometry(0.02, 0.032, 1, 5);
  limb.translate(0, 0.5, 0);

  function blob(material: MeshLambertMaterial, size: number[], at: number[], to: Object3D = body) {
    const mesh = new Mesh(ball, material);
    mesh.scale.set(size[0], size[1], size[2]);
    mesh.position.set(at[0], at[1], at[2]);
    to.add(mesh);
  }
  blob(edge, [0.39, 0.13, 0.62], [0, 0.3, 0.28]);
  blob(shell, [0.36, 0.23, 0.6], [0, 0.34, 0.28]);
  blob(edge, [0.29, 0.1, 0.25], [0, 0.31, -0.42]);
  blob(shell, [0.26, 0.16, 0.23], [0, 0.34, -0.42]);
  blob(shell, [0.15, 0.12, 0.19], [0, 0.3, -0.74]);

  function part(name: string, at: number[], tilt: number[], long: number) {
    const pivot = new Group();
    pivot.name = name;
    pivot.position.set(at[0], at[1], at[2]);
    const mesh = new Mesh(limb, shell);
    mesh.scale.y = long;
    mesh.rotation.set(tilt[0], tilt[1], tilt[2]);
    pivot.add(mesh);
    body.add(pivot);
  }
  for (const [name, side] of [['L', -1], ['R', 1]] as const) {
    for (const row of [1, 2, 3]) {
      const fore = [-0.6, 0.15, 0.75][row - 1];
      part(`Leg${name}${row}`, [side * 0.24, 0.3, -0.45 + row * 0.13], [fore, 0, -side * 1.95], 0.7);
    }
    const whole = name === 'L' ? 'Left' : 'Right';
    part(`Antenna${whole}`, [side * 0.1, 0.36, -0.84], [-1.15, 0, -side * 0.6], 0.6);
    part(`Jaw${whole}`, [side * 0.06, 0.28, -0.88], [-1.5, 0, side * 0.2], 0.16);
  }
  return {
    body,
    dispose() {
      for (const item of [shell, edge, ball, limb]) item.dispose();
    },
  };
}
