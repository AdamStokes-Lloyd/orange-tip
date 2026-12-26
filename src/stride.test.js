import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Box3, Matrix4, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { createAssetManager } from './assets/assetManager';
import { createButterflyVisual } from './butterfly';
import { PUPATION_CHRYSALIS } from './game/simulation';
import { createCaterpillarVisual } from './caterpillar';
import { addHedgerow } from './hedgerow';
import { seasonsAt } from './game/seasons';
import { addUnderstory } from './understory';
import { quality } from './quality';
import { createWaspVisual } from './wasp';
import { createFloraVisuals } from './flora';
import { createFlightSimulation } from './game/flight';
import { createFlightStage } from './flightStage';
import { createWorldLayout } from './game/worldLayout';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from './data/species';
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
  const files = new Map();
  for (const item of Object.values(manifest.assets)) {
    if (!item.glb) continue;
    const path = item.glb;
    item.glb = new URL(path, 'https://example.invalid/').href;
    files.set(item.glb, readFileSync('public/' + path));
  }
  vi.stubGlobal('fetch', (input, options) => {
    if (input === './models/manifest.json')
      return Promise.resolve(Response.json(manifest));
    if (files.has(input))
      return Promise.resolve(new Response(files.get(input)));
    return fetchURL(input, options);
  });
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        createLinearGradient: () => ({ addColorStop() {} }),
        beginPath() {},
        ellipse() {},
        fill() {},
        fillRect() {},
      }),
    }),
  });
  await assets.loadManifest(new Set(Object.keys(manifest.assets)));
  await assets.loadLater();
});
afterAll(() => vi.unstubAllGlobals());

it.each(['marbled_white', 'wall_brown'])('keeps %s on the same stride rig', species => {
  const root = assets.instantiate('caterpillar.' + species);
  const original = assets.instantiate(key);
  expect(isStrideRig(root)).toBe(true);
  const rig = model => model.getObjectByName('OrangeTipRig');
  expect(rig(root).userData.stride).toBe(rig(original).userData.stride);
  const joints = model => model.getObjectByName('OrangeTip').skeleton.bones
    .map(b => [b.name, ...b.position.toArray()]);
  expect(joints(root)).toEqual(joints(original));
});

it.each(['male', 'female'])('lets the %s Wall bask, fold and fly', sex => {
  const scene = new Scene();
  const adult = createButterflyVisual(scene, assets, 'butterfly.wall_brown_' + sex, sex, 0, 'wall');
  const part = name => adult.root.getObjectByName(name);
  const pose = { x: 0, y: 0, z: 0, yaw: 0, turnRate: 0, bank: 0, soar: 0, rest: 1, climb: 0, spread: 1 };
  function settle() {
    for (let i = 0; i < 150; i++) adult.update(1 / 60, 0, pose);
  }
  settle();
  expect(part('WingRight').rotation.z).toBeCloseTo(0.12, 2);
  expect(part('Legs').morphTargetInfluences[0]).toBeCloseTo(1);
  expect(part('ForeLeft').material.map).toBe(part('HindRight').material.map);
  pose.drinking = true;
  settle();
  expect(part('WingRight').rotation.z).toBeGreaterThan(1.4);
  expect(part('ForeLeft').rotation.y).toBeCloseTo(0.72, 2);
  expect(part('HindRight').rotation.y).toBeCloseTo(-0.36, 2);
  expect(part('Proboscis').morphTargetInfluences[0]).toBeCloseTo(1);
  pose.rest = 0;
  pose.drinking = false;
  settle();
  expect(part('Legs').morphTargetInfluences[0]).toBeCloseTo(0);
  const angle = part('WingRight').rotation.z;
  adult.update(1 / 20, 0, pose);
  expect(part('WingRight').rotation.z).not.toBeCloseTo(angle);
  adult.dispose();
  expect(scene.children).toHaveLength(0);
});

