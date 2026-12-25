// The open moor beyond the hollow: rolling hills on the skyline, a carpet of
// heather that is only ever drawn near the player, and landmarks to steer by.

import {
  BackSide,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  Object3D,
  type PerspectiveCamera,
  type Scene,
  SRGBColorSpace,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { createCarpet, scatterSpots, sendInstances, type Spot } from './carpet';
import type { SeasonLook } from './game/seasons';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import {
  birchTree,
  boulder,
  gorseBush,
  heathClump,
  paintHeath,
  strawTussock,
} from './moorPlants';
import { fadeIn, shownOf } from './fadeIn';
import { followSeasons } from './seasonShade';

/** Broad drifts of heather, straw and wet peat, as three soft shares that add up to one. */
export function moorPatch(x: number, z: number) {
  const wave =
    Math.sin(x * 0.21 + 1.7 * Math.sin(z * 0.13)) +
    Math.sin(z * 0.27 - x * 0.11 + 2) +
    0.6 * Math.sin(x * 0.63 + z * 0.51);
  const straw = Math.max(0, Math.min(1, wave * 0.55 - 0.1));
  const wet = Math.max(0, Math.min(1, -wave * 0.6 - 0.55));
  return { straw, wet, heather: Math.max(0, 1 - straw - wet) };
}

/** Tints the floor texture. Written into `out` as red, green and blue. */
export function moorTone(x: number, z: number, out: [number, number, number]) {
  const { straw, wet, heather } = moorPatch(x, z);
  const fleck = 0.9 + 0.1 * Math.sin(x * 2.3 + 3 * Math.sin(z * 1.7));
  out[0] = (1.24 * heather + 1.6 * straw + 0.66 * wet) * fleck;
  out[1] = (0.94 * heather + 1.5 * straw + 0.74 * wet) * fleck;
  out[2] = (0.92 * heather + 1.12 * straw + 0.66 * wet) * fleck;
}

export function buildMoorSkyline(scene: Scene, radius: number) {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2048);
  const h = (canvas.height = 512);
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(505);
  const horizon = h * 0.8;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#7fb0d6');
  sky.addColorStop(0.55, '#b5d2e2');
  sky.addColorStop(1, '#ece9d6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft fair-weather cloud, each made of many faint puffs. Drawn twice where
  // it crosses the seam behind the player.
  function puff(x: number, y: number, r: number, paint: string, alpha: number) {
    for (const dx of [-w, 0, w]) {
      if (x + dx + r < 0 || x + dx - r > w) continue;
      const soft = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      soft.addColorStop(0, paint);
      soft.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = soft;
      ctx.fillRect(x + dx - r, y - r, 2 * r, 2 * r);
    }
  }
  for (let i = 0; i < 17; i++) {
    const cx = rand() * w;
    const cy = 60 + rand() * 230;
    const size = 26 + rand() * 46;
    for (let j = 0; j < 30; j++) {
      const x = cx + (rand() - 0.5) * size * 6;
      const y = cy + (rand() - 0.7) * size * (1 - Math.abs(x - cx) / (size * 3.4));
      puff(x, y, size * (0.45 + 0.5 * rand()), 'rgba(255,253,246,1)', 0.2);
    }
  }
  ctx.globalAlpha = 1;

  // Hills, far to near. Whole waves only, so both ends meet.
  const hills: [string, string, number, number[]][] = [
    ['#a9bccb', '#c0ccd0', 74, [3, 7, 11]],
    ['#8d9db0', '#aab3b5', 52, [4, 9, 17]],
    ['#7f7c8e', '#9a938f', 34, [5, 8, 19]],
    ['#80756a', '#9c9584', 15, [6, 13, 23]],
  ];
  for (const [top, foot, rise, waves] of hills) {
    // The nearest slope fades to the colour of the haze where it meets the ground.
    const shade = ctx.createLinearGradient(0, horizon - rise * 1.5, 0, rise === 15 ? horizon + 30 : h);
    shade.addColorStop(0, top);
    shade.addColorStop(0.7, foot);
    ctx.fillStyle = shade;
    const lean = waves.map(() => rand() * 6.28);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const t = (x / w) * Math.PI * 2;
      const lift = waves.reduce((sum, n, i) => sum + Math.sin(t * n + lean[i]) / (i + 1.4), 0);
      ctx.lineTo(x, horizon - rise * (0.72 + 0.42 * lift));
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const tall = 52;
  const geo = new CylinderGeometry(radius, radius, tall, 72, 1, true);
  // Plain sky carries on up past the picture, for when the camera looks up.
  const { position, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) {
    if (uv.getY(i) < 0.5) continue;
    position.setY(i, position.getY(i) + 2 * tall);
    uv.setY(i, 3);
  }
  const mat = new MeshBasicMaterial({ map: texture, side: BackSide, fog: false, toneMapped: false });
  followSeasons(mat, true);
  const hillsMesh = new Mesh(geo, mat);
  // The painted horizon stands level with a moth's eye.
  hillsMesh.position.y = 2.4 + tall * (0.8 - 0.5);
  scene.add(hillsMesh);
  return {
    /** The hills are too far off to come any closer. */
    follow(camera: PerspectiveCamera) {
      hillsMesh.position.x = camera.position.x;
      hillsMesh.position.z = camera.position.z;
    },
    setLight(light: number, glow: number) {
      mat.color.setRGB(
        0.13 + 0.87 * light + 0.16 * glow,
        0.17 + 0.83 * light,
        0.3 + 0.7 * light - 0.12 * glow,
      );
    },
    dispose() {
      scene.remove(hillsMesh);
      texture.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * A birch turns gold and lets go of its leaves, half of them by the end of autumn
 * and the rest as the cold comes. Only the leaves are greener than they are red.
 */
const LEAF_FALL = `#include <map_fragment>
  {
    float fallen = 0.5 * uAutumn + uCold;
    float leaf = step(sampledDiffuseColor.r * 1.02, sampledDiffuseColor.g);
    float turn = fract(sin(dot(floor(vMapUv * vec2(38.0, 21.0)), vec2(12.99, 78.23))) * 43758.55);
    if (leaf * step(turn, fallen - 0.001) > 0.5) discard;
  }`;

/** The carpet repeats every so many units. It is far wider than anyone can see at once. */
const TILE = 112;
const CLUMPS = 11000;
/** The most of either kind ever in view at once. */
const IN_VIEW = 3200;
const LANDMARKS = [
  { kind: 'gorse', count: 30, least: 21, most: 64, size: [0.8, 1.6] },
  { kind: 'boulder', count: 15, least: 22, most: 60, size: [0.5, 1.3] },
  { kind: 'birch', count: 9, least: 29, most: 66, size: [0.8, 1.25] },
] as const;

export function addHeath(scene: Scene, layout: WorldLayout, assets?: AssetManager) {
  const rand = mulberry32(layout.seed ^ 0x8ea7);
  const hollow = layout.gladeRadius + 1.2;
  const owned: { dispose(): void }[] = [];
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  const inFlower = paintHeath(true);
  const goneOver = paintHeath(false);
  const sprays = new MeshLambertMaterial({ map: inFlower, alphaTest: 0.42, side: DoubleSide });
  followSeasons(material);
  followSeasons(sprays);
  // The landmarks are always drawn, so only the carpet needs to fade in.
  const strawMat = material.clone();
  followSeasons(strawMat);
  fadeIn(sprays);
  fadeIn(strawMat);
  owned.push(material, strawMat, sprays, inFlower, goneOver);

  const dummy = new Object3D();
  function instanced(geo: ReturnType<typeof strawTussock>, count: number, mat = material) {
    const mesh = new InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    owned.push(geo, mesh);
    return mesh;
  }

  /** The Blender model for a landmark, if it has loaded: one mesh, so all of them are still one draw. */
  function modelled(kind: string) {
    let found: Mesh | null = null;
    assets?.instantiate(`habitat.${kind}`)?.traverse((part) => {
      if (part instanceof Mesh) found ??= part;
    });
    if (!found) return null;
    const { geometry, material: made } = found as Mesh<BufferGeometry, MeshStandardMaterial>;
    const cards = new MeshLambertMaterial({
      map: made.map,
      vertexColors: true,
      side: DoubleSide,
      alphaTest: made.alphaTest,
    });
    // The cards are lit as one rounded bush, so both sides of each must agree.
    cards.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n  normal = normalize(vNormal);',
      );
      if (kind === 'birch') shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', LEAF_FALL);
    };
    cards.customProgramCacheKey = () => (kind === 'birch' ? 'foliage-birch' : 'foliage-cards');
    followSeasons(cards);
    owned.push(cards);
    return { geometry, cards };
  }

  // Landmarks stand still, so they are placed once.
  const marks: { x: number; z: number; r: number }[] = [];
  const solid: InstancedMesh[] = [];
  for (const { kind, count, least, most, size } of LANDMARKS) {
    const model = modelled(kind);
    const mesh = model
      ? instanced(model.geometry, count, model.cards)
      : instanced(kind === 'gorse' ? gorseBush() : kind === 'boulder' ? boulder() : birchTree(), count);
    mesh.castShadow = true;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + rand() * 0.6 + (kind === 'gorse' ? 0 : 1.3);
      const out = Math.sqrt(least ** 2 + ((i + rand()) / count) * (most ** 2 - least ** 2));
      const grown = size[0] + rand() * (size[1] - size[0]);
      const x = Math.cos(angle) * out;
      const z = Math.sin(angle) * out;
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(grown, grown * (0.85 + rand() * 0.3), grown);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      marks.push({ x, z, r: kind === 'birch' ? 0.4 : grown });
    }
    mesh.count = count;
    solid.push(mesh);
  }

  const heather = instanced(heathClump(), IN_VIEW, sprays);
  const straw = instanced(strawTussock(), IN_VIEW, strawMat);
  const heatherShown = shownOf(heather);
  const strawShown = shownOf(straw);
  const tint = new Color();
  const carpet = createCarpet(scatterSpots(rand, CLUMPS, TILE), TILE, hollow);

  function setPlants(plan: WorldLayout) {
    carpet.setKeepOff(
      [
        ...marks,
        ...plan.plants.map(({ x, z }) => ({ x, z, r: 0.85 })),
        ...plan.shelters.map(({ x, z }) => ({ x, z, r: 1.2 })),
      ].filter(({ x, z }) => Math.hypot(x, z) > layout.gladeRadius),
    );
  }

  let heathers = 0;
  let straws = 0;
  function lay(spot: Spot, x: number, z: number, shown: number) {
    const { straw: dry, wet } = moorPatch(x, z);
    if (spot.pick < wet * 0.8) return;
    const isStraw = spot.pick < 0.12 + dry * 0.85;
    if ((isStraw ? straws : heathers) === IN_VIEW) return;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, spot.turn, 0);
    dummy.scale.setScalar(spot.size);
    dummy.updateMatrix();
    if (isStraw) {
      strawShown.array[straws] = shown;
      straw.setMatrixAt(straws, dummy.matrix);
      straw.setColorAt(straws++, tint.setScalar(spot.shade));
    } else {
      heatherShown.array[heathers] = shown;
      heather.setMatrixAt(heathers, dummy.matrix);
      heather.setColorAt(heathers++, tint.setRGB(spot.shade * 1.12, spot.shade, spot.shade * 0.96));
    }
  }

  /** Draws only the clumps near the camera and in front of it. */
  function focus(camera: PerspectiveCamera, reach: number) {
    heathers = straws = 0;
    if (!carpet.visit(camera, reach, lay)) return;
    sendInstances(heather, heathers, 'instanceShown');
    sendInstances(straw, straws, 'instanceShown');
  }

  setPlants(layout);
  return {
    focus,
    setPlants,
    /** Heather flowers in late summer, and again only once the year has turned. */
    setSeason(look: Readonly<SeasonLook> | null, spring: boolean) {
      const flowering = look ? look.season === 'summer' : !spring;
      sprays.map = flowering ? inFlower : goneOver;
    },
    dispose() {
      scene.remove(heather, straw, ...solid);
      for (const item of owned) item.dispose();
    },
  };
}
