// What shows where a hunter is, and what it is after: the soft shadow under it,
// and the amber ring that closes on its target.

import {
  CanvasTexture,
  CircleGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type Scene,
  SRGBColorSpace,
} from 'three';

export interface HunterShadow {
  mesh: Mesh;
  material: MeshBasicMaterial;
  dispose(): void;
}

export function createHunterShadow(scene: Scene, radius: number): HunterShadow {
  const geometry = new CircleGeometry(radius, 18);
  const material = createShadowMaterial();
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.006;
  scene.add(mesh);
  return {
    mesh,
    material,
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
  };
}

export interface TargetRing {
  /** Closes on a place as `progress` goes from 0 to 1. */
  show(x: number, y: number, z: number, progress: number, time: number): void;
  hide(): void;
  dispose(): void;
}

export function createTargetRing(scene: Scene): TargetRing {
  const geometry = new RingGeometry(0.86, 1.0, 28);
  const material = new MeshBasicMaterial({
    color: 0xe6843c,
    transparent: true,
    opacity: 0.65,
    side: DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const ring = new Mesh(geometry, material);
  ring.rotation.x = -Math.PI / 2;
  ring.userData.playOnly = true;
  ring.visible = false;
  scene.add(ring);
  return {
    show(x, y, z, progress, time) {
      ring.visible = true;
      ring.position.set(x, y + 0.008, z);
      const radius = (2.4 - progress * 1.35) * (0.95 + Math.sin(time * 12) * 0.05);
      ring.scale.setScalar(Math.max(0.95, radius));
      material.opacity = 0.35 + progress * 0.52;
    },
    hide() {
      ring.visible = false;
    },
    dispose() {
      scene.remove(ring);
      geometry.dispose();
      material.dispose();
    },
  };
}

function createShadowMaterial(): MeshBasicMaterial {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the shadow of a hunter');

  const grad = ctx.createRadialGradient(32, 32, 5, 32, 32, 30);
  grad.addColorStop(0, 'rgba(20, 26, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(20, 26, 14, 0.32)');
  grad.addColorStop(1, 'rgba(20, 26, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}