it.each([
  ['female', 2.2],
  ['male', 2],
])('loads the %s Marbled White at flight scale', (sex, span) => {
  const root = assets.instantiate('butterfly.marbled_white_' + sex);
  const box = new Box3().setFromObject(root);
  expect(box.max.x - box.min.x).toBeCloseTo(span, 3);
  expect(root.getObjectByName('Legs').morphTargetDictionary.Perch).toBe(0);
  expect(root.getObjectByName('Proboscis').morphTargetDictionary.Sip).toBe(0);
  const maps = new Set();
  for (const hand of ['Left', 'Right']) {
    const hinge = root.getObjectByName('Wing' + hand);
    expect(hinge.getWorldPosition(new Vector3()).y).toBeCloseTo(0, 4);
    for (const part of ['Fore', 'Hind']) {
      const blade = root.getObjectByName(part + hand);
      expect(blade.parent).toBe(hinge);
      expect(blade.position.length()).toBe(0);
      expect(blade.morphTargetDictionary.Flex).toBe(0);
      expect(blade.material.map).toBeTruthy();
      maps.add(blade.material.map);
    }
  }
  expect(maps.size).toBe(1);
});

it.each([
  ['male', 2.1],
  ['female', 2.625],
])('loads the %s Emperor at flight scale with independent combs and blades', (sex, span) => {
  const root = assets.instantiate('moth.emperor_' + sex);
  const box = new Box3().setFromObject(root);
  expect(box.max.x - box.min.x).toBeCloseTo(span, 3);
  expect(root.getObjectByName('Proboscis')).toBeUndefined();
  expect(root.getObjectByName('Legs').morphTargetDictionary.Perch).toBe(0);
  const maps = new Set();
  for (const hand of ['Left', 'Right']) {
    const side = hand === 'Left' ? -1 : 1;
    const wing = root.getObjectByName('Wing' + hand);
    expect(wing.getWorldPosition(new Vector3()).y).toBeCloseTo(0, 4);
    const antenna = root.getObjectByName('Antenna' + hand);
    expect(antenna.position.x * side).toBeCloseTo(.036, 4);
    expect(antenna.position.z).toBeCloseTo(-.212, 4);
    for (const part of ['Fore', 'Hind']) {
      const blade = root.getObjectByName(part + hand);
      expect(blade.parent).toBe(wing);
      expect(blade.position.length()).toBe(0);
      expect(blade.morphTargetDictionary.Flex).toBe(0);
      expect(blade.material.map).toBeTruthy();
      maps.add(blade.material.map);
    }
  }
  expect(maps.size).toBe(1);
});

it('keeps the heather crown on the ground in one shared mesh', () => {
  const root = assets.instantiate('plant.heather');
  const bush = root.getObjectByName('Heather');
  expect(bush.userData.firstLight).toBe(true);
  expect(bush.getWorldPosition(new Vector3()).length()).toBe(0);
  expect(bush.geometry).toBe(assets.instantiate('plant.heather').getObjectByName('Heather').geometry);
  const meshes = [];
  root.traverse(node => { if (node.isMesh) meshes.push(node); });
  expect(meshes).toHaveLength(1);
  expect(bush.geometry.index.count / 3).toBeLessThan(3000);
  const bounds = new Box3().setFromObject(root);
  expect(bounds.min.y).toBeCloseTo(0, 1);
  expect(bounds.max.y).toBeCloseTo(1.7, 1);
  expect(bounds.max.x - bounds.min.x).toBeGreaterThan(1.35);
  expect(bounds.max.x - bounds.min.x).toBeLessThan(1.65);
});

