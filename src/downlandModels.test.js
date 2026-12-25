import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Box3, Vector3 } from 'three';
import { createAssetManager } from './assets/assetManager';

const assets = createAssetManager();
const { assets: slots } = JSON.parse(readFileSync('public/models/manifest.json', 'utf8'));
const file = slot => readFileSync('public/' + slots[slot].glb);

beforeAll(async () => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('ProgressEvent', class {});
  vi.stubGlobal('createImageBitmap', async () => ({ width: 256, height: 384 }));
  const fetchURL = globalThis.fetch;
  vi.stubGlobal('fetch', async (url, options) => {
    if (url === './models/manifest.json') return Response.json({ assets: slots });
    // Textures inside a model arrive as blob addresses.
    if (!String(url.url ?? url).startsWith('./models/')) return fetchURL(url, options);
    return new Response(readFileSync('public/' + url));
  });
  await assets.loadManifest(new Set([
    'plant.red_fescue',
    'plant.knapweed',
    'predator.ground_beetle',
    'chrysalis.marbled_white',
  ]));
});
afterAll(() => vi.unstubAllGlobals());

const meshes = root => {
  const found = [];
  root.traverse(o => { if (o.isMesh) found.push(o); });
  return found;
};

/** Every vertex in the space of the whole model. */
function points(root) {
  root.updateMatrixWorld(true);
  return meshes(root).flatMap(mesh => {
    const { position } = mesh.geometry.attributes;
    return Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
  });
}

it.each([
  ['plant.red_fescue', 180, 2600, 1],
  ['plant.knapweed', 250, 5000, 1],
  ['predator.ground_beetle', 250, 6000, 11],
  ['chrysalis.marbled_white', 90, 3000, 2],
])('keeps %s within its budget', (slot, kilobytes, triangles, draws) => {
  const parts = meshes(assets.instantiate(slot));
  expect(file(slot).length).toBeLessThan(kilobytes * 1000);
  expect(parts.reduce((n, mesh) => n + mesh.geometry.index.count / 3, 0)).toBeLessThan(triangles);
  expect(parts).toHaveLength(draws);
  for (const mesh of parts) expect(mesh.geometry.attributes.color ?? mesh.material.map).toBeTruthy();
});

it('leaves the foot of the fescue tuft open round its crown', () => {
  const root = assets.instantiate('plant.red_fescue');
  const tuft = root.getObjectByName('RedFescue');
  expect(tuft.userData.firstLight).toBe(true);
  expect(tuft.getWorldPosition(new Vector3()).length()).toBe(0);
  expect(tuft.geometry).toBe(assets.instantiate('plant.red_fescue').getObjectByName('RedFescue').geometry);
  const box = new Box3().setFromObject(root);
  expect(box.min.y).toBeCloseTo(0, 1);
  expect(box.max.y).toBeCloseTo(slots['plant.red_fescue'].targetHeight, 1);
  const all = points(root);
  const from = p => Math.hypot(p.x, p.z);
  // The leaves reach about three quarters of a unit out, above the caterpillar.
  const spread = all.filter(p => p.y > 0.4).map(from).sort((a, b) => a - b);
  expect(spread[Math.floor(spread.length * 0.97)]).toBeGreaterThan(0.6);
  expect(spread[Math.floor(spread.length * 0.97)]).toBeLessThan(0.8);
  const inTheWay = all.filter(p => p.y > 0.08 && p.y < 0.4 && from(p) > 0.42);
  expect(inTheWay.length / all.length).toBeLessThan(0.02);
});

it('marks the middle of the highest knapweed head for landing', () => {
  const root = assets.instantiate('plant.knapweed');
  root.updateMatrixWorld(true);
  const plant = root.getObjectByName('Knapweed');
  expect(plant.userData.firstLight).toBe(true);
  expect(plant.getWorldPosition(new Vector3()).length()).toBe(0);
  const bloom = root.getObjectByName('Bloom').getWorldPosition(new Vector3());
  expect(bloom.toArray()).toEqual([0, 2, 0]);
  // Nothing else on the plant stands as high, and the florets end just about there.
  const all = points(root);
  for (const p of all) if (Math.hypot(p.x, p.z) > 0.32) expect(p.y).toBeLessThan(bloom.y);
  const middle = all.filter(p => Math.hypot(p.x, p.z) < 0.06).map(p => p.y);
  expect(Math.max(...middle)).toBeGreaterThan(bloom.y - 0.05);
  expect(Math.max(...middle)).toBeLessThan(bloom.y + 0.09);
  expect(Math.min(...all.map(p => p.y))).toBeCloseTo(0, 1);
});

