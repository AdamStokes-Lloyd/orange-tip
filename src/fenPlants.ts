// Plants of the fen, built in code. The first two stand in for any Blender model
// that is missing or has not arrived. The rest cover the open fen: they are all
// cut from one painted sheet, so that they share a material.

import { CanvasTexture, ConeGeometry, type DataTexture, Euler, IcosahedronGeometry, Vector3 } from 'three';
import { CARD_WIDE, CELLS, crown, cuttings, MARGIN, PIXELS, sheetBrush, strays } from './downlandPlants';
import { mulberry32 } from './game/worldLayout';
import { gather } from './moorPlants';

/** Milk-parsley: a tall hollow stem, ferny leaves, and flat heads of tiny white flowers. */
export function milkParsley() {
  const rand = mulberry32(61);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const floret = new IcosahedronGeometry(1, 0);
  const top = new Vector3(0.02, 1.95, 0);
  kit.twig(new Vector3(0, 0, 0), top, 0.036, 0x5a6b3a, 0x7f9450, 0.7);
  const heads: [Vector3, Vector3, number][] = [
    [top, new Vector3(0.03, 2.28, 0), 0.34],
    [new Vector3(0.01, 1.35, 0), new Vector3(0.42, 1.98, 0.14), 0.22],
    [new Vector3(0.01, 1.2, 0), new Vector3(-0.36, 1.78, -0.2), 0.2],
  ];
  for (const [fork, head, wide] of heads) {
    const joint = head.clone().add(new Vector3(0, -0.16, 0));
    kit.twig(fork, joint, 0.02, 0x7f9450, 0x8ba35c, 0.7);
    for (let i = 0; i < 20; i++) {
      const angle = i * 2.39996;
      const out = Math.sqrt((i + 0.5) / 20) * wide;
      const at = head.clone().add(new Vector3(Math.cos(angle) * out, -out * out * 0.5, Math.sin(angle) * out));
      kit.twig(joint, at, 0.006, 0x8ba35c, 0xa9bd7c, 0.7);
      kit.add(floret, at, new Euler(0, angle, 0), new Vector3(0.05, 0.022, 0.05), 0xdfe6cc, 0xffffff);
    }
  }
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.39996;
    const foot = new Vector3(0, 0.1 + i * 0.13, 0);
    const reach = 0.72 - i * 0.05;
    const tip = foot.clone().add(new Vector3(Math.cos(angle) * reach, 0.26, Math.sin(angle) * reach));
    kit.twig(foot, tip, 0.012, 0x4d6b33, 0x6f9142, 0.5);
    for (let j = 1; j < 9; j++) {
      const at = foot.clone().lerp(tip, j / 9);
      for (const side of [-1, 1]) {
        kit.add(
          blade,
          at,
          new Euler(0, -angle + side * 1.1, -1.15 + rand() * 0.2),
          new Vector3(0.03, 0.2 * (1.1 - j / 10), 0.012),
          0x4d7434,
          0x7fa64c,
        );
      }
    }
  }
  blade.dispose();
  floret.dispose();
  return kit.done();
}

/** Ragged-Robin: thin stems, and pink petals each torn into four narrow strips. */
export function raggedRobin() {
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const heads = [
    new Vector3(0, 1.72, 0),
    new Vector3(0.24, 1.5, 0.12),
    new Vector3(-0.22, 1.42, 0.16),
    new Vector3(0.06, 1.3, -0.26),
  ];
  for (const head of heads) {
    kit.twig(new Vector3(head.x * 0.2, 0, head.z * 0.2), head, 0.016, 0x55683c, 0x7a5a50, 0.7);
    for (let i = 0; i < 20; i++) {
      const petal = Math.floor(i / 4);
      const angle = petal * 1.2566 + ((i % 4) - 1.5) * 0.2;
      kit.add(
        blade,
        head,
        new Euler(Math.sin(angle) * 1.25, 0, -Math.cos(angle) * 1.25),
        new Vector3(0.018, i % 4 === 1 || i % 4 === 2 ? 0.2 : 0.15, 0.01),
        0xc2467f,
        0xf59cc3,
      );
    }
  }
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.39996;
    kit.add(
      blade,
      new Vector3(0, i * 0.06, 0),
      new Euler(Math.sin(angle) * 0.9, 0, -Math.cos(angle) * 0.9),
      new Vector3(0.03, 0.42 - i * 0.02, 0.014),
      0x3f5c30,
      0x6f9148,
    );
  }
  blade.dispose();
  return kit.done();
}