it('flies both adult models and folds only the visiting male onto his swaying flower', () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1.6, .1, 60);
  const species = ORANGE_TIP_SPECIES;
  const habitat = WOODLAND_EDGE_HABITAT;
  const flora = createFloraVisuals(scene, createWorldLayout(species, habitat, 101), assets);
  const stage = createFlightStage(scene, camera, assets, species, habitat,
    101, 0, false, flora.bloomPosition);
  const adults = scene.children.filter(o => o.getObjectByName('OrangeTipAdult'));
  expect(adults).toHaveLength(1 + species.adult.maleCount);
  const [female, ...males] = adults;
  const wing = a => a.getObjectByName('ForeRight');
  const morph = (a, name) => a.getObjectByName(name).morphTargetInfluences[0];
  expect(wing(female).material.map).not.toBe(wing(males[0]).material.map);
  expect(wing(males[0]).geometry).toBe(wing(males[1]).geometry);
  for (const a of adults) {
    expect(wing(a).parent.name).toBe('WingRight');
    expect(a.getObjectByName('HindLeft').parent.name).toBe('WingLeft');
    expect(wing(a).material.map).toBeTruthy();
    expect(wing(a).geometry.attributes.uv).toBeDefined();
  }
  const step = t => {
    flora.update(t, stage.sim.layout.plants, false, 1, null, 0);
    stage.update(1 / 30, t, { steerX: 0, steerY: 0, press: null });
  };
  let i = -1;
  let frame = 0;
  while (i === -1 && frame < 600) {
    step(++frame / 30);
    i = stage.sim.males.findIndex(m => m.feedingAt !== null);
  }
  expect(i).toBeGreaterThanOrEqual(0);
  const male = males[i];
  for (let n = 0; n < 40; n++) step(++frame / 30);
  const point = new Vector3();
  expect(flora.bloomPosition(stage.sim.males[i].feedingAt, point)).toBe(true);
  expect(male.position.distanceTo(point.add(new Vector3(0, .203, 0)))).toBeLessThan(.03);
  expect(morph(male, 'Legs')).toBeGreaterThan(.99);
  expect(morph(male, 'Proboscis')).toBeGreaterThan(.99);
  expect(morph(female, 'Proboscis')).toBe(0);
  expect(morph(males[(i + 1) % males.length], 'Proboscis')).toBe(0);
  expect(wing(male).rotation.y).toBeLessThan(-1);
  expect(male.getObjectByName('WingRight').rotation.z).toBeGreaterThan(1.17);
  for (let n = 0; n < 270; n++) step(++frame / 30);
  expect(morph(male, 'Proboscis')).toBeLessThan(.01);
  expect(Math.abs(wing(male).rotation.y)).toBeLessThan(.01);
  stage.dispose();
  flora.dispose();
  expect(scene.children).toHaveLength(0);
});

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
  expect(visual.groundTrail[0].x).toBeCloseTo(state.x);
  expect(visual.groundTrail[0].z).toBeCloseTo(state.z);
  expect(visual.groundTrail.at(-1).x).toBeCloseTo(0);
  expect(visual.groundTrail.at(-1).z).toBeGreaterThan(state.z + 1);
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
  expect(visual.groundTrail[0].y).toBeGreaterThan(0.8);
  expect(visual.groundTrail.at(-1).y).toBeCloseTo(0);
  expect(at('A10').y).toBeLessThan(0.3);
  const p = new Vector3();
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    expect(Number.isFinite(mesh.getVertexPosition(i, p).length())).toBe(true);
  }
  tick(PUPATION_CHRYSALIS);
  expect(visual.groundTrail.every((point) => point.y > 1)).toBe(true);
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

it('places shared buttercup blooms under the adult without adding edible pods', () => {
  const flight = createFlightSimulation(
    ORANGE_TIP_SPECIES,
    WOODLAND_EDGE_HABITAT,
    101,
  );
  const scene = new Scene();
  const flora = createFloraVisuals(scene, flight.layout, assets);
  scene.updateMatrixWorld(true);
  const cups = flight.flowers.filter((p) => p.kind === 'buttercup');
  expect(cups.length).toBeGreaterThan(1);
  const stems = scene.getObjectsByProperty('name', 'MeadowButtercup');
  expect(stems).toHaveLength(cups.length);
  const petals = scene.getObjectByName('ButtercupPetals');
  expect(petals.material.map).toBeTruthy();
  for (const [i, stem] of stems.entries()) {
    const { x, top, z } = cups[i];
    const root = stem.parent;
    expect(root.getObjectByName('SiliqueArm')).toBeUndefined();
    expect(root.getObjectByName('ButtercupPetals').geometry).toBe(petals.geometry);
    const ray = new Raycaster(new Vector3(x, top + 1, z), new Vector3(0, -1, 0));
    const [hit] = ray.intersectObject(stem);
    expect(Math.abs(hit.point.y - top)).toBeLessThan(0.04);
  }
  flora.dispose();
});

