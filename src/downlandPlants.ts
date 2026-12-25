// Plants of the chalk downland, built in code. The first two stand in for any
// Blender model that is missing or has not arrived. The rest cover the open
// hill: they are all cut from one painted sheet, so that they share a material.

import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Quaternion,
  SRGBColorSpace,
  TetrahedronGeometry,
  Vector3,
} from 'three';
import { mulberry32 } from './game/worldLayout';
import { gather } from './moorPlants';

/** Red Fescue: a tuft of very fine leaves, and reddish heads on thin stems. */
export function fescueTuft() {
  const rand = mulberry32(27);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const spikelet = new TetrahedronGeometry(1, 0);
  for (let i = 0; i < 110; i++) {
    const angle = i * 2.39996;
    const out = Math.sqrt(i / 110);
    const lean = 0.08 + 0.62 * out * (0.7 + 0.5 * rand());
    const old = out > 0.8 && rand() < 0.5;
    kit.add(
      blade,
      new Vector3(Math.cos(angle) * out * 0.24, 0, Math.sin(angle) * out * 0.24),
      new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
      new Vector3(0.016, (1.25 - 0.45 * out) * (0.75 + 0.4 * rand()), 0.016),
      old ? 0x9b8a55 : 0x4c6a44,
      old ? 0xd8c78e : 0x9db27a,
    );
  }
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.9 + 0.4;
    const foot = new Vector3(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
    const top = new Vector3(Math.cos(angle) * 0.42, 1.8 + 0.45 * rand(), Math.sin(angle) * 0.42);
    kit.twig(foot, top, 0.014, 0x7d8d57, 0xa58667, 0.5);
    for (let j = 0; j < 9; j++) {
      const at = foot.clone().lerp(top, 0.8 + 0.028 * j);
      const turn = j * 2.4;
      kit.add(
        spikelet,
        at.add(new Vector3(Math.cos(turn) * 0.035, 0, Math.sin(turn) * 0.035)),
        new Euler(0.3, -turn, 0.4),
        new Vector3(0.022, 0.06, 0.022),
        0x8d4f52,
        0xb9807a,
      );
    }
  }
  blade.dispose();
  spikelet.dispose();
  return kit.done();
}

/** Common Knapweed: stiff stems, dark knobs and tufts of purple. */
export function knapweedPlant() {
  const rand = mulberry32(64);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const knob = new IcosahedronGeometry(1, 0);
  const heads: [number, number, number][] = [
    [0, 1.92, 0],
    [0.34, 1.62, 0.16],
    [-0.26, 1.5, -0.24],
    [0.1, 1.36, -0.4],
  ];
  for (const [x, y, z] of heads) {
    const top = new Vector3(x, y, z);
    const fork = new Vector3(x * 0.3, y * 0.5, z * 0.3);
    kit.twig(new Vector3(x * 0.1, 0, z * 0.1), fork, 0.028, 0x4c5c34, 0x5e7040, 0.8);
    kit.twig(fork, top, 0.022, 0x5e7040, 0x6d7a48, 0.8);
    kit.add(knob, top, new Euler(), new Vector3(0.085, 0.1, 0.085), 0x3c2a1e, 0x6a5136);
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.39996;
      const out = Math.sqrt(i / 26);
      const lean = 0.15 + 1.05 * out;
      kit.add(
        blade,
        top.clone().add(new Vector3(0, 0.06, 0)),
        new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
        new Vector3(0.018, 0.2, 0.018),
        0x83307f,
        i % 2 ? 0xc06cc4 : 0xa94fae,
      );
    }
  }
  for (let i = 0; i < 16; i++) {
    const angle = i * 2.39996;
    const lean = 0.7 + 0.6 * rand();
    kit.add(
      blade,
      new Vector3(0, i * 0.075, 0),
      new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
      new Vector3(0.045, 0.5 - i * 0.015, 0.02),
      0x3f5a30,
      0x6f8a4a,
    );
  }
  blade.dispose();
  knob.dispose();
  return kit.done();
}

