// The open downs beyond the hollow: a carpet of grasses with flowers in drifts,
// landmarks to steer by, and glow-worms after dark. The sky is in downlandSky.ts.

import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  MeshLambertMaterial,
  Object3D,
  type PerspectiveCamera,
  Points,
  PointsMaterial,
  type Scene,
} from 'three';
import { type Circle, createCarpet, scatterSpots, sendInstances, type Spot } from './carpet';
import { anthill, CELL, CELLS, hawthornBush, meadowClump, paintMeadow, thornTree } from './downlandPlants';
import { fadeIn, shownOf } from './fadeIn';
import { ramp } from './game/seasons';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import { followSeasons } from './seasonShade';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** The carpet repeats every so many units. It is far wider than anyone can see at once. */
const TILE = 112;
/** One whole wave from edge to edge. Only whole waves are used, so the pattern meets itself. */
const WAVE = (2 * Math.PI) / TILE;

/** Flowers in the order they are offered the ground, and what they do to its colour from far off. */
const FLOWERS = [
  { cell: CELL.knapweed, size: 0.92, share: 0.5, tint: [1.12, 0.84, 1.18], waves: [3, 2, 0.6] },
  { cell: CELL.scabious, size: 1, share: 0.42, tint: [1, 0.94, 1.3], waves: [2, 3, 2.9] },
  { cell: CELL.marjoram, size: 0.78, share: 0.5, tint: [1.16, 0.82, 1.14], waves: [4, 3, 5.2] },
  { cell: CELL.yellow, size: 0.72, share: 0.5, tint: [1.22, 1.08, 0.62], waves: [3, 4, 1.7] },
  { cell: CELL.orchid, size: 0.74, share: 0.16, tint: [1.04, 0.94, 1.04], waves: [5, 3, 4.1] },
] as const;
/** The few that are out while the caterpillar is still growing. */
const EARLY = 0.1;

/** How thick one flower stands here, from none (0) to the heart of a drift (1). */
function drift(flower: (typeof FLOWERS)[number], x: number, z: number): number {
  const [a, b, c] = flower.waves;
  const wave =
    Math.sin(x * a * WAVE + 1.7 * Math.sin(z * b * WAVE + c)) +
    0.7 * Math.sin((z * (a + 1) - x * (b - 1)) * WAVE + 2 * c);
  return clamp((wave - 0.55) * 1.3);
}

/** How dry and pale the grass is here, from fresh (0) to straw (1). */
function dryness(x: number, z: number): number {
  return clamp(
    0.42 +
      0.34 * Math.sin(3 * x * WAVE + 1.5 * Math.sin(2 * z * WAVE + 1)) +
      0.24 * Math.sin((4 * z - 2 * x) * WAVE + 4),
  );
}

/** Tints the floor texture. Written into `out` as red, green and blue. */
export function downTone(x: number, z: number, out: [number, number, number], flowering: boolean) {
  const dry = dryness(x, z);
  const fleck = 0.92 + 0.08 * Math.sin(x * 2.1 + 3 * Math.sin(z * 1.6));
  // The open hill is paler, like the seed heads that stand on it.
  const heads = ramp(Math.hypot(x, z), 15, 19);
  out[0] = (1.2 + 0.42 * heads + 0.44 * dry) * fleck;
  out[1] = (1.28 + 0.15 * heads + 0.24 * dry) * fleck;
  out[2] = (1.02 + 0.4 * heads + 0.32 * dry) * fleck;
  // Inside the hollow the flowers are few at any time.
  if (!flowering || !heads) return;
  for (const flower of FLOWERS) {
    const amount = drift(flower, x, z) * 0.6 * heads;
    for (let i = 0; i < 3; i++) out[i] *= 1 + (flower.tint[i] - 1) * amount;
  }
}

const CLUMPS = 25000;
/** The most ever in view at once. */
const IN_VIEW = 4800;
/** Marks a clump of the tall grass round the hollow, which stands whatever else grows there. */
const RIM = 2;
const LANDMARKS = [
  { kind: 'hawthorn', count: 24, least: 23, most: 64, size: [0.9, 1.7] },
  { kind: 'anthill', count: 17, least: 22, most: 58, size: [0.8, 1.35] },
  { kind: 'thorn', count: 10, least: 27, most: 66, size: [0.85, 1.35] },
] as const;