it.each([
  ['cuckooflower', 'Cuckooflower', 'FourPetals'],
  ['garlic_mustard', 'GarlicMustard', 'MustardLeaves'],
])(
  'meets the moving %s fruit at the mouth and removes one arm per bite',
  (kind, stem, foliage) => {
    const scene = new Scene();
    const layout = createWorldLayout(
      ORANGE_TIP_SPECIES,
      WOODLAND_EDGE_HABITAT,
      101,
    );
    const flora = createFloraVisuals(scene, layout, assets);
    const visual = createCaterpillarVisual(scene, assets);
    const host = layout.plants.find((p) => p.kind === kind);
    const arms = scene
      .getObjectByName(stem)
      .parent.parent.children.filter(
        (o) => o.children[0]?.name === 'SiliqueArm',
      );
    expect(arms.length).toBe(3);
    const x = host.x,
      z = host.z + 0.82;
    visual.resetTrail(x, z);
    const state = {
      x,
      y: 0,
      z,
      yaw: 0,
      speed: 0,
      bodyScale: 0.72,
      isHiding: false,
      isMunching: true,
      munchTargetId: host.id,
      munchProgress: 0,
    };
    for (let n = 0; n < 3; n++) {
      const point = flora.getActiveBiteTarget(layout.plants, host.id, x, z);
      expect(point).not.toBeNull();
      for (let k = 1; k < 50; k++) {
        state.munchProgress = k / 50;
        visual.update(1 / 60, k / 60, state, 0, point);
        flora.update(
          k / 60,
          layout.plants,
          false,
          0,
          host.id,
          state.munchProgress,
          visual.mouth,
        );
      }
      const touching = arms.filter(
        (arm) =>
          arm.visible &&
          arm.localToWorld(new Vector3(0, 1, 0)).distanceTo(visual.mouth) <
            0.005,
      );
      expect(touching).toHaveLength(1);
      expect(
        scene.getObjectByName('Grip_A4').getWorldPosition(new Vector3()).y,
      ).toBeCloseTo(0.055 * 0.72, 3);
      host.bitesRemaining--;
      // The renderer asks for the next target before updating the plant.
      if (host.bitesRemaining > 0)
        expect(
          flora.getActiveBiteTarget(layout.plants, host.id, x, z),
        ).not.toBeNull();
      flora.update(1, layout.plants, false, 0, null, 0);
      expect(touching[0].visible).toBe(false);
      expect(arms.filter((a) => a.visible)).toHaveLength(2 - n);
    }
    expect(flora.getActiveBiteTarget(layout.plants, host.id, x, z)).toBeNull();
    expect(scene.getObjectByName(foliage).visible).toBe(true);
    visual.dispose();
    flora.dispose();
    expect(scene.children).toHaveLength(0);
  },
);

it('grounds both ends of the oak and clears the animated fifth instar between them', () => {
  const scene = new Scene();
  const layout = createWorldLayout(
    ORANGE_TIP_SPECIES,
    WOODLAND_EDGE_HABITAT,
    101,
  );
  // Measure the animated fifth instar as it crawls into cover and settles.
  const visual = createCaterpillarVisual(scene, assets);
  const mesh = scene.getObjectByName('OrangeTip');
  const bodyScale = ORANGE_TIP_SPECIES.instarScales.at(-1);
  const state = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 1,
    bodyScale,
    isHiding: false,
    isMunching: false,
    munchProgress: 0,
  };
  visual.resetTrail(0, 0, bodyScale);
  const p = new Vector3();
  let height = 0;
  for (let frame = 0; frame < 90; frame++) {
    if (frame < 45) state.z -= 1 / 60;
    else {
      state.isHiding = true;
      state.speed = 0;
    }
    visual.update(1 / 60, frame / 60, state, 0);
    if (frame % 5 !== 0) continue;
    scene.updateMatrixWorld(true);
    for (let k = 0; k < mesh.geometry.attributes.position.count; k++) {
      mesh.getVertexPosition(k, p).applyMatrix4(mesh.matrixWorld);
      height = Math.max(height, p.y);
    }
  }
  expect(height).toBeGreaterThan(0.4);
  visual.dispose();

  const oaks = layout.shelters.filter((s) => s.kind === 'oak_leaf');
  for (const manager of [assets, createAssetManager()]) {
    const flora = createFloraVisuals(scene, layout, manager);
    flora.update(1.4, layout.plants, false, 0, null, 0);
    scene.updateMatrixWorld(true);
    const curls = [];
    scene.traverse((obj) => {
      if (obj.name === 'OakCurl') curls.push(obj);
    });
    expect(curls).toHaveLength(oaks.length);
    curls.forEach((curl, i) => {
      if (manager === assets) expect(curl.material.map).toBeTruthy();
      const ends = ['base', 'tip'].map((end) =>
        layout.colliders.find((c) => c.id === oaks[i].id + '-' + end),
      );
      const blade = curl.geometry.attributes.position;
      if (manager !== assets) {
        expect(curl.geometry.attributes.color.count).toBe(blade.count);
      }
      const grounded = new Set();
      let overhang = -Infinity;
      for (let k = 0; k < blade.count; k++) {
        p.fromBufferAttribute(blade, k).applyMatrix4(curl.matrixWorld);
        if (p.y > Math.max(height, 0.65)) continue;
        // Any low part of the blade must lie inside one of the two solid ends.
        const distances = ends.map(({ x, z, axis, radius }) => {
          const across = (p.x - x) * axis.z - (p.z - z) * axis.x;
          const along = (p.x - x) * axis.x + (p.z - z) * axis.z;
          return (
            Math.hypot(across, Math.max(0, Math.abs(along) - axis.halfLength)) -
            radius
          );
        });
        overhang = Math.max(overhang, Math.min(...distances));
        if (p.y <= 0) grounded.add(distances.indexOf(Math.min(...distances)));
      }
      expect(grounded.size).toBe(2);
      expect(
        overhang,
        manager === assets ? 'Blender' : 'fallback',
      ).toBeLessThanOrEqual(0);
    });
    flora.dispose();
  }
});