/** Last year's knapweed, dead and bleached: ribbed stalks, with the dry stars that held the seed. */
export function dryStalk() {
  const rand = mulberry32(310);
  const kit = gather();
  const scale = new ConeGeometry(1, 1, 3, 1, true);
  scale.translate(0, 0.5, 0);
  const knob = new IcosahedronGeometry(1, 1);
  const up = new Vector3(0, 1, 0);

  /** One rib of the stalk runs into the next: straw, with a darker groove between. */
  function length(a: Vector3, b: Vector3, from: number, to: number) {
    const along = b.clone().sub(a);
    const long = along.length();
    const turn = new Quaternion().setFromUnitVectors(up, along.normalize());
    for (const [wide, low, high] of [[1, 0x8a7049, 0x957b51], [0.97, 0xbda272, 0xccb482]] as const) {
      const shape = new CylinderGeometry(to * wide, from * wide, 1, 6, 1, true, wide === 1 ? 0 : 0.52);
      shape.translate(0, 0.5, 0);
      kit.add(shape, a, turn, new Vector3(1, long, 1), low, high);
      shape.dispose();
    }
  }

  function branch(points: [number, number, number][], thick: number, end: number) {
    const line = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
    const pieces = (points.length - 1) * 3;
    const at = (i: number) => line.getPoint(i / pieces);
    const wide = (i: number) => thick + ((end - thick) * i) / pieces;
    for (let i = 0; i < pieces; i++) length(at(i), at(i + 1), wide(i), wide(i + 1));
    for (let i = 3; i < pieces; i += 3) {
      // Each joint is a little swollen and dark.
      kit.add(knob, at(i), new Euler(0, i, 0), new Vector3(wide(i) * 1.2, wide(i) * 0.7, wide(i) * 1.2), 0x6f5636, 0xa3875a);
    }
    const top = at(pieces);
    kit.add(knob, top, new Euler(), new Vector3(0.082, 0.085, 0.082), 0x5b442b, 0x9a7c50);
    for (let i = 0; i < 44; i++) {
      const angle = i * 2.39996;
      const inner = i % 2;
      const lean = inner ? 0.42 : 0.95;
      kit.add(
        scale,
        top,
        new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean, 'YXZ'),
        new Vector3(0.017, (inner ? 0.23 : 0.19) * (0.85 + 0.3 * rand()), 0.017),
        0xa58a5c,
        inner ? 0xf6ecd0 : 0xdcc797,
      );
    }
  }

  branch([[0, -0.05, 0], [0.03, 0.62, 0.01], [0.01, 1.28, -0.02], [0.07, 1.95, 0.01], [0.05, 2.75, 0.04]], 0.082, 0.042);
  branch([[0.01, 1.28, -0.02], [-0.2, 1.62, 0.06], [-0.36, 2.12, 0.1]], 0.038, 0.024);
  branch([[0.07, 1.95, 0.01], [0.26, 2.16, -0.1], [0.34, 2.46, -0.16]], 0.034, 0.022);
  // A few leaves still hang from it, curled up and brown.
  for (const [y, angle] of [[0.62, 0.9], [1.28, 3.9], [1.95, 5.2]]) {
    const out = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    let last = new Vector3(0.03, y, 0);
    for (let i = 1; i <= 4; i++) {
      const next = last.clone().addScaledVector(out, 0.11 - i * 0.012);
      next.y += 0.06 - i * 0.05 - 0.02 * rand();
      kit.twig(last, next, 0.026 - i * 0.004, 0x7a5f3c, 0xa88a5b, 0.8);
      last = next;
    }
  }
  scale.dispose();
  knob.dispose();
  return kit.done();
}

/** Where each plant is on the painted sheet, counting along its rows. */
export const CELL = {
  turf: 0,
  fescue: 1,
  quaking: 2,
  straw: 3,
  knapweed: 4,
  scabious: 5,
  marjoram: 6,
  yellow: 7,
  orchid: 8,
  tall: 9,
  hawthorn: 10,
  sprig: 11,
  bark: 12,
  mound: 13,
  chalk: 14,
} as const;
/** The sheet is this many cells across, and as many down. */
export const CELLS = 4;
const SHEET = 1024;
export const PIXELS = SHEET / CELLS;
/** Kept clear round each cell, so that a neighbour never shows from far off. */
export const MARGIN = 5;
/** Each card is this much wider than it is tall. The painting allows for it. */
export const CARD_WIDE = 1.35;
const WIDE = PIXELS * CARD_WIDE;
const TALL = PIXELS;

