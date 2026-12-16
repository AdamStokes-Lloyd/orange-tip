// The place the caterpillar crawls: a patch of spring grass, warm light, and haze.
// The grass square travels with the caterpillar, but the picture on it is slid
// the other way, so the pattern stays put and you never reach an edge.

import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  type Texture,
} from 'three';

/** How big one copy of the grass picture is, in world units. */
const TILE_SIZE = 4;

const HAZE = new Color(0xe4cba6);

export type World = {
  scene: Scene;
  /** Call this with the caterpillar's position each frame. */
  follow: (x: number, z: number) => void;
};

export function createWorld(): World {
  const scene = new Scene();
  scene.background = HAZE;
  // Soft haze. Nearby things stay clear; the distance fades into the sky colour.
  scene.fog = new FogExp2(HAZE, 0.032);

  scene.add(new AmbientLight(0xfff3e6, 0.38));
  scene.add(new HemisphereLight(0xffe6c0, 0x4e7c34, 0.62));

  const sun = new DirectionalLight(0xffc07a, 1.55);
  // Warm sun, fairly high, so the top of the caterpillar is lit.
  sun.position.set(6, 9, 3);
  scene.add(sun);

  const texture = paintGrass();
  const ground = new Mesh(
    new PlaneGeometry(120, 120),
    new MeshLambertMaterial({ map: texture }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  return {
    scene,
    follow(x, z) {
      ground.position.set(x, 0, z);
      // RepeatWrapping ignores the whole-number part, which keeps the numbers small.
      texture.offset.set(wrap(x / TILE_SIZE), wrap(-z / TILE_SIZE));
    },
  };
}

function wrap(value: number): number {
  return value - Math.floor(value);
}

function paintGrass(): Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the ground');

  ctx.fillStyle = '#6eae46';
  ctx.fillRect(0, 0, size, size);

  // Small soft patches, so the ground looks mottled rather than spotted with coins.
  // Copies are drawn over the edges so the picture can repeat without a seam.
  blotch(ctx, size, '#8fc85a', 48, 14, 40, 0.2);
  blotch(ctx, size, '#4d8a32', 40, 12, 34, 0.22);
  blotch(ctx, size, '#c6b25c', 16, 8, 22, 0.14);
  blotch(ctx, size, '#6a5136', 22, 3, 10, 0.28);

  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#e4eeb8' : '#5c4630';
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillRect(x, y, 2, 2);
    if (x < 3) ctx.fillRect(x + size, y, 2, 2);
    if (y < 3) ctx.fillRect(x, y + size, 2, 2);
  }
  ctx.globalAlpha = 1;

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(120 / TILE_SIZE, 120 / TILE_SIZE);
  texture.anisotropy = 8;
  return texture;
}

function blotch(
  ctx: CanvasRenderingContext2D,
  size: number,
  colour: string,
  count: number,
  minRadius: number,
  maxRadius: number,
  alpha: number,
) {
  ctx.fillStyle = colour;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const rx = minRadius + Math.random() * (maxRadius - minRadius);
    const ry = rx * (0.55 + Math.random() * 0.4);
    const rotation = Math.random() * Math.PI;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, rx, ry, rotation, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}