it('keeps the arch above the final instar outside the crown', () => {
  const fern = assets.instantiate('shelter.fern').getObjectByName('FernCrown');
  const vertices = fern.geometry.attributes.position;
  fern.updateWorldMatrix(true, false);
  const p = new Vector3();
  let minY = Infinity;
  for (let i = 0; i < vertices.count; i++) {
    p.fromBufferAttribute(vertices, i).applyMatrix4(fern.matrixWorld);
    if (Math.hypot(p.x, p.z) > 0.19) minY = Math.min(minY, p.y);
  }
  expect(minY).toBeGreaterThan(0.63);
});
it('scales ground cover with the graphics setting and restores the seeded view', () => {
  const scene = new Scene();
  const layout = createWorldLayout(
    ORANGE_TIP_SPECIES,
    WOODLAND_EDGE_HABITAT,
    101,
  );
  const floor = addUnderstory(scene, layout);
  const grass = scene.getObjectByName('Woodland grasses');
  const dew = scene.getObjectByName('Dew');
  floor.focus(0, 0, quality.high.detailRadius);
  const count = grass.count;
  const initial = dew.instanceMatrix.array.slice(0, dew.count * 16);
  expect(initial.length).toBeGreaterThan(0);
  floor.focus(0, 0, quality.performance.detailRadius);
  expect(grass.count).toBeLessThan(count);
  expect(dew.visible).toBe(false);
  floor.focus(0, 0, quality.ultra.detailRadius);
  expect(grass.count).toBeGreaterThan(count);
  expect(dew.visible).toBe(true);
  floor.focus(8, 4, quality.high.detailRadius);
  floor.focus(0, 0, quality.high.detailRadius);
  expect(dew.instanceMatrix.array.slice(0, dew.count * 16)).toEqual(initial);
  floor.dispose();
  expect(scene.children).toHaveLength(0);
});

it('anchors the fern roots, clears the first approach and leaves collisions unchanged', () => {
  for (const seed of [9, 101, 728]) {
    const scene = new Scene();
    const layout = createWorldLayout(
      ORANGE_TIP_SPECIES,
      WOODLAND_EDGE_HABITAT,
      seed,
    );
    const original = structuredClone(layout.colliders);
    const floor = addUnderstory(scene, layout);
    floor.focus(0, 0, quality.high.detailRadius);
    const roots = scene.getObjectByName('Fern rootlets');
    const ferns = layout.shelters.filter((s) => s.kind === 'fern');
    expect(roots.count).toBe(ferns.length);
    ferns.forEach((fern, index) => {
      const matrix = roots.instanceMatrix.array;
      expect(matrix[16 * index + 12]).toBeCloseTo(fern.x);
      expect(matrix[16 * index + 14]).toBeCloseTo(fern.z);
    });
    for (const name of [
      'Moss colonies',
      'Moss capsules',
      'Woodland grasses',
      'Spring ground foliage',
    ]) {
      const mesh = scene.getObjectByName(name);
      let intrusion = false;
      for (let i = 0; i < mesh.count; i++) {
        const x = mesh.instanceMatrix.array[16 * i + 12],
          z = mesh.instanceMatrix.array[16 * i + 14];
        if (z > -4 && z < 0 && Math.abs(x - 0.23 * z) < 0.699) intrusion = true;
        if (layout.plants.some((p) => Math.hypot(p.x - x, p.z - z) < 0.859))
          intrusion = true;
      }
      expect(intrusion).toBe(false);
    }
    expect(layout.colliders).toEqual(original);
    floor.dispose();
    expect(scene.children).toHaveLength(0);
  }
});