/** What it takes to paint a sheet of plants. Every one stands on the bottom edge of its cell. */
export function sheetBrush(seed: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Could not paint the plants');
  const rand = mulberry32(seed);
  const some = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);
  ctx.lineCap = 'round';

  function cell(index: number, draw: () => void) {
    ctx!.save();
    ctx!.translate((index % CELLS) * PIXELS, Math.floor(index / CELLS) * PIXELS);
    ctx!.beginPath();
    ctx!.rect(MARGIN, MARGIN, PIXELS - 2 * MARGIN, PIXELS - MARGIN);
    ctx!.clip();
    ctx!.scale(1 / CARD_WIDE, 1);
    draw();
    ctx!.restore();
  }

  /** One leaf or stem, tapering to its tip. Returns a point on it at any height. */
  function blade(x: number, tipX: number, height: number, width: number, low: string, high: string, thin = 0) {
    // Some start a little higher than others, so a clump has no straight edge at the bottom.
    const foot = TALL - rand() * 12;
    const y = foot - height;
    const midX = x + (tipX - x) * 0.32;
    const midY = foot - height * 0.62;
    const w = width / 2;
    const e = (width * thin) / 2;
    const ink = ctx!.createLinearGradient(0, foot, 0, y);
    ink.addColorStop(0, low);
    ink.addColorStop(1, high);
    ctx!.fillStyle = ink;
    ctx!.beginPath();
    ctx!.moveTo(x - w, foot);
    ctx!.quadraticCurveTo(midX - w, midY, tipX - e, y);
    ctx!.lineTo(tipX + e, y);
    ctx!.quadraticCurveTo(midX + w, midY, x + w, foot);
    ctx!.fill();
    return (t: number) => ({
      x: (1 - t) ** 2 * x + 2 * t * (1 - t) * midX + t * t * tipX,
      y: (1 - t) ** 2 * foot + 2 * t * (1 - t) * midY + t * t * y,
    });
  }
  function dab(x: number, y: number, rx: number, ry: number, turn: number, ink: string) {
    ctx!.fillStyle = ink;
    ctx!.beginPath();
    ctx!.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx!.fill();
  }
  /** Leaves fan out from the middle of the foot. `spread` is how far the tips reach. */
  function tuft(count: number, tall: [number, number], width: number, greens: readonly [string, string][], spread = 0.46) {
    for (let i = 0; i < count; i++) {
      const t = rand() * 2 - 1;
      const [low, high] = some(greens);
      const height = TALL * between(...tall) * Math.sqrt(1 - 0.6 * t * t);
      blade(WIDE * (0.5 + t * 0.13), WIDE * (0.5 + t * spread + (rand() - 0.5) * 0.12), height, width * between(0.7, 1.3), low, high);
    }
  }
  /** Bare stems to hang flowers on. */
  function stems(count: number, tall: [number, number], width: number, low: string, high: string, each: (at: (t: number) => { x: number; y: number }, i: number) => void) {
    for (let i = 0; i < count; i++) {
      const t = ((i + rand()) / count) * 2 - 1;
      const height = TALL * between(...tall) * (1 - 0.18 * t * t);
      const at = blade(WIDE * (0.5 + t * 0.12), WIDE * (0.5 + t * 0.42), height, width, low, high, 0.5);
      each(at, i);
    }
  }

  const leaf = (x: number, y: number, size: number, turn: number, ink: string, edge: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(0, size);
    for (const [px, py] of [[0.75, 0.35], [0.4, 0.1], [0.72, -0.4], [0.3, -0.5], [0, -1], [-0.3, -0.5], [-0.72, -0.4], [-0.4, 0.1], [-0.75, 0.35]]) {
      ctx.lineTo(px * size, py * size);
    }
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, size);
    ctx.lineTo(0, -size * 0.8);
    ctx.stroke();
    ctx.restore();
  };
  /** Leaves heaped over an oval, with the last ones in the brightest of the six inks. */
  const spray = (
    count: number,
    wide: number,
    high: number,
    inks: readonly string[] = ['#33491f', '#3f5a26', '#4d6b2d', '#5f8037', '#76964a', '#8daa5a'],
  ) => {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const out = Math.sqrt(rand());
      const lit = Math.min(5, Math.floor((i / count) * 4.4 + rand() * 1.6));
      leaf(
        WIDE * 0.5 + Math.cos(a) * out * WIDE * wide,
        TALL * 0.5 + Math.sin(a) * out * TALL * high,
        between(9, 15),
        rand() * 6.28,
        inks[lit],
        lit > 3 ? '#a9bf74' : '#5d7a3a',
      );
    }
  };

  return { ctx, rand, some, between, cell, blade, dab, tuft, stems, spray, done: () => asSheet(ctx) };
}

