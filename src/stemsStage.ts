// Draws the tall stems that can be climbed, with their leaves and flower heads.
// Every one of them bends just as the rules say, so feet never leave the grass.
// One mesh holds them all, and its corners are placed afresh each frame.

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  type Scene,
  Vector3,
} from 'three';
import { thinNearLens } from './fadeIn';
import type { BitePoint } from './floraBite';
import type { NightState } from './game/simulation';
import { alongStem, HEAD_LENGTH, STEM_RADIUS, type GrassStem, type Point } from './game/stems';
import { mulberry32 } from './game/worldLayout';

export interface StemsStage {
  /** Where the jaws should be on the leaf that is being eaten. */
  biteTarget(eating: NightState['eating']): BitePoint | null;
  update(
    dt: number,
    time: number,
    eating: NightState['eating'],
    munchProgress: number,
    mouth?: Readonly<Vector3>,
  ): void;
  dispose(): void;
}

const RINGS = 14;
const SIDES = 5;
const ROWS = 9;
const SPIKELETS = 17;
/** Half the width of a leaf at its widest. Wider than life, so that it can be seen in the dark. */
const LEAF_WIDTH = 0.062;
/** What is left of a leaf once it has been eaten. */
const STUB = 0.13;
/** How far out along the leaf it is eaten from. */
const BITE_OUT = 0.36;
const BITE_UP = 0.17;

const FOOT = new Color(0x7d8b52);
const STALK = new Color(0xa9ad72);
const NODE = new Color(0x6b5a3a);
const LEAF_LOW = new Color(0x55753f);
const LEAF_HIGH = new Color(0xa3bd76);
const HUSK_LOW = new Color(0x7a4038);
const HUSK_HIGH = new Color(0xc79a7c);

/** Part of a flower head: how far up the stem it is, and how far out from it. */
interface Bud {
  height: number;
  x: number;
  y: number;
  z: number;
}