it('reselects detail on camera turns, and updates the grass under the feet between selections', () => {
  const scene = new Scene();
  const layout = createWorldLayout(
    ORANGE_TIP_SPECIES,
    WOODLAND_EDGE_HABITAT,
    101,
  );
  const floor = addUnderstory(scene, layout);
  const moss = scene.getObjectByName('Moss colonies');
  const camera = new PerspectiveCamera(38, 1, 0.1, 60);
  const trail = Array.from(
    { length: 6 },
    (_, i) => new Vector3(0, 0, i * 0.22),
  );
  const radius = quality.high.detailRadius;
  floor.focus(0, 0, radius);
  const all = moss.count;
  camera.position.set(0, 1, 1);
  camera.lookAt(0, 0.25, -3);
  floor.focus(0, 0, radius, trail, camera);
  expect(moss.count).toBeGreaterThan(0);
  expect(moss.count).toBeLessThan(all);
  const first = moss.instanceMatrix.array.slice(0, moss.count * 16);
  const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '' };
  moss.material.onBeforeCompile(shader);
  trail[0].x = 0.16;
  floor.focus(0.16, 0, radius, trail, camera);
  expect(shader.uniforms.back.value[0].x).toBeCloseTo(0.16);
  camera.lookAt(0, 0.25, 5);
  floor.focus(0, 0, radius, trail, camera);
  expect(moss.instanceMatrix.array.slice(0, moss.count * 16)).not.toEqual(
    first,
  );
  camera.lookAt(0, 0.25, -3);
  floor.focus(0, 0, radius, trail, camera);
  expect(moss.instanceMatrix.array.slice(0, moss.count * 16)).toEqual(first);
  floor.dispose();
});

it('fits the mixed hedge to the original bush footprints and culls all layers together', () => {
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const scene = new Scene();
  const hedge = addHedgerow(scene, layout, assets);
  const stems = ['Hawthorn', 'Bramble', 'Bilberry'].map(name => scene.getObjectByName(name + 'Wood'));
  const total = () => stems.reduce((n, mesh) => n + mesh.count, 0);
  expect(total()).toBe(layout.bushes.length);
  const positions = new Set(layout.bushes);
  const matrix = new Matrix4();
  for (const mesh of stems) {
    expect(mesh.count).toBeGreaterThan(0);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const p = new Vector3().setFromMatrixPosition(matrix);
      const bush = layout.bushes.find(b => Math.hypot(p.x - b.x, p.z - b.z) < 1e-5);
      expect(positions.delete(bush)).toBe(true);
      expect(new Vector3().setFromMatrixScale(matrix).x).toBeCloseTo(bush.scaleXZ);
    }
  }
  for (const mesh of scene.children) {
    const attr = mesh.geometry.attributes.position;
    let radius = 0;
    for (let i = 0; i < attr.count; i++)
      radius = Math.max(radius, Math.hypot(attr.getX(i), attr.getZ(i)));
    expect(radius).toBeLessThanOrEqual(1.15001);
  }
  const camera = new PerspectiveCamera(40, 1, 0.1, 50);
  hedge.focus(camera);
  expect(total()).toBeGreaterThan(0);
  expect(total()).toBeLessThan(layout.bushes.length);
  // From the far side it still hides the bare rim of the ground.
  camera.position.z = layout.gladeRadius;
  hedge.focus(camera);
  expect(total()).toBeGreaterThan(0);
  hedge.focus();
  expect(total()).toBe(layout.bushes.length);
  hedge.dispose();
  expect(scene.children).toHaveLength(0);
});

it('changes whole sprays with the seasons without trimming the cached model', () => {
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const scene = new Scene();
  const hedge = addHedgerow(scene, layout, assets);
  const visible = suffix => scene.children.filter(mesh => mesh.name.endsWith(suffix) && mesh.visible).length;
  expect(visible('Flowers')).toBe(3);
  expect(visible('Fruit')).toBe(0);
  hedge.setSeason(seasonsAt(6.7));
  expect(visible('Flowers')).toBe(0);
  expect(visible('Fruit')).toBe(3);
  hedge.setSeason(seasonsAt(8.8));
  for (const mesh of scene.children.filter(mesh => mesh.name.endsWith('Leaves'))) {
    const { index, drawRange } = mesh.geometry;
    expect(drawRange.count % 12).toBe(0);
    expect(drawRange.count).toBeGreaterThan(0);
    expect(drawRange.count).toBeLessThan(index.count);
    // Every four triangles form a single six-vertex spray in the shipped GLB.
    for (let i = 0; i < index.count; i += 12)
      expect(new Set(index.array.subarray(i, i + 12)).size).toBe(6);
  }
  hedge.setSeason(seasonsAt(12));
  expect(scene.children.filter(mesh => mesh.visible)).toHaveLength(4);
  expect(visible('Wood')).toBe(4);
  const original = assets.instantiate('habitat.hedgerow').getObjectByName('HawthornLeaves');
  expect(original.geometry.drawRange.count).toBe(Infinity);
  hedge.setSeason(null);
  expect(visible('Leaves')).toBe(4);
  expect(visible('Flowers')).toBe(3);
  hedge.dispose();
  const fallback = addHedgerow(scene, layout);
  expect(scene.children).toHaveLength(1);
  expect(scene.children[0].count).toBe(layout.bushes.length);
  fallback.dispose();
});