it('stands the ground beetle on six hips the game can turn', () => {
  const root = assets.instantiate('predator.ground_beetle');
  expect(root.animations).toHaveLength(0);
  const at = name => root.getObjectByName(name).getWorldPosition(new Vector3());
  const box = name => new Box3().setFromObject(root.getObjectByName(name));
  expect(at('Body').length()).toBe(0);
  const head = Math.min(box('JawLeft').min.z, box('JawRight').min.z);
  const tail = box('Body').max.z;
  expect(tail - head).toBeCloseTo(1.7, 1);
  expect(tail + head).toBeCloseTo(0, 1);
  const whole = new Box3().setFromObject(root);
  expect(whole.min.y).toBeCloseTo(0, 2);
  expect(whole.max.y).toBeCloseTo(slots['predator.ground_beetle'].targetHeight, 2);
  for (const [side, hand, word] of [[-1, 'L', 'Left'], [1, 'R', 'Right']]) {
    const hips = [1, 2, 3].map(i => at('Leg' + hand + i));
    expect(hips[0].z).toBeLessThan(hips[1].z);
    expect(hips[1].z).toBeLessThan(hips[2].z);
    for (const i of [1, 2, 3]) {
      const leg = root.getObjectByName('Leg' + hand + i);
      const hip = at(leg.name);
      expect(hip.x * side).toBeGreaterThan(0.1);
      const foot = box(leg.name);
      expect(foot.min.y).toBeCloseTo(0, 2);
      expect(side < 0 ? -foot.min.x : foot.max.x).toBeGreaterThan(0.55);
      leg.rotation.y = 0.4;
      root.updateMatrixWorld(true);
      expect(at(leg.name).distanceTo(hip)).toBe(0);
      expect(box(leg.name).min.y).toBeCloseTo(0, 2);
    }
    for (const part of ['Antenna', 'Jaw']) {
      const base = at(part + word);
      expect(base.x * side).toBeGreaterThan(0.04);
      expect(base.z).toBeLessThan(-0.7);
      expect(box(part + word).min.z).toBeLessThan(base.z - 0.1);
    }
  }
});

it('lays the chrysalis on the ground and lifts its head end on the upper lip', () => {
  const root = assets.instantiate('chrysalis.marbled_white');
  const lid = root.getObjectByName('CaseLid');
  const body = root.getObjectByName('MarbledCase');
  expect(lid.material.map).toBe(body.material.map);
  const box = new Box3().setFromObject(root);
  expect(box.max.z - box.min.z).toBeCloseTo(0.95, 1);
  expect(box.max.z + box.min.z).toBeCloseTo(0, 1);
  expect(box.min.y).toBeCloseTo(0, 3);
  expect(box.max.y).toBeCloseTo(slots['chrysalis.marbled_white'].targetHeight, 2);
  // Shut, the two parts share one edge. The hinge is its highest point.
  const seam = part => points(part).filter(p => Math.abs(p.z - lid.position.z) < 1e-4);
  const upper = seam(body);
  expect(upper.length).toBeGreaterThan(20);
  for (const p of seam(lid)) expect(Math.min(...upper.map(q => q.distanceTo(p)))).toBeLessThan(1e-4);
  expect(lid.position.y).toBeCloseTo(Math.max(...upper.map(p => p.y)), 3);
  const front = () => points(lid).reduce((a, b) => (b.z < a.z ? b : a));
  const shut = front();
  expect(shut.z).toBeCloseTo(-0.475, 2);
  lid.rotation.x = 0.9;
  expect(front().y).toBeGreaterThan(shut.y + 0.1);
  expect(Math.min(...points(lid).map(p => p.y))).toBeGreaterThan(0);
});

it('turns the beetle joints the way the asset guide describes', () => {
  const centre = (name, turn) => {
    const root = assets.instantiate('predator.ground_beetle');
    Object.assign(root.getObjectByName(name).rotation, turn);
    return new Box3().setFromObject(root.getObjectByName(name), true).getCenter(new Vector3());
  };
  for (const i of [1, 2, 3]) {
    expect(centre('LegL' + i, { y: 0.3 }).z).toBeGreaterThan(centre('LegL' + i, {}).z);
    expect(centre('LegR' + i, { y: 0.3 }).z).toBeLessThan(centre('LegR' + i, {}).z);
    expect(centre('LegL' + i, { z: -0.2 }).y).toBeGreaterThan(centre('LegL' + i, {}).y);
    expect(centre('LegR' + i, { z: 0.2 }).y).toBeGreaterThan(centre('LegR' + i, {}).y);
  }
  expect(centre('JawLeft', { y: 0.5 }).x).toBeLessThan(centre('JawLeft', {}).x);
  expect(centre('JawRight', { y: -0.5 }).x).toBeGreaterThan(centre('JawRight', {}).x);
});