/** Where each plant is on the painted sheet of the fen. The last rows match the sheet of the downs, so its trees can be cut from either. */
export const FEN_CELL = {
  sedge: 0,
  sawSedge: 1,
  greenReed: 2,
  /** A tall reed takes two cells, one on top of the other. */
  reedTop: 3,
  rush: 4,
  oldReed: 5,
  herbs: 6,
  reedFoot: 7,
  moss: 8,
  fern: 9,
  leaves: 10,
  sprig: 11,
  bark: 12,
  pad: 13,
} as const;

const WIDE = PIXELS * CARD_WIDE;
const TALL = PIXELS;

/** The painted sheet that covers the fen. */
export function paintFen(): DataTexture {
  const { ctx, rand, some, between, cell, blade, dab, tuft, stems, done } = sheetBrush(4114);
  const fresh: [string, string][] = [['#3d5a24', '#8fb04a'], ['#466529', '#a3bf58'], ['#35522b', '#7ba04c'], ['#4f6a2c', '#b9c860']];
  const blue: [string, string][] = [['#2f4d30', '#7da36a'], ['#385a36', '#93b678'], ['#2c4a34', '#6d9566']];
  const straw: [string, string][] = [['#80703f', '#d8c68b'], ['#8d7b48', '#e6d6a2'], ['#75693c', '#c4ad70']];

  /** A long leaf that leaves the stem, rises and hangs over. */
  function ribbon(x: number, y: number, long: number, side: number, wide: number, lift: number, colour: string) {
    ctx.fillStyle = colour;
    const tipX = x + side * long;
    const tipY = y - lift + long * 0.28;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + side * long * 0.45, y - lift - wide, tipX, tipY);
    ctx.quadraticCurveTo(x + side * long * 0.42, y - lift + wide * 1.5, x, y + wide * 1.6);
    ctx.fill();
  }
  /** The feathery head of a reed, drooping a little to one side. */
  function plume(x: number, y: number, long: number, side: number, inks: readonly string[]) {
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 46; i++) {
      const t = rand();
      const fromX = x + side * long * 0.24 * t * t;
      const fromY = y + long * (1 - t);
      const out = (0.1 + 0.32 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12))) * long;
      ctx.strokeStyle = some(inks);
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      const away = (rand() - 0.35) * out * side;
      ctx.quadraticCurveTo(fromX + away * 0.6, fromY - long * 0.16, fromX + away, fromY - long * 0.05 + Math.abs(away) * 0.5);
      ctx.stroke();
    }
  }
  const buff = ['#b99f74', '#cdb68a', '#a58a63', '#dfcda4', '#97795a'];

  cell(FEN_CELL.sedge, () => {
    tuft(105, [0.3, 0.92], 4.6, [...fresh, ...fresh, straw[2]], 0.5);
    stems(5, [0.62, 0.9], 2.6, '#55702f', '#8fa552', (at) => {
      // Small brown spikes, one above another.
      for (let j = 0; j < 3; j++) {
        const { x, y } = at(0.8 + 0.09 * j);
        dab(x + (j - 1) * 2, y, 2.6, 9 - j, 0.2 * (j - 1), some(['#6b4c2e', '#805c38', '#59422a']));
      }
    });
  });
  cell(FEN_CELL.sawSedge, () => {
    // Stiff grey-green swords, each with a pale keel, and heads of rust-brown.
    for (let i = 0; i < 40; i++) {
      const t = rand() * 2 - 1;
      const [low, high] = some(blue);
      const height = TALL * between(0.42, 0.93) * Math.sqrt(1 - 0.5 * t * t);
      const from = WIDE * (0.5 + t * 0.12);
      const to = WIDE * (0.5 + t * 0.46 + (rand() - 0.5) * 0.1);
      const wide = between(6, 10);
      blade(from, to, height, wide, low, high);
      blade(from + wide * 0.12, to, height * 0.97, wide * 0.22, '#7c9a68', '#c9d8a4');
    }
    stems(4, [0.8, 0.96], 3.4, '#5e7040', '#8d8a50', (at) => {
      for (let j = 0; j < 3; j++) {
        const middle = at(0.72 + 0.13 * j);
        for (let k = 0; k < 12; k++) {
          dab(middle.x + (rand() + rand() - 1) * (17 - 3 * j), middle.y + (rand() - 0.5) * 17, 3, 2.3, rand() * 3, some(['#7a5a3a', '#8c6c46', '#5f472e', '#a08058']));
        }
      }
    });
  });
  cell(FEN_CELL.greenReed, () => {
    tuft(26, [0.15, 0.4], 5, fresh);
    stems(13, [0.7, 0.97], 3.4, '#4c6a34', '#9cb75a', (at, i) => {
      for (let j = 0; j < 6; j++) {
        const { x, y } = at(0.28 + 0.12 * j);
        ribbon(x, y, between(26, 52) * (1 - j * 0.07), (i + j) % 2 ? 1 : -1, 3.4, between(14, 26), some(['#5c8238', '#7da04a', '#4b7034', '#93b25a']));
      }
    });
  });
  cell(FEN_CELL.rush, () => {
    tuft(72, [0.42, 0.96], 3, [['#2f4a26', '#5f8040'], ['#38552a', '#73934a'], ['#2a4428', '#527440']], 0.4);
    for (let i = 0; i < 11; i++) {
      // The flowers sit in a knot at the side, short of the tip.
      const x = WIDE * between(0.24, 0.76);
      const y = TALL * between(0.14, 0.4);
      for (let k = 0; k < 9; k++) dab(x + (rand() - 0.5) * 11, y + (rand() - 0.5) * 10, 2, 2.6, rand(), some(['#7d5a38', '#92704a', '#5f432b']));
    }
  });
  cell(FEN_CELL.oldReed, () => {
    tuft(26, [0.2, 0.55], 4.6, [...fresh, straw[0]]);
    stems(12, [0.66, 0.9], 2.8, '#86764a', '#cdb984', (at, i) => {
      const { x, y } = at(1);
      if (i % 3) plume(x, y - 10, 34, i % 2 ? 1 : -1, buff);
      const leaf = at(0.5);
      ribbon(leaf.x, leaf.y, between(20, 40), i % 2 ? 1 : -1, 2.6, 10, some(['#b5a068', '#cbb680', '#7f9a4c']));
    });
  });
  cell(FEN_CELL.herbs, () => {
    tuft(60, [0.12, 0.5], 4.2, fresh);
    for (let i = 0; i < 120; i++) {
      dab(WIDE * between(0.1, 0.9), TALL - rand() * 90, 6, 3.6, rand() * 3, some(['#4f7434', '#6d9444', '#3f622e', '#86aa52']));
    }
    stems(17, [0.3, 0.72], 1.9, '#5f7a3c', '#8a9a58', (at, i) => {
      const { x, y } = at(1);
      const inks = i % 3 ? ['#e39ac0', '#d27fae', '#f0bcd6'] : ['#f3f1e2', '#e2e4c8', '#fffdf2'];
      for (let j = 0; j < 8; j++) dab(x + (rand() - 0.5) * 15, y + (rand() - 0.5) * 7, 2.7, 1.9, rand() * 3, some(inks));
    });
  });
  // Tall reeds, painted across two cells: old straw with its plumes, and this year's green coming up through it.
  ctx.save();
  ctx.translate((FEN_CELL.reedTop % CELLS) * PIXELS, 0);
  ctx.beginPath();
  ctx.rect(MARGIN, MARGIN, PIXELS - 2 * MARGIN, 2 * PIXELS - MARGIN);
  ctx.clip();
  for (let i = 0; i < 44; i++) {
    const t = rand() * 2 - 1;
    const old = i % 5 < 2;
    const top = 2 * PIXELS * (old ? between(0.06, 0.2) : between(0.1, 0.42)) + 40 * t * t;
    const from = PIXELS * (0.5 + 0.34 * t);
    const to = PIXELS * (0.5 + 0.4 * t) + between(-9, 9);
    const shade = ctx.createLinearGradient(0, top, 0, 2 * PIXELS);
    const [low, high] = old ? some(straw) : some([...blue, ...fresh]);
    shade.addColorStop(0, high);
    shade.addColorStop(0.55, high);
    shade.addColorStop(1, low);
    ctx.strokeStyle = shade;
    ctx.lineWidth = old ? 2.6 : 3.4;
    ctx.beginPath();
    ctx.moveTo(from, 2 * PIXELS);
    ctx.quadraticCurveTo(from, PIXELS, to, top);
    ctx.stroke();
    const leaves = old ? 3 : 8;
    for (let j = 0; j < leaves; j++) {
      const u = between(0.2, 0.97);
      const x = (1 - u) ** 2 * from + 2 * u * (1 - u) * from + u * u * to;
      const y = (1 - u) ** 2 * 2 * PIXELS + 2 * u * (1 - u) * PIXELS + u * u * top;
      ribbon(x, y, between(26, 62), rand() < 0.5 ? 1 : -1, old ? 2 : 3.2, between(12, 30), old ? some(['#bda76e', '#d2be88', '#a48f5a']) : some(['#5b8038', '#779c48', '#476c36', '#91b058', '#a7c069']));
    }
    if (old) plume(to, top - 22, 50, rand() < 0.5 ? 1 : -1, buff);
  }
  ctx.restore();

  cell(FEN_CELL.moss, () => {
    tuft(34, [0.08, 0.34], 3, fresh);
    for (let i = 0; i < 620; i++) {
      const t = rand() * 2 - 1;
      const high = 74 * Math.sqrt(1 - t * t) * rand();
      const lit = high / 74 + rand() * 0.4;
      dab(WIDE * (0.5 + t * 0.44), TALL - high, 3.6, 3, 0, lit > 0.9 ? some(['#b4cc50', '#c6d868']) : lit > 0.45 ? some(['#87a63a', '#98b644']) : some(['#4c6a24', '#5d7c2c']));
    }
  });
  cell(FEN_CELL.fern, () => {
    for (let i = 0; i < 9; i++) {
      const t = (i / 8) * 2 - 1;
      const at = blade(WIDE * (0.5 + t * 0.05), WIDE * (0.5 + t * 0.4), TALL * between(0.62, 0.95) * (1 - 0.3 * t * t), 2.6, '#54682e', '#8fae50', 0.3);
      for (let j = 0; j < 30; j++) {
        const u = 0.14 + (0.84 * j) / 30;
        const { x, y } = at(u);
        const long = 30 * Math.sin(Math.PI * Math.min(1, 0.18 + u * 0.8)) * (1 - 0.35 * u);
        for (const side of [-1, 1]) ribbon(x, y, long, side, 1.9, 5, j % 2 ? '#7da044' : '#5f8636');
      }
    }
  });
  // Oval leaves, silvery on some, for sallow and alder alike.
  const spray = (count: number, wide: number, high: number) => {
    const inks = ['#31482a', '#3d5932', '#4d6d3c', '#64864a', '#7f9f60', '#a3b98a'];
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const out = Math.sqrt(rand());
      const lit = Math.min(5, Math.floor((i / count) * 4.4 + rand() * 1.6));
      const x = WIDE * 0.5 + Math.cos(a) * out * WIDE * wide;
      const y = TALL * 0.5 + Math.sin(a) * out * TALL * high;
      const turn = rand() * Math.PI;
      const size = between(8, 13);
      dab(x, y, size, size * 0.56, turn, inks[lit]);
      ctx.strokeStyle = lit > 3 ? '#c2d0a4' : '#64814c';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(turn) * size * 0.9, y - Math.sin(turn) * size * 0.9);
      ctx.lineTo(x + Math.cos(turn) * size * 0.9, y + Math.sin(turn) * size * 0.9);
      ctx.stroke();
    }
  };
  cell(FEN_CELL.leaves, () => spray(260, 0.42, 0.42));
  cell(FEN_CELL.sprig, () => {
    ctx.strokeStyle = '#5a5040';
    for (let i = 0; i < 7; i++) {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(WIDE * 0.5, TALL * 0.94);
      ctx.quadraticCurveTo(WIDE * 0.5, TALL * 0.5, WIDE * (0.1 + 0.8 * (i / 6)), TALL * between(0.1, 0.5));
      ctx.stroke();
    }
    spray(170, 0.43, 0.41);
  });
  cell(FEN_CELL.bark, () => {
    ctx.fillStyle = '#5d574c';
    ctx.fillRect(0, 0, WIDE, TALL);
    for (let i = 0; i < 260; i++) {
      ctx.strokeStyle = some(['#3f3a32', '#7b7566', '#938d7c', '#4c463c', '#6c7358']);
      ctx.lineWidth = between(1.5, 5);
      const x = rand() * WIDE;
      const y = rand() * TALL;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + between(-9, 9), y + 20, x + between(-6, 6), y + between(30, 60));
      ctx.stroke();
    }
  });
  cell(FEN_CELL.pad, () => {
    // One floating leaf from above: a wax-green round with a cut to the middle.
    const x = WIDE / 2;
    const y = TALL / 2;
    const round = (r: number, colour: string | CanvasGradient) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(x, y + 6);
      ctx.ellipse(x, y, r * CARD_WIDE, r, 0, Math.PI * 0.56, Math.PI * 2.44);
      ctx.fill();
    };
    const wax = ctx.createRadialGradient(x, y, 8, x, y, 150);
    wax.addColorStop(0, '#a9bd62');
    wax.addColorStop(0.5, '#6f9142');
    wax.addColorStop(1, '#4f7436');
    round(120, '#8a6a3c');
    round(116, wax);
    ctx.strokeStyle = '#a8bf6c';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 19; i++) {
      const a = Math.PI * (0.6 + (1.8 * i) / 18);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 104 * CARD_WIDE, y + Math.sin(a) * 104);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.3;
    for (let i = 0; i < 40; i++) dab(x + (rand() - 0.5) * 210, y + (rand() - 0.5) * 150, between(2, 8), between(2, 6), 0, some(['#c0a452', '#86592f', '#5f8a3c']));
    ctx.globalAlpha = 1;
  });
  return done();
}

