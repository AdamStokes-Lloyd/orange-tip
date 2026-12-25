// The Swallowtail's butterflies and chrysalis, loaded as the game loads them.

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Box3, Mesh, Scene, Vector3 } from 'three';
import { createAssetManager } from './assets/assetManager';
import { createButterflyVisual } from './butterfly';
import { FEN_HABITAT, SWALLOWTAIL_SPECIES } from './data/species';
import { createFloraVisuals } from './flora';
import { createWorldLayout } from './game/worldLayout';

const FEMALE = 'butterfly.swallowtail_female';
const MALE = 'butterfly.swallowtail_male';
const CASE = 'chrysalis.swallowtail';
const { assets: slots } = JSON.parse(readFileSync('public/models/manifest.json', 'utf8'));
const assets = createAssetManager();

beforeAll(async () => {
  // Three's real loader, with only the image decoder, the canvas and the network replaced.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('ProgressEvent', class {});
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1024, height: 1024 }));
  const pen = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  const fetchURL = globalThis.fetch;
  vi.stubGlobal('fetch', async (url, options) => {
    if (url === './models/manifest.json') return Response.json({ assets: slots });
    if (!String(url.url ?? url).startsWith('./models/')) return fetchURL(url, options);
    return new Response(readFileSync('public/' + url));
  });
  await assets.loadManifest(new Set([FEMALE, MALE, CASE]));
  await assets.loadLater();
});
afterAll(() => vi.unstubAllGlobals());

const meshes = (root) => {
  const found = [];
  root.traverse((o) => { if (o instanceof Mesh) found.push(o); });
  return found;
};

/** Every vertex of a part in the space of the whole model, bent by whatever shape keys are on. */
function points(root) {
  root.updateMatrixWorld(true);
  return meshes(root).flatMap((mesh) =>
    Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) =>
      mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld)));
}

it.each([
  [FEMALE, 800, 9000, 7],
  [MALE, 800, 9000, 7],
  [CASE, 120, 3000, 2],
])('keeps %s within its budget', (slot, kilobytes, triangles, draws) => {
  const parts = meshes(assets.instantiate(slot));
  expect(readFileSync('public/' + slots[slot].glb).length).toBeLessThan(kilobytes * 1000);
  expect(parts.reduce((n, mesh) => n + mesh.geometry.index.count / 3, 0)).toBeLessThan(triangles);
  expect(parts).toHaveLength(draws);
});

it('builds her a little larger than him, with tails behind and one picture for both faces', () => {
  const span = (slot) => new Box3().setFromPoints(points(assets.instantiate(slot))).getSize(new Vector3()).x;
  expect(span(FEMALE)).toBeCloseTo(2.6, 1);
  expect(span(MALE) / span(FEMALE)).toBeCloseTo(0.89, 1);
  const root = assets.instantiate(FEMALE);
  const at = (name) => points(root.getObjectByName(name));
  const back = (list) => list.reduce((a, b) => (b.z > a.z ? b : a));
  for (const [hand, side] of [['Left', -1], ['Right', 1]]) {
    const tip = back(at('Hind' + hand));
    expect(tip.z).toBeGreaterThan(back(at('SwallowtailAdult')).z + 0.4);
    expect(tip.x * side).toBeGreaterThan(0.7);
    expect(root.getObjectByName('Fore' + hand).material.map).toBe(root.getObjectByName('HindLeft').material.map);
  }
});

it('streams the tails without moving the front of the wing', () => {
  const root = assets.instantiate(FEMALE);
  const wing = root.getObjectByName('HindRight');
  const still = points(wing);
  wing.morphTargetInfluences[wing.morphTargetDictionary.Trail] = 1;
  const moved = points(wing).map((p, i) => ({ z: still[i].z, by: p.distanceTo(still[i]) }));
  expect(Math.max(...moved.filter((p) => p.z > 1).map((p) => p.by))).toBeGreaterThan(0.2);
  expect(Math.max(...moved.filter((p) => p.z < 0.2).map((p) => p.by))).toBeLessThan(0.01);
});

function put(slot, sex) {
  const scene = new Scene();
  const visual = createButterflyVisual(scene, assets, slot, sex, 0, 'swallowtail');
  const pose = {
    x: 0, y: 2, z: 0, yaw: 0, turnRate: 0, bank: 0, soar: 0, rest: 1, climb: 0, spread: 1,
    drinking: false, beat: 0, shut: 0,
  };
  let time = 0;
  const raised = (hand) => {
    const { z } = visual.root.getObjectByName('Wing' + hand).rotation;
    return hand === 'Left' ? -z : z;
  };
  return {
    visual, pose, raised,
    run(seconds, each) {
      for (const end = time + seconds; time < end; time += 1 / 60) {
        visual.update(1 / 60, time, pose);
        each?.();
      }
    },
  };
}