/** A spot with everything about its plant worked out beforehand, as thousands are drawn again at each step. */
interface Clump extends Spot {
  /** Its turn and size, as they go into a matrix. */
  cos: number;
  sin: number;
  high: number;
  column: number;
  row: number;
  red: number;
  green: number;
  blue: number;
}

export function addDowns(scene: Scene, layout: WorldLayout) {
  const rand = mulberry32(layout.seed ^ 0x6d1b);
  const owned: { dispose(): void }[] = [];
  const sheet = paintMeadow();
  const solid = new MeshLambertMaterial({ map: sheet, vertexColors: true, alphaTest: 0.4, side: DoubleSide });
  const sward = solid.clone();
  const sway = { value: 0 };
  asFoliage(solid);
  asFoliage(sward, sway);
  thinNearLens(solid);
  followSeasons(solid);
  followSeasons(sward);
  // The landmarks are always drawn, so only the carpet needs to fade in.
  fadeIn(sward);
  owned.push(sheet, solid, sward);

  const dummy = new Object3D();
  const tint = new Color();
  function instanced(geo: BufferGeometry, count: number, mat: Material) {
    const mesh = new InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    owned.push(geo, mesh);
    return mesh;
  }

  // Landmarks stand still, so they are placed once.
  const marks: Circle[] = [];
  const solids: InstancedMesh[] = [];
  const rim = layout.bushes.filter((_, i) => i % 3 === 0);
  for (const { kind, count, least, most, size } of LANDMARKS) {
    const bush = kind === 'hawthorn';
    const geo = bush ? hawthornBush() : kind === 'thorn' ? thornTree() : anthill();
    const mesh = instanced(geo, count + (bush ? rim.length : 0), solid);
    mesh.castShadow = true;
    let n = 0;
    const plant = (x: number, z: number, turn: number, wide: number, high: number, r: number) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, turn, 0);
      dummy.scale.set(wide, high, wide);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      const light = 0.86 + 0.26 * rand();
      mesh.setColorAt(n++, tint.setRGB(light * (0.94 + 0.16 * rand()), light, light * 0.94));
      marks.push({ x, z, r });
    };
    for (let i = 0; i < count; i++) {
      const angle = i * 2.39996 + rand() * 0.6 + (bush ? 0 : kind === 'thorn' ? 1.3 : 2.1);
      const out = Math.sqrt(least ** 2 + ((i + rand()) / count) * (most ** 2 - least ** 2));
      const grown = size[0] + rand() * (size[1] - size[0]);
      plant(
        Math.cos(angle) * out,
        Math.sin(angle) * out,
        // The wind blows one way over the whole hill, so every tree leans with it.
        kind === 'thorn' ? 0.5 + 0.5 * rand() : rand() * Math.PI * 2,
        grown,
        grown * (0.85 + rand() * 0.3),
        kind === 'thorn' ? 0.5 : bush ? grown : grown * 2,
      );
    }
    // Thorns stand here and there on the rim of the hollow, no taller than a bush there may be.
    if (bush) for (const { x, z, rotation, scaleXZ, scaleY } of rim) plant(x, z, rotation, scaleXZ * 0.9, scaleY * 1.05, scaleXZ);
    solids.push(mesh);
  }

  // Between them, a bank of long grass joins the hollow to the open hill.
  const spots = scatterSpots(rand, CLUMPS, TILE) as Clump[];
  for (let i = 0; i < 270; i++) {
    const angle = (i / 270) * Math.PI * 2 + rand() * 0.03;
    const out = layout.gladeRadius + 1 + 3.2 * rand() ** 1.3;
    spots.push({
      x: Math.cos(angle) * out,
      z: Math.sin(angle) * out,
      turn: rand() * Math.PI * 2,
      // It rises and falls round the rim, so there is always somewhere to look out.
      size: 0.85 + 0.5 * rand() + 0.45 * Math.sin(angle * 5 + 1) ** 2,
      pick: RIM,
      shy: 1,
      shade: 0.76 + 0.36 * rand(),
    } as Clump);
  }
  const carpet = createCarpet(spots, TILE, 0, 0.36);
  const hollow = layout.gladeRadius + 1;
  const shape = meadowClump();
  const mesh = instanced(shape, IN_VIEW, sward);
  mesh.setColorAt(0, tint);
  const shown = shownOf(mesh);
  const cells = new InstancedBufferAttribute(new Float32Array(IN_VIEW * 2), 2);
  shape.setAttribute('instanceCell', cells);
  const matrices = mesh.instanceMatrix.array;
  const tints = mesh.instanceColor!.array;

  let flowering = false;
  function setPlants(plan: WorldLayout) {
    const { x, z } = plan.pupationStem;
    carpet.setKeepOff([
      ...marks,
      ...plan.plants.map((plant) => ({ x: plant.x, z: plant.z, r: 0.9 })),
      // Leave a clear view of the chrysalis, and of the butterfly climbing out.
      { x, z, r: 3.2 },
    ]);
  }

  /** Decides what grows at every spot. */
  function sow() {
    for (const spot of spots) {
      const { x, z, shade } = spot;
      const dry = dryness(x, z);
      // Two more throws of the dice, without keeping any more numbers.
      const second = (spot.shy * 37 + spot.turn) % 1;
      const third = (spot.turn * 53) % 1;
      let cell: number = CELL.tall;
      let size = spot.size;
      let flower = false;
      if (spot.pick === RIM) {
        if (second < 0.3) cell = third < 0.5 ? CELL.fescue : CELL.straw;
      } else {
        cell =
          second < 0.26 + 0.2 * dry
            ? CELL.fescue
            : third < 0.55 * dry
              ? CELL.straw
              : second > 0.86
                ? CELL.quaking
                : CELL.turf;
        let left = spot.pick;
        for (const kind of FLOWERS) {
          const share = (0.012 + kind.share * drift(kind, x, z)) * (flowering ? 1 : EARLY);
          if (left < share) {
            cell = kind.cell;
            size *= kind.size;
            flower = true;
            break;
          }
          left -= share;
        }
      }
      if (flower) tint.setScalar(0.9 + 0.35 * (shade - 0.72));
      else tint.setRGB(shade * (0.98 + 0.2 * dry), shade * (1.02 + 0.04 * dry), shade * 0.9);
      spot.red = tint.r;
      spot.green = tint.g;
      spot.blue = tint.b;
      spot.cos = Math.cos(spot.turn) * size;
      spot.sin = Math.sin(spot.turn) * size;
      spot.high = size;
      spot.column = cell % CELLS;
      spot.row = Math.floor(cell / CELLS);
    }
  }
  sow();

  let laid = 0;
  function lay(spot: Clump, x: number, z: number, amount: number) {
    if (laid === IN_VIEW) return;
    // The hollow is short turf until July, so that a caterpillar can see where it is going.
    const inside = x * x + z * z < hollow * hollow;
    if (inside && !flowering) return;
    const scale = inside ? 0.72 : 1;
    const m = laid * 16;
    matrices[m] = matrices[m + 10] = spot.cos * scale;
    matrices[m + 8] = spot.sin * scale;
    matrices[m + 2] = -spot.sin * scale;
    matrices[m + 5] = spot.high * scale;
    matrices[m + 12] = x;
    matrices[m + 14] = z;
    const c = laid * 3;
    tints[c] = spot.red;
    tints[c + 1] = spot.green;
    tints[c + 2] = spot.blue;
    shown.array[laid] = amount;
    cells.array[laid * 2] = spot.column;
    cells.array[laid * 2 + 1] = spot.row;
    laid++;
  }

  const glows = buildGlowWorms(scene, layout, marks);
  setPlants(layout);
  return {
    /** Draws only the clumps near the camera and in front of it. */
    focus(camera: PerspectiveCamera, reach: number) {
      laid = 0;
      if (carpet.visit(camera, reach, lay)) sendInstances(mesh, laid, 'instanceShown', 'instanceCell');
    },
    setPlants,
    /** In flower for the butterfly in July, and only just beginning for the caterpillar. */
    setFlowering(now: boolean) {
      if (flowering === now) return;
      flowering = now;
      sow();
      carpet.stale();
    },
    setTime(time: number) {
      sway.value = time;
    },
    setGlow: glows.setBrightness,
    /** Tints every plant alike, for the cool cast of a moonlit night. */
    setCast(cast: Color) {
      sward.color.copy(cast);
      solid.color.copy(cast);
    },
    dispose() {
      scene.remove(mesh, ...solids);
      for (const item of owned) item.dispose();
      glows.dispose();
    },
  };
}