/** The painted sheet of the downs. */
export function paintMeadow(): DataTexture {
  const { ctx, rand, some, between, cell, dab, tuft, stems, spray, done } = sheetBrush(1807);

  const fresh: [string, string][] = [['#46592a', '#8ba04c'], ['#4f6530', '#9fb25a'], ['#3e5530', '#7c9650'], ['#59692f', '#b3b860']];
  const wiry: [string, string][] = [['#4a5e38', '#8fa36a'], ['#576a40', '#a7b377'], ['#6a6a3c', '#c0b578']];
  const dry: [string, string][] = [['#7d6f3e', '#d3c184'], ['#8a7a48', '#e0d09a'], ['#66693a', '#b9b06a']];

  cell(CELL.turf, () => {
    tuft(120, [0.25, 0.9], 4.4, [...fresh, ...fresh, dry[2]]);
  });
  cell(CELL.fescue, () => {
    tuft(90, [0.2, 0.55], 3, wiry);
    stems(26, [0.62, 0.95], 1.9, '#7f8a52', '#ab9268', (at) => {
      const ink = some(['#a06a58', '#b08a6c', '#8c5650', '#bd9f7c', '#a5785f', '#b7a274']);
      for (let j = 0; j < 14; j++) {
        const { x, y } = at(0.75 + 0.018 * j);
        dab(x + (rand() - 0.5) * 6, y, 1.5, 4.4, (rand() - 0.5) * 0.9, rand() < 0.35 ? '#d2bd94' : ink);
      }
    });
  });
  cell(CELL.quaking, () => {
    tuft(70, [0.15, 0.5], 3.4, fresh);
    stems(9, [0.72, 0.95], 2, '#6f8048', '#a89a6c', (at) => {
      for (let j = 0; j < 9; j++) {
        const from = at(0.62 + 0.042 * j);
        const side = j % 2 ? 1 : -1;
        const x = from.x + side * between(4, 20) * (1.15 - j * 0.07);
        const y = from.y + between(-6, 8);
        ctx.strokeStyle = '#8d8a5a';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(x, from.y - 8, x, y);
        ctx.stroke();
        // Each hangs like a small heart, striped with pale edges.
        const ink = some(['#8b6a5c', '#a07f66', '#7d6a4e', '#94705f']);
        dab(x, y + 5, 4.6, 6, 0, ink);
        dab(x, y + 3.4, 3.4, 1, 0, '#d8c9a2');
        dab(x, y + 7, 2.6, 0.9, 0, '#d8c9a2');
      }
    });
  });
  cell(CELL.straw, () => {
    tuft(70, [0.25, 0.7], 3.4, [...dry, fresh[1]]);
    stems(20, [0.6, 0.94], 2.1, '#8c8048', '#d6c488', (at) => {
      for (let j = 0; j < 11; j++) {
        const { x, y } = at(0.8 + 0.018 * j);
        dab(x + (rand() - 0.5) * 3, y, 2.3, 4.2, (rand() - 0.5) * 0.7, some(['#dcca92', '#c3ab70', '#eadcae']));
      }
    });
  });

  cell(CELL.knapweed, () => {
    tuft(50, [0.12, 0.45], 6, [fresh[0], fresh[2]]);
    stems(9, [0.5, 0.88], 3.2, '#4b5a2f', '#6f7a48', (at, i) => {
      const { x, y } = at(1);
      dab(x, y + 4, 6.6, 7.4, 0, '#4a3324');
      dab(x - 1.6, y + 3, 2.6, 4, 0, '#7a5b3c');
      // The odd one is still in bud.
      if (i % 5 === 3) return;
      ctx.lineWidth = 2.3;
      for (let j = 0; j < 44; j++) {
        const turn = -Math.PI / 2 + (rand() - 0.5) * 3.1;
        const long = between(8, 17);
        ctx.strokeStyle = some(['#7f3f9c', '#9650b2', '#aa68c0', '#bf8ccf', '#6a3088']);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(turn) * long * 1.1, y + Math.sin(turn) * long * 0.8);
        ctx.stroke();
      }
    });
  });
  cell(CELL.scabious, () => {
    tuft(46, [0.1, 0.36], 4.6, wiry);
    stems(8, [0.6, 0.93], 2.4, '#66784a', '#8c9a68', (at) => {
      const { x, y } = at(1);
      const wide = between(12, 16);
      for (let j = 0; j < 40; j++) {
        const a = rand() * Math.PI * 2;
        const out = Math.sqrt(rand());
        dab(x + Math.cos(a) * out * wide, y + Math.sin(a) * out * wide * 0.46 - 2 * (1 - out), 3.4, 2.6, a, some(['#a99bd6', '#bdb0e4', '#d3c9f0', '#9689c8', '#c6bbea']));
      }
      for (let j = 0; j < 8; j++) dab(x + (rand() - 0.5) * wide, y - 3 + (rand() - 0.5) * 5, 1.1, 1.1, 0, '#6d5f9c');
    });
  });
  cell(CELL.marjoram, () => {
    tuft(30, [0.12, 0.4], 5, [fresh[2], fresh[0]]);
    stems(15, [0.45, 0.82], 2.4, '#6b4a3a', '#8a6048', (at) => {
      for (let j = 2; j < 9; j++) {
        const { x, y } = at(j / 11);
        dab(x - 6, y, 6, 3.2, 0.4, '#5f7c42');
        dab(x + 6, y, 6, 3.2, -0.4, '#7a9552');
      }
      const { x, y } = at(1);
      for (let j = 0; j < 34; j++) {
        const px = x + (rand() - 0.5) * 34;
        const py = y + rand() * 15 + Math.abs(px - x) * 0.3;
        dab(px, py, 2.8, 2.5, 0, some(['#c08bb8', '#d5adcd', '#a96fa4', '#8b4d80', '#e3c6dc']));
      }
    });
  });
  cell(CELL.yellow, () => {
    tuft(46, [0.12, 0.42], 4.4, fresh);
    for (let i = 0; i < 90; i++) {
      const x = WIDE * between(0.12, 0.88);
      dab(x, TALL - rand() * 66, 5, 3.4, rand() * 3, some(['#5c7a38', '#75944a', '#4c6a32']));
    }
    stems(17, [0.2, 0.5], 2, '#5f7440', '#8a8f4c', (at) => {
      const { x, y } = at(1);
      for (let j = 0; j < 7; j++) {
        const px = x + (rand() - 0.5) * 20;
        const py = y + (rand() - 0.5) * 9;
        dab(px, py, 5, 3.6, (rand() - 0.5) * 1.4, some(['#f2c437', '#f8dd62', '#e6a727']));
        dab(px, py + 1.6, 2, 1.4, 0, '#cf7f22');
      }
    });
  });
  cell(CELL.orchid, () => {
    tuft(40, [0.12, 0.4], 4.2, fresh);
    stems(3, [0.68, 0.88], 4, '#6d8246', '#8f9a5c', (at) => {
      for (let j = 0; j < 6; j++) {
        const { x, y } = at(0.12 + j * 0.09);
        dab(x + (j % 2 ? 7 : -7), y - 7, 2.8, 13, j % 2 ? 0.5 : -0.5, '#7c944c');
      }
      const top = at(1);
      for (let j = 0; j < 90; j++) {
        const t = rand();
        const reach = 3 + 14 * t;
        dab(top.x + (rand() * 2 - 1) * reach, top.y - 10 + t * 42, 3.6, 3, rand() * 3, some(['#cf5b9c', '#e07fb5', '#b9478a', '#eba3cc', '#d56ca7']));
      }
    });
  });
  cell(CELL.tall, () => {
    tuft(90, [0.3, 0.86], 4.2, [...fresh, ...dry, fresh[2]], 0.44);
    stems(15, [0.78, 0.97], 2.4, '#77803f', '#c3b375', (at) => {
      for (let j = 0; j < 16; j++) {
        const { x, y } = at(0.72 + 0.018 * j);
        dab(x + (rand() - 0.5) * 13, y + 3, 1.9, 6, (rand() - 0.5) * 0.8, some(['#cdbb80', '#a9966a', '#b7886c', '#dccf9c']));
      }
    });
  });

  // Hawthorn: small leaves with rounded lobes, dark below and bright on top.
  cell(CELL.hawthorn, () => spray(230, 0.42, 0.42));
  cell(CELL.sprig, () => {
    ctx.strokeStyle = '#5c4a38';
    for (let i = 0; i < 7; i++) {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(WIDE * 0.5, TALL * 0.94);
      ctx.quadraticCurveTo(WIDE * 0.5, TALL * 0.5, WIDE * (0.1 + 0.8 * (i / 6)), TALL * between(0.1, 0.5));
      ctx.stroke();
    }
    spray(165, 0.43, 0.41);
  });
  cell(CELL.bark, () => {
    ctx.fillStyle = '#6d6152';
    ctx.fillRect(0, 0, WIDE, TALL);
    for (let i = 0; i < 260; i++) {
      ctx.strokeStyle = some(['#4a4035', '#8c8170', '#a09684', '#5b5043', '#7b8064']);
      ctx.lineWidth = between(1.5, 5);
      const x = rand() * WIDE;
      const y = rand() * TALL;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + between(-9, 9), y + 20, x + between(-6, 6), y + between(30, 60));
      ctx.stroke();
    }
  });
  cell(CELL.mound, () => {
    ctx.fillStyle = '#66773c';
    ctx.fillRect(0, 0, WIDE, TALL);
    for (let i = 0; i < 3200; i++) {
      const x = rand() * WIDE;
      const y = rand() * TALL;
      ctx.strokeStyle = some(['#4f632f', '#7f9348', '#98a659', '#b3a968', '#5d7038']);
      ctx.lineWidth = between(0.8, 1.5);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + between(-6, 6), y + between(-6, 6));
      ctx.stroke();
    }
    // Little flowers, in patches.
    for (let i = 0; i < 9; i++) {
      const x = rand() * WIDE;
      const y = rand() * TALL;
      for (let j = 0; j < 34; j++) {
        dab(x + (rand() + rand() - 1) * 34, y + (rand() + rand() - 1) * 26, 1.3, 1.1, 0, some(['#b877b4', '#cf9cc9', '#9c5c9c']));
      }
    }
  });
  cell(CELL.chalk, () => {
    // Worn turf at the rim, bare chalk in the middle, with lumps lying on it.
    const patch = (reach: number, ink: string) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = reach * (0.86 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7) + 0.04 * Math.sin(a * 13 + 2));
        ctx.lineTo(WIDE * 0.5 + Math.cos(a) * r * WIDE * 0.5, TALL * 0.5 + Math.sin(a) * r * TALL * 0.5);
      }
      ctx.fill();
    };
    patch(0.94, '#8d8a58');
    patch(0.8, '#b9b28f');
    patch(0.64, '#dedac8');
    for (let i = 0; i < 210; i++) {
      const a = rand() * Math.PI * 2;
      const out = Math.sqrt(rand()) * 0.4;
      const x = WIDE * (0.5 + Math.cos(a) * out);
      const y = TALL * (0.5 + Math.sin(a) * out);
      const r = 1.4 + 6 * rand() ** 2.5;
      dab(x + 1.1, y + 1.4, r, r * 0.8, a, '#a49d86');
      dab(x, y, r, r * 0.78, a, some(['#efebdd', '#e6e1d0', '#f4f1e6', '#d6d0ba']));
    }
    // The turf is creeping back in from the edge.
    for (let i = 0; i < 620; i++) {
      const a = rand() * Math.PI * 2;
      const out = 0.5 - 0.24 * rand() ** 1.7;
      const x = WIDE * (0.5 + Math.cos(a) * out);
      const y = TALL * (0.5 + Math.sin(a) * out);
      ctx.strokeStyle = some(['#7d8a48', '#949c58', '#a9a566', '#6c7a3e']);
      ctx.lineWidth = between(1, 2.2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + between(-9, 9), y + between(-9, 9));
      ctx.stroke();
    }
  });

  return done();
}