it('keeps her wings beating as she drinks, with one deep stroke for each tap', () => {
  const her = put(FEMALE, 'female');
  her.pose.drinking = true;
  her.run(2);
  let [low, high, turns, last, way] = [9, -9, 0, her.raised('Left'), 0];
  her.run(2, () => {
    const now = her.raised('Left');
    low = Math.min(low, now);
    high = Math.max(high, now);
    if (Math.sign(now - last) !== way) turns += 1;
    way = Math.sign(now - last);
    last = now;
  });
  expect(high - low).toBeGreaterThan(0.4);
  expect(turns).toBeGreaterThan(12);
  for (const [side, tapped, other] of [[-1, 'Left', 'Right'], [1, 'Right', 'Left']]) {
    her.pose.beat = side;
    const deepest = { Left: 9, Right: 9 };
    her.run(0.4, () => {
      her.pose.beat *= Math.exp(-7 / 60);
      for (const hand of ['Left', 'Right']) deepest[hand] = Math.min(deepest[hand], her.raised(hand));
    });
    expect(deepest[tapped]).toBeLessThan(low - 0.4);
    expect(deepest[tapped]).toBeLessThan(deepest[other] - 0.15);
    her.pose.beat = 0;
    her.run(1);
  }
});

it('basks with her wings open, and shuts them in the rain', () => {
  const her = put(FEMALE, 'female');
  her.run(3);
  expect(her.raised('Left')).toBeLessThan(0.8);
  her.pose.shut = 1;
  her.run(3);
  expect(her.raised('Left')).toBeGreaterThan(1.1);
});

it('comes out crumpled, and uncurls the tails last', () => {
  const her = put(FEMALE, 'female');
  her.pose.climb = Math.PI / 2;
  const crumple = (name) => {
    const wing = her.visual.root.getObjectByName(name);
    return wing.morphTargetInfluences[wing.morphTargetDictionary.Crumple];
  };
  her.pose.spread = 0;
  her.run(0.1);
  expect(crumple('ForeLeft')).toBe(1);
  her.pose.spread = 0.7;
  her.run(0.1);
  expect(crumple('HindLeft')).toBeGreaterThan(crumple('ForeLeft') + 0.15);
  her.pose.spread = 1;
  her.run(0.1);
  expect(crumple('HindLeft')).toBe(0);
});

it('shuts the case tight, and hinges its lid on the back', () => {
  const root = assets.instantiate(CASE);
  const lid = root.getObjectByName('CaseLid');
  const body = root.getObjectByName('SwallowtailCase');
  const box = new Box3().setFromPoints(points(root));
  expect(box.min.y).toBeCloseTo(-0.5, 1);
  expect(box.max.y).toBeCloseTo(0.5, 1);
  const seam = (part) => points(part).filter((p) => Math.abs(p.y - lid.position.y) < 1e-4);
  const edge = seam(body);
  expect(edge.length).toBeGreaterThan(20);
  for (const p of seam(lid)) expect(Math.min(...edge.map((q) => q.distanceTo(p)))).toBeLessThan(1e-3);
  expect(lid.position.x).toBeCloseTo(Math.max(...edge.map((p) => p.x)), 2);
});

it('leans the case against the reed, inside its girdle', () => {
  const scene = new Scene();
  const layout = createWorldLayout(SWALLOWTAIL_SPECIES, FEN_HABITAT, 5);
  layout.pupationStem.side = 0;
  const flora = createFloraVisuals(scene, layout, assets, 'chrysalis', false, {
    chrysalis: CASE,
    stem: 'habitat.reed_stem',
  });
  flora.update(0, layout.plants, false, 1, null, 0);
  scene.updateMatrixWorld(true);
  const { x, z, solidRadius } = layout.pupationStem;
  const body = scene.getObjectByName('SwallowtailCase');
  const all = [body, scene.getObjectByName('CaseLid')].flatMap(points).map((p) => p.sub(new Vector3(x, 0, z)));
  const gap = Math.min(...all.map((p) => Math.hypot(p.x, p.z) - solidRadius));
  // The pad of silk under its tail just touches the reed.
  expect(gap).toBeGreaterThan(-0.03);
  expect(gap).toBeLessThan(0.02);
  // The silk is the one tube beside the case. Look straight down its slant.
  const nest = body.parent.parent.parent;
  const silk = nest.children.find((o) => o instanceof Mesh && o.geometry.type === 'TubeGeometry');
  const thread = points(silk).map((p) => p.sub(new Vector3(x, 0, z)));
  let checked = 0;
  for (const p of all) {
    if (Math.abs(p.y - (1.235 - 0.31 * p.x)) > 0.02 || p.x < 0.25) continue;
    const angle = Math.atan2(p.z, p.x - 0.332);
    const near = thread.filter((q) => q.x > 0.2 && Math.abs(Math.atan2(q.z, q.x - 0.332) - angle) < 0.1);
    if (!near.length) continue;
    checked += 1;
    expect(Math.hypot(p.z, p.x - 0.332)).toBeLessThan(Math.max(...near.map((q) => Math.hypot(q.z, q.x - 0.332))));
  }
  expect(checked).toBeGreaterThan(8);
  // Green and weathered, then dark when she is ready, then an empty papery case.
  const shade = (season) => {
    flora.setSeason({ growth: 1, brown: 1, hatched: 0, stir: 0, ...season });
    const { r, g, b } = body.material.color;
    return r + g + b;
  };
  const dull = shade({});
  expect(shade({ ripe: 1 })).toBeLessThan(dull * 0.5);
  expect(shade({ ripe: 1, hatched: 1 })).toBeGreaterThan(dull * 0.8);
  expect(scene.getObjectByName('CaseLid').rotation.z).toBeLessThan(-0.6);
  flora.dispose();
});