export function createStemsStage(scene: Scene, stems: readonly GrassStem[]): StemsStage {
  const perStem = (RINGS + 1) * SIDES;
  const perLeaf = (ROWS + 1) * 3;
  const perHead = SPIKELETS * 6;
  const leafCount = stems.reduce((sum, stem) => sum + stem.leaves.length, 0);
  const count = stems.length * (perStem + perHead) + leafCount * perLeaf;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const colour = new Float32Array(count * 3);
  const index: number[] = [];
  const buds: Bud[][] = [];
  const ink = new Color();
  let next = 0;

  function paint(at: number, from: Color, to: Color, t: number, shade = 1) {
    ink.lerpColors(from, to, t).multiplyScalar(shade).toArray(colour, at * 3);
  }

  for (const stem of stems) {
    const rand = mulberry32((stem.phase * 1e6) >>> 0);
    const first = next;
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;
      const height = t * stem.height;
      // Grass is jointed. Each joint is where a leaf grows from.
      const joint = stem.leaves.some((leaf) => Math.abs(leaf.height - height) < stem.height / RINGS / 2);
      for (let j = 0; j < SIDES; j++) {
        const at = first + i * SIDES + j;
        const angle = (j / SIDES) * Math.PI * 2;
        normal[at * 3] = Math.cos(angle);
        normal[at * 3 + 2] = Math.sin(angle);
        if (joint) paint(at, STALK, NODE, 0.45);
        else paint(at, FOOT, STALK, Math.min(1, t * 1.6));
        if (i === RINGS) continue;
        const beside = first + i * SIDES + ((j + 1) % SIDES);
        index.push(at, at + SIDES, beside, beside, at + SIDES, beside + SIDES);
      }
    }
    next += perStem;

    // Red Fescue's head: small reddish spikelets on short branches, mostly to one side.
    const lean = rand() * Math.PI * 2;
    buds.push(
      Array.from({ length: SPIKELETS }, (_, i) => {
        const t = i / (SPIKELETS - 1);
        const out = (0.13 * (1 - t) + 0.025) * (0.5 + 0.8 * rand());
        const angle = lean + (rand() - 0.5) * 2.4 + (i % 2) * Math.PI * 0.6;
        const bud = {
          height: stem.height - HEAD_LENGTH * (1 - t) * 0.94,
          x: Math.cos(angle) * out,
          y: out * 0.9,
          z: Math.sin(angle) * out,
        };
        const at = next + i * 6;
        for (let k = 0; k < 6; k++) {
          const around = (k - 1) * (Math.PI / 2);
          const end = k === 0 || k === 5;
          normal[(at + k) * 3] = end ? bud.x * 4 : Math.cos(around);
          normal[(at + k) * 3 + 1] = k === 0 ? -0.6 : k === 5 ? 0.8 : 0.1;
          normal[(at + k) * 3 + 2] = end ? bud.z * 4 : Math.sin(around);
          paint(at + k, HUSK_LOW, HUSK_HIGH, k / 5, 0.85 + 0.3 * rand());
        }
        for (let k = 0; k < 4; k++) {
          const a = at + 1 + k;
          const b = at + 1 + ((k + 1) % 4);
          index.push(at, b, a, at + 5, a, b);
        }
        return bud;
      }),
    );
    next += perHead;

    for (let l = 0; l < stem.leaves.length; l++) {
      for (let i = 0; i <= ROWS; i++) {
        const at = next + i * 3;
        for (let j = 0; j < 3; j++) {
          // The midrib catches the light, and the edges are darker.
          paint(at + j, LEAF_LOW, LEAF_HIGH, 0.25 + 0.6 * (i / ROWS), j === 1 ? 1.12 : 0.9);
        }
        if (i === ROWS) continue;
        for (const j of [0, 1]) {
          index.push(at + j, at + j + 1, at + j + 3, at + j + 1, at + j + 4, at + j + 3);
        }
      }
      next += perLeaf;
    }
  }

  const geometry = new BufferGeometry();
  const places = new BufferAttribute(position, 3);
  const normals = new BufferAttribute(normal, 3);
  geometry.setAttribute('position', places);
  geometry.setAttribute('normal', normals);
  geometry.setAttribute('color', new BufferAttribute(colour, 3));
  geometry.setIndex(index);
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  thinNearLens(material, 2.3);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Tall grass';
  // The corners move, and there are stems all round the glade.
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  scene.add(mesh);

  /** How much of each leaf is left, and how far its end has been pulled to the jaws. */
  const leaves = stems.map((stem) =>
    stem.leaves.map((leaf) => ({ left: lengthLeft(leaf.bitesLeft, leaf.bitesTotal), held: 0 })),
  );
  const foot: Point = { x: 0, y: 0, z: 0 };
  const target: BitePoint = { x: 0, y: 0, z: 0 };
  const jaws = new Vector3();
  const here = new Vector3();
  const ahead = new Vector3();
  const bow = new Vector3();
  const across = new Vector3();
  const along = new Vector3();
  const face = new Vector3();

  function put(at: number, x: number, y: number, z: number) {
    position[at * 3] = x;
    position[at * 3 + 1] = y;
    position[at * 3 + 2] = z;
  }

  function drawStem(stem: GrassStem, s: number, first: number) {
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;
      alongStem(stem, t * stem.height, foot);
      const thick = STEM_RADIUS * (t < 0.75 ? 1 - 0.45 * t : 0.66 * (1 - (t - 0.75) * 3.2));
      for (let j = 0; j < SIDES; j++) {
        const angle = (j / SIDES) * Math.PI * 2;
        put(
          first + i * SIDES + j,
          foot.x + Math.cos(angle) * thick,
          foot.y,
          foot.z + Math.sin(angle) * thick,
        );
      }
    }
    // The husks hang from the bent tip of it.
    const slope = 2 / stem.height;
    buds[s].forEach((bud, i) => {
      alongStem(stem, bud.height, foot);
      const at = first + perStem + i * 6;
      const x = foot.x + bud.x;
      const y = foot.y + bud.y - (bud.x * stem.bendX + bud.z * stem.bendZ) * slope;
      const z = foot.z + bud.z;
      const tilt = 0.55;
      put(at, x - bud.x * tilt, y - 0.055, z - bud.z * tilt);
      for (let k = 0; k < 4; k++) {
        const around = k * (Math.PI / 2);
        put(at + 1 + k, x + Math.cos(around) * 0.021, y, z + Math.sin(around) * 0.021);
      }
      put(at + 5, x + bud.x * tilt * 1.3, y + 0.085, z + bud.z * tilt * 1.3);
    });
  }

  function drawLeaf(
    stem: GrassStem,
    { height, side, length }: GrassStem['leaves'][number],
    { left, held }: { left: number; held: number },
    first: number,
    time: number,
  ) {
    alongStem(stem, height, foot);
    const outX = Math.cos(side);
    const outZ = Math.sin(side);
    const stir = Math.sin(time * 1.9 + side * 3 + stem.phase) * 0.035;
    const droop = 0.26 + stir;
    // It arches up and over, and hangs at the tip.
    const free = (t: number, out: Vector3) => {
      const r = STEM_RADIUS * 0.6 + length * (0.56 * t + 0.32 * t * t);
      out.set(
        foot.x + outX * r - outZ * stir * t * t,
        foot.y + length * (0.98 * t - (0.98 - droop) * t * t),
        foot.z + outZ * r + outX * stir * t * t,
      );
    };
    if (held > 0) {
      // Between the stem and the jaws it is bent into a bow, as long as what is left of it.
      const chord = Math.hypot(jaws.x - foot.x, jaws.y - foot.y, jaws.z - foot.z);
      const spare = Math.max(0, length * left - chord);
      const sag = Math.min(0.7, Math.sqrt((3 * chord * spare) / 8));
      bow.set(
        (foot.x + jaws.x) / 2 + outX * sag * 1.3,
        (foot.y + jaws.y) / 2 + sag * 1.5,
        (foot.z + jaws.z) / 2 + outZ * sag * 1.3,
      );
    }
    const point = (row: number, out: Vector3) => {
      const t = row / ROWS;
      free(t * left, out);
      if (held <= 0) return;
      const u = 1 - t;
      along.set(
        u * u * foot.x + 2 * u * t * bow.x + t * t * jaws.x,
        u * u * foot.y + 2 * u * t * bow.y + t * t * jaws.y,
        u * u * foot.z + 2 * u * t * bow.z + t * t * jaws.z,
      );
      out.lerp(along, held);
    };
    across.set(-outZ, 0, outX);
    point(0, here);
    for (let i = 0; i <= ROWS; i++) {
      if (i < ROWS) {
        point(i + 1, ahead);
        along.subVectors(ahead, here).normalize();
        face.crossVectors(across, along).normalize();
        if (face.y < 0) face.negate();
      }
      const t = (i / ROWS) * left;
      const wide = LEAF_WIDTH * Math.min(1, 0.45 + t * 3) * (1 - t ** 2.6);
      for (let j = 0; j < 3; j++) {
        const at = first + i * 3 + j;
        const off = (j - 1) * wide;
        // Folded along the middle, like a gutter.
        const lift = j === 1 ? 0 : wide * 0.45;
        put(
          at,
          here.x + across.x * off + face.x * lift,
          here.y + across.y * off + face.y * lift,
          here.z + across.z * off + face.z * lift,
        );
        const tip = (j - 1) * -0.42;
        normal[at * 3] = face.x + across.x * tip;
        normal[at * 3 + 1] = face.y;
        normal[at * 3 + 2] = face.z + across.z * tip;
      }
      here.copy(ahead);
    }
  }

  return {
    biteTarget(eating) {
      if (!eating) return null;
      const stem = stems[eating.stem];
      const leaf = stem.leaves[eating.leaf];
      alongStem(stem, leaf.height, foot);
      target.x = foot.x + Math.cos(leaf.side) * BITE_OUT;
      target.y = foot.y + BITE_UP;
      target.z = foot.z + Math.sin(leaf.side) * BITE_OUT;
      return target;
    },
    update(dt, time, eating, munchProgress, mouth) {
      const point = this.biteTarget(eating);
      if (point) jaws.copy(mouth ?? jaws.set(point.x, point.y, point.z));
      const ease = 1 - Math.exp(-9 * dt);
      let first = 0;
      stems.forEach((stem, s) => {
        drawStem(stem, s, first);
        first += perStem + perHead;
        stem.leaves.forEach((leaf, l) => {
          const drawn = leaves[s][l];
          const eaten = eating?.stem === s && eating.leaf === l;
          drawn.held += (Number(eaten) - drawn.held) * ease;
          if (drawn.held < 0.004) drawn.held = 0;
          const whole = lengthLeft(leaf.bitesLeft, leaf.bitesTotal);
          const goal = eaten
            ? whole + (lengthLeft(leaf.bitesLeft - 1, leaf.bitesTotal) - whole) * munchProgress
            : whole;
          // What is gone never grows back when a bite is broken off.
          drawn.left = Math.min(drawn.left, goal);
          drawLeaf(stem, leaf, drawn, first, time);
          first += perLeaf;
        });
      });
      places.needsUpdate = true;
      normals.needsUpdate = true;
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}

function lengthLeft(bites: number, total: number) {
  return STUB + ((1 - STUB) * bites) / total;
}