/**
 * Clear pixels take the average colour of their cell. Left black, they would
 * leave a dark rim round every flower and blade.
 */
function asSheet(ctx: CanvasRenderingContext2D): DataTexture {
  const { data } = ctx.getImageData(0, 0, SHEET, SHEET);
  for (let c = 0; c < CELLS * CELLS; c++) {
    const left = (c % CELLS) * PIXELS;
    const top = Math.floor(c / CELLS) * PIXELS;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let y = top; y < top + PIXELS; y += 2) {
      for (let x = left; x < left + PIXELS; x += 2) {
        const i = 4 * (y * SHEET + x);
        if (data[i + 3] < 200) continue;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
    }
    if (!n) continue;
    for (let y = top; y < top + PIXELS; y++) {
      for (let x = left; x < left + PIXELS; x++) {
        const i = 4 * (y * SHEET + x);
        if (data[i + 3] > 8) continue;
        data[i] = r / n;
        data[i + 1] = g / n;
        data[i + 2] = b / n;
      }
    }
  }
  const texture = new DataTexture(new Uint8Array(data.buffer), SHEET, SHEET);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

/** Gathers flat cards and round limbs, all cut from the painted sheet. */
export function cuttings() {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const at = new Vector3();
  const edge = MARGIN / PIXELS;

  /** `cell` null leaves the place on the sheet to each copy. `u` and `v` run from 0 to 1, and `v` up the plant. */
  function corner(p: Vector3, lit: Vector3, cell: number | null, u: number, v: number, shade: number) {
    position.push(p.x, p.y, p.z);
    normal.push(lit.x, lit.y, lit.z);
    colour.push(shade, shade, shade);
    const across = edge + u * (1 - 2 * edge);
    const down = 1 - v * (1 - edge);
    if (cell === null) uv.push(across, down);
    else uv.push(((cell % CELLS) + across) / CELLS, (Math.floor(cell / CELLS) + down) / CELLS);
    return position.length / 3 - 1;
  }

  return {
    corner,
    index,
    /** `across` is half its width, `up` all its height. `lit` says which way it seems to face. */
    card(
      foot: Vector3,
      across: Vector3,
      up: Vector3,
      cell: number | null,
      lit: (p: Vector3) => Vector3,
      low: number,
      high: number,
    ) {
      const first = position.length / 3;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        at.copy(foot).addScaledVector(across, u).addScaledVector(up, v);
        corner(at, lit(at), cell, (u + 1) / 2, v, v ? high : low);
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    },
    /** A piece of trunk or branch. */
    limb(from: Vector3, to: Vector3, thick: number, thin: number, cell: number) {
      const along = to.clone().sub(from).normalize();
      // Measured from the same side each time, so that one piece runs into the next without a step.
      const side = new Vector3(0, 0, 1);
      const front = side.clone().cross(along).normalize();
      side.copy(along).cross(front);
      const sides = 5;
      const first = position.length / 3;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(front, Math.sin(a));
        for (const [end, r, v] of [[from, thick, 0], [to, thin, 1]] as const) {
          corner(end.clone().addScaledVector(out, r), out, cell, 0.1 + 0.16 * k, 0.1 + 0.8 * v, 0.9);
        }
        if (k) {
          const n = first + 2 * k;
          index.push(n - 2, n - 1, n + 1, n - 2, n + 1, n);
        }
      }
    },
    done() {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(position, 3));
      geo.setAttribute('normal', new Float32BufferAttribute(normal, 3));
      geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new Float32BufferAttribute(colour, 3));
      geo.setIndex(index);
      return geo;
    },
  };
}

