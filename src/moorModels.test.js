// The Blender models of the moor, loaded as the game loads them.

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Box3, InstancedMesh, Mesh, Scene, ShaderLib, Vector3 } from 'three';
import { createAssetManager } from './assets/assetManager';
import { createCaterpillarVisual } from './caterpillar';
import { wearEmperorCoat } from './caterpillarCoat';
import { buildCocoon } from './cocoon';
import { LEVELS, modelKeys } from './data/levels';
import { EMPEROR_MOTH_SPECIES, MOOR_HABITAT } from './data/species';
import { createFloraVisuals } from './flora';
import { createWorldLayout } from './game/worldLayout';
import { addHeath } from './moor';
import { outOfFlower } from './moorPlants';
import { isStrideRig } from './stride';

const manifest = JSON.parse(readFileSync('public/models/manifest.json', 'utf8'));
const size = (slot) => readFileSync('public/' + manifest.assets[slot].glb).length;
const sizes = Object.fromEntries(
  ['plant.bramble', 'plant.bog_asphodel', 'habitat.gorse', 'habitat.birch'].map((slot) => [slot, size(slot)]),
);
const assets = createAssetManager();
const none = createAssetManager();

beforeAll(async () => {
  // Three's real loader, with only the image decoder, the canvas and the network replaced.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 512, height: 512 }));
  vi.stubGlobal('ProgressEvent', class {});
  const files = new Map();
  for (const item of Object.values(manifest.assets)) {
    if (!item.glb) continue;
    const path = item.glb;
    item.glb = new URL(path, 'https://example.invalid/').href;
    files.set(item.glb, readFileSync('public/' + path));
  }
  const fetchURL = globalThis.fetch;
  vi.stubGlobal('fetch', (input, options) => {
    if (input === './models/manifest.json') return Promise.resolve(Response.json(manifest));
    if (files.has(input)) return Promise.resolve(new Response(files.get(input)));
    return fetchURL(input, options);
  });
  const gradient = { addColorStop() {} };
  const pen = new Proxy({}, {
    get: (kept, name) => kept[name] ?? (() => gradient),
    set: (kept, name, value) => ((kept[name] = value), true),
  });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  await assets.loadManifest(modelKeys(LEVELS.find((level) => level.id === 'emperor_moth')));
  await assets.loadLater();
});
afterAll(() => vi.unstubAllGlobals());

const meshesOf = (root) => {
  const found = [];
  root.traverse((part) => part instanceof Mesh && found.push(part));
  return found;
};
const triangles = (geometry) => geometry.index.count / 3;

it.each([
  ['plant.bramble', 3500, 1.2, 1.9],
  ['plant.bog_asphodel', 3500, 1.2, 1.7],
  ['habitat.gorse', 1500, 1.2, 2.3],
  ['habitat.birch', 1500, 5.5, 8.5],
])('keeps %s small, in one draw, with its crown on the ground', (slot, most, least, tallest) => {
  expect(sizes[slot]).toBeLessThan(220 * 1024);
  const root = assets.instantiate(slot);
  const meshes = meshesOf(root);
  expect(meshes).toHaveLength(1);
  const [mesh] = meshes;
  expect(Array.isArray(mesh.material)).toBe(false);
  expect(mesh.material.map).toBeTruthy();
  // Cut out rather than blended, so that nothing needs sorting.
  expect(mesh.material.alphaTest).toBeGreaterThan(0);
  expect(mesh.material.transparent).toBe(false);
  expect(triangles(mesh.geometry)).toBeLessThan(most);
  let marked = false;
  root.traverse((part) => (marked ||= part.userData.firstLight === true));
  expect(marked).toBe(true);
  expect(mesh.getWorldPosition(new Vector3()).length()).toBeCloseTo(0, 5);
  const { min, max } = new Box3().setFromObject(root);
  expect(min.y).toBeGreaterThan(-0.2);
  expect(min.y).toBeLessThan(0.05);
  expect(max.y).toBeGreaterThan(least);
  expect(max.y).toBeLessThan(tallest);
});

it.each(['plant.bramble', 'plant.bog_asphodel'])('takes the flowers off %s in spring, and nothing else', (slot) => {
  const [{ geometry }] = meshesOf(assets.instantiate(slot));
  const before = triangles(geometry);
  const bare = outOfFlower(geometry, false);
  expect(triangles(bare)).toBeLessThan(before);
  expect(triangles(bare)).toBeGreaterThan(before * 0.2);
  const { uv } = bare.attributes;
  for (const corner of new Set(bare.index.array)) {
    expect(uv.getX(corner) > 0.68 && uv.getY(corner) < 0.65).toBe(false);
  }
  // The loaded model keeps its flowers, and the bare one is made only once.
  expect(triangles(geometry)).toBe(before);
  expect(outOfFlower(geometry, false)).toBe(bare);
});

it('plants the moor with its own models in summer and in spring', () => {
  const layout = createWorldLayout(EMPEROR_MOTH_SPECIES, MOOR_HABITAT, 7);
  const loaded = new Set(
    ['plant.bramble', 'plant.bog_asphodel'].map((slot) => meshesOf(assets.instantiate(slot))[0].geometry),
  );
  const worn = (spring) => {
    const scene = new Scene();
    const flora = createFloraVisuals(scene, layout, assets, 'cocoon', spring);
    flora.update(0, layout.plants, false, 0, null, 0);
    const shapes = new Set(meshesOf(scene).map((mesh) => mesh.geometry));
    flora.dispose();
    expect(scene.children).toHaveLength(0);
    return shapes;
  };
  const summer = worn(false);
  const april = worn(true);
  for (const geometry of loaded) {
    expect(summer.has(geometry)).toBe(true);
    expect(april.has(geometry)).toBe(false);
  }
});

