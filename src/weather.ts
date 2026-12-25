// Leaves that fall once and lie where they land, and snow that keeps falling.
// Both follow the season's own numbers, so nothing here decides when it happens.

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  Points,
  PointsMaterial,
  type Scene,
  Shape,
  ShapeGeometry,
  type Vector3,
} from 'three';
import { FLOOD } from './fenShade';
import { SEASON_STARTS, ramp, type SeasonLook } from './game/seasons';
import { mulberry32 } from './game/worldLayout';

const LEAF_COUNT = 170;
const LEAF_REACH = 6.5;
const LEAF_TOP = 7;
const FLAKE_COUNT = 520;
const FLAKE_REACH = 6.5;
const FLAKE_TOP = 7;
const LEAF_COLOURS = [0xe88a26, 0xc7562a, 0xf0bb3c, 0xb0481f, 0xdd9a35];
/** On the moor the only trees are birches: small yellow leaves that flutter down slowly. */
const BIRCH = {
  colours: [0xf3c62e, 0xf8d850, 0xe9b426, 0xe2c244, 0xcf9a2e],
  glow: 0xb08414,
  size: 0.4,
  speed: 0.72,
  flutter: 1.7,
};
const OAK = { colours: LEAF_COLOURS, glow: 0x6b2f08, size: 1, speed: 1, flutter: 1 };

export interface Weather {
  update(time: number, look: Readonly<SeasonLook>, eye: Readonly<Vector3>): void;
  dispose(): void;
}