/** Lights both sides of a leaf alike. `sway`, when given, is the time, and each copy picks its own plant. */
function asFoliage(material: MeshLambertMaterial, sway?: { value: number }) {
  material.onBeforeCompile = (shader) => {
    if (sway) {
      shader.uniforms.swayTime = sway;
      shader.vertexShader =
        'attribute vec2 instanceCell;\nuniform float swayTime;\n' +
        shader.vertexShader
          .replace('#include <uv_vertex>', `#include <uv_vertex>\n  vMapUv = (instanceCell + vMapUv) / ${CELLS}.0;`)
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
  // Slow waves cross the hill, and every clump in one bends the same way.
  vec2 root = instanceMatrix[3].xz;
  float wave = sin(swayTime * 1.15 - dot(root, vec2(0.21, 0.13)))
    + 0.45 * sin(swayTime * 2.3 + dot(root, vec2(0.9, -0.7)));
  vec3 push = vec3(0.055, 0.0, 0.032) * wave * position.y * position.y;
  mat3 axes = mat3(instanceMatrix);
  transformed += push * axes / dot(axes[0], axes[0]);`,
          );
    }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  // Thin stems fade away in the smaller copies of the picture. Thicken them again.
  vec2 texels = vMapUv * 1024.0;
  vec2 across = dFdx(texels);
  vec2 down = dFdy(texels);
  diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(across, across), dot(down, down))));`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
      );
  };
  material.customProgramCacheKey = () => (sway ? 'sward' : 'thorn');
}