it('keeps seed heads with their tussocks and clear of the first route at every quality', () => {
  const scene = new Scene();
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const original = structuredClone(layout.colliders);
  const floor = addUnderstory(scene, layout, null, assets);
  const tuft = scene.getObjectByName('Spring ground foliage');
  const ears = scene.getObjectByName('Nodding ears');
  const sprays = scene.getObjectByName('Open panicles');
  const roots = (mesh) => Array.from({ length: mesh.count }, (_, i) => {
    const m = mesh.instanceMatrix.array;
    return [m[16 * i + 12], m[16 * i + 14]];
  });
  for (const mesh of [tuft, ears, sprays]) {
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.geometry.index.count / 3).toBeLessThan(320);
    expect(mesh.geometry.hasAttribute('color')).toBe(true);
  }
  const all = [...roots(ears), ...roots(sprays)];
  const edge = all.filter(([x, z]) => Math.hypot(x, z) > layout.gladeRadius - 3);
  expect(edge.length).toBeGreaterThan(all.length / 2);
  for (const [x, z] of all) {
    expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(4.699);
    expect(layout.plants.some(p => Math.hypot(x - p.x, z - p.z) < .859)).toBe(false);
    expect(layout.shelters.some(s => Math.hypot(x - s.x, z - s.z) < s.coverRadius - .001)).toBe(false);
  }
  const camera = new PerspectiveCamera(45, 1.6, .1, 60);
  camera.position.set(0, 1, -7);
  camera.lookAt(0, .7, -16);
  for (const level of Object.values(quality)) {
    floor.focus(0, -11, level.detailRadius, undefined, camera);
    const present = new Set(roots(tuft).map(String));
    for (const mesh of [ears, sprays]) {
      expect(mesh.count).toBeGreaterThan(0);
      expect(roots(mesh).every(root => present.has(String(root)))).toBe(true);
    }
  }
  expect(layout.colliders).toEqual(original);
  floor.dispose();
  expect(scene.children).toHaveLength(0);
});

it('advances the same breeze for grass, shadows and dew even with a stationary camera', () => {
  const scene = new Scene();
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const floor = addUnderstory(scene, layout, null, assets);
  const grass = scene.getObjectByName('Woodland grasses');
  const wind = (mat) => {
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '' };
    mat.onBeforeCompile(shader);
    return shader.uniforms.grassTime;
  };
  const time = wind(grass.material);
  expect(wind(grass.customDepthMaterial)).toBe(time);
  expect(wind(scene.getObjectByName('Dew').material)).toBe(time);
  expect(wind(scene.getObjectByName('Open panicles').material)).toBe(time);
  expect(wind(scene.getObjectByName('Moss colonies').material)).toBeUndefined();
  floor.focus(0, 0, 9, undefined, undefined, 1);
  const version = grass.instanceMatrix.version;
  expect(time.value).toBe(1);
  floor.focus(0, 0, 9, undefined, undefined, 2);
  expect(time.value).toBe(2);
  expect(grass.instanceMatrix.version).toBe(version);
  floor.dispose();
});

it('keeps the cane on the climb cylinder from every approach', () => {
  const scene = new Scene();
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const flora = createFloraVisuals(scene, layout, assets);
  const cane = scene.getObjectByName('PupationCane');
  const { x, z, solidRadius } = layout.pupationStem;
  scene.updateMatrixWorld();
  for (const y of [.02, .55, 1.05, 1.5]) {
    for (let i = 0; i < 48; i++) {
      const a = i * Math.PI / 24;
      const direction = new Vector3(Math.cos(a), 0, Math.sin(a));
      const origin = new Vector3(x, y, z).addScaledVector(direction, .21);
      const hits = new Raycaster(origin, direction.negate()).intersectObject(cane);
      expect(hits.some(h => Math.abs(.21 - h.distance - solidRadius) < .005)).toBe(true);
    }
  }
  flora.dispose();
});

