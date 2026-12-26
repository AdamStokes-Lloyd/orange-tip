import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

function model(file, meshes, min, max) {
  const bytes = readFileSync(`public/models/${file}.glb`);
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
  const named = new Map(gltf.nodes.map((node) => [node.name, node]));
  expect(gltf.meshes).toHaveLength(meshes);
  expect(gltf.materials).toHaveLength(1);
  let triangles = 0;
  for (const node of gltf.nodes) {
    expect(node.extras.firstLight).toBe(true);
    if (node.mesh === undefined) continue;
    const parts = gltf.meshes[node.mesh].primitives;
    expect(parts).toHaveLength(1);
    if (gltf.images) {
      expect(gltf.images).toHaveLength(1);
      expect(gltf.images[0].bufferView).toBeDefined();
      expect(parts[0].attributes.TEXCOORD_0).toBeDefined();
    } else {
      expect(parts[0].attributes.COLOR_0).toBeDefined();
    }
    triangles += gltf.accessors[parts[0].indices].count / 3;
  }
  expect(triangles).toBeGreaterThanOrEqual(min);
  expect(triangles).toBeLessThanOrEqual(max);

  function positions(node) {
    const part = gltf.meshes[node.mesh].primitives[0];
    const accessor = gltf.accessors[part.attributes.POSITION];
    const view = gltf.bufferViews[accessor.bufferView];
    const offset = 28 + bytes.readUInt32LE(12) + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    expect(accessor.componentType).toBe(5126);
    return Array.from({ length: accessor.count }, (_, i) =>
      [0, 1, 2].map((j) => bytes.readFloatLE(offset + i * (view.byteStride ?? 12) + 4 * j)),
    );
  }
  return { named, nodes: gltf.nodes, positions };
}

function rooted(file, min, max, low, high) {
  const { nodes, positions } = model(file, 1, min, max);
  const root = nodes.find((node) => node.mesh === 0);
  expect(root.translation ?? [0, 0, 0]).toEqual([0, 0, 0]);
  const points = positions(root);
  const heights = points.map((p) => p[1]);
  expect(Math.min(...heights)).toBeCloseTo(0, 2);
  expect(Math.max(...heights)).toBeGreaterThanOrEqual(low);
  expect(Math.max(...heights)).toBeLessThanOrEqual(high);
  return points;
}

const radius = ([x, , z]) => Math.hypot(x, z);

it('keeps the food in a tight crown with flowering stems above the leaves', () => {
  for (const grass of [rooted('cocks-foot', 600, 1200, 1.75, 2), rooted('yorkshire-fog', 600, 1200, 1.45, 1.7)]) {
    expect(Math.max(...grass.filter((p) => p[1] < 0.01).map(radius))).toBeCloseTo(0.26, 1);
  }
});

it('fits the winter cover disc and leaves space below the grass', () => {
  const straw = rooted('tussock', 1, 1500, 0.95, 1.4);
  expect(Math.max(...straw.map(radius))).toBeCloseTo(1.35, 4);
  expect(Math.min(...straw.filter((p) => p[1] < 0.4).map(radius))).toBeGreaterThan(0.32);
});

it('keeps the flat basking place one unit above the closed foot of the rock', () => {
  const rock = rooted('coast-rock', 250, 500, 1, 1);
  expect(Math.max(...rock.map(radius))).toBeLessThanOrEqual(1);
  expect(rock.some((p) => radius(p) === 0 && p[1] === 1)).toBe(true);
  expect(Math.min(...rock.filter((p) => p[1] > 0 && p[1] < 1).map(radius))).toBeGreaterThan(0.35);
});

it('hangs by the tail and opens the lower cap away from the stem', () => {
  const { named, positions } = model('wall-brown-chrysalis', 2, 800, 2500);
  const shell = positions(named.get('WallBrownCase'));
  const lid = named.get('CaseLid');
  const [x, y, z] = lid.translation;
  expect(x).toBeGreaterThan(0.1);
  expect(y).toBeCloseTo(-0.135, 3);
  expect(z).toBeCloseTo(0, 3);
  expect(Math.max(...shell.map((p) => p[1]))).toBeCloseTo(0.36, 3);
  expect(Math.max(...shell.map(radius))).toBeCloseTo(0.15, 1);
  const [dx, dy] = positions(lid).sort((a, b) => a[1] - b[1])[0];
  expect(y + dy).toBeCloseTo(-0.36, 3);
  expect(x + dx * Math.cos(0.92) - dy * Math.sin(0.92)).toBeGreaterThan(0.16);
});

it('marks the centre of the tallest hawkweed head for landing', () => {
  rooted('hawkweed', 400, 1000, 1.35, 1.5);
  const { named, nodes } = model('hawkweed', 1, 400, 1000);
  const bloom = named.get('Bloom');
  expect(bloom.mesh).toBeUndefined();
  expect(bloom.translation).toEqual([0, expect.closeTo(1.35, 4), 0]);
  expect(nodes[named.get('Hawkweed').children[0]]).toBe(bloom);
});

it('gives the Stonechat a forward bill and two hinged pairs of wing meshes', () => {
  const { named, nodes, positions } = model('stonechat', 5, 1000, 2000);
  const body = positions(named.get('Body')).map((p) => p[2]);
  expect(Math.min(...body)).toBeCloseTo(-1.415, 2);
  expect(Math.max(...body) - Math.min(...body)).toBeCloseTo(3, 1);
  for (const [side, sign] of [['Left', -1], ['Right', 1]]) {
    const wing = named.get('Wing' + side);
    const wrist = named.get('Hand' + side);
    expect(nodes[wing.children[0]]).toBe(wrist);
    expect(wing.translation).toEqual([sign * 0.3, 0.16, -0.32].map((x) => expect.closeTo(x, 4)));
    expect(wrist.translation).toEqual([sign * 1.25, 0, -0.12].map((x) => expect.closeTo(x, 4)));
    expect(Math.max(...positions(wrist).map((p) => p[0] * sign))).toBeGreaterThan(1.4);
  }
});