/** One clump of whatever grows there: four cards, standing crosswise and leaning apart. */
export function meadowClump() {
  const kit = cuttings();
  const high = 0.98;
  const wide = (high * CARD_WIDE) / 2;
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI + 0.2;
    const side = i % 2 ? 1 : -1;
    const out = new Vector3(-Math.sin(angle) * side, 0, Math.cos(angle) * side);
    kit.card(
      out.clone().multiplyScalar(0.07).setY(-0.03),
      new Vector3(Math.cos(angle) * wide, 0, Math.sin(angle) * wide),
      out.clone().multiplyScalar(0.3).setY(high),
      null,
      // Lit like the top of a soft mound, not like four flat boards.
      (p) => new Vector3(p.x * 0.5, 1, p.z * 0.5).normalize(),
      0.58,
      1.1,
    );
  }
  return kit.done();
}

/** Leaves over a dome, thick enough to hide what is behind. */
export function crown(
  kit: ReturnType<typeof cuttings>,
  rand: () => number,
  middle: Vector3,
  reach: Vector3,
  count: number,
  size: number,
) {
  for (let i = 0; i < count; i++) {
    // Even spacing round a ball, with nothing right underneath.
    const y = 1 - ((i + 0.5) / count) * 1.42;
    const angle = i * 2.39996 + rand() * 0.5;
    const flat = Math.sqrt(1 - y * y);
    const out = new Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
    const inner = i % 4 === 3;
    const at = out.clone().multiply(reach).multiplyScalar(inner ? 0.55 : 0.78 + 0.2 * rand()).add(middle);
    const face = out
      .clone()
      .add(new Vector3(1.7 * (rand() - 0.5), 0.9 * (rand() - 0.4), 1.7 * (rand() - 0.5)))
      .normalize();
    const across = new Vector3(face.z, 0, -face.x).normalize();
    const up = face.clone().cross(across);
    if (up.y < 0) up.negate();
    // Turned a little each way, so that the edges do not line up.
    const twist = (rand() - 0.5) * 1.6;
    const turned = across.clone().multiplyScalar(Math.cos(twist)).addScaledVector(up, Math.sin(twist));
    up.multiplyScalar(Math.cos(twist)).addScaledVector(across, -Math.sin(twist));
    const s = size * (0.8 + 0.45 * rand());
    const lit = out.clone().multiplyScalar(0.8).add(new Vector3(0, 0.45, 0)).normalize();
    const shade = (inner ? 0.5 : 0.74 + 0.34 * Math.max(0, y)) * (0.88 + 0.24 * rand());
    kit.card(
      at.addScaledVector(up, -s / 2),
      turned.multiplyScalar((s * CARD_WIDE) / 2),
      up.multiplyScalar(s),
      i % 2 ? CELL.sprig : CELL.hawthorn,
      () => lit,
      shade * 0.86,
      shade,
    );
  }
}

