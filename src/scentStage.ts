// Draws what a male moth smells. Three soft strands run up the middle of the
// stream towards her, and only show while he is close enough to smell them.
// Specks of fluff drift past all the time, so he can always see the wind.

import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  type Scene,
} from 'three';
import type { ScentState } from './game/flight';
import type { ScentTrail } from './game/scent';
import { mulberry32 } from './game/worldLayout';

const STRANDS = 5;
const STEPS = 44;
/** How far the strands reach, behind him and ahead. */
const BEHIND = 7;
const AHEAD = 27;
const FLUFF = 70;
const BOX = 22;

export interface ScentVisual {
  update(
    dt: number,
    time: number,
    scent: Readonly<ScentState>,
    moth: Readonly<{ x: number; y: number; z: number }>,
  ): void;
  show(visible: boolean): void;
  dispose(): void;
}

export function createScentVisual(scene: Scene): ScentVisual {
  const rand = mulberry32(6161);
  const geo = new BufferGeometry();
  // Three points across each strand: clear, bright, clear. That gives it soft edges.
  const count = STRANDS * (STEPS + 1) * 3;
  const position = new Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const colour = new Float32BufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setAttribute('color', colour);
  const index: number[] = [];
  for (let s = 0; s < STRANDS; s++) {
    for (let i = 0; i < STEPS; i++) {
      const n = (s * (STEPS + 1) + i) * 3;
      for (const k of [n, n + 1]) index.push(k, k + 1, k + 3, k + 1, k + 4, k + 3);
    }
  }
  geo.setIndex(index);
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const strands = new Mesh(geo, material);
  strands.frustumCulled = false;
  // The scent is his to smell, not for a camera to see.
  strands.userData.playOnly = true;
  scene.add(strands);

  const fluffGeo = new BufferGeometry();
  const fluff = new Float32BufferAttribute(new Float32Array(FLUFF * 3), 3).setUsage(DynamicDrawUsage);
  fluffGeo.setAttribute('position', fluff);
  const seeds = Array.from({ length: FLUFF }, () => ({
    x: rand() * BOX,
    y: 0.7 + rand() * 3.6,
    z: rand() * BOX,
    pace: 1.6 + rand() * 1.6,
    phase: rand() * 6.28,
  }));
  const speck = paintSpeck();
  const fluffMat = new PointsMaterial({
    map: speck,
    color: 0xfffbef,
    size: 0.13,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const drift = new Points(fluffGeo, fluffMat);
  drift.frustumCulled = false;
  scene.add(drift);

  const violet = new Color(0xc27bff);
  const gold = new Color(0xffc545);
  const ink = new Color();
  const at = { x: 0, z: 0 };
  let shown = 0;
  let trail: ScentTrail | null = null;

  return {
    show(visible) {
      strands.visible = drift.visible = visible;
    },
    update(dt, time, scent, moth) {
      if (trail !== scent.trail) {
        trail = scent.trail;
        shown = 0;
      }
      const { windX, windZ } = trail;
      // Faintly there at the edge of the stream, and plain in the middle of it.
      const wish = scent.besideHer ? 0.25 : Math.min(1, 1.25 * scent.strength);
      shown += (wish - shown) * (1 - Math.exp(-(wish > shown ? 4 : 2) * dt));
      const here = trail.downwind(moth.x, moth.z);
      for (let s = 0; s < STRANDS; s++) {
        const lane = (s / (STRANDS - 1) - 0.5) * 2;
        for (let i = 0; i <= STEPS; i++) {
          const t = i / STEPS;
          const along = here + BEHIND - (BEHIND + AHEAD) * t;
          const reach = Math.max(0, along);
          trail.middleAt(reach, at);
          const wide = trail.widthAt(reach) * 0.62 * Math.min(1, reach / 5 + 0.1);
          // Curls that travel down the wind.
          const curl = Math.sin(along * 0.9 - time * 2.4 + s * 1.9) * 0.22;
          const across = lane * wide + curl;
          const x = at.x - windZ * across;
          const z = at.z + windX * across;
          const y = 1.75 + 0.5 * Math.sin(along * 0.45 - time * 1.1 + s * 2.3) + 0.12 * s;
          const thick = 0.17 + 0.07 * Math.sin(along * 1.3 - time * 3 + s);
          const n = (s * (STEPS + 1) + i) * 3;
          for (const side of [-1, 0, 1]) {
            position.setXYZ(n + side + 1, x - windZ * side * thick, y + side * 0.05, z + windX * side * thick);
          }
          const ends = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.6;
          const near = along < 0 ? 0 : 1;
          // Pulses run down the strands from her, which shows the way without an arrow.
          const pulse = 0.55 + 0.45 * Math.sin(along * 0.55 - time * 3.2);
          ink.lerpColors(gold, violet, Math.min(1, reach / 22));
          const bright = shown * ends * near * (0.2 + 0.7 * pulse);
          for (const k of [0, 1, 2]) colour.setXYZW(n + k, ink.r, ink.g, ink.b, k === 1 ? bright : 0);
        }
      }
      position.needsUpdate = colour.needsUpdate = true;

      seeds.forEach((seed, i) => {
        const gone = time * seed.pace;
        // Always the copy nearest to him, so the air is never empty.
        const x = wrap(seed.x + windX * gone - moth.x);
        const z = wrap(seed.z + windZ * gone - moth.z);
        fluff.setXYZ(i, moth.x + x, seed.y + 0.3 * Math.sin(time * 0.8 + seed.phase), moth.z + z);
      });
      fluff.needsUpdate = true;
    },
    dispose() {
      scene.remove(strands, drift);
      for (const item of [geo, material, fluffGeo, fluffMat, speck]) item.dispose();
    },
  };
}

const wrap = (n: number) => n - BOX * Math.round(n / BOX);

function paintSpeck(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the fluff');
  const soft = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  soft.addColorStop(0, 'rgba(255,255,255,1)');
  soft.addColorStop(0.35, 'rgba(255,255,255,0.7)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, 32, 32);
  return new CanvasTexture(canvas);
}