/** Thins out a bush right in front of the lens, so that it never fills the screen. */
function thinNearLens(material: Material) {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
  float toLeaf = 1.0 / gl_FragCoord.w;
  if (toLeaf < 3.4 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= smoothstep(1.6, 3.4, toLeaf)) discard;`,
    );
  };
}

/** Small steady green lights, low in the grass. The glow is painted on, and lights nothing. */
function buildGlowWorms(scene: Scene, layout: WorldLayout, marks: readonly Circle[]) {
  const rand = mulberry32(layout.seed ^ 0x910e);
  const position: number[] = [];
  const taken = [...marks, ...layout.plants.map(({ x, z }) => ({ x, z, r: 0.5 }))];
  const near = 13;
  const count = near + 46;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 + rand();
    const out = i < near ? 3.5 + (layout.gladeRadius - 5) * Math.sqrt((i + rand()) / near) : 19 + 41 * Math.sqrt(rand());
    const x = Math.cos(angle) * out;
    const z = Math.sin(angle) * out;
    if (taken.some((item) => Math.hypot(item.x - x, item.z - z) < item.r + 0.2)) continue;
    position.push(x, 0.16 + 0.26 * rand(), z);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  const mat = new PointsMaterial({
    color: 0x86f04c,
    size: 1.25,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float vFar;\n' +
      shader.vertexShader.replace(
        '#include <logdepthbuf_vertex>',
        `vFar = smoothstep(75.0, 20.0, -mvPosition.z);
  // Still a point of light from right across the hill.
  gl_PointSize = max(gl_PointSize, 9.0);
  #include <logdepthbuf_vertex>`,
      );
    shader.fragmentShader =
      'varying float vFar;\n' +
      shader.fragmentShader.replace(
        '#include <map_particle_fragment>',
        `float out01 = 2.0 * length(gl_PointCoord - 0.5);
  float halo = max(0.0, 1.0 - out01);
  float core = smoothstep(0.2, 0.06, out01);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 1.0, 0.3), core);
  diffuseColor.a *= (core + 0.42 * halo * halo * halo) * vFar;`,
      );
  };
  mat.customProgramCacheKey = () => 'glow-worm';
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);
  return {
    setBrightness(amount: number) {
      mat.opacity = amount;
      points.visible = amount > 0.01;
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}
