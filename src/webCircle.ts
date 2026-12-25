// The faint web on the ground that shows how far off a spider can feel a footstep.
// Its rim is the limit. The strands tremble and catch the light where the
// caterpillar treads on them, and the whole web warms from pale to amber as the
// spider grows sure.

import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Vector4,
} from 'three';
import { mulberry32 } from './game/worldLayout';

const CALM = new Color(0.93, 0.95, 0.82);
const ALARM = new Color(0.96, 0.25, 0.04);
const SPOKES = 15;
/** The rings of strands inside the rim, as shares of the way out. */
const TURNS = [0.9, 0.78, 0.65, 0.51, 0.36];
/** How far the caterpillar walks between one step and the next. */
const STEP = 0.42;

export interface Web {
  show(x: number, z: number, showing: number, alert: number): void;
  hide(): void;
}

export interface Webs {
  add(): Web;
  /** How hard it is being trodden on just now, and where. */
  pluck(at: Readonly<{ x: number; z: number; speed: number }>, strength: number, time: number, dt: number): void;
  dispose(): void;
}

export function createWebs(parent: Object3D, radius: number): Webs {
  const geometry = weave();
  const meshes: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  const treading = { x: 0, z: 0, strength: 0 };
  const clock = { value: 0 };
  let walked = 0;

  return {
    add() {
      /** Where the feet are on this web, and how hard they tread. */
      const feet = { value: new Vector4() };
      const material = new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uFeet = feet;
        shader.uniforms.uClock = clock;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec4 uFeet;\nuniform float uClock;\nvarying float vLit;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
  float tread = distance(position.xz, uFeet.xy);
  float slack = 1.0 - smoothstep(0.9, 1.0, length(position.xz));
  float quake = uFeet.z * exp(-tread * 2.2) + uFeet.w;
  transformed.xz += normalize(vec2(-position.z, position.x) + 1e-5)
    * sin(tread * 31.0 - uClock * 34.0) * 0.012 * quake * (0.25 + slack);
  vLit = uFeet.z * exp(-tread * tread * 9.0);`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vLit;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.86), min(0.7, vLit * 0.6));
  diffuseColor.a = min(0.95, diffuseColor.a * (1.0 + 1.6 * vLit));`,
          );
      };
      material.customProgramCacheKey = () => 'web-circle';
      const mesh = new Mesh(geometry, material);
      mesh.scale.set(radius, 1, radius);
      mesh.rotation.y = meshes.length * 2.4;
      mesh.userData.playOnly = true;
      mesh.visible = false;
      parent.add(mesh);
      meshes.push(mesh);
      const turn = mesh.rotation.y;

      return {
        show(x, z, showing, alert) {
          material.opacity = showing * (0.34 + 0.5 * alert);
          mesh.visible = material.opacity > 0.01;
          if (!mesh.visible) return;
          mesh.position.set(x, 0.012, z);
          material.color.copy(CALM).lerp(ALARM, alert);
          const dx = (treading.x - x) / radius;
          const dz = (treading.z - z) / radius;
          feet.value.set(
            dx * Math.cos(turn) - dz * Math.sin(turn),
            dx * Math.sin(turn) + dz * Math.cos(turn),
            Math.hypot(dx, dz) < 1.05 ? treading.strength : 0,
            // Once it is nearly sure, the whole web shivers.
            0.35 * Math.max(0, alert - 0.5),
          );
        },
        hide() {
          mesh.visible = false;
        },
      };
    },
    pluck(at, strength, time, dt) {
      clock.value = time;
      treading.x = at.x;
      treading.z = at.z;
      walked += at.speed * dt;
      // A pulse for every step.
      const step = 0.55 + 0.45 * Math.cos((walked / STEP) * Math.PI * 2);
      treading.strength += (strength * step - treading.strength) * (1 - Math.exp(-14 * dt));
    },
    dispose() {
      for (const mesh of meshes) {
        parent.remove(mesh);
        mesh.material.dispose();
      }
      geometry.dispose();
    },
  };
}

/** A flat orb web, one unit from the middle to the rim. */
function weave(): BufferGeometry {
  const rand = mulberry32(47);
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];

  /** A strand through these points, with its width and strength at each end. */
  function strand(points: [number, number][], wide: number, faint: number[]) {
    const first = position.length / 3;
    points.forEach(([x, z], i) => {
      const [ax, az] = points[Math.max(0, i - 1)];
      const [bx, bz] = points[Math.min(points.length - 1, i + 1)];
      const long = Math.hypot(bx - ax, bz - az) || 1;
      const sideX = ((bz - az) / long) * wide * 0.5;
      const sideZ = (-(bx - ax) / long) * wide * 0.5;
      const alpha = faint[0] + (faint[1] - faint[0]) * (i / (points.length - 1));
      position.push(x - sideX, 0, z - sideZ, x + sideX, 0, z + sideZ);
      colour.push(1, 1, 1, alpha, 1, 1, 1, alpha);
      const k = first + i * 2;
      if (i) index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    });
  }

  const spokes = Array.from({ length: SPOKES }, (_, i) => ((i + 0.7 * rand()) / SPOKES) * Math.PI * 2);
  const at = (angle: number, r: number): [number, number] => [Math.cos(angle) * r, Math.sin(angle) * r];
  // The rim is what matters most, so it stays as plain as it can be.
  strand(Array.from({ length: 73 }, (_, i) => at((i / 72) * Math.PI * 2, 0.99)), 0.02, [1, 1]);
  spokes.forEach((angle, i) => {
    const next = i + 1 < SPOKES ? spokes[i + 1] : spokes[0] + Math.PI * 2;
    strand([at(angle, 0.16), at(angle, 0.4), at(angle, 0.7), at(angle, 0.985)], 0.01, [0.25, 0.95]);
    TURNS.forEach((turn, ring) => {
      const from = turn + (rand() - 0.5) * 0.02;
      // Each strand hangs a little towards the middle, and here and there one is missing.
      if (rand() < 0.08 + ring * 0.05) return;
      const sag = 1 - 0.18 * (next - angle);
      strand(
        [0, 0.25, 0.5, 0.75, 1].map((t) =>
          at(angle + (next - angle) * t, from * (1 - (1 - sag) * 4 * t * (1 - t))),
        ),
        0.0095,
        [0.9 - ring * 0.1, 0.9 - ring * 0.1],
      );
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colour, 4));
  geometry.setIndex(index);
  return geometry;
}