/** A stand of reeds, one unit high: tall cards in two lengths, leaning apart a little. */
export function reedClump() {
  const kit = cuttings();
  const wide = 0.27;
  const lit = (p: Vector3) => new Vector3(p.x * 0.7, 0.8, p.z * 0.7).normalize();
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI + 0.35;
    const side = i % 2 ? 1 : -1;
    const across = new Vector3(Math.cos(angle) * wide, 0, Math.sin(angle) * wide);
    const out = new Vector3(-Math.sin(angle) * side, 0, Math.cos(angle) * side);
    const foot = out.clone().multiplyScalar(0.05 + 0.03 * i).setY(-0.02);
    const high = 1 - 0.07 * (i % 3);
    const rise = out.clone().multiplyScalar(0.02).setY(high / 2);
    kit.card(foot, across, rise, FEN_CELL.reedFoot, lit, 0.42, 0.86);
    kit.card(foot.clone().add(rise), across, out.clone().multiplyScalar(0.07).setY(high / 2), FEN_CELL.reedTop, lit, 0.86, 1.16);
  }
  return kit.done();
}

/** One floating leaf, flat on the water, one unit across. */
export function lilyPad() {
  const kit = cuttings();
  kit.card(new Vector3(0, 0, 0.5), new Vector3(0.5, 0, 0), new Vector3(0, 0, -1), FEN_CELL.pad, () => new Vector3(0, 1, 0), 1, 1);
  return kit.done();
}

