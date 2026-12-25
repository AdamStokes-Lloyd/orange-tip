// Plants and landmarks of the moor, built in code. Each is one mesh with its
// colours in its corners, so a whole clump costs a single draw. They stand in
// until there are Blender models for them.

import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  TetrahedronGeometry,
  Vector3,
} from 'three';
import { mulberry32 } from './game/worldLayout';

/** Gathers simple shapes into one geometry with a colour at every corner. */
function gather() {
  const position: number[] = [];
  const colour: number[] = [];
  const at = new Vector3();
  const from = new Color();
  const to = new Color();
  const ink = new Color();
  const matrix = new Matrix4();
  const quaternion = new Quaternion();

  function add(
    shape: BufferGeometry,
    place: Vector3,
    turn: Euler | Quaternion,
    scale: Vector3,
    low: number,
    high = low,
  ) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    if (turn instanceof Euler) quaternion.setFromEuler(turn);
    else quaternion.copy(turn);
    matrix.compose(place, quaternion, scale);
    from.setHex(low);
    to.setHex(high);
    const points = flat.getAttribute('position');
    flat.computeBoundingBox();
    const { min, max } = flat.boundingBox!;
    for (let i = 0; i < points.count; i++) {
      at.fromBufferAttribute(points, i);
      ink.lerpColors(from, to, (at.y - min.y) / Math.max(1e-6, max.y - min.y));
      colour.push(ink.r, ink.g, ink.b);
      at.applyMatrix4(matrix);
      position.push(at.x, at.y, at.z);
    }
    if (flat !== shape) flat.dispose();
  }

  const up = new Vector3(0, 1, 0);
  const along = new Vector3();
  /** A tapering twig from one point to another. */
  function twig(a: Vector3, b: Vector3, thick: number, low: number, high = low, thin = 0.35) {
    along.subVectors(b, a);
    const long = along.length();
    const shape = new CylinderGeometry(thick * thin, thick, 1, 4, 1, true);
    shape.translate(0, 0.5, 0);
    add(
      shape,
      a,
      new Quaternion().setFromUnitVectors(up, along.divideScalar(long || 1)),
      new Vector3(1, long, 1),
      low,
      high,
    );
    shape.dispose();
  }

  return {
    add,
    twig,
    done() {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(position, 3));
      geo.setAttribute('color', new Float32BufferAttribute(colour, 3));
      geo.computeVertexNormals();
      return geo;
    },
  };
}

const one = new Vector3(1, 1, 1);

/** Wiry stems with a haze of tiny leaves. `bells` adds the flower spikes. */
function heatherSprigs(count: number, height: number, width: number, seed: number, bells: boolean) {
  const rand = mulberry32(seed);
  const leaves = gather();
  const flowers = gather();
  const spray = new ConeGeometry(1, 1, 3, 1, true);
  spray.translate(0, 0.5, 0);
  const bell = new TetrahedronGeometry(1, 0);
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + rand() * 0.4;
    const out = Math.sqrt((i + 0.4) / count);
    const tall = height * (1 - 0.38 * out ** 2) * (0.78 + 0.34 * rand());
    const foot = new Vector3(Math.cos(angle) * out * width * 0.24, 0, Math.sin(angle) * out * width * 0.24);
    const lean = new Vector3(Math.cos(angle) * out * width * 0.5, tall, Math.sin(angle) * out * width * 0.5);
    const turn = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      lean.clone().sub(foot).normalize(),
    );
    const wide = width * (0.07 + 0.04 * rand());
    const green = [0x55632f, 0x657238, 0x4b5a30][i % 3];
    leaves.add(spray, foot, turn, new Vector3(wide, tall, wide), green, 0x3a2f22);
    if (!bells) continue;
    const purple = [0xb06aa6, 0xc27fb4, 0x9c5a97][i % 3];
    for (let j = 0; j < 4; j++) {
      const t = 0.98 - j * 0.105;
      const at = foot.clone().lerp(lean, t);
      at.x += (rand() - 0.5) * 0.09;
      at.z += (rand() - 0.5) * 0.09;
      flowers.add(
        bell,
        at,
        new Euler(rand() * 3, rand() * 3, rand() * 3),
        one.clone().multiplyScalar(height * (0.026 + 0.012 * rand())),
        purple,
      );
    }
  }
  spray.dispose();
  bell.dispose();
  return { leaves: leaves.done(), flowers: flowers.done() };
}

