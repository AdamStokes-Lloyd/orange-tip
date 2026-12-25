import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Scene, Texture } from 'three';
import { createAssetManager } from './assets/assetManager';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from './data/species';
import { createWorldLayout } from './game/worldLayout';
import { addUnderstory } from './understory';
import { createWorld } from './world';

const fern = readFileSync('public/models/fern.glb');
// Three shares unfinished requests by URL, so every test needs its own.
let run = 0;
const url = (name) => `https://example.invalid/${run}/${name}.glb`;
const all = new Set(['fern', 'other', 'builtIn']);
const manifest = () => ({
  assets: {
    fern: { glb: url('fern'), targetHeight: 1 },
    other: { glb: url('other'), targetHeight: 1 },
    builtIn: { glb: null, targetHeight: 1 },
  },
});

/** Serves each model as a list of [wait in ms, bytes]. A list may never finish. */
function serve(bodies, listing = () => Promise.resolve(Response.json(manifest()))) {
  vi.stubGlobal('fetch', (input) => {
    if (typeof input === 'string') return listing();
    const { chunks, ends = true } = bodies[input.url];
    const stream = new ReadableStream({
      async start(controller) {
        for (const [wait, bytes] of chunks) {
          if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
          controller.enqueue(new Uint8Array(bytes));
        }
        if (ends) controller.close();
      },
    });
    return Promise.resolve(
      new Response(stream, { headers: { 'Content-Length': `${fern.length}` } }),
    );
  });
}

