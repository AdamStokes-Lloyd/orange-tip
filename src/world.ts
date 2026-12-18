// The spring woodland-edge clearing: mottled grass, warm dappled light,
// layout-aware instanced grass blades (never poking through oak leaves or
// flower rosettes), perimeter bushes aligned with solid colliders, woodland
// trees safely outside the flight corridor, and sunlit pollen motes.

import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  FogExp2,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { mulberry32, type WorldLayout } from './game/worldLayout';

/** How big one copy of the grass picture is, in world units. */
const TILE_SIZE = 4;

const HAZE = new Color(0xe4cba6);

export interface World {
  scene: Scene;
  /** Rebuilds layout-dependent grass exclusion & perimeter bushes on restart. */
  rebuildEnvironment(layout: WorldLayout): void;
  /** Gently drifts pollen motes each frame. */
  update(dt: number, time: number): void;
  dispose(): void;
}

export function createWorld(initialLayout: WorldLayout): World {
  const scene = new Scene();
  scene.background = HAZE;
  scene.fog = new FogExp2(HAZE, 0.026);

  scene.add(new AmbientLight(0xfff3e6, 0.42));
  scene.add(new HemisphereLight(0xffe9c6, 0x4b7931, 0.68));

  const sun = new DirectionalLight(0xffc37d, 1.6);
  sun.position.set(8, 12, 5);
  scene.add(sun);

  const groundTexture = paintGrass(4207);
  const groundGeo = new PlaneGeometry(120, 120);
  const groundMat = new MeshLambertMaterial({ map: groundTexture });
  const ground = new Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const treesVisual = buildWoodlandTrees(scene, initialLayout.gladeRadius);
  const pollenVisual = buildPollenMotes(scene, initialLayout.gladeRadius);

  let grassVisual = buildInstancedGrass(scene, initialLayout);
  let bushesVisual = buildPerimeterBushes(scene, initialLayout);

  return {
    scene,
    rebuildEnvironment(layout) {
      grassVisual.dispose();
      bushesVisual.dispose();
      grassVisual = buildInstancedGrass(scene, layout);
      bushesVisual = buildPerimeterBushes(scene, layout);
    },
    update(dt, time) {
      pollenVisual.update(dt, time);
    },
    dispose() {
      scene.remove(ground);
      groundGeo.dispose();
      groundMat.dispose();
      groundTexture.dispose();
      grassVisual.dispose();
      bushesVisual.dispose();
      treesVisual.dispose();
      pollenVisual.dispose();
    },
  };
}

function buildInstancedGrass(scene: Scene, layout: WorldLayout) {
  const targetCount = 850;
  const bladeGeo = new ConeGeometry(0.052, 0.4, 3);
  bladeGeo.translate(0, 0.2, 0);
  const bladeMat = new MeshLambertMaterial({
    color: 0xffffff,
    flatShading: true,
  });

  const dummy = new Object3D();
  const colour = new Color();
  const rand = mulberry32(layout.seed ^ 0x913);
  const palette = [0x5e9c3b, 0x71b346, 0x4b8530, 0x89be52];

  const matrices: Matrix4[] = [];
  const colours: number[] = [];

  for (let attempt = 0; attempt < targetCount * 3 && matrices.length < targetCount; attempt++) {
    const angle = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * (layout.gladeRadius + 2.8);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;

    // Exclude grass inside spawn patch (covers full L1 tail), shelters, plant rosettes, and stem.
    if (Math.hypot(x, z) < 1.5) continue;
    if (Math.hypot(x - layout.pupationStem.x, z - layout.pupationStem.z) < 0.95) {
      continue;
    }

    let blocked = false;
    for (const shelter of layout.shelters) {
      if (Math.hypot(x - shelter.x, z - shelter.z) < shelter.coverRadius * 0.96) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    for (const plant of layout.plants) {
      if (Math.hypot(x - plant.x, z - plant.z) < 0.65) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    dummy.position.set(x, 0, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.4,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.4,
    );
    const scaleY = 0.6 + rand() * 0.85;
    const scaleXZ = 0.72 + rand() * 0.6;
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    colours.push(palette[Math.floor(rand() * palette.length)]);
  }

  const mesh = new InstancedMesh(bladeGeo, bladeMat, matrices.length);
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i]);
    colour.setHex(colours[i]);
    mesh.setColorAt(i, colour);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  return {
    dispose() {
      scene.remove(mesh);
      mesh.dispose();
      bladeGeo.dispose();
      bladeMat.dispose();
    },
  };
}

