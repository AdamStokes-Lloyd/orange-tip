// The cliff-top: pools of sun drifting over the ground, frost that lies wherever
// they are not, bare rocks, and the sea all along one side. The rocks come from
// Blender. The low plants between them are drawn in code.

import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  type PerspectiveCamera,
  RepeatWrapping,
  type Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { clearSight } from './clearSight';
import { thinNearLens } from './fadeIn';
import { MOST_POOLS, SOFT_IN, SOFT_OUT, type Sunlight } from './game/sunlight';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import { boulder, gather, gorseBush, strawTussock } from './moorPlants';
import { followSeasons, setSurface } from './seasonShade';

/** The way to the sea, as a step in x and z, and how far off the cliff edge is. */
export const SEAWARD = { x: Math.cos(-2.1), z: Math.sin(-2.1) };
export const CLIFF = 50;

export const coastAir = {
  /** Middle and radius of every pool of sun. */
  uPools: { value: Array.from({ length: MOST_POOLS }, () => new Vector3()) },
  /** 1 under a clear sky, when there is no shade between them. */
  uClear: { value: 1 },
};

const COAST_HEAD = `uniform vec3 uPools[${MOST_POOLS}];\nuniform float uClear;\n`;
const COAST_BODY = `
  vec3 coastAt = cameraPosition - vViewPosition * mat3(viewMatrix);
  float coastPatch = 0.5 + 0.3 * sin(coastAt.x * 1.7 + 1.4 * sin(coastAt.z * 1.3))
    + 0.12 * sin(coastAt.z * 5.3 - coastAt.x * 3.8 + 2.0 * coastAt.y)
    + 0.08 * sin(coastAt.x * 17.0 + 3.0 * sin(coastAt.z * 13.0));
  float coastSun = uClear;
  for (int i = 0; i < ${MOST_POOLS}; i++) {
    vec3 pool = uPools[i];
    if (pool.z <= 0.0) continue;
    float away = distance(coastAt.xz, pool.xy);
    coastSun = max(coastSun, 1.0 - smoothstep(pool.z - ${SOFT_IN.toFixed(2)}, pool.z + ${SOFT_OUT.toFixed(2)}, away));
  }
  float coastLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, coastLum * mix(vec3(1.5, 1.14, 0.5), vec3(1.7, 1.0, 0.42), coastPatch), uAutumn * 0.62);
  // Frost lies on whatever faces the sky, and melts wherever the sun gets to it.
  vec3 coastUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  float coastFrost = uCold * (1.0 - coastSun) * smoothstep(coastPatch * 0.55, coastPatch * 0.55 + 0.3, uCold)
    * (0.35 + 0.65 * smoothstep(-0.05, 0.6, abs(dot(normal, coastUp))));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.68, 0.78) * (0.7 + 1.1 * coastLum), coastFrost * 0.86);
  float coastDim = 1.0 - uClear;
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.5, 0.59, 0.76), vec3(1.34, 1.17, 0.86), coastSun), coastDim);`;

/** Call before anything of the coast is built, so that every surface in it knows where the sun falls. */
export function readyCoast() {
  setSurface({ head: COAST_HEAD, body: COAST_BODY, uniforms: coastAir });
}

/** Null for a clear sky everywhere. */
export function shineOn(light: Sunlight | null) {
  coastAir.uClear.value = light?.clear ?? 1;
  coastAir.uPools.value.forEach((at, i) => {
    const pool = light?.pools[i];
    if (pool) at.set(pool.x, pool.z, pool.radius);
    else at.set(0, 0, 0);
  });
}

/** Tints the floor texture. Written into `out` as red, green and blue. */
export function coastTone(x: number, z: number, out: [number, number, number]) {
  const dry = 0.5 + 0.3 * Math.sin(x * 0.19 + 1.5 * Math.sin(z * 0.13)) + 0.2 * Math.sin(z * 0.41 - x * 0.27);
  const fleck = 0.94 + 0.06 * Math.sin(x * 2.1 + 3 * Math.sin(z * 1.6));
  out[0] = (1.05 + 0.4 * dry) * fleck;
  out[1] = (1.3 + 0.12 * dry) * fleck;
  out[2] = (0.96 + 0.26 * dry) * fleck;
}