/** An alder: a dark, narrow tree with several trunks, that stands with its feet in the wet. */
export function alderTree() {
  const rand = mulberry32(88);
  const kit = cuttings();
  const top = new Vector3(0.12, 3.5, 0);
  for (const [x, z, high] of [[0, 0, 1], [-0.34, 0.16, 0.8], [0.3, -0.26, 0.74]]) {
    const foot = new Vector3(x * 0.6, -0.05, z * 0.6);
    const knee = new Vector3(x * 1.2, 1.5 * high, z * 1.2);
    kit.limb(foot, knee, 0.14 * high, 0.1 * high, FEN_CELL.bark);
    kit.limb(knee, top.clone().multiplyScalar(high).add(new Vector3(x * 1.6, 0, z * 1.6)), 0.1 * high, 0.03, FEN_CELL.bark);
  }
  crown(kit, rand, new Vector3(0.05, 1.7, 0.1), new Vector3(1.05, 0.7, 0.95), 28, 0.74);
  crown(kit, rand, new Vector3(-0.12, 2.6, -0.05), new Vector3(0.92, 0.78, 0.86), 30, 0.72);
  crown(kit, rand, new Vector3(0.14, 3.6, 0.04), new Vector3(0.62, 0.72, 0.6), 22, 0.62);
  strays(kit, rand, new Vector3(0, 2.5, 0), new Vector3(1.02, 1.7, 0.96), 22, 0.5);
  return kit.done();
}