beforeEach(() => {
  run++;
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal(
    'ProgressEvent',
    class {
      constructor(type, init) {
        Object.assign(this, { type }, init);
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('starts with the built-in model when a download stops part way', async () => {
  serve({
    [url('fern')]: { chunks: [[0, fern]] },
    [url('other')]: { chunks: [[0, fern.subarray(0, 9000)]], ends: false },
  });
  const assets = createAssetManager();
  let settled = false;
  const loading = assets.loadManifest(all).then(() => (settled = true));
  await vi.advanceTimersByTimeAsync(14000);
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(2000);
  await loading;
  expect(assets.hasCustomModel('fern')).toBe(true);
  expect(assets.hasCustomModel('other')).toBe(false);
});

it('asks once more for a list or a model that failed', async () => {
  serve(
    {
      [url('fern')]: { chunks: [[0, fern]] },
      [url('other')]: { chunks: [[0, fern]] },
    },
    vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(() => Promise.resolve(Response.json(manifest()))),
  );
  const answer = globalThis.fetch;
  const asked = [];
  vi.stubGlobal('fetch', (input) => {
    if (input.url) asked.push(input.url);
    const first = asked.filter((name) => name === url('other')).length === 1;
    if (input.url === url('other') && first) return Promise.reject(new TypeError('Failed to fetch'));
    return answer(input);
  });
  const assets = createAssetManager();
  const loading = assets.loadManifest(all);
  await vi.advanceTimersByTimeAsync(5000);
  await loading;
  expect(asked.filter((name) => name === url('other'))).toHaveLength(2);
  expect(assets.hasCustomModel('fern')).toBe(true);
  expect(assets.hasCustomModel('other')).toBe(true);
});

it('starts without the models marked for later, then fetches them once', async () => {
  const listed = manifest();
  listed.assets.other.later = true;
  serve(
    {
      [url('fern')]: { chunks: [[0, fern]] },
      [url('other')]: { chunks: [[3000, fern]] },
    },
    () => Promise.resolve(Response.json(listed)),
  );
  const seen = [];
  const assets = createAssetManager();
  const loading = assets.loadManifest(all, (fraction) => seen.push(fraction));
  await vi.advanceTimersByTimeAsync(100);
  await loading;
  expect(seen.at(-1)).toBe(1);
  expect(assets.hasCustomModel('fern')).toBe(true);
  expect(assets.hasCustomModel('other')).toBe(false);
  const later = assets.loadLater();
  expect(assets.loadLater()).toBe(later);
  await vi.advanceTimersByTimeAsync(5000);
  await later;
  expect(assets.hasCustomModel('other')).toBe(true);
});

it('gives up on the list after a second failure', async () => {
  const listing = vi.fn(() => Promise.resolve(new Response('', { status: 404 })));
  serve({}, listing);
  const assets = createAssetManager();
  const loading = assets.loadManifest(all);
  await vi.advanceTimersByTimeAsync(5000);
  await loading;
  expect(listing).toHaveBeenCalledTimes(2);
  expect(assets.hasCustomModel('fern')).toBe(false);
});

it('waits for a slow download that keeps moving, and reports its progress', async () => {
  const size = Math.ceil(fern.length / 6);
  const chunks = Array.from({ length: 6 }, (_, i) => [
    10000,
    fern.subarray(i * size, (i + 1) * size),
  ]);
  serve({
    [url('fern')]: { chunks: [[0, fern]] },
    [url('other')]: { chunks },
  });
  const assets = createAssetManager();
  const seen = [];
  const loading = assets.loadManifest(all, (fraction) => seen.push(fraction));
  await vi.advanceTimersByTimeAsync(61000);
  await loading;
  expect(assets.hasCustomModel('other')).toBe(true);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(seen.some((f) => f > 0.55 && f < 0.95)).toBe(true);
  expect(seen.at(-1)).toBe(1);
});

it('keeps waiting for a model that is queued behind the others', async () => {
  const half = Math.ceil(fern.length / 2);
  serve({
    [url('fern')]: {
      chunks: [
        [12000, fern.subarray(0, half)],
        [12000, fern.subarray(half)],
      ],
    },
    // Nothing for 30 s, twice the limit, while the first model is still moving.
    [url('other')]: { chunks: [[30000, fern]] },
  });
  const assets = createAssetManager();
  const loading = assets.loadManifest(all);
  await vi.advanceTimersByTimeAsync(31000);
  await loading;
  expect(assets.hasCustomModel('fern')).toBe(true);
  expect(assets.hasCustomModel('other')).toBe(true);
});

it('asks for every model before anything that can wait', async () => {
  const asked = [];
  serve({
    [url('fern')]: { chunks: [[0, fern]] },
    [url('other')]: { chunks: [[0, fern]] },
  });
  const original = globalThis.fetch;
  vi.stubGlobal('fetch', (input) => {
    if (input.url) asked.push(input.url);
    return original(input);
  });
  let askedFirst = 0;
  const loading = createAssetManager().loadManifest(all, undefined, () => {
    askedFirst = asked.length;
  });
  await vi.advanceTimersByTimeAsync(1000);
  await loading;
  expect(askedFirst).toBe(2);
});

it('starts without any models when the listing never answers', async () => {
  serve({}, () => new Promise(() => {}));
  const assets = createAssetManager();
  const loading = assets.loadManifest(all);
  await vi.advanceTimersByTimeAsync(16000);
  await loading;
  expect(assets.hasCustomModel('fern')).toBe(false);
});

it('hides the leaf and moss cut-outs until their picture arrives', () => {
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const scene = new Scene();
  const floor = addUnderstory(scene, layout);
  const cutouts = scene.getObjectByName('Moss colonies').material;
  expect(scene.getObjectByName('Curled leaf litter').material).toBe(cutouts);
  expect(cutouts.visible).toBe(false);
  expect(scene.getObjectByName('Woodland grasses').material.visible).toBe(true);
  const atlas = new Texture();
  floor.setAtlas(atlas);
  expect(cutouts.visible).toBe(true);
  expect(cutouts.map).toBe(atlas);
  floor.dispose();
});

it('begins on plain green ground and adds the textures when they arrive', async () => {
  const context = new Proxy(
    {},
    {
      get: (target, key) =>
        key in target
          ? target[key]
          : () => ({ addColorStop() {} }),
      set: (target, key, value) => Reflect.set(target, key, value),
    },
  );
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => context }),
  });
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  let groundArrives;
  let detailArrives;
  const world = createWorld(layout, {
    ground: new Promise((resolve) => (groundArrives = resolve)),
    floorDetail: new Promise((resolve) => (detailArrives = resolve)),
  });
  const ground = world.scene.children.find(
    (child) => child.geometry?.type === 'PlaneGeometry',
  ).material;
  const moss = () => world.scene.getObjectByName('Moss colonies').material;
  expect(ground.map).toBeNull();
  expect(ground.color.g).toBeGreaterThan(ground.color.b);
  expect(moss().visible).toBe(false);

  const picture = new Texture();
  const atlas = new Texture();
  const version = ground.version;
  groundArrives(picture);
  detailArrives(atlas);
  await vi.advanceTimersByTimeAsync(0);
  expect(ground.map).toBe(picture);
  expect(ground.color.getHex()).toBe(0xffffff);
  expect(ground.version).toBeGreaterThan(version);
  expect(moss().visible).toBe(true);
  expect(moss().map).toBe(atlas);

  world.rebuildEnvironment(layout);
  expect(moss().visible).toBe(true);
  expect(moss().map).toBe(atlas);
  world.dispose();
});
