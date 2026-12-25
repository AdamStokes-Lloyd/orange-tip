import { Group, Scene } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { AssetManager } from './assets/assetManager';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from './data/species';
import { createWasp } from './game/wasp';
import { createWorldLayout } from './game/worldLayout';
import manifest from '../public/models/manifest.json';
import { createWaspVisual } from './wasp';

afterEach(() => vi.unstubAllGlobals());

function stubCanvas() {
  const context = new Proxy({}, {
    get: () => () => ({ addColorStop() {} }),
    set: () => true,
  });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
}

/** What Blender would export: a body with two wings, one resting at an angle. */
function modelledWasp() {
  const model = new Group();
  for (const name of ['WingLeft', 'WingRight']) {
    const wing = new Group();
    wing.name = name;
    model.add(wing);
  }
  model.children[0].rotation.z = 0.3;
  return model;
}

const { predator } = ORANGE_TIP_SPECIES;
const state = createWasp(
  predator,
  createWorldLayout(ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT, 1),
).state;

for (const model of [null, modelledWasp()]) {
  it(`beats both wings of the ${model ? 'modelled' : 'placeholder'} wasp and clears up`, () => {
    stubCanvas();
    const scene = new Scene();
    const assets: AssetManager = {
      loadManifest: async () => {},
      loadLater: async () => {},
      hasCustomModel: () => model !== null,
      instantiate: () => model,
    };
    const wasp = createWaspVisual(scene, assets, predator.modelKey);
    const left = scene.getObjectByName('WingLeft')!;
    const right = scene.getObjectByName('WingRight')!;
    const rest = left.rotation.z;
    wasp.update(state, 0.01);
    expect(Math.abs(left.rotation.z - rest)).toBeGreaterThan(0.1);
    expect(right.rotation.z).toBeCloseTo(rest - left.rotation.z);
    wasp.dispose();
    expect(scene.children).toHaveLength(0);
  });
}

it('has a manifest slot for every predator model the game asks for', () => {
  expect(Object.keys(manifest.assets)).toContain(predator.modelKey);
});