/** One low hummock of the carpet that covers the moor. */
export const heathClump = () => heatherSprigs(20, 0.62, 1.35, 71, true);

/** A big old bush of it, for eating and for landing on. */
export function heatherBush(bells: boolean) {
  const { leaves, flowers } = heatherSprigs(64, 1.62, 1.75, 19, bells);
  return { leaves, flowers };
}

/** A tussock of last year's moor grass. */
export function strawTussock() {
  const rand = mulberry32(33);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.39996;
    const lean = 0.12 + 0.5 * rand();
    kit.add(
      blade,
      new Vector3(Math.cos(angle) * 0.07, 0, Math.sin(angle) * 0.07),
      new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
      new Vector3(0.018, 0.42 + 0.34 * rand(), 0.018),
      0x8b7c43,
      0xd9c88c,
    );
  }
  blade.dispose();
  return kit.done();
}

/** Bramble: arching canes, leaves in threes, pale pink flowers. */
export function brambleBush() {
  const rand = mulberry32(57);
  const kit = gather();
  const leaf = new DodecahedronGeometry(1, 0);
  const petal = new TetrahedronGeometry(1, 0);
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.39996;
    const reach = 0.62 + 0.42 * rand();
    const top = 1.15 + 0.4 * rand();
    let last = new Vector3(Math.cos(angle) * 0.06, 0, Math.sin(angle) * 0.06);
    for (let j = 1; j <= 6; j++) {
      const t = j / 6;
      const next = new Vector3(
        Math.cos(angle + 0.25 * t) * (0.06 + reach * t),
        top * Math.sin(t * 2.25) / Math.sin(1.57) - 0.02,
        Math.sin(angle + 0.25 * t) * (0.06 + reach * t),
      );
      kit.twig(last, next, 0.03 * (1.25 - 0.6 * t), 0x6d4f3a, 0x7f5b44, 0.8);
      if (j > 1) {
        for (const side of [-0.7, 0, 0.7]) {
          const turn = angle + side + rand() * 0.3;
          const long = side ? 0.13 : 0.17;
          kit.add(
            leaf,
            next.clone().add(new Vector3(Math.cos(turn) * 0.17, -0.02 + rand() * 0.06, Math.sin(turn) * 0.17)),
            new Euler(0.35 * Math.sin(turn), -turn, -0.35 * Math.cos(turn)),
            new Vector3(long, 0.018, long * 0.68),
            0x3f6a2e,
            0x6f963d,
          );
        }
      }
      if (j >= 4 && i % 2 === 0) {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          kit.add(
            petal,
            next.clone().add(new Vector3(Math.cos(a) * 0.055, 0.1, Math.sin(a) * 0.055)),
            new Euler(0, -a, 0.3),
            new Vector3(0.055, 0.02, 0.045),
            0xf5dfe8,
          );
        }
        kit.add(petal, next.clone().add(new Vector3(0, 0.11, 0)), new Euler(), new Vector3(0.03, 0.03, 0.03), 0xd9cf86);
      }
      last = next;
    }
  }
  leaf.dispose();
  petal.dispose();
  return kit.done();
}

/** Bog Asphodel: sword leaves, and spikes of yellow stars. */
export function bogAsphodel() {
  const rand = mulberry32(91);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const petal = new TetrahedronGeometry(1, 0);
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.39996;
    const lean = 0.2 + 0.35 * rand();
    kit.add(
      blade,
      new Vector3(Math.cos(angle) * 0.05, 0, Math.sin(angle) * 0.05),
      new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
      new Vector3(0.03, 0.45 + 0.3 * rand(), 0.03),
      0x57773a,
      0xa1a94c,
    );
  }
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.7;
    const foot = new Vector3(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
    const top = new Vector3(Math.cos(angle) * 0.22, 1.1 + 0.3 * rand(), Math.sin(angle) * 0.22);
    kit.twig(foot, top, 0.018, 0x6f7f3c, 0xc98a34, 0.6);
    for (let j = 0; j < 11; j++) {
      const at = foot.clone().lerp(top, 0.56 + 0.044 * j);
      const turn = j * 2.4;
      for (let k = 0; k < 5; k++) {
        const a = turn + (k / 5) * Math.PI * 2;
        kit.add(
          petal,
          at.clone().add(new Vector3(Math.cos(turn) * 0.045 + Math.cos(a) * 0.035, Math.sin(a) * 0.012, Math.sin(turn) * 0.045 + Math.sin(a) * 0.035)),
          new Euler(0, -a, 0.35),
          new Vector3(0.042, 0.012, 0.016),
          0xf7c92c,
          0xffe36a,
        );
      }
    }
  }
  blade.dispose();
  petal.dispose();
  return kit.done();
}

