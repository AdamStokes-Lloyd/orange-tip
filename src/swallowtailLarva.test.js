// The Swallowtail caterpillar, loaded as the game loads it: its two coats, its
// horn, and the skin it leaves behind.

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Box3, Mesh, Scene, ShaderLib, Vector3 } from 'three';
import { createAssetManager } from './assets/assetManager';
import { createCaterpillarVisual } from './caterpillar';
import { wearSwallowtailCoats } from './caterpillarCoat';
import { SWALLOWTAIL_SPECIES } from './data/species';
import { isStrideRig } from './stride';

const KEY = 'caterpillar.swallowtail';
const manifest = JSON.parse(readFileSync('public/models/manifest.json', 'utf8'));
const file = readFileSync('public/' + manifest.assets[KEY].glb);
const assets = createAssetManager();

beforeAll(async () => {
  // Three's real loader, with only the image decoder, the canvas and the network replaced.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 768, height: 512 }));
  vi.stubGlobal('ProgressEvent', class {});
  const only = { assets: { [KEY]: { ...manifest.assets[KEY], glb: 'https://example.invalid/larva' } } };
  const fetchURL = globalThis.fetch;
  vi.stubGlobal('fetch', (input, options) => {
    if (input === './models/manifest.json') return Promise.resolve(Response.json(only));
    if (input === 'https://example.invalid/larva') return Promise.resolve(new Response(file));
    return fetchURL(input, options);
  });
  const pen = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
  await assets.loadManifest(new Set([KEY]));
});
afterAll(() => vi.unstubAllGlobals());

const triangles = (mesh) => mesh.geometry.index.count / 3;

function put() {
  const scene = new Scene();
  const visual = createCaterpillarVisual(scene, assets, SWALLOWTAIL_SPECIES);
  const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, instar: 1, bodyScale: 1, hornOut: false };
  let time = 0;
  visual.resetTrail(0, 0, 1);
  return {
    scene,
    visual,
    state,
    tick(seconds) {
      for (let t = 0; t < seconds; t += 1 / 60) visual.update(1 / 60, (time += 1 / 60), state, 0);
      scene.updateMatrixWorld(true);
    },
    at: (name) => scene.getObjectByName(name).getWorldPosition(new Vector3()),
  };
}

it('keeps to the stride rig and the budget of a phone', () => {
  const model = assets.instantiate(KEY);
  expect(isStrideRig(model)).toBe(true);
  expect(file.length).toBeLessThan(350 * 1024);
  const [skin, horn, shed] = ['OrangeTip', 'Horn', 'OldSkin'].map((name) => model.getObjectByName(name));
  expect(skin.material.name).toBe('SwallowtailLarva');
  expect(skin.material.map).toBeTruthy();
  expect(triangles(skin)).toBeLessThan(3000);
  expect(triangles(horn)).toBeLessThan(400);
  expect(triangles(shed)).toBeLessThan(300);
  expect(Object.keys(horn.morphTargetDictionary)).toEqual(['Quarter', 'Half', 'ThreeQuarters']);
  // Hinged just behind the head, on the back.
  model.updateMatrixWorld(true);
  const hinge = horn.getWorldPosition(new Vector3());
  expect(hinge.x).toBeCloseTo(0, 3);
  expect(hinge.y).toBeCloseTo(0.318, 2);
  expect(hinge.z).toBeCloseTo(0.112, 2);
});

it('slides the old skin off once at each moult, and paints no other caterpillar', () => {
  const model = assets.instantiate(KEY);
  const skins = wearSwallowtailCoats(model);
  const { material } = model.getObjectByName('OrangeTip');
  const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader);
  expect(shader.vertexShader).toContain('float bristle');
  expect(shader.fragmentShader).toContain('float oldSkin');
  expect(shader.fragmentShader).toContain('roughnessFactor = mix(roughnessFactor, 0.95, oldSkin)');
  const { uSlide, uOldBlack, uNewBlack, uWet } = shader.uniforms;
  let shed = 0;
  const wear = (seconds, instar) => {
    for (let t = 0; t < seconds; t += 1 / 60) shed += Number(skins.wear(1 / 60, instar));
  };
  wear(1, 1);
  expect([uSlide.value, uNewBlack.value, uWet.value, shed]).toEqual([1, 1, 0, 0]);
  wear(0.5, 4);
  expect([uOldBlack.value, uNewBlack.value]).toEqual([1, 0]);
  expect(uSlide.value).toBeGreaterThan(0.2);
  expect(uSlide.value).toBeLessThan(0.8);
  wear(5, 4);
  expect([uSlide.value, uWet.value, shed]).toEqual([1, 0, 1]);
  wear(2, 5);
  expect([uOldBlack.value, uNewBlack.value, shed]).toEqual([0, 0, 2]);
  // A new life starts in the black coat, with nothing to shed.
  wear(2, 1);
  expect([uSlide.value, uNewBlack.value, shed]).toEqual([1, 1, 2]);
  skins.dispose();
  expect(wearSwallowtailCoats(new Mesh())).toBeNull();
});

it('leaves its skin behind its tail, and takes it away with a new life', () => {
  const { scene, visual, state, tick, at } = put();
  const shed = scene.getObjectByName('OldSkin');
  tick(0.5);
  expect(shed.visible).toBe(false);
  state.instar = 4;
  tick(2);
  expect(shed.visible).toBe(true);
  expect(shed.position.z).toBeGreaterThan(at('A10').z);
  expect(shed.position.y).toBeCloseTo(0);
  state.instar = 1;
  tick(0.1);
  expect(shed.visible).toBe(false);
  visual.dispose();
  expect(scene.children).toHaveLength(0);
});

it('rears up to raise its horn, with its back feet on the ground, and settles again', () => {
  const { scene, visual, state, tick, at } = put();
  const horn = scene.getObjectByName('Horn');
  state.instar = 4;
  tick(1);
  const rest = at('Head');
  expect(horn.visible).toBe(false);
  state.hornOut = true;
  tick(0.05);
  // Only part of the way out, in the shape of one of its stages.
  expect(horn.visible).toBe(true);
  expect(Math.max(...horn.morphTargetInfluences)).toBeGreaterThan(0.2);
  tick(0.6);
  expect(Math.max(...horn.morphTargetInfluences)).toBeLessThan(0.05);
  expect(horn.scale.x).toBe(1);
  expect(at('Head').y).toBeGreaterThan(rest.y + 0.3);
  expect(at('Head').z).toBeGreaterThan(rest.z + 0.1);
  for (const foot of ['A3', 'A6', 'A10']) expect(at('Grip_' + foot).y).toBeCloseTo(0.055, 2);
  const tall = new Box3().setFromObject(horn, true);
  expect(tall.max.x - tall.min.x).toBeGreaterThan(0.5);
  state.hornOut = false;
  tick(2);
  expect(horn.visible).toBe(false);
  expect(at('Head').distanceTo(rest)).toBeLessThan(0.08);
  visual.dispose();
});

it('lies bent while it hides, and straightens to creep', () => {
  const { visual, state, tick, at } = put();
  const bend = () => {
    const middle = at('A4');
    return at('Head').add(at('A10')).multiplyScalar(0.5).x - middle.x;
  };
  tick(0.5);
  const straight = bend();
  state.isHiding = true;
  tick(1);
  expect(Math.abs(bend() - straight)).toBeGreaterThan(0.15);
  for (let i = 0; i < 90; i++) {
    state.speed = 0.3;
    state.z -= 0.3 / 60;
    tick(1 / 60);
  }
  expect(Math.abs(bend() - straight)).toBeLessThan(0.1);
  visual.dispose();
});