export function createWeather(
  scene: Scene,
  centre: Readonly<{ x: number; z: number }>,
): Weather {
  const rand = mulberry32(4021);

  const birch = scene.userData.scenery === 'moor';
  /** In the fen no leaves fall, and the snow is lost in the water. */
  const fen = scene.userData.scenery === 'fen';
  const kind = birch ? BIRCH : OAK;
  const leafGeo = birch ? birchLeafShape() : leafShape();
  const leafMat = new MeshLambertMaterial({
    side: DoubleSide,
    emissive: kind.glow,
    emissiveIntensity: 0.35,
  });
  const leaves = new InstancedMesh(leafGeo, leafMat, LEAF_COUNT);
  leaves.frustumCulled = false;
  leaves.castShadow = true;
  leaves.visible = false;
  const tint = new Color();
  const fallen = Array.from({ length: LEAF_COUNT }, (_, i) => {
    leaves.setColorAt(i, tint.setHex(kind.colours[i % kind.colours.length]));
    const angle = rand() * Math.PI * 2;
    const reach = 0.5 + Math.sqrt(rand()) * LEAF_REACH;
    return {
      x: centre.x + Math.cos(angle) * reach,
      z: centre.z + Math.sin(angle) * reach,
      from: SEASON_STARTS.autumn - 0.9 + rand() * 4.6,
      speed: (1.7 + rand() * 1.1) * kind.speed,
      size: (0.3 + rand() * 0.24) * kind.size,
      turn: rand() * Math.PI * 2,
      swing: 0.35 + rand() * 0.5,
      tilt: (rand() - 0.5) * 0.5,
    };
  });

  const flakes = new Float32Array(FLAKE_COUNT * 3);
  const drift = Array.from({ length: FLAKE_COUNT }, () => ({
    x: (rand() * 2 - 1) * FLAKE_REACH,
    y: rand() * FLAKE_TOP,
    z: (rand() * 2 - 1) * FLAKE_REACH,
    speed: 0.8 + rand() * 0.8,
    phase: rand() * Math.PI * 2,
  }));
  const flakeGeo = new BufferGeometry();
  const at = new BufferAttribute(flakes, 3);
  flakeGeo.setAttribute('position', at);
  const flakeMap = paintFlake();
  const flakeMat = new PointsMaterial({
    map: flakeMap,
    size: 0.1,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const snow = new Points(flakeGeo, flakeMat);
  snow.position.set(centre.x, 0, centre.z);
  snow.frustumCulled = false;
  snow.visible = false;
  scene.add(leaves, snow);

  const dummy = new Object3D();
  return {
    update(time, look, eye) {
      // Buried by the snow, and gone by the time it melts.
      const lying = 1 - ramp(look.snow, 0.7, 1);
      leaves.visible = !fen && time > SEASON_STARTS.autumn - 1 && time < SEASON_STARTS.winter + 4 && lying > 0;
      if (leaves.visible) {
        fallen.forEach((leaf, i) => {
          const falling = Math.max(0, time - leaf.from);
          const y = Math.max(0.03, LEAF_TOP - falling * leaf.speed);
          // Swings from side to side as it drops, and lies flat once down.
          const loose = Math.min(1, (y - 0.03) * 2);
          const swing = Math.sin(falling * 2.6 * kind.flutter + leaf.turn);
          const landed = Math.min(falling, (LEAF_TOP - 0.03) / leaf.speed);
          const drifted = Math.sin(landed * 2.6 * kind.flutter + leaf.turn) * leaf.swing;
          dummy.position.set(leaf.x + drifted, y, leaf.z + drifted * 0.5);
          dummy.rotation.set(
            leaf.tilt * 0.4 + swing * 0.9 * loose,
            leaf.turn + landed * 1.3,
            leaf.tilt * 0.4 + Math.cos(falling * 2.1 + leaf.turn) * 0.7 * loose,
          );
          // Shrink any that pass close to the lens, where one could fill the screen.
          const clear = ramp(dummy.position.distanceTo(eye), 1, 2.4);
          dummy.scale.setScalar(falling > 0 ? leaf.size * lying * clear : 0);
          dummy.updateMatrix();
          leaves.setMatrixAt(i, dummy.matrix);
        });
        leaves.instanceMatrix.needsUpdate = true;
      }

      snow.visible = look.snowfall > 0;
      if (snow.visible) {
        flakeMat.opacity = look.snowfall * (fen ? 0.6 : 0.95);
        flakeMat.color.setScalar(0.45 + 0.55 * look.light);
        const water = fen ? FLOOD * look.flood : 0;
        drift.forEach((flake, i) => {
          const fallen = flake.y - time * flake.speed;
          const y = fallen - Math.floor(fallen / FLAKE_TOP) * FLAKE_TOP;
          flakes[i * 3] = flake.x + Math.sin(time * 0.9 + flake.phase) * 0.3;
          flakes[i * 3 + 1] = y > water ? y : -1;
          flakes[i * 3 + 2] = flake.z + Math.cos(time * 0.7 + flake.phase) * 0.3;
        });
        at.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(leaves, snow);
      leaves.dispose();
      leafGeo.dispose();
      leafMat.dispose();
      flakeGeo.dispose();
      flakeMat.dispose();
      flakeMap.dispose();
    },
  };
}

/** A lobed oak leaf, one unit long, lying flat with a slight curl. */
function leafShape(): ShapeGeometry {
  const outline = new Shape();
  outline.moveTo(0, -0.5);
  for (const side of [1, -1]) {
    for (let i = 0; i <= 14; i++) {
      const t = side > 0 ? i / 14 : 1 - i / 14;
      const width = 0.3 * Math.sin(Math.PI * (0.06 + 0.9 * t ** 0.85)) * (0.76 + 0.24 * Math.cos(t * 23));
      outline.lineTo(side * width, -0.4 + t * 0.9);
    }
  }
  outline.closePath();
  const geo = new ShapeGeometry(outline);
  geo.rotateX(-Math.PI / 2);
  const at = geo.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    at.setY(i, 0.9 * at.getX(i) ** 2 + 0.22 * at.getZ(i) ** 2);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A birch leaf, one unit long: a toothed triangle with a round base and a drawn-out tip. */
function birchLeafShape(): ShapeGeometry {
  const outline = new Shape();
  outline.moveTo(0, -0.62);
  outline.lineTo(0.012, -0.4);
  for (const side of [1, -1]) {
    for (let i = 0; i <= 12; i++) {
      const t = side > 0 ? i / 12 : 1 - i / 12;
      const width = 0.4 * Math.sin(Math.PI * Math.min(1, 0.05 + t * 1.55)) ** 0.7 * Number(t < 0.29) +
        0.4 * (1 - (t - 0.29) / 0.71) ** 1.15 * Number(t >= 0.29);
      outline.lineTo(side * width * (i % 2 ? 1.07 : 0.92), -0.4 + t * 0.9);
    }
  }
  outline.lineTo(-0.012, -0.4);
  outline.closePath();
  const geo = new ShapeGeometry(outline);
  geo.rotateX(-Math.PI / 2);
  const at = geo.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    at.setY(i, 0.75 * at.getX(i) ** 2 + 0.16 * at.getZ(i) ** 2);
  }
  geo.computeVertexNormals();
  return geo;
}

function paintFlake(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the snow');
  const soft = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  soft.addColorStop(0, 'rgba(255,255,255,1)');
  soft.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, 32, 32);
  return new CanvasTexture(canvas);
}