/** Gorse, golden with flower in spring. */
export function gorseBush() {
  const rand = mulberry32(12);
  const kit = gather();
  const spine = new ConeGeometry(1, 1, 3, 1, true);
  spine.translate(0, 0.5, 0);
  const flower = new TetrahedronGeometry(1, 0);
  for (let i = 0; i < 74; i++) {
    const angle = i * 2.39996;
    const out = Math.sqrt((i + 0.5) / 74);
    const foot = new Vector3(Math.cos(angle) * out * 0.75, 0, Math.sin(angle) * out * 0.75);
    const tall = 1.55 * Math.sqrt(1 - 0.72 * out ** 2) * (0.82 + 0.3 * rand());
    const tilt = 0.5 * out;
    const turn = new Euler(Math.sin(angle) * tilt, 0, -Math.cos(angle) * tilt);
    kit.add(spine, foot, turn, new Vector3(0.17, tall, 0.17), 0x2f4423, 0x5b7a35);
    const lean = new Vector3(0, 1, 0).applyEuler(turn);
    for (let j = 0; j < 3; j++) {
      kit.add(
        flower,
        foot.clone().addScaledVector(lean, tall * (0.94 - j * 0.16)).add(new Vector3((rand() - 0.5) * 0.16, 0, (rand() - 0.5) * 0.16)),
        new Euler(rand() * 3, rand() * 3, 0),
        one.clone().multiplyScalar(0.062 + 0.03 * rand()),
        rand() < 0.3 ? 0xe8a81f : 0xffd23a,
      );
    }
  }
  spine.dispose();
  flower.dispose();
  return kit.done();
}

export function boulder() {
  const rand = mulberry32(8);
  const kit = gather();
  const rock = new DodecahedronGeometry(1, 1);
  // Shared corners must move together, or the rock splits along its edges.
  const at = rock.getAttribute('position');
  const moved = new Map<string, number>();
  for (let i = 0; i < at.count; i++) {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((n) => n.toFixed(3)).join();
    let push = moved.get(key);
    if (push === undefined) moved.set(key, (push = 0.84 + 0.3 * rand()));
    at.setXYZ(i, at.getX(i) * push, at.getY(i) * push, at.getZ(i) * push);
  }
  kit.add(rock, new Vector3(0, 0.28, 0), new Euler(), new Vector3(1.2, 0.72, 0.9), 0x5f6158, 0xb5b3a4);
  rock.dispose();
  return kit.done();
}

/** A silver birch, with the thin new leaf of April. */
export function birchTree() {
  const rand = mulberry32(27);
  const kit = gather();
  const leaf = new TetrahedronGeometry(1, 0);
  let last = new Vector3();
  const trunk: Vector3[] = [last];
  for (let i = 1; i <= 6; i++) {
    const next = new Vector3(Math.sin(i * 0.9) * 0.22, i * 1.25, Math.cos(i * 1.3) * 0.16);
    kit.twig(last, next, 0.17 * (1 - i * 0.11), i % 2 ? 0xe9e6da : 0xcfcabc, 0xf2efe6, 0.86);
    trunk.push((last = next));
  }
  for (let i = 0; i < 17; i++) {
    const angle = i * 2.39996;
    const from = trunk[2 + (i % 5)];
    const reach = 1.7 - 0.2 * (i % 5) + 0.4 * rand();
    const tip = from.clone().add(new Vector3(Math.cos(angle) * reach, 0.9 + rand() * 0.5, Math.sin(angle) * reach));
    kit.twig(from, tip, 0.045, 0x6e5a4b, 0x7f6757, 0.3);
    for (let j = 0; j < 13; j++) {
      const at = from.clone().lerp(tip, 0.35 + 0.65 * rand());
      kit.add(
        leaf,
        at.add(new Vector3((rand() - 0.5) * 0.75, -rand() * 0.7, (rand() - 0.5) * 0.75)),
        new Euler(rand() * 3, rand() * 3, rand() * 3),
        new Vector3(0.13, 0.03, 0.1).multiplyScalar(0.8 + 0.7 * rand()),
        [0x9dbb4d, 0xb6cc60, 0x86a841][j % 3],
      );
    }
  }
  leaf.dispose();
  return kit.done();
}