it('stands every gorse and birch on the heath as one draw each, or its stand-in', () => {
  const layout = createWorldLayout(EMPEROR_MOTH_SPECIES, MOOR_HABITAT, 7);
  const own = ['habitat.gorse', 'habitat.birch'].map((slot) => meshesOf(assets.instantiate(slot))[0]);
  const drawn = (manager) => {
    const scene = new Scene();
    const heath = addHeath(scene, layout, manager);
    const marks = scene.children.filter((mesh) => mesh instanceof InstancedMesh && mesh.castShadow);
    const seen = marks.map(({ geometry, count, material }) => ({ geometry, count, map: material.map }));
    const places = marks.map((mesh) => [...mesh.instanceMatrix.array]);
    heath.dispose();
    expect(scene.children).toHaveLength(0);
    return { seen, places };
  };
  const made = drawn(assets);
  const fallback = drawn(none);
  for (const { geometry, material } of own) {
    const mark = made.seen.find((one) => one.geometry === geometry);
    expect(mark.count).toBeGreaterThan(1);
    expect(mark.map).toBe(material.map);
    expect(fallback.seen.some((one) => one.geometry === geometry)).toBe(false);
  }
  expect(fallback.seen).toHaveLength(made.seen.length);
  // Nothing moves when a model loads or fails to.
  expect(made.places).toEqual(fallback.places);
});

it('turns the Emperor caterpillar by the clear channel of its own picture', () => {
  const root = assets.instantiate('caterpillar.emperor');
  expect(isStrideRig(root)).toBe(true);
  const skin = () => meshesOf(root).find((mesh) => mesh.material.name === 'EmperorLarva');
  const original = skin().material;
  // Solid, or the parts that turn last would be see-through.
  expect(original.transparent).toBe(false);
  const coat = wearEmperorCoat(root);
  const worn = skin().material;
  expect(worn).not.toBe(original);
  const shader = { uniforms: {}, fragmentShader: ShaderLib.standard.fragmentShader };
  worn.onBeforeCompile(shader);
  expect(shader.fragmentShader).toContain('sampledDiffuseColor.a');
  coat.setAge(0.5);
  expect(shader.uniforms.uAge.value).toBe(0.5);
  coat.dispose();
  // No other caterpillar is painted.
  expect(wearEmperorCoat(buildCocoon().root)).toBeNull();
});

it('wears its own model or the built-in one, never another caterpillar', () => {
  const keys = Object.fromEntries(LEVELS.map((level) => [level.id, modelKeys(level)]));
  expect(keys.emperor_moth.has('caterpillar.orange_tip')).toBe(false);
  expect(keys.marbled_white.has('caterpillar.orange_tip')).toBe(true);
  for (const manager of [assets, none]) {
    const scene = new Scene();
    const visual = createCaterpillarVisual(scene, manager, EMPEROR_MOTH_SPECIES);
    visual.resetTrail(0, 0, 0.5);
    const skins = meshesOf(scene).filter((mesh) => mesh.material.name === 'EmperorLarva');
    expect(skins).toHaveLength(manager === assets ? 1 : 0);
    visual.dispose();
    expect(scene.children).toHaveLength(0);
  }
});

it.each(['Blender', 'built-in'])('spins the %s cocoon pale, then solid, and opens its spines', (form) => {
  const model = form === 'Blender' ? assets.instantiate('cocoon.emperor') : null;
  const cocoon = buildCocoon(model);
  if (model) expect(cocoon.root).toBe(model);
  else expect(cocoon.root.getObjectByName('Shell')).toBeUndefined();
  const [shell, ...rest] = meshesOf(cocoon.root).sort((a, b) => triangles(b.geometry) - triangles(a.geometry));
  expect(rest).toHaveLength(16);

  cocoon.thicken(0.1);
  expect(shell.material.transparent).toBe(true);
  expect(shell.material.opacity).toBeLessThan(0.5);
  expect(rest.every((spine) => spine.scale.x < 0.02)).toBe(true);
  cocoon.thicken(1);
  expect(shell.material.transparent).toBe(false);
  expect(shell.material.opacity).toBe(1);
  expect(shell.material.color.getHex()).toBe(0xffffff);
  expect(rest.every((spine) => spine.scale.x === 1)).toBe(true);

  // Shut, the tips meet over the neck. Open, they leave room for the moth.
  const reach = () => {
    cocoon.root.updateMatrixWorld(true);
    return rest.map((spine) => {
      const top = new Vector3();
      const at = new Vector3();
      const { position } = spine.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        at.fromBufferAttribute(position, i).applyMatrix4(spine.matrixWorld);
        if (i === 0 || at.y > top.y) top.copy(at);
      }
      return Math.hypot(top.x, top.z);
    });
  };
  const shut = reach();
  cocoon.open(1);
  const open = reach();
  expect(Math.max(...shut)).toBeLessThan(0.06);
  expect(Math.min(...open)).toBeGreaterThan(0.12);

  // The next cocoon starts from an untouched copy.
  if (model) {
    const next = assets.instantiate('cocoon.emperor').getObjectByName('Shell');
    expect(next.material).not.toBe(shell.material);
    expect(next.material.transparent).toBe(false);
  }
  cocoon.dispose();
});
