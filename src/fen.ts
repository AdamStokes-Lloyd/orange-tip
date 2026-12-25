// The fen itself: reeds and sedges in drifts, a wall of tall reeds round the
// clearing, trees to steer by, and floating leaves. The water is in fenWater.ts,
// the sky in fenSky.ts, and what they all share in fenShade.ts and fenFoliage.ts.

import {
  type BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  MeshLambertMaterial,
  Object3D,
  type PerspectiveCamera,
  type Scene,
  Vector4,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { type Circle, createCarpet, scatterSpots, sendInstances, type Spot } from './carpet';
import { CELLS, hawthornBush, meadowClump } from './downlandPlants';
import { fadeIn, shownOf } from './fadeIn';
import { asFoliage } from './fenFoliage';
import { alderTree, FEN_CELL, lilyPad, paintFen, reedClump } from './fenPlants';
import { fenAir, FLOOD, WATER_LEVEL } from './fenShade';
import { buildWater, isWide } from './fenWater';
import { ramp, type SeasonLook } from './game/seasons';
import type { ShowerState } from './game/showers';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import { createDrops } from './rain';
import { followSeasons } from './seasonShade';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** The carpet repeats every so many units. It is far wider than anyone can see at once. */
const TILE = 112;
/** One whole wave from edge to edge. Only whole waves are used, so the pattern meets itself. */
const WAVE = (2 * Math.PI) / TILE;
const CLUMPS = 25000;
/** The most ever in view at once, of the low plants and of the tall reeds. */
const IN_VIEW = 4600;
const TALL_IN_VIEW = 900;
/** Marks a spot with plants of its own: on the bank of a pool, or in the wall of reeds. */
const PLANTED = 2;
/** The wall of reeds must be seen from right across the clearing, whatever the quality. */
const WALL_REACH = 40;
const TREES = [
  { kind: 'sallow', count: 24, least: 24, most: 64, size: [1.05, 2] },
  { kind: 'alder', count: 13, least: 28, most: 67, size: [1.1, 1.7] },
] as const;

/** How thickly the reeds stand here, from none (0) to the heart of a bed (1). */
function reedy(x: number, z: number): number {
  return clamp(
    0.42 + 0.5 * Math.sin(3 * x * WAVE + 1.6 * Math.sin(2 * z * WAVE + 0.6)) + 0.38 * Math.sin((4 * z - 3 * x) * WAVE + 2),
  );
}
/** Moss and small flowers, in the open places between the beds. */
function mossy(x: number, z: number): number {
  return clamp(0.4 + 0.6 * Math.sin(5 * z * WAVE + 1.4 * Math.sin(4 * x * WAVE + 3)) - 0.5 * reedy(x, z));
}

/** Tints the floor texture. Written into `out` as red, green and blue. */
export function fenTone(x: number, z: number, out: [number, number, number]) {
  const beds = reedy(x, z);
  const moss = mossy(x, z);
  const fleck = 0.92 + 0.08 * Math.sin(x * 2.1 + 3 * Math.sin(z * 1.6));
  // Beyond the clearing the ground is hardly seen, so it takes the colour of what grows on it.
  const beyond = ramp(Math.hypot(x, z), 15, 22);
  out[0] = (1.42 + 0.12 * moss + 0.42 * beyond * (0.6 + beds)) * fleck;
  out[1] = (1.5 + 0.3 * moss + 0.62 * beyond) * fleck;
  out[2] = (1.2 - 0.1 * moss + 0.1 * beyond * beds) * fleck;
}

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

export function addFen(scene: Scene, layout: WorldLayout, assets?: AssetManager) {
  const rand = mulberry32(layout.seed ^ 0x3fe2);
  const owned: { dispose(): void }[] = [];
  const sheet = paintFen();
  const solid = new MeshLambertMaterial({ map: sheet, vertexColors: true, alphaTest: 0.4, side: DoubleSide });
  const sward = solid.clone();
  const reeds = solid.clone();
  const pads = solid.clone();
  const lane = { value: new Vector4(0, 0, 0, 100) };
  asFoliage(solid, { clear: 3.4 });
  asFoliage(sward, { clear: 1.5, sway: 1, lane, cells: true });
  asFoliage(reeds, { clear: 3.2, sway: 1.5, lane });
  asFoliage(pads, { clear: 0 });
  for (const mat of [solid, sward, reeds, pads]) followSeasons(mat);
  // The trees are always drawn, so only what is sent as it comes near needs to fade in.
  fadeIn(sward);
  fadeIn(reeds);
  owned.push(sheet, solid, sward, reeds, pads);

  const dummy = new Object3D();
  const tint = new Color();
  function instanced(geo: BufferGeometry, count: number, mat: Material) {
    const mesh = new InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.setColorAt(0, tint.setScalar(1));
    mesh.count = 0;
    scene.add(mesh);
    owned.push(geo, mesh);
    return mesh;
  }

  const water = buildWater(scene);
  const floating = instanced(lilyPad(), 220, pads);

  // Trees keep their places from year to year, but give way to a plant or to wide water.
  const trees = TREES.map(({ kind, count, least, most, size }) => {
    const alder = kind === 'alder';
    const mesh = instanced(alder ? alderTree() : hawthornBush(), count, solid);
    mesh.castShadow = true;
    const places = Array.from({ length: count }, (_, i) => {
      const angle = i * 2.39996 + rand() * 0.6 + (alder ? 1.3 : 0);
      const out = Math.sqrt(least ** 2 + ((i + rand()) / count) * (most ** 2 - least ** 2));
      const grown = size[0] + rand() * (size[1] - size[0]);
      const light = 0.84 + 0.26 * rand();
      return {
        x: Math.cos(angle) * out,
        z: Math.sin(angle) * out,
        turn: rand() * Math.PI * 2,
        wide: grown,
        high: grown * (0.88 + rand() * 0.3),
        r: alder ? 0.7 : grown,
        tint: new Color(light * (alder ? 0.72 : 1), light * (alder ? 0.84 : 1), light * 0.9),
      };
    });
    return { mesh, places };
  });

  const scattered = scatterSpots(rand, CLUMPS, TILE) as Clump[];
  // Tall reeds stand in the wall round the clearing, and in beds of their own farther out.
  const tall = scatterSpots(rand, 1500, TILE) as Clump[];
  const wall = layout.gladeRadius + 0.7;
  for (let i = 0; i < 330; i++) {
    const angle = (i / 330) * Math.PI * 2 + rand() * 0.03;
    const out = wall + 3.4 * rand() ** 1.25;
    tall.push({
      x: Math.cos(angle) * out,
      z: Math.sin(angle) * out,
      turn: rand() * Math.PI * 2,
      // It rises and falls round the edge, so there is always somewhere to look out.
      size: 1.45 + 0.75 * rand() + 1.05 * Math.sin(angle * 3.5 + 1) ** 2,
      pick: PLANTED,
      shy: 1,
      shade: 0.76 + 0.36 * rand(),
    } as Clump);
  }

  const shape = meadowClump();
  const low = instanced(shape, IN_VIEW, sward);
  const lowShown = shownOf(low);
  const cells = new InstancedBufferAttribute(new Float32Array(IN_VIEW * 2), 2);
  shape.setAttribute('instanceCell', cells);
  const high = instanced(reedClump(), TALL_IN_VIEW, reeds);
  high.castShadow = true;
  const highShown = shownOf(high);

  let grown = false;
  let carpet = createCarpet(scattered, TILE, 0, 0.4);
  const stand = createCarpet(tall, TILE, 0, 0.9);
  const drops = createDrops(scene, assets);

  function setPlants(plan: WorldLayout) {
    water.setPools(plan.pools);
    water.setStem(plan.pupationStem.x, plan.pupationStem.z);
    const wet = plan.pools.map(({ x, z, radius }) => ({ x, z, r: radius + 0.35 }));
    const plants = plan.plants.map(({ x, z, size = 1 }) => ({
      x,
      z,
      // The small ones are lost among the sedge, and the tall ones stand clear.
      r: size < 0.95 ? 0.34 : size > 1.05 ? 1.5 : 0.95,
    }));
    const marks = plantTrees([...wet, ...plants]);
    const { x, z } = plan.pupationStem;
    const taken: Circle[] = [...marks, ...wet, ...plants];
    const banks = plantBanks(plan);
    sow(banks);
    carpet = createCarpet([...scattered, ...banks], TILE, 0, 0.4);
    // Leave a clear view of the chrysalis, and of the butterfly climbing out.
    carpet.setKeepOff([...taken, { x, z, r: 2.6 }]);
    stand.setKeepOff([...taken, { x, z, r: 4.4 }]);
    layPads(plan);
    drops.setPlants(plan);
  }

  function plantTrees(taken: readonly Circle[]): Circle[] {
    const marks: Circle[] = [];
    for (const { mesh, places } of trees) {
      let n = 0;
      for (const tree of places) {
        if (taken.some((item) => Math.hypot(item.x - tree.x, item.z - tree.z) < item.r + tree.r + 0.4)) continue;
        dummy.position.set(tree.x, 0, tree.z);
        dummy.rotation.set(0, tree.turn, 0);
        dummy.scale.set(tree.wide, tree.high, tree.wide);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        mesh.setColorAt(n++, tree.tint);
        marks.push({ x: tree.x, z: tree.z, r: tree.r * 0.8 });
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
    return marks;
  }

  /** Rushes and sedge round every pool, with gaps to see the water through. */
  function plantBanks(plan: WorldLayout): Clump[] {
    const dice = mulberry32(plan.seed ^ 0x77b1);
    return plan.pools.flatMap((pool) => {
      const wide = isWide(pool);
      const count = Math.round(2 * Math.PI * pool.radius * (wide ? 4.2 : 1.7));
      return Array.from({ length: count }, () => {
        const angle = dice() * Math.PI * 2;
        const out = pool.radius + 0.42 + (wide ? 1.5 : 0.5) * dice() ** 1.5;
        return {
          x: pool.x + Math.cos(angle) * out,
          z: pool.z + Math.sin(angle) * out,
          turn: dice() * Math.PI * 2,
          size: wide ? 0.75 + 0.7 * dice() * (0.5 + 0.5 * Math.sin(angle * 3 + pool.x)) : 0.34 + 0.26 * dice(),
          pick: PLANTED,
          shy: dice(),
          shade: 0.78 + 0.4 * dice(),
        } as Clump;
      });
    });
  }

  function layPads(plan: WorldLayout) {
    const dice = mulberry32(plan.seed ^ 0x1ea5);
    let n = 0;
    for (const pool of plan.pools) {
      const wide = isWide(pool);
      const count = Math.round(pool.radius ** 2 * 0.95);
      // They lie together in one or two rafts, and leave the rest open to the sky.
      const lean = dice() * Math.PI * 2;
      for (let i = 0; i < count && n < floating.instanceMatrix.count; i++) {
        const angle = lean + (i % 2) * 2.4 + (dice() + dice() - 1) * 1.1;
        const out = pool.radius * (0.45 + 0.48 * dice());
        dummy.position.set(pool.x + Math.cos(angle) * out, 0.008 + 0.006 * dice(), pool.z + Math.sin(angle) * out);
        dummy.rotation.set((dice() - 0.5) * 0.04, dice() * Math.PI * 2, (dice() - 0.5) * 0.04);
        dummy.scale.setScalar((0.3 + 0.26 * dice()) * (wide ? 1.25 : 0.8));
        dummy.updateMatrix();
        floating.setMatrixAt(n, dummy.matrix);
        floating.setColorAt(n++, tint.setRGB(0.9 + 0.35 * dice(), 0.95 + 0.2 * dice(), 0.85));
      }
    }
    floating.count = n;
    floating.instanceMatrix.needsUpdate = floating.instanceColor!.needsUpdate = true;
  }

  /** Decides what grows at every spot. */
  function sow(spots: readonly Clump[]) {
    for (const spot of spots) {
      const { x, z, shade } = spot;
      const beds = reedy(x, z);
      const moss = mossy(x, z);
      // Another throw of the dice, without keeping any more numbers.
      const second = (spot.shy * 37 + spot.turn) % 1;
      let cell: number = FEN_CELL.sedge;
      let size = spot.size;
      if (spot.pick === PLANTED) {
        cell = second < 0.42 ? FEN_CELL.rush : second < 0.72 ? FEN_CELL.sedge : second < 0.86 ? FEN_CELL.fern : FEN_CELL.herbs;
      } else if (spot.pick < beds * 0.8) {
        cell = second < 0.28 ? FEN_CELL.sawSedge : second < 0.78 ? FEN_CELL.greenReed : FEN_CELL.oldReed;
        size *= 1.02 + 0.34 * beds;
      } else if (second < 0.5 * moss) {
        cell = second < 0.22 * moss ? FEN_CELL.herbs : FEN_CELL.moss;
        size *= 0.72;
      } else if (second > 0.9) {
        cell = FEN_CELL.fern;
        size *= 0.78;
      } else if (second > 0.8) {
        cell = FEN_CELL.rush;
        size *= 0.9;
      } else size *= 0.82;
      tint.setRGB(shade * (1 + 0.1 * second), shade * 1.02, shade * 0.88);
      put(spot, size, cell);
    }
  }
  function put(spot: Clump, size: number, cell: number) {
    spot.red = tint.r;
    spot.green = tint.g;
    spot.blue = tint.b;
    spot.cos = Math.cos(spot.turn) * size;
    spot.sin = Math.sin(spot.turn) * size;
    spot.high = size;
    spot.column = cell % CELLS;
    spot.row = Math.floor(cell / CELLS);
  }
  sow(scattered);
  for (const spot of tall) {
    const { shade } = spot;
    tint.setRGB(shade, shade * 1.02, shade * 0.88);
    put(spot, spot.pick === PLANTED ? spot.size : 1.3 + 0.55 * spot.size, 0);
  }

  /** Writes one clump into the lists that are sent to be drawn. */
  function write(mesh: InstancedMesh, n: number, spot: Clump, x: number, z: number, scale: number) {
    const matrices = mesh.instanceMatrix.array;
    const m = n * 16;
    matrices[m] = matrices[m + 10] = spot.cos * scale;
    matrices[m + 8] = spot.sin * scale;
    matrices[m + 2] = -spot.sin * scale;
    matrices[m + 5] = spot.high * scale;
    matrices[m + 12] = x;
    matrices[m + 14] = z;
    const tints = mesh.instanceColor!.array;
    tints[n * 3] = spot.red;
    tints[n * 3 + 1] = spot.green;
    tints[n * 3 + 2] = spot.blue;
  }

  const edge = layout.gladeRadius + 0.4;
  let laid = 0;
  function layLow(spot: Clump, x: number, z: number, amount: number) {
    if (laid === IN_VIEW) return;
    let scale = 1;
    if (spot.pick !== PLANTED && x * x + z * z < edge * edge) {
      // While a caterpillar has to find its way, only the hearts of the drifts stand up in the clearing.
      if (spot.pick > (grown ? 0.9 : 0.05 + 0.34 * reedy(x, z) ** 2)) return;
      scale = grown ? 0.74 : 0.42;
    }
    write(low, laid, spot, x, z, scale);
    lowShown.array[laid] = amount;
    cells.array[laid * 2] = spot.column;
    cells.array[laid * 2 + 1] = spot.row;
    laid++;
  }
  let stood = 0;
  function layTall(spot: Clump, x: number, z: number, amount: number) {
    if (stood === TALL_IN_VIEW) return;
    if (spot.pick !== PLANTED && (x * x + z * z < (wall + 3) ** 2 || spot.pick > reedy(x, z) * 1.25 - 0.3)) return;
    write(high, stood, spot, x, z, 1);
    highShown.array[stood++] = amount;
  }

  setPlants(layout);
  let level = WATER_LEVEL;
  floating.position.y = level;
  return {
    /** Clears the ground wherever something else now grows, and puts the water where the layout has it. */
    setPlants,
    /** What lies on the bed of the pools. */
    setFloor: water.setFloor,
    /** Null for play. `spring` is true once the year has turned, and she flies. */
    setSeason(look: Readonly<SeasonLook> | null, spring: boolean) {
      const next = look ? WATER_LEVEL + (FLOOD - WATER_LEVEL) * look.flood : WATER_LEVEL;
      if (next !== level) {
        level = next;
        water.setLevel(level);
        // The floating leaves ride up on the flood, and are gone in the cold.
        floating.position.y = level;
      }
      floating.visible = (look?.cold ?? 0) < 0.5;
      if (look) drops.setWet(null);
      if (grown === spring) return;
      grown = spring;
      carpet.stale();
    },
    /** Follows the shower on every frame of play. Null for dry weather. */
    setWeather(weather: Readonly<ShowerState> | null) {
      fenAir.uCloud.value = weather?.cloud ?? 0;
      fenAir.uRain.value = weather?.rain ?? 0;
      fenAir.uWet.value = weather?.wet ?? 0;
      fenAir.uBow.value = weather?.rainbow ?? 0;
      drops.setWet(weather?.wet ?? 0);
    },
    /** Draws what is near the camera and in front of it. `subject` is whoever must not be hidden by it. */
    focus(camera: PerspectiveCamera, reach: number, subject?: Readonly<{ x: number; z: number }>) {
      const { x, z } = camera.position;
      if (subject) lane.value.set(x, z, subject.x, subject.z);
      laid = stood = 0;
      if (carpet.visit(camera, reach, layLow)) sendInstances(low, laid, 'instanceShown', 'instanceCell');
      if (stand.visit(camera, Math.max(reach, WALL_REACH), layTall)) sendInstances(high, stood, 'instanceShown');
    },
    setTime(time: number) {
      fenAir.uAirTime.value = time;
    },
    dispose() {
      scene.remove(low, high, floating, ...trees.map(({ mesh }) => mesh));
      for (const item of owned) item.dispose();
      water.dispose();
      drops.dispose();
    },
  };
}