it('forms on the last foothold, ages independently and opens above the silk', () => {
  const scene = new Scene();
  const layout = createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 101);
  const flora = createFloraVisuals(scene, layout, assets);
  const stem = layout.pupationStem;
  stem.side = 1.23;
  const body = scene.getObjectByName('ThornCase');
  const lid = scene.getObjectByName('CaseLid');
  const update = progress => {
    flora.update(0, layout.plants, false, progress, null, 0);
    scene.updateMatrixWorld();
  };
  const bounds = () => {
    const points = [];
    for (const mesh of [body, lid]) {
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        points.push(new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld));
      }
    }
    return points;
  };
  update(PUPATION_CHRYSALIS - .001);
  expect(body.parent.parent.visible).toBe(false);
  update(PUPATION_CHRYSALIS);
  expect(body.parent.parent.visible).toBe(true);
  const heights = bounds().map(p => p.y);
  expect(Math.min(...heights)).toBeCloseTo(.56, 1);
  expect(Math.max(...heights)).toBeCloseTo(1.59, 1);
  update(1);
  const gap = bounds().map(p => Math.hypot(p.x - stem.x, p.z - stem.z) - stem.solidRadius);
  expect(Math.min(...gap)).toBeGreaterThan(-.01);
  expect(Math.min(...gap)).toBeLessThan(.005);
  expect(body.material.color.g).toBeGreaterThan(body.material.color.r);
  flora.setSeason({ growth: 0, brown: 1, hatched: 0, stir: 0 });
  expect(body.material.color.g).toBeLessThan(body.material.color.r);
  expect(lid.rotation.z).toBeCloseTo(0);
  flora.setSeason({ growth: 1, brown: 1, hatched: 1, stir: 0 });
  expect(lid.rotation.z).toBeCloseTo(-.5);
  const copy = assets.instantiate('chrysalis.orange_tip').getObjectByName('CaseLid');
  expect(copy.rotation.z).toBeCloseTo(0);
  expect(copy.material).not.toBe(lid.material);
  flora.dispose();
});

it('beats the two smoky wings around fixed hinges on the hunting path', () => {
  const scene = new Scene();
  const visual = createWaspVisual(scene, assets, 'predator.common_wasp');
  const left = scene.getObjectByName('WingLeft');
  const right = scene.getObjectByName('WingRight');
  const body = scene.getObjectByName('CommonWasp');
  const state = { x: 1, y: 2, z: 3, pitch: 0, yaw: 0, roll: 0, state: 'patrol' };
  visual.update(state, 0);
  const hinge = left.getWorldPosition(new Vector3());
  expect(hinge.x).toBeLessThan(1);
  expect(right.getWorldPosition(new Vector3()).x).toBeGreaterThan(1);
  expect(body.getWorldPosition(new Vector3()).toArray()).toEqual([1, 2, 3]);
  visual.update(state, .016);
  expect(left.rotation.z).toBeGreaterThan(.5);
  expect(left.rotation.z).toBeCloseTo(-right.rotation.z);
  expect(left.getWorldPosition(new Vector3()).distanceTo(hinge)).toBeLessThan(.0001);
  expect(left.material.transparent).toBe(true);
  expect(left.material.forceSinglePass).toBe(true);
  visual.dispose();
  expect(scene.children).toHaveLength(0);
});

it.each([
  ['habitat.pupation_stem', 150000, 2500, 1],
  ['chrysalis.orange_tip', 120000, 2500, 2],
  ['predator.common_wasp', 250000, 6000, 3],
])('keeps %s within the mobile asset budget', (slot, bytes, triangles, draws) => {
  const model = assets.instantiate(slot);
  const path = new URL(manifest.assets[slot].glb).pathname;
  expect(readFileSync('public' + path).length).toBeLessThan(bytes);
  let count = 0;
  let calls = 0;
  model.traverse(o => {
    if (!o.isMesh) return;
    count += o.geometry.index.count / 3;
    calls++;
    expect(o.geometry.attributes.color).toBeDefined();
  });
  expect(count).toBeLessThan(triangles);
  expect(calls).toBe(draws);
});
