// Starts the game and redraws it every frame.

import {
  ACESFilmicToneMapping,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { createCaterpillar } from './caterpillar';
import { createFollowCamera } from './followCamera';
import { createInput } from './input';
import { createWorld } from './world';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('Missing the #game canvas');

const world = createWorld();
const caterpillar = createCaterpillar(world.scene);
const follow = createFollowCamera();
const input = createInput(canvas);

const renderer = new WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = SRGBColorSpace;
// Softens the bright parts of the picture and keeps the warm sunlight from blowing out.
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

function resize() {
  const width = Math.round(window.visualViewport?.width ?? window.innerWidth);
  const height = Math.round(window.visualViewport?.height ?? window.innerHeight);
  // Dense phone screens (a Pixel 8 Pro is well over 2x) do not need every
  // physical pixel drawn for a scene this simple.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  follow.resize(width, height);
}

resize();
window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);

follow.snap(caterpillar);
world.follow(caterpillar.position.x, caterpillar.position.z);

let last = performance.now();

function frame(now: number) {
  requestAnimationFrame(frame);
  // Cap the step so a pause (switching apps) does not fling the caterpillar.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;

  const move = input.read();
  caterpillar.update(dt, move.x, move.y, follow.camera);
  world.follow(caterpillar.position.x, caterpillar.position.z);
  follow.update(dt, caterpillar);
  renderer.render(world.scene, follow.camera);
}

requestAnimationFrame(frame);
