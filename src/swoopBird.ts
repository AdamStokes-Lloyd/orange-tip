// Draws the bird that hunts once the sun is up. Mostly it is a shadow going
// round on the grass, and then, all at once, it is wings.

import {
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import type { SwoopState } from './game/swoop';
import { createHunterShadow, createTargetRing } from './hunterMarks';
import { gather } from './moorPlants';

export interface SwoopBird {
  update(
    dt: number,
    time: number,
    state: Readonly<SwoopState>,
    target: Readonly<{ x: number; y: number; z: number }>,
  ): void;
  dispose(): void;
}

const FLAPS_PER_SECOND = 4.2;

/** `model` has a `Body`, and wings that fold at `WingLeft` and `HandLeft`. A plain bird stands in for it. */
export function createSwoopBird(scene: Scene, model?: Group | null): SwoopBird {
  const root = new Group();
  root.name = 'Swooping bird';
  root.rotation.order = 'YXZ';
  root.visible = false;
  scene.add(root);
  const plain = model ? null : buildPlainBird();
  const bird = model ?? plain!.bird;
  root.add(bird);
  const wings = ['Left', 'Right'].map((hand, i) => ({
    side: i === 0 ? -1 : 1,
    shoulder: bird.getObjectByName('Wing' + hand)!,
    wrist: bird.getObjectByName('Hand' + hand)!,
  }));
  const shadow = createHunterShadow(scene, 2.6);
  shadow.mesh.visible = false;
  const ring = createTargetRing(scene);
  let folded = 0;
  let lastY = 0;
  let pitch = 0;

  return {
    update(dt, time, state, target) {
      const here = state.state !== 'away';
      root.visible = shadow.mesh.visible = here;
      if (state.state === 'circling') {
        ring.show(target.x, target.y, target.z, state.progress, time);
      } else ring.hide();
      if (!here) return;

      const diving = state.state === 'diving';
      const fall = dt > 0 ? (state.y - lastY) / dt : 0;
      lastY = state.y;
      const ease = 1 - Math.exp(-9 * dt);
      pitch += (Math.max(-1, Math.min(0.6, fall * 0.09)) - pitch) * ease;
      folded += (Number(diving) - folded) * ease;
      root.position.set(state.x, state.y, state.z);
      // It leans into the turn as it goes round.
      root.rotation.set(pitch, -state.yaw, state.state === 'circling' ? -0.45 : 0);
      // A burst of wing beats, and then a glide.
      const burst = state.state === 'leaving' ? 1 : Math.max(0, Math.sin(time * 1.7)) ** 0.5;
      const beat = Math.sin(time * FLAPS_PER_SECOND * Math.PI * 2) * burst * (1 - folded);
      for (const { side, shoulder, wrist } of wings) {
        shoulder.rotation.z = side * (0.12 + 0.6 * beat);
        shoulder.rotation.y = -side * 0.75 * folded;
        wrist.rotation.z = side * (-0.08 + 0.45 * beat);
        wrist.rotation.y = -side * 1.25 * folded;
      }
      shadow.mesh.position.set(state.x, 0.02, state.z);
      const high = Math.max(0, Math.min(1, state.y / 9));
      shadow.mesh.scale.setScalar(0.8 + 0.5 * high);
      shadow.material.opacity = 0.95 - 0.5 * high;
    },
    dispose() {
      scene.remove(root);
      plain?.dispose();
      shadow.dispose();
      ring.dispose();
    },
  };
}

function buildPlainBird() {
  const feathers = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const bird = new Group();
  const shapes = [buildBody()];
  bird.add(new Mesh(shapes[0], feathers));
  for (const [hand, side] of [['Left', -1], ['Right', 1]] as const) {
    const inner = new Mesh(buildInner(side), feathers);
    inner.name = 'Wing' + hand;
    inner.position.set(side * 0.3, 0.16, -0.32);
    const outer = new Mesh(buildOuter(side), feathers);
    outer.name = 'Hand' + hand;
    outer.position.set(side * 1.25, 0, -0.12);
    inner.add(outer);
    bird.add(inner);
    shapes.push(inner.geometry, outer.geometry);
  }
  return {
    bird,
    dispose() {
      feathers.dispose();
      for (const shape of shapes) shape.dispose();
    },
  };
}

/** A small brown bird, streaked above and pale below, about 3 units long and facing -Z. */
function buildBody() {
  const kit = gather();
  const ball = new SphereGeometry(1, 12, 9);
  const cone = new ConeGeometry(1, 1, 5);
  const none = new Euler();
  kit.add(ball, new Vector3(0, 0, 0.1), none, new Vector3(0.42, 0.4, 0.95), 0xe6d9ba, 0x6f5638);
  kit.add(ball, new Vector3(0, 0.17, -0.86), none, new Vector3(0.31, 0.3, 0.36), 0xe2d3b0, 0x6b5235);
  kit.add(cone, new Vector3(0, 0.12, -1.3), new Euler(-Math.PI / 2, 0, 0), new Vector3(0.06, 0.32, 0.06), 0x4a3a2a);
  for (const side of [-1, 1]) {
    kit.add(ball, new Vector3(side * 0.25, 0.22, -0.98), none, new Vector3(0.05, 0.05, 0.05), 0x14100c);
    // The outer tail feathers are white.
    kit.add(ball, new Vector3(side * 0.2, 0.05, 1.38), new Euler(0, side * 0.16, 0), new Vector3(0.12, 0.025, 0.62), 0xf0e8d8);
  }
  kit.add(ball, new Vector3(0, 0.06, 1.36), none, new Vector3(0.2, 0.03, 0.62), 0x4d3b27);
  ball.dispose();
  cone.dispose();
  return kit.done();
}

/** A flat piece of wing: points in pairs along it, front edge then back edge. */
function buildWing(side: number, pairs: [number, number, number][]) {
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const front = new Color(0x6d5538);
  const back = new Color(0x3f3022);
  pairs.forEach(([out, fore, aft], i) => {
    position.push(side * out, 0, fore, side * out, 0.03, (fore + aft) / 2, side * out, 0, aft);
    colour.push(...front.toArray(), ...front.clone().lerp(back, 0.35).toArray(), ...back.toArray());
    if (i === 0) return;
    for (const j of [0, 1]) {
      const a = (i - 1) * 3 + j;
      index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colour, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

const buildInner = (side: number) =>
  buildWing(side, [
    [0, -0.32, 0.55],
    [0.6, -0.42, 0.6],
    [1.25, -0.4, 0.5],
  ]);

const buildOuter = (side: number) =>
  buildWing(side, [
    [0, -0.28, 0.62],
    [0.6, -0.2, 0.62],
    [1.15, 0.05, 0.58],
    [1.5, 0.36, 0.5],
  ]);