function buildPerimeterBushes(scene: Scene, layout: WorldLayout) {
  const bushGeo = new DodecahedronGeometry(1.15, 0);
  const bushMat = new MeshLambertMaterial({ color: 0x3b6e2c, flatShading: true });
  const bushes = new InstancedMesh(bushGeo, bushMat, layout.bushes.length);
  const dummy = new Object3D();

  for (let i = 0; i < layout.bushes.length; i++) {
    const b = layout.bushes[i];
    dummy.position.set(b.x, 0.45, b.z);
    dummy.rotation.set(0, b.rotation, 0);
    dummy.scale.set(b.scaleXZ, b.scaleY, b.scaleXZ);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
  }
  bushes.instanceMatrix.needsUpdate = true;
  scene.add(bushes);

  return {
    dispose() {
      scene.remove(bushes);
      bushes.dispose();
      bushGeo.dispose();
      bushMat.dispose();
    },
  };
}

function buildWoodlandTrees(scene: Scene, gladeRadius: number) {
  const rand = mulberry32(303);
  const trunkGeo = new CylinderGeometry(0.32, 0.52, 10, 7);
  trunkGeo.translate(0, 5, 0);
  const trunkMat = new MeshLambertMaterial({ color: 0x6b4f39, flatShading: true });

  const canopyGeo = new DodecahedronGeometry(2.5, 0);
  const canopyMat = new MeshLambertMaterial({ color: 0x467a32, flatShading: true });

  const treeCount = 28;
  const trunks = new InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new InstancedMesh(canopyGeo, canopyMat, treeCount);
  const dummy = new Object3D();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    // Place trees safely beyond the glade so canopies never overhang the Robin's swoops.
    const r = gladeRadius + 5.0 + rand() * 6.5;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const hScale = 0.85 + rand() * 0.6;

    dummy.position.set(x, 0, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.08,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.08,
    );
    dummy.scale.set(0.8 + rand() * 0.5, hScale, 0.8 + rand() * 0.5);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 8.2 * hScale, z);
    dummy.scale.set(
      1.1 + rand() * 0.55,
      0.85 + rand() * 0.4,
      1.1 + rand() * 0.55,
    );
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  scene.add(trunks);
  scene.add(canopies);

  return {
    dispose() {
      scene.remove(trunks);
      scene.remove(canopies);
      trunks.dispose();
      canopies.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      canopyGeo.dispose();
      canopyMat.dispose();
    },
  };
}

function buildPollenMotes(scene: Scene, gladeRadius: number) {
  const count = 110;
  const rand = mulberry32(777);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * gladeRadius;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = 0.4 + rand() * 3.8;
    positions[i * 3 + 2] = Math.sin(angle) * r;
    phases[i] = rand() * Math.PI * 2;
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));

  const sprite = createMoteTexture();
  const mat = new PointsMaterial({
    map: sprite,
    color: 0xfff4c8,
    size: 0.16,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const points = new Points(geo, mat);
  scene.add(points);

  return {
    update(dt: number, time: number) {
      const attr = geo.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const p = phases[i];
        positions[idx] += Math.sin(time * 0.35 + p) * 0.08 * dt;
        positions[idx + 1] += Math.cos(time * 0.55 + p) * 0.05 * dt;
        if (positions[idx + 1] > 4.2) positions[idx + 1] = 0.45;
        if (positions[idx + 1] < 0.35) positions[idx + 1] = 3.8;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
      sprite.dispose();
    },
  };
}

function createMoteTexture(): Texture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint pollen mote');

  const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255, 252, 232, 1)');
  grad.addColorStop(0.5, 'rgba(255, 244, 198, 0.5)');
  grad.addColorStop(1, 'rgba(255, 244, 198, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function paintGrass(seed: number): Texture {
  const rand = mulberry32(seed);
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the ground');

  ctx.fillStyle = '#6eae46';
  ctx.fillRect(0, 0, size, size);

  blotch(ctx, rand, size, '#8fc85a', 48, 14, 40, 0.2);
  blotch(ctx, rand, size, '#4d8a32', 40, 12, 34, 0.22);
  blotch(ctx, rand, size, '#c6b25c', 16, 8, 22, 0.14);
  blotch(ctx, rand, size, '#6a5136', 22, 3, 10, 0.28);

  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#e4eeb8' : '#5c4630';
    const x = rand() * size;
    const y = rand() * size;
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
  rand: () => number,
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
    const x = rand() * size;
    const y = rand() * size;
    const rx = minRadius + rand() * (maxRadius - minRadius);
    const ry = rx * (0.55 + rand() * 0.4);
    const rotation = rand() * Math.PI;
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
