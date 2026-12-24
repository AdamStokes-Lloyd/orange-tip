// Makes moving air visible: pale strands and drifting petals for a current on
// its way, and strands off the wing tips while one is carrying her.

import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  RepeatWrapping,
  type Scene,
} from 'three';
import type { GustState } from './game/gusts';
import { mulberry32 } from './game/worldLayout';

export interface WindVisual {
  update(
    dt: number,
    gust: Readonly<GustState>,
    height: number,
    rider: Readonly<{ x: number; y: number; z: number; yaw: number }>,
    /** How strongly she is being carried, 0 to 1. */
    carried: number,
    /** False while she rests, when there is nothing to catch. */
    catchable: boolean,
  ): void;
  dispose(): void;
}

const LENGTH = 5.5;
const PETALS = 22;
const FAR = new Color(0xffffff);
const NEAR = new Color(0xffd35c);

export function createWindVisual(scene: Scene): WindVisual {
  const rand = mulberry32(4242);
  const streak = paintStreak();
  const petal = paintPetal();
  const strandGeos = Array.from({ length: 7 }, (_, i) => buildStrand(rand, i, 'upright'));
  const trailGeo = buildStrand(rand, 0, 'flat');

  const air = new MeshBasicMaterial({
    map: streak,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  const trailMat = air.clone();
  trailMat.color.copy(NEAR);

  const gustRoot = new Group();
  const strands = strandGeos.map((geo) => new Mesh(geo, air));
  gustRoot.add(...strands);

  const drift = new Float32Array(PETALS * 3);
  const seeds = Array.from({ length: PETALS }, () => ({
    x: rand() * LENGTH,
    y: (rand() - 0.5) * 1.8,
    z: (rand() - 0.5) * 1.8,
    pace: 2.2 + rand() * 2,
    phase: rand() * 6,
  }));
  const petalGeo = new BufferGeometry();
  petalGeo.setAttribute('position', new Float32BufferAttribute(drift, 3));
  const petalMat = new PointsMaterial({
    map: petal,
    color: 0xfbe3f3,
    size: 0.15,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const petals = new Points(petalGeo, petalMat);
  // Its bounds never change, but the petals move every frame.
  petals.frustumCulled = false;
  gustRoot.add(petals);

  const trail = new Group();
  for (const side of [-1, 1]) {
    const strand = new Mesh(trailGeo, trailMat);
    strand.position.set(0, 0.1, side * 0.95);
    trail.add(strand);
  }
  scene.add(gustRoot, trail);

  let clock = 0;
  let glow = 0;
  return {
    update(dt, gust, height, rider, carried, catchable) {
      clock += dt;
      const strength = gust.active ? 0.25 + 0.65 * gust.approach : 0;
      air.opacity += (strength - air.opacity) * (1 - Math.exp(-(gust.active ? 3.5 : 6) * dt));
      glow += ((gust.ripe && catchable ? 1 : 0) - glow) * (1 - Math.exp(-14 * dt));
      air.color.lerpColors(FAR, NEAR, glow);
      streak.offset.x = -clock * 0.7;
      gustRoot.visible = air.opacity > 0.01;
      if (gust.active) {
        gustRoot.position.set(gust.x, height, gust.z);
        // The strands lie along local +x, which is the way the air moves.
        gustRoot.rotation.y = Math.atan2(-gust.dirZ, gust.dirX);
      }
      if (gustRoot.visible) {
        petalMat.opacity = Math.min(1, air.opacity * 1.3);
        const at = petalGeo.getAttribute('position') as Float32BufferAttribute;
        seeds.forEach((seed, i) => {
          const along = (seed.x + clock * seed.pace) % LENGTH;
          at.setXYZ(
            i,
            along - LENGTH * 0.8,
            seed.y + Math.sin(clock * 2.6 + seed.phase) * 0.22,
            seed.z + Math.cos(clock * 2.1 + seed.phase) * 0.22,
          );
        });
        at.needsUpdate = true;
      }

      trailMat.opacity += (carried * 0.75 - trailMat.opacity) * (1 - Math.exp(-6 * dt));
      trail.visible = trailMat.opacity > 0.01;
      if (trail.visible) {
        trail.position.set(rider.x, rider.y, rider.z);
        trail.rotation.y = Math.PI / 2 - rider.yaw;
      }
    },
    dispose() {
      scene.remove(gustRoot, trail);
      for (const item of [...strandGeos, trailGeo, petalGeo, air, trailMat, petalMat, streak, petal]) {
        item.dispose();
      }
    },
  };
}

/** A long thin wavering ribbon, thickest in the middle. */
function buildStrand(rand: () => number, index: number, lie: 'upright' | 'flat') {
  const steps = 26;
  const position: number[] = [];
  const uv: number[] = [];
  const index3: number[] = [];
  const flat = lie === 'flat';
  const long = flat ? 2.6 : LENGTH * (0.65 + rand() * 0.35);
  const back = flat ? long + 0.2 : long * 0.8;
  const base = flat ? 0 : (index / 6 - 0.5) * 1.7;
  const aside = flat ? 0 : (rand() - 0.5) * 1.6;
  const wave = 0.8 + rand() * 0.6;
  const phase = rand() * 6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * long - back;
    const width = (flat ? 0.05 : 0.055) * Math.sin(Math.PI * t) + 0.004;
    const sway = Math.sin(x * wave + phase) * (flat ? 0.05 : 0.2);
    for (const side of [-1, 1]) {
      if (flat) position.push(x, 0, sway + side * width);
      else position.push(x, base + sway + side * width, aside);
      uv.push(t, side < 0 ? 0 : 1);
    }
    if (i < steps) {
      const n = i * 2;
      index3.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(index3);
  return geo;
}

function canvas2d(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the wind');
  return { canvas, ctx };
}

function paintStreak(): CanvasTexture {
  const { canvas, ctx } = canvas2d(128, 4);
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 4);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  return texture;
}

function paintPetal(): CanvasTexture {
  const { canvas, ctx } = canvas2d(32, 32);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2);
  ctx.fill();
  return new CanvasTexture(canvas);
}