/** Hawthorn, low and dense, with a ragged top. */
export function hawthornBush() {
  const rand = mulberry32(71);
  const kit = cuttings();
  crown(kit, rand, new Vector3(-0.15, 0.4, 0), new Vector3(0.95, 0.66, 0.85), 36, 0.66);
  crown(kit, rand, new Vector3(0.42, 0.72, -0.2), new Vector3(0.66, 0.58, 0.6), 22, 0.6);
  crown(kit, rand, new Vector3(-0.5, 0.78, 0.22), new Vector3(0.56, 0.42, 0.52), 17, 0.54);
  crown(kit, rand, new Vector3(0.86, 0.34, 0.4), new Vector3(0.46, 0.38, 0.44), 12, 0.5);
  crown(kit, rand, new Vector3(-0.95, 0.3, -0.35), new Vector3(0.42, 0.34, 0.4), 11, 0.48);
  strays(kit, rand, new Vector3(0, 0.66, 0), new Vector3(1.06, 0.7, 0.94), 26, 0.46);
  return kit.done();
}

/** Loose shoots standing out all over, which break up the outline. */
export function strays(
  kit: ReturnType<typeof cuttings>,
  rand: () => number,
  middle: Vector3,
  reach: Vector3,
  count: number,
  size: number,
) {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + rand();
    const y = 0.15 + 0.85 * ((i + 0.5) / count);
    const flat = Math.sqrt(1 - y * y);
    const out = new Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
    const up = out.clone().add(new Vector3(0, 0.7, 0)).normalize();
    const across = new Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const s = size * (0.75 + 0.6 * rand());
    const lit = out.clone().setY(out.y + 0.5).normalize();
    kit.card(
      out.multiply(reach).multiplyScalar(0.82).add(middle),
      across.multiplyScalar(s * 0.62),
      up.multiplyScalar(s),
      CELL.sprig,
      () => lit,
      0.72,
      1.04,
    );
  }
}

/** A small thorn tree, leaning the way the wind has pushed it. */
export function thornTree() {
  const rand = mulberry32(52);
  const kit = cuttings();
  const trunk = [
    new Vector3(0, -0.05, 0),
    new Vector3(0.1, 0.75, 0.05),
    new Vector3(0.42, 1.45, -0.04),
    new Vector3(0.95, 2.1, 0.06),
  ];
  for (let i = 1; i < trunk.length; i++) {
    kit.limb(trunk[i - 1], trunk[i], 0.2 - 0.045 * (i - 1), 0.155 - 0.045 * (i - 1), CELL.bark);
  }
  for (const [x, y, z] of [[-0.45, 2.2, 0.3], [0.7, 2.5, 0.75], [1.8, 2.5, -0.2], [0.6, 2.6, -0.7]]) {
    kit.limb(trunk[2], new Vector3(x, y, z), 0.085, 0.035, CELL.bark);
  }
  // Shelves of leaf with daylight between them, drawn out downwind.
  crown(kit, rand, new Vector3(0.35, 2.62, 0.1), new Vector3(0.95, 0.5, 0.85), 30, 0.74);
  crown(kit, rand, new Vector3(1.2, 2.98, -0.15), new Vector3(0.85, 0.44, 0.7), 24, 0.7);
  crown(kit, rand, new Vector3(1.95, 2.55, 0.3), new Vector3(0.75, 0.34, 0.55), 18, 0.62);
  crown(kit, rand, new Vector3(0.9, 2.42, -0.75), new Vector3(0.6, 0.32, 0.45), 13, 0.58);
  strays(kit, rand, new Vector3(1.05, 2.66, 0), new Vector3(1.55, 0.6, 1), 14, 0.44);
  return kit.done();
}

