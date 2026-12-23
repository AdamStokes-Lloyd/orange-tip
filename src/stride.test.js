import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { createAssetManager } from './assets/assetManager';
import { createCaterpillarVisual } from './caterpillar';
import { MUNCH_DURATION } from './game/simulation';
import { createStrideAnimator, isStrideRig } from './stride';

const key = 'caterpillar.orange_tip';
const assets = createAssetManager();
const manifest = JSON.parse(
  readFileSync('public/models/manifest.json', 'utf8'),
);
const file = readFileSync('public/models/orange-tip.glb');

beforeAll(async () => {
  // Keep Three's real loader, animation mixer, skeleton and CPU skinning.
  // Substitute only the browser image decoder, HTTP transport and shadow canvas.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 768, height: 256 }));
  vi.stubGlobal('ProgressEvent', class {});
  const fetchURL = globalThis.fetch;
  manifest.assets[key].glb = 'https://example.invalid/larva.glb';
  vi.stubGlobal('fetch', (input, options) => {
    if (input === './models/manifest.json')
      return Promise.resolve(Response.json(manifest));
    if (input.url === manifest.assets[key].glb)
      return Promise.resolve(new Response(file));
    return fetchURL(input, options);
  });
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
      }),
    }),
  });
  await assets.loadManifest();
});
afterAll(() => vi.unstubAllGlobals());

it('ships a single mobile skin with independent skeletons and four actions', () => {
  const model = assets.instantiate(key);
  expect(isStrideRig(model)).toBe(true);
  const feed = model.animations.find((clip) => clip.name === 'Feed');
  expect(feed.duration).toBeCloseTo(MUNCH_DURATION, 6);
  const mesh = model.getObjectByName('OrangeTip');
  const second = assets.instantiate(key).getObjectByName('OrangeTip');
  expect(mesh.skeleton.bones[0]).not.toBe(second.skeleton.bones[0]);
  expect(mesh.geometry).toBe(second.geometry);
  expect(mesh.geometry.index.count / 3).toBeLessThanOrEqual(2000);
  expect(file.length).toBeLessThan(256 * 1024);
  expect(mesh.skeleton.bones.length).toBe(24);
  expect(mesh.material.map).toBeTruthy();
  expect(Array.isArray(mesh.material)).toBe(false);
  const weights = mesh.geometry.attributes.skinWeight;
  for (let i = 0; i < weights.count; i++) {
    expect(weights.getX(i) + weights.getY(i)).toBeCloseTo(1);
  }
});

it('plants each grip on the ground for part of a stride and lifts it on return', () => {
  const model = assets.instantiate(key);
  const animator = createStrideAnimator(model);
  const grips = model
    .getObjectByName('OrangeTip')
    .skeleton.bones.filter((b) => b.name.startsWith('Grip_'));
  expect(grips.length).toBe(8);
  const samples = grips.map(() => []);
  for (let frame = 0; frame < 72; frame++) {
    model.position.z -= 0.46 / 24;
    animator.animate(1 / 24, 0.46 / 24, 1, 0, null);
    if (frame >= 48)
      grips.forEach((b, i) =>
        samples[i].push(b.getWorldPosition(new Vector3())),
      );
  }
  for (const points of samples) {
    expect(Math.max(...points.map((p) => p.y))).toBeGreaterThan(0.1);
    const planted = points.filter(
      (p, i) => i && p.distanceTo(points[i - 1]) < 0.001,
    );
    expect(planted.length).toBeGreaterThanOrEqual(6);
  }
  animator.dispose();
});

it('bends on a turn, feeds, tucks, climbs and restarts without a stale pose', () => {
  const scene = new Scene();
  const visual = createCaterpillarVisual(scene, assets);
  const state = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 1,
    bodyScale: 1,
    isHiding: false,
    isMunching: false,
    munchProgress: 0,
  };
  const mesh = scene.getObjectByName('OrangeTip');
  const bone = (name) => scene.getObjectByName(name);
  const at = (name) => bone(name).getWorldPosition(new Vector3());
  let time = 0;
  function tick(progress = 0) {
    time += 1 / 60;
    visual.update(1 / 60, time, state, progress);
    scene.updateMatrixWorld(true);
  }
  visual.resetTrail(0, 0, 1);
  const initial = at('Head');
  const vertex = mesh.getVertexPosition(0, new Vector3());
  // Holding forwards against a collision reports speed but no displacement.
  for (let i = 0; i < 45; i++) {
    tick();
    expect(at('Grip_A4').y).toBeCloseTo(0.055, 3);
  }
  for (let i = 0; i < 120; i++) {
    state.z -= 1 / 60;
    tick();
  }
  for (let i = 1; i <= 45; i++) {
    state.yaw = (i * Math.PI) / 90;
    state.x += Math.sin(state.yaw) / 60;
    state.z -= Math.cos(state.yaw) / 60;
    tick();
  }
  expect(
    mesh.getVertexPosition(0, new Vector3()).distanceTo(vertex),
  ).toBeGreaterThan(0.5);
  expect(visual.getSideReach()).toBeGreaterThan(1);
  expect(at('Head').x - at('A10').x).toBeLessThan(0.7);
  expect(at('Head').distanceTo(at('A10'))).toBeGreaterThan(1.2);
  state.isMunching = true;
  for (let i = 0; i < 30; i++) tick();
  state.munchProgress = 0.5;
  const jaw = bone('Jaw_L').quaternion.clone();
  for (let i = 0; i < 15; i++) tick();
  expect(bone('Jaw_L').quaternion.angleTo(jaw)).toBeGreaterThan(0.3);
  state.isMunching = false;
  state.isHiding = true;
  for (let i = 0; i < 60; i++) tick();
  expect(at('Head').y).toBeLessThan(initial.y - 0.025);
  let lift = 0;
  for (let i = 0; i < 100; i++) {
    state.x += 0.005;
    tick();
    lift = Math.max(lift, at('Grip_A4').y);
  }
  expect(lift).toBeGreaterThan(0.1);
  state.isHiding = false;
  for (let i = 0; i < 60; i++) {
    state.y += 0.015;
    tick(0.3);
  }
  expect(at('Head').y).toBeGreaterThan(0.85);
  expect(at('A10').y).toBeLessThan(0.3);
  const p = new Vector3();
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    expect(Number.isFinite(mesh.getVertexPosition(i, p).length())).toBe(true);
  }
  tick(0.4);
  expect(scene.children[0].visible).toBe(false);
  visual.resetTrail(0, 0, 1);
  expect(scene.children[0].visible).toBe(true);
  expect(at('Head').distanceTo(initial)).toBeLessThan(0.001);
  visual.dispose();
  expect(scene.children).toHaveLength(0);
});

it('retains the procedural caterpillar when the model is unavailable', () => {
  const scene = new Scene();
  const visual = createCaterpillarVisual(scene, createAssetManager());
  visual.resetTrail(1, 2, 0.72);
  visual.update(
    1 / 60,
    1,
    { x: 1, y: 0, z: 1.98, bodyScale: 0.72, speed: 1, yaw: 0 },
    0,
  );
  expect(visual.position.z).toBeCloseTo(1.98);
  expect(visual.getSideReach()).toBeGreaterThan(0);
  visual.dispose();
  expect(scene.children).toHaveLength(0);
});