/** Wet peat and moss, with fallen reed lying any way over it. The edges join up, so it can be laid as tiles. */
export function paintFenFloor(): CanvasTexture {
  const rand = mulberry32(903);
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = 1024);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the ground');
  const some = (list: readonly string[]) => list[Math.floor(rand() * list.length)];
  ctx.fillStyle = '#4c4a2b';
  ctx.fillRect(0, 0, size, size);
  const wrapped = (reach: number, draw: (x: number, y: number) => void, x = rand() * size, y = rand() * size) => {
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
        ctx.ellipse(x, y, r, r * 0.72, turn, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  };
  blot(420, 22, 74, 0.2, ['#33311d', '#5d6a30', '#6d7a38', '#3d3a22', '#55602c']);
  blot(1500, 3, 12, 0.32, ['#2f2c1a', '#65753a', '#46431f', '#76853f', '#39351f']);
  const strands = (count: number, inks: readonly string[], least: number, most: number, wide: number, alpha: number) => {
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const long = least + rand() * (most - least);
      const turn = rand() * Math.PI * 2;
      const bend = turn + (rand() - 0.5) * 0.5;
      ctx.globalAlpha = alpha * (0.5 + 0.5 * rand());
      const paint = some(inks);
      const thick = wide * (0.6 + 0.8 * rand());
      wrapped(long, (x, y) => {
        for (const [shift, shade, over] of [[1.4, '#24210f', 1.2], [0, paint, 1]] as const) {
          ctx.strokeStyle = shade;
          ctx.lineWidth = thick * over;
          ctx.beginPath();
          ctx.moveTo(x + shift, y + shift);
          ctx.quadraticCurveTo(x + Math.cos(bend) * long * 0.5 + shift, y + Math.sin(bend) * long * 0.5 + shift, x + Math.cos(turn) * long + shift, y + Math.sin(turn) * long + shift);
          ctx.stroke();
        }
      });
    }
  };
  // Last year's reed and sedge, broken and going back into the peat.
  strands(520, ['#8f7f4e', '#a8955e', '#776a40', '#b9a871'], 16, 62, 2.2, 0.62);
  strands(1500, ['#75693f', '#8b7d4c', '#5f5533', '#6f7238'], 5, 20, 1.2, 0.5);
  // Cushions of moss, each heaped up from many small stars.
  for (let i = 0; i < 88; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const wide = 20 + rand() * 46;
    const stars = Math.round(wide * 4.4);
    const greens = some(['a', 'b', 'c']);
    const [dark, mid, bright] = greens === 'a' ? ['#4c6124', '#728b33', '#a3b94a'] : greens === 'b' ? ['#435726', '#617c34', '#8ea348'] : ['#596226', '#838b38', '#b5b657'];
    for (let j = 0; j < stars; j++) {
      const a = rand() * Math.PI * 2;
      const out = Math.sqrt(rand());
      const x = cx + Math.cos(a) * out * wide;
      const y = cy + Math.sin(a) * out * wide * 0.8;
      const lit = 1 - out + rand() * 0.7;
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = lit > 1.05 ? bright : lit > 0.55 ? mid : dark;
      const r = 1.6 + rand() * 2.6;
      wrapped(r, (px, py) => {
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * 0.8, a, 0, Math.PI * 2);
        ctx.fill();
      }, x, y);
    }
  }
  strands(5200, ['#5f7a30', '#7a9440', '#4b6428', '#8ea64c'], 4, 12, 0.9, 0.6);
  // Small creeping leaves in twos and threes.
  for (let i = 0; i < 420; i++) {
    const r = 2.2 + rand() * 3;
    const leaves = 2 + Math.floor(rand() * 4);
    const turn = rand() * 6;
    const paint = some(['#5f7f34', '#7b9a44', '#4b6a2e', '#92ab54']);
    ctx.globalAlpha = 0.85;
    wrapped(3 * r, (x, y) => {
      for (let k = 0; k < leaves; k++) {
        const a = turn + (k / leaves) * Math.PI * 2;
        for (const [shift, shade] of [[1, '#2b2b14'], [0, paint]] as const) {
          ctx.fillStyle = shade;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * r + shift, y + Math.sin(a) * r + shift, r, r * 0.62, a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }
  return new CanvasTexture(canvas);
}