/** An old grassy anthill, with a scrape of bare chalk at its foot. */
export function anthill() {
  const rand = mulberry32(18);
  const kit = cuttings();
  const rings = 5;
  const sides = 15;
  const lift = (r: number, a: number) =>
    1.02 * Math.cos((r * Math.PI) / 2) ** 0.8 * (1 + 0.1 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(a * 5));
  const at = new Vector3();
  for (let i = 0; i <= rings; i++) {
    for (let k = 0; k <= sides; k++) {
      const r = i / rings;
      const a = (k / sides) * Math.PI * 2;
      const wide = r * (1.5 + 0.14 * Math.sin(a * 3 + 0.6));
      at.set(Math.cos(a) * wide, lift(r, a) - 0.02, Math.sin(a) * wide);
      const n = kit.corner(
        at,
        new Vector3(at.x * 0.6, 0.55 + 0.5 * (1 - r), at.z * 0.6).normalize(),
        CELL.mound,
        0.5 + at.x * 0.29,
        0.5 + at.z * 0.29,
        1.3 - 0.45 * r * r,
      );
      if (i && k) {
        const up = n - sides - 1;
        kit.index.push(up - 1, up, n, up - 1, n, n - 1);
      }
    }
  }
  // Longer tufts on top, and a ring of them to hide where it meets the ground.
  for (let i = 0; i < 38; i++) {
    const a = i * 2.39996;
    const r = i < 20 ? 0.2 + 0.7 * Math.sqrt(i / 20) : 0.97;
    const turn = rand() * Math.PI;
    const high = 0.34 + 0.24 * rand();
    kit.card(
      new Vector3(Math.cos(a) * r * 1.5, lift(r, a) - 0.05, Math.sin(a) * r * 1.5),
      new Vector3(Math.cos(turn) * high * 0.7, 0, Math.sin(turn) * high * 0.7),
      new Vector3(Math.cos(a) * 0.12, high, Math.sin(a) * 0.12),
      [CELL.turf, CELL.fescue, CELL.turf, CELL.yellow][i % 4],
      () => new Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(),
      0.6,
      1.1,
    );
  }
  // Lying almost flat, just proud of the ground.
  kit.card(
    new Vector3(0.1, 0.035, 2.75),
    new Vector3(1.5, 0, 0.4),
    new Vector3(0.45, 0.16, -1.75),
    CELL.chalk,
    () => new Vector3(0, 1, 0),
    1,
    1,
  );
  return kit.done();
}

/** Short turf, thatch, tiny leaves and crumbs of chalk. The edges join up, so it can be laid as tiles. */
export function paintDownFloor(): CanvasTexture {
  const rand = mulberry32(406);
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = 1024);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the ground');
  const some = (list: readonly string[]) => list[Math.floor(rand() * list.length)];
  ctx.fillStyle = '#626d38';
  ctx.fillRect(0, 0, size, size);
  const wrapped = (reach: number, draw: (x: number, y: number) => void) => {
    const x = rand() * size;
    const y = rand() * size;
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (x + dx < -reach || x + dx > size + reach || y + dy < -reach || y + dy > size + reach) continue;
        draw(x + dx, y + dy);
      }
    }
  };
  const blot = (count: number, least: number, most: number, alpha: number, inks: readonly string[]) => {
    for (let i = 0; i < count; i++) {
      const r = least + rand() * (most - least);
      const turn = rand() * 3;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = some(inks);
      wrapped(r, (x, y) => {
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.7, turn, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  };
  blot(600, 18, 60, 0.15, ['#4b5a2c', '#7f8b45', '#8f8c55', '#586a34', '#6e7140']);
  blot(1700, 2, 9, 0.28, ['#475629', '#85954c', '#97935c', '#3d4a26', '#6c6642']);
  // Fallen thatch lies any way, with living blades over it.
  const strands = (count: number, inks: readonly string[], least: number, most: number, alpha: number) => {
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const long = least + rand() * (most - least);
      const turn = rand() * Math.PI * 2;
      const bend = turn + (rand() - 0.5) * 0.6;
      ctx.globalAlpha = alpha * (0.5 + 0.5 * rand());
      ctx.strokeStyle = some(inks);
      ctx.lineWidth = 0.8 + rand() * 0.9;
      wrapped(long, (x, y) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(
          x + Math.cos(bend) * long * 0.5,
          y + Math.sin(bend) * long * 0.5,
          x + Math.cos(turn) * long,
          y + Math.sin(turn) * long,
        );
        ctx.stroke();
      });
    }
  };
  strands(3400, ['#8f8a55', '#a19a65', '#7f7c4b', '#6c6e41'], 6, 18, 0.4);
  strands(10500, ['#6c813a', '#80944a', '#5b7233', '#8fa055', '#748944', '#4c6130'], 4, 13, 0.65);
  // Low rosettes and creeping leaves.
  for (let i = 0; i < 320; i++) {
    const r = 2 + rand() * 2.6;
    const leaves = 4 + Math.floor(rand() * 4);
    const turn = rand() * 6;
    const ink = some(['#566f34', '#627c3c', '#6f8a47', '#4a6230']);
    ctx.globalAlpha = 0.7;
    wrapped(3 * r, (x, y) => {
      for (let k = 0; k < leaves; k++) {
        const a = turn + (k / leaves) * Math.PI * 2;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r, r * 0.55, a, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  for (let i = 0; i < 170; i++) {
    const r = 1 + rand() ** 3 * 2.6;
    const turn = rand() * 3;
    const ink = some(['#ece8da', '#d8d2bd', '#f5f2e8']);
    ctx.globalAlpha = 0.9;
    wrapped(r + 2, (x, y) => {
      for (const [shift, paint] of [[1.2, '#4b4a30'], [0, ink]] as const) {
        ctx.fillStyle = paint;
        ctx.beginPath();
        ctx.ellipse(x + shift, y + shift, r, r * 0.72, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  return new CanvasTexture(canvas);
}
