// The Marbled White's chrysalis: it lies loose in the moss on the ground, with
// no silk to hold it. Also the cushion of moss that the caterpillar looks for.

import {
  BufferGeometry,
  Color,
  ConeGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { CASE_HALF } from './game/burrow';
import { mulberry32 } from './game/worldLayout';
import { gather } from './moorPlants';

/** How high it lies: on top of the moss, and a little sunk into it. */
export const CASE_HEIGHT = 0.045;
const MOSS_REACH = 1.45;

/** It lies on the ground with its head towards -Z, as the model does. */
export function buildLooseCase(assets: AssetManager) {
  const root = new Group();
  const owned: { dispose(): void }[] = [];
  const model = assets.instantiate('chrysalis.marbled_white');
  const skins: { material: MeshLambertMaterial; base: Color }[] = [];
  root.add(model ?? buildPlain());

  /** Pale, smooth and blunt, narrowing to the tail. */
  function buildPlain() {
    const outline = [
      [0.001, -1], [0.1, -0.93], [0.2, -0.72], [0.3, -0.4], [0.36, -0.05],
      [0.37, 0.3], [0.33, 0.62], [0.24, 0.86], [0.12, 0.98], [0.001, 1],
    ].map(([r, y]) => new Vector2(r * CASE_HALF, y * CASE_HALF));
    const shell = new LatheGeometry(outline, 16);
    const material = new MeshLambertMaterial({ color: 0xd9bd86, emissive: 0x3a2c14 });
    owned.push(shell, material);
    const plain = new Mesh(shell, material);
    plain.rotation.x = -Math.PI / 2;
    plain.position.y = 0.17;
    return plain;
  }

  root.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    // Its own copy, so ageing one case never stains the loaded model.
    const material = part.material.clone();
    part.material = material;
    owned.push(material);
    skins.push({ material, base: material.color.clone() });
  });
  const lid = root.getObjectByName('CaseLid');

  return {
    root,
    /** From the soft shape under the shed skin (0) to the finished case (1). */
    form(progress: number) {
      const soft = (1 - progress) ** 2;
      root.scale.set(1 + 0.12 * soft, 1 + 0.12 * soft, 1 + 0.08 * soft);
    },
    /** 1 once it is an empty, papery shell. */
    open(hatched: number) {
      for (const { material, base } of skins) material.color.copy(base).lerp(EMPTY, hatched * 0.7);
      // Hinged along its top edge.
      if (lid) lid.rotation.x = 0.95 * hatched;
    },
    dispose() {
      for (const item of owned) item.dispose();
    },
  };
}

const EMPTY = new Color(0xefe4c8);

/** How high the moss is here, from the middle of the cushion. */
function mossAt(x: number, z: number) {
  const angle = Math.atan2(z, x);
  const edge = 0.82 + 0.13 * Math.sin(angle * 3 + 1) + 0.08 * Math.sin(angle * 7);
  const share = Math.min(1, Math.hypot(x, z) / (MOSS_REACH * edge));
  const bump =
    0.5 +
    0.5 * Math.sin(x * 11 + 2 * Math.sin(z * 7)) * Math.sin(z * 12 + 1.3 * Math.sin(x * 9));
  return { edge, bump, height: (1 - share ** 3) * (0.07 + 0.075 * bump) - 0.012 * share };
}

/** Soft hummocks, thickest round the stem and thinning out to nothing. */
export function buildMoss() {
  const rand = mulberry32(911);
  const rings = 15;
  const sides = 44;
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const low = new Color(0x35501f);
  const high = new Color(0x8fae4a);
  const ink = new Color();
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      const r = (i / rings) * MOSS_REACH * mossAt(Math.cos(angle), Math.sin(angle)).edge;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const { bump, height } = mossAt(x, z);
      position.push(x, height, z);
      ink.lerpColors(low, high, 0.35 * bump + 0.25 * rand());
      colour.push(ink.r, ink.g, ink.b);
      if (i === 0) continue;
      const a = (i - 1) * sides + j;
      const b = (i - 1) * sides + ((j + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colour, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const material = new MeshLambertMaterial({ vertexColors: true });
  const mesh = new Mesh(geo, material);
  mesh.name = 'Moss';
  mesh.receiveShadow = true;

  // The feathery tips that make it moss, and not a green cloth.
  const kit = gather();
  const tip = new ConeGeometry(1, 1, 3, 1, true);
  tip.translate(0, 0.5, 0);
  for (let i = 0; i < 1100; i++) {
    const angle = i * 2.39996;
    const r = MOSS_REACH * Math.sqrt((i + 0.5) / 1100) * (0.9 + 0.1 * rand());
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const { edge, bump, height } = mossAt(x, z);
    if (r > MOSS_REACH * edge * 1.03) continue;
    const wide = 0.012 + 0.012 * rand();
    kit.add(
      tip,
      new Vector3(x, height - 0.012, z),
      new Euler((rand() - 0.5) * 1.1, rand() * 3, (rand() - 0.5) * 1.1),
      new Vector3(wide, 0.05 + 0.05 * rand(), wide),
      0x3c5a22,
      bump + rand() * 0.6 > 0.8 ? 0xb4cc62 : 0x83a545,
    );
  }
  tip.dispose();
  const tips = kit.done();
  // Lit as the cushion under them is, so that none of them stands out dark.
  const lit = tips.getAttribute('normal');
  for (let i = 0; i < lit.count; i++) lit.setXYZ(i, 0, 1, 0);
  const sprigs = new Mesh(tips, material);
  sprigs.receiveShadow = true;
  mesh.add(sprigs);

  return {
    mesh,
    dispose() {
      tips.dispose();
      geo.dispose();
      material.dispose();
    },
  };
}