/** How far the ground has dropped here: nothing on top, and all the way beyond the cliff edge. */
export function cliffDrop(x: number, z: number): number {
  const out = x * SEAWARD.x + z * SEAWARD.z + 2.2 * Math.sin((x * SEAWARD.z - z * SEAWARD.x) * 0.16);
  return 16 * Math.max(0, Math.min(1, (out - CLIFF) / 3));
}

const LOW_THINGS = [
  { kind: 'straw', count: 620, least: 5, most: 72, size: [0.7, 1.5] },
  { kind: 'thrift', count: 420, least: 6, most: 60, size: [0.7, 1.4] },
  { kind: 'gorse', count: 34, least: 23, most: 66, size: [0.8, 1.5] },
] as const;

export function addCoast(scene: Scene, first: WorldLayout, assets?: AssetManager) {
  const owned: { dispose(): void }[] = [];
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  // The camera trails low behind the caterpillar, and a rock must never hide it.
  thinNearLens(material, 1.3);
  followSeasons(material);
  clearSight(material);
  owned.push(material);
  const dummy = new Object3D();
  const rockShape = fittedRock(assets) ?? rock();
  owned.push(rockShape);
  const rocks = new InstancedMesh(rockShape, material, 48);
  rocks.frustumCulled = false;
  rocks.castShadow = rocks.receiveShadow = true;
  scene.add(rocks);
  owned.push(rocks);

  const shapes = { straw: strawTussock(), thrift: thriftCushion(true), gorse: gorseBush() };
  const bare = thriftCushion(false);
  owned.push(...Object.values(shapes), bare);
  const low = LOW_THINGS.map((thing) => {
    const mesh = new InstancedMesh(shapes[thing.kind], material, thing.count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    owned.push(mesh);
    return { ...thing, mesh };
  });

  function setPlants(layout: WorldLayout) {
    layout.rocks.forEach(({ x, z, radius, height, rotation }, i) => {
      dummy.position.set(x, -0.06, z);
      dummy.rotation.set(0, rotation, 0);
      dummy.scale.set(radius, height + 0.06, radius);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    });
    rocks.count = layout.rocks.length;
    rocks.instanceMatrix.needsUpdate = true;

    const taken = [
      ...layout.rocks.map(({ x, z, radius }) => ({ x, z, r: radius })),
      ...layout.plants.map(({ x, z }) => ({ x, z, r: 0.7 })),
      ...layout.shelters.map(({ x, z, coverRadius }) => ({ x, z, r: coverRadius })),
      { x: layout.pupationStem.x, z: layout.pupationStem.z, r: 0.9 },
      { x: 0, z: 0, r: 1.6 },
    ];
    const rand = mulberry32(layout.seed ^ 0x7e11);
    for (const { kind, count, least, most, size, mesh } of low) {
      let placed = 0;
      for (let i = 0; i < count; i++) {
        const angle = i * 2.39996 + rand() * 0.8;
        const out = Math.sqrt(least ** 2 + ((i + rand()) / count) * (most ** 2 - least ** 2));
        const x = Math.cos(angle) * out;
        const z = Math.sin(angle) * out;
        const grown = size[0] + rand() * (size[1] - size[0]);
        if (cliffDrop(x, z) > 0) continue;
        if (taken.some((at) => Math.hypot(at.x - x, at.z - z) < at.r + grown * (kind === 'gorse' ? 1.6 : 0.25))) continue;
        // Bushes stand outside the open ground, where nobody can fly into them.
        if (kind === 'gorse' && out < layout.gladeRadius + 2) continue;
        dummy.position.set(x, 0, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.setScalar(grown);
        dummy.updateMatrix();
        mesh.setMatrixAt(placed++, dummy.matrix);
      }
      mesh.count = placed;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  setPlants(first);

  return {
    setPlants,
    /** Thrift is out in May, and only green cushions before then. */
    setFlowering(out: boolean) {
      for (const { kind, mesh } of low) if (kind === 'thrift') mesh.geometry = out ? shapes.thrift : bare;
    },
    dispose() {
      scene.remove(rocks, ...low.map(({ mesh }) => mesh));
      for (const thing of owned) thing.dispose();
    },
  };
}

/** The Blender rock, which is made to the same size as the plain one below. */
function fittedRock(assets?: AssetManager): BufferGeometry | null {
  const model = assets?.instantiate('habitat.coast_rock');
  model?.updateMatrixWorld(true);
  let shape: BufferGeometry | null = null;
  model?.traverse((part) => {
    if (part instanceof Mesh) shape ??= part.geometry.clone().applyMatrix4(part.matrixWorld);
  });
  return shape;
}

/** One unit across from the middle and one unit tall, with a top flat enough to sit on. */
function rock(): BufferGeometry {
  const shape = boulder();
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = (at.getY(i) - min.y) / (max.y - min.y);
    at.setXYZ(
      i,
      (2 * (at.getX(i) - min.x)) / (max.x - min.x) - 1,
      Math.min(1, y * 1.3),
      (2 * (at.getZ(i) - min.z)) / (max.z - min.z) - 1,
    );
  }
  shape.computeVertexNormals();
  return shape;
}

/** Thrift: a tight green cushion, with round pink heads on short stalks. */
function thriftCushion(flowering: boolean) {
  const rand = mulberry32(51);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const head = new IcosahedronGeometry(1, 0);
  for (let i = 0; i < 34; i++) {
    const angle = i * 2.39996;
    const out = Math.sqrt(i / 34);
    const lean = 1.1 * out;
    kit.add(
      blade,
      new Vector3(Math.cos(angle) * out * 0.22, 0, Math.sin(angle) * out * 0.22),
      new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
      new Vector3(0.026, 0.2 + 0.08 * rand(), 0.026),
      0x3f5c38,
      0x7c9a62,
    );
  }
  for (let i = 0; i < (flowering ? 7 : 0); i++) {
    const angle = i * 2.39996;
    const out = 0.09 + 0.2 * rand();
    const top = new Vector3(Math.cos(angle) * out, 0.42 + 0.18 * rand(), Math.sin(angle) * out);
    kit.twig(new Vector3(top.x * 0.4, 0, top.z * 0.4), top, 0.011, 0x7d8d5a, 0x9a8a6a, 0.8);
    kit.add(head, top, new Euler(rand() * 3, rand() * 3, 0), new Vector3(0.075, 0.06, 0.075), 0xc9679a, 0xf2b0cd);
  }
  blade.dispose();
  head.dispose();
  return kit.done();
}

/** A tuft of fresh grass to eat, with a few heads standing over it. */
export function freshTuft(kind: 'cocks_foot' | 'yorkshire_fog') {
  const downy = kind === 'yorkshire_fog';
  const rand = mulberry32(downy ? 72 : 71);
  const kit = gather();
  const blade = new ConeGeometry(1, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const puff = new IcosahedronGeometry(1, 0);
  for (let i = 0; i < 62; i++) {
    const angle = i * 2.39996;
    const out = Math.sqrt(i / 62);
    const lean = 0.06 + 0.72 * out * (0.7 + 0.5 * rand());
    kit.add(
      blade,
      new Vector3(Math.cos(angle) * out * 0.26, 0, Math.sin(angle) * out * 0.26),
      new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean),
      new Vector3(0.034, (1.15 - 0.4 * out) * (0.75 + 0.4 * rand()), 0.02),
      downy ? 0x4f7a4a : 0x3f7d2c,
      downy ? 0xa9cf97 : 0x8fd054,
    );
  }
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.7 + 0.4;
    const foot = new Vector3(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
    const top = new Vector3(Math.cos(angle) * 0.4, (downy ? 1.45 : 1.75) + 0.25 * rand(), Math.sin(angle) * 0.4);
    kit.twig(foot, top, 0.016, 0x6f9a48, 0xa3b873, 0.6);
    for (let j = 0; j < (downy ? 6 : 4); j++) {
      const at = foot.clone().lerp(top, 0.8 + 0.045 * j);
      const side = downy ? 0 : 0.09 * (j % 2 ? 1 : -1) * (1 - j * 0.2);
      at.x += side;
      kit.add(
        puff,
        at,
        new Euler(0, j, 0.2),
        downy ? new Vector3(0.05, 0.08, 0.05) : new Vector3(0.06, 0.075, 0.045),
        downy ? 0xb58fa0 : 0x8f9a6a,
        downy ? 0xe6d3d6 : 0xc9c59a,
      );
    }
  }
  blade.dispose();
  puff.dispose();
  return kit.done();
}

/** Mouse-ear Hawkweed: a flat rosette, and lemon-yellow heads one to a stalk. */
export function hawkweedPlant() {
  const rand = mulberry32(88);
  const kit = gather();
  const petal = new ConeGeometry(1, 1, 3, 1, true);
  petal.translate(0, 0.5, 0);
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.39996;
    kit.add(petal, new Vector3(0, 0.03, 0), new Euler(Math.sin(angle) * 1.4, 0, -Math.cos(angle) * 1.4), new Vector3(0.07, 0.42, 0.03), 0x4f6a3c, 0x9db083);
  }
  const heads = [[0, 1.35, 0], [0.34, 1.12, 0.2], [-0.3, 1.05, 0.14], [0.05, 0.95, -0.36]] as const;
  for (const [x, y, z] of heads) {
    const top = new Vector3(x, y, z);
    kit.twig(new Vector3(x * 0.2, 0, z * 0.2), top, 0.018, 0x71824f, 0x8c9660, 0.9);
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.39996;
      const lean = 0.5 + 0.95 * Math.sqrt(i / 26);
      kit.add(petal, top, new Euler(Math.sin(angle) * lean, 0, -Math.cos(angle) * lean), new Vector3(0.035, 0.2 + 0.03 * rand(), 0.014), 0xf0b91c, 0xffe552);
    }
  }
  petal.dispose();
  return kit.done();
}

/** Old grass that has grown up and fallen over itself for years: a roof on every side, and dry within. */
export function tussock(radius: number): BufferGeometry {
  const rand = mulberry32(19);
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const low = new Color();
  const steps = 5;
  for (let i = 0; i < 190; i++) {
    const angle = i * 2.39996 + rand() * 0.3;
    const long = radius * (0.72 + 0.42 * rand());
    const high = 0.95 + 0.45 * rand();
    const wide = 0.035 + 0.03 * rand();
    const twist = (rand() - 0.5) * 0.7;
    const old = rand();
    low.setHex(old < 0.6 ? 0xb39a5c : old < 0.85 ? 0xd8c48a : 0x6f8a48);
    const base = position.length / 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      // Up out of the crown, over, and down again to the ground.
      const out = 0.1 + long * t ** 0.85;
      const y = high * 4 * (t * 0.92 + 0.08) * (1 - (t * 0.92 + 0.08)) * (1 - 0.18 * t) + 0.02;
      const a = angle + twist * t * t;
      const half = wide * (1 - 0.75 * t);
      const x = Math.cos(a) * out;
      const z = Math.sin(a) * out;
      position.push(x - Math.sin(a) * half, y, z + Math.cos(a) * half, x + Math.sin(a) * half, y, z - Math.cos(a) * half);
      const shade = 0.5 + 0.55 * t;
      for (let k = 0; k < 2; k++) colour.push(low.r * shade, low.g * shade, low.b * shade);
      if (s === 0) continue;
      const at = base + s * 2;
      index.push(at - 2, at - 1, at, at - 1, at + 1, at);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colour, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

const PICTURE = { wide: 2048, high: 512 };
/** The painted wall stands this tall, with its foot this far below the ground. */
const WALL = { tall: 56, foot: -16 };
/** The horizon of the sea is level with a butterfly's eye. */
const EYE = 3.1;

/** The sky, the sea along one side, and low green headlands on the other. */
export function buildSeaSkyline(scene: Scene, radius: number) {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = PICTURE.wide);
  const h = (canvas.height = PICTURE.high);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the sea');
  const level = (y: number) => h * (1 - (y - WALL.foot) / WALL.tall);
  const horizon = level(EYE);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#7fb0d6');
  sky.addColorStop(0.6, '#b4d2e2');
  sky.addColorStop(1, '#e8ecdf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 1);
  const rand = mulberry32(90);
  const puff = (x: number, y: number, r: number, paint: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = paint;
    for (const dx of [-w, 0, w]) {
      ctx.beginPath();
      ctx.ellipse(x + dx, y, r * 1.7, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  for (let i = 0; i < 46; i++) {
    const x = rand() * w;
    const y = 30 + rand() * (horizon - 90);
    const r = 12 + 30 * rand();
    for (let j = 0; j < 14; j++) {
      const up = rand();
      puff(x + (rand() - 0.5) * r * 5, y - up * r * 0.9, r * (0.35 + 0.5 * rand()), up > 0.4 ? '#ffffff' : '#c3ced6', 0.13);
    }
  }
  ctx.globalAlpha = 1;
  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  sea.addColorStop(0, '#8fb7c4');
  sea.addColorStop(0.08, '#4f93a8');
  sea.addColorStop(0.3, '#2f7790');
  sea.addColorStop(1, '#235a70');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 900; i++) {
    const down = rand() ** 1.6;
    ctx.globalAlpha = 0.14 + 0.2 * rand();
    ctx.fillStyle = rand() < 0.6 ? '#e6f4f2' : '#1f5468';
    ctx.fillRect(rand() * w, horizon + 2 + down * 70, 4 + 26 * rand() * (0.3 + down), 0.8 + 1.2 * down);
  }
  ctx.globalAlpha = 1;
  // The cylinder is seen from inside, so the picture runs the other way round it.
  const seaAt = 0.5 - Math.atan2(SEAWARD.x, SEAWARD.z) / (2 * Math.PI);
  const inland = (u: number) => {
    let off = Math.abs((((u - seaAt) % 1) + 1) % 1);
    off = Math.min(off, 1 - off);
    return Math.max(0, Math.min(1, (off - 0.2) / 0.1));
  };
  for (const [ink, lift, rough, base] of [
    ['#9db8b4', 3.6, 1.2, 0.4],
    ['#8aa88a', 2.6, 1.5, 2.1],
    ['#75965f', 1.5, 1, 4.4],
  ] as const) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const u = x / w;
      const a = u * Math.PI * 2;
      const hill = lift + rough * (0.6 * Math.sin(3 * a + base) + 0.4 * Math.sin(7 * a + 2 * base) + 0.12 * Math.sin(29 * a + base));
      ctx.lineTo(x, level(WALL.foot + (EYE - 0.4 + hill - WALL.foot) * inland(u)));
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  const geo = new CylinderGeometry(radius, radius, WALL.tall, 64, 1, true);
  const material = new MeshBasicMaterial({ map: texture, side: BackSide, fog: false, toneMapped: false });
  followSeasons(material, true);
  const wall = new Mesh(geo, material);
  wall.position.y = WALL.foot + WALL.tall / 2;
  scene.add(wall);
  const dull = new Color(0.74, 0.79, 0.86);
  let overcast = 0;
  return {
    follow(camera: PerspectiveCamera) {
      wall.position.x = camera.position.x;
      wall.position.z = camera.position.z;
    },
    setOvercast(amount: number) {
      overcast = amount;
    },
    setLight(light: number, glow: number) {
      material.color.setRGB(0.13 + 0.87 * light + 0.16 * glow, 0.17 + 0.83 * light, 0.3 + 0.7 * light - 0.12 * glow);
      material.color.lerp(dull.clone().multiply(material.color), overcast);
    },
    dispose() {
      scene.remove(wall);
      texture.dispose();
      geo.dispose();
      material.dispose();
    },
  };
}
