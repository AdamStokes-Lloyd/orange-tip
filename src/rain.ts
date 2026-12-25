// Rain as it is seen: streaks that fall round the camera, splashes where they land,
// and the drops that cling to the plants afterwards. When it rains, and how hard,
// is decided in game/showers.ts.

import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  Points,
  type Scene,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { FEN_AIR, FEN_NOISE, fenAir, ink } from './fenShade';
import { milkParsley, raggedRobin } from './fenPlants';
import { mulberry32, type PlantInstance, type WorldLayout } from './game/worldLayout';
import { barePlant } from './milkParsley';

const STREAKS = 1100;
const SPLASHES = 210;

export interface Rain {
  /** `amount` from none (0) to a downpour (1). */
  update(amount: number): void;
  dispose(): void;
}

/** One mesh, with every drop moved by the graphics chip, so a downpour costs no more than a drizzle. */
export function createRain(scene: Scene): Rain {
  const rand = mulberry32(88);
  const seed: number[] = [];
  const corner: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < STREAKS + SPLASHES; i++) {
    const splash = i >= STREAKS;
    // They join in one after another as the rain gets heavier. A splash is told by a whole one on top.
    const turn = splash ? 1 + (i - STREAKS) / SPLASHES : i / STREAKS;
    const at = [rand(), rand(), rand(), turn];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      seed.push(...at);
      corner.push(x, y);
    }
    const n = i * 4;
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array((seed.length / 4) * 3), 3));
  geometry.setAttribute('seed', new Float32BufferAttribute(seed, 4));
  geometry.setAttribute('corner', new Float32BufferAttribute(corner, 2));
  geometry.setIndex(index);
  const material = new ShaderMaterial({
    uniforms: fenAir,
    vertexShader: FALLING,
    fragmentShader: FALLING_INK,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  scene.add(mesh);
  return {
    update(amount) {
      mesh.visible = amount > 0.01;
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}

const FALLING = `
attribute vec4 seed;
attribute vec2 corner;
${FEN_AIR}
${FEN_NOISE}
varying vec2 vCorner;
varying float vSplash;
varying float vAge;
varying float vShown;
// Splashes are spread wide. The streaks are only ever seen close to.
const vec2 YARD = vec2(15.0, 15.0);
const vec3 BOX = vec3(10.4, 7.5, 10.4);
void main() {
  vCorner = corner;
  vSplash = step(1.0, seed.w);
  vAge = 0.0;
  vShown = 0.0;
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (seed.w - vSplash > uRain) return;
  vec3 eye = cameraPosition;
  vec3 at;
  if (vSplash < 0.5) {
    // The same drops fall for ever through a box that goes with the lens.
    vec3 fall = vec3(1.3, -10.0 - 4.0 * seed.y, 0.7);
    vec3 from = seed.xyz * BOX + fall * uAirTime;
    at = eye + (fract((from - eye) / BOX) - 0.5) * BOX;
    vec3 way = normalize(fall);
    float far = distance(at, eye);
    vec3 side = normalize(cross(at - eye, way));
    at += way * corner.y * 0.23 + side * corner.x * (0.004 + 0.0014 * far);
    vShown = smoothstep(1.3, 2.8, far) * smoothstep(5.2, 3.6, far);
  } else {
    float beat = uAirTime * (2.4 + seed.y) + seed.x * 5.0;
    vAge = fract(beat);
    vec2 dice = vec2(fenDice(seed.xz + floor(beat)), fenDice(seed.zy + floor(beat) * 1.7));
    vec2 ground = eye.xz + (fract(dice - eye.xz / YARD) - 0.5) * YARD;
    vec3 toEye = vec3(eye.x - ground.x, 0.0, eye.z - ground.y);
    float far = length(vec3(toEye.x, eye.y, toEye.z));
    toEye = normalize(toEye);
    float size = 0.075 + 0.05 * seed.z;
    at = vec3(ground.x, max(uFlood, 0.0) + 0.01, ground.y)
      + vec3(toEye.z, 0.0, -toEye.x) * corner.x * size + vec3(0.0, (corner.y + 1.0) * size * 0.8, 0.0);
    vShown = smoothstep(1.2, 2.4, far) * smoothstep(9.0, 5.0, far) * (1.0 - vAge);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;

const FALLING_INK = `
${FEN_AIR}
varying vec2 vCorner;
varying float vSplash;
varying float vAge;
varying float vShown;
void main() {
  float alpha;
  if (vSplash < 0.5) {
    alpha = 0.36 * (1.0 - vCorner.x * vCorner.x) * smoothstep(-1.0, 0.6, vCorner.y) * smoothstep(1.0, 0.8, vCorner.y);
  } else {
    // A little crown of water: three drops thrown up and out from a flat ring.
    vec2 p = vec2(vCorner.x, vCorner.y * 0.5 + 0.5);
    alpha = 0.0;
    for (int i = -1; i <= 1; i++) {
      vec2 thrown = vec2(float(i) * (0.16 + 0.62 * vAge), (2.4 - 0.7 * abs(float(i))) * vAge * (1.05 - vAge) + 0.06);
      alpha += smoothstep(0.13, 0.05, length(p - thrown));
    }
    float ring = length(vec2(p.x, p.y * 4.5)) - 0.2 - 0.7 * vAge;
    alpha = 0.55 * min(1.0, alpha + 0.7 * smoothstep(0.14, 0.0, abs(ring)));
  }
  vec3 colour = mix(uHaze, vec3(0.93, 0.97, 1.0), 0.6) * uNight + uSunLight * 0.25;
  gl_FragColor = vec4(colour, alpha * vShown);
  #include <colorspace_fragment>
}`;

const DROPS_PER_PLANT = 30;
/** There is always a little dew in the fen. */
const DEW = 0.34;

/** Round drops that cling where the plants really are: each sits on a corner of the plant's own model. */
export function createDrops(scene: Scene, assets?: AssetManager) {
  const kinds = new Map<PlantInstance['kind'], Vector3[]>();
  function placesOn(kind: PlantInstance['kind']): Vector3[] {
    const known = kinds.get(kind);
    if (known) return known;
    const rand = mulberry32(511);
    const points: Vector3[] = [];
    const model = assets?.instantiate(`plant.${kind}`);
    // Otherwise drops would hang in the air where a frond was eaten.
    if (model && kind === 'milk_parsley') barePlant(model);
    const plant = model ?? new Mesh(kind === 'ragged_robin' ? raggedRobin() : milkParsley());
    const meshes: Mesh[] = [];
    plant.updateMatrixWorld(true);
    plant.traverse((part) => {
      if (part instanceof Mesh) meshes.push(part);
    });
    const corners = meshes.map((mesh) => mesh.geometry.getAttribute('position').count as number);
    const total = corners.reduce((sum, count) => sum + count, 0);
    for (let tries = 0; tries < 900 && points.length < DROPS_PER_PLANT; tries++) {
      let pick = Math.floor(rand() * total);
      const which = corners.findIndex((count) => (pick < count ? true : ((pick -= count), false)));
      const mesh = meshes[which];
      if (!mesh) break;
      const point = new Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), pick).applyMatrix4(mesh.matrixWorld);
      // Spread out, and off the ground.
      if (point.y > 0.16 && points.every((other) => other.distanceTo(point) > 0.09)) points.push(point);
    }
    if (!model) meshes[0].geometry.dispose();
    kinds.set(kind, points);
    return points;
  }

  const material = new ShaderMaterial({
    uniforms: { ...fenAir, uHanging: { value: DEW }, uTall: { value: 1 } },
    vertexShader: CLINGING,
    fragmentShader: CLINGING_INK,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  let points: Points | null = null;
  function clear() {
    if (!points) return;
    scene.remove(points);
    points.geometry.dispose();
    points = null;
  }

  return {
    setPlants(layout: WorldLayout) {
      clear();
      const rand = mulberry32(layout.seed ^ 0xd707);
      const position: number[] = [];
      const plant: number[] = [];
      const grown: number[] = [];
      const dice: number[] = [];
      layout.plants.forEach(({ kind, x, z, rotation, size = 1 }, i) => {
        for (const point of placesOn(kind)) {
          position.push(point.x, point.y, point.z);
          // The sway of each plant is told from its place in the list, as in flora.ts.
          plant.push(x, z, rotation, i * 1.17);
          grown.push(size);
          dice.push(rand());
        }
      });
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
      geometry.setAttribute('plant', new Float32BufferAttribute(plant, 4));
      geometry.setAttribute('grown', new Float32BufferAttribute(grown, 1));
      geometry.setAttribute('dice', new Float32BufferAttribute(dice, 1));
      points = new Points(geometry, material);
      points.frustumCulled = false;
      points.renderOrder = 2;
      points.visible = material.uniforms.uHanging.value > 0;
      points.onBeforeRender = (renderer) => {
        material.uniforms.uTall.value = renderer.domElement.height;
        material.uniformsNeedUpdate = true;
      };
      scene.add(points);
    },
    /** `null` while the plants themselves come and go with the seasons. */
    setWet(wet: number | null) {
      material.uniforms.uHanging.value = wet === null ? 0 : Math.max(DEW, wet);
      if (points) points.visible = wet !== null;
    },
    dispose() {
      clear();
      material.dispose();
    },
  };
}

const CLINGING = `
attribute vec4 plant;
attribute float grown;
attribute float dice;
${FEN_AIR}
uniform float uHanging, uTall;
varying float vShown;
varying float vSpark;
void main() {
  // The same slow sway as the plant it hangs on.
  float tip = sin(uAirTime * 1.5 + plant.w) * 0.026;
  vec3 p = position * grown;
  p.xy = vec2(p.x * cos(tip) - p.y * sin(tip), p.x * sin(tip) + p.y * cos(tip));
  p = vec3(p.x * cos(plant.z) + p.z * sin(plant.z), p.y - 0.012, p.z * cos(plant.z) - p.x * sin(plant.z)) + vec3(plant.x, 0.0, plant.y);
  vec4 seen = viewMatrix * vec4(p, 1.0);
  // Drawn just in front of the leaf that it is on.
  seen.z += 0.03;
  float far = -seen.z;
  float big = 0.026 + 0.034 * dice * dice;
  float hangs = smoothstep(dice * 0.88, dice * 0.88 + 0.12, uHanging);
  vShown = hangs * smoothstep(13.0, 8.0, far) * smoothstep(1.8, 3.2, far);
  // Now and then one catches the sun.
  float turn = dot(normalize(cameraPosition - p), vec3(37.0, 11.0, 29.0)) + dice * 40.0 + uAirTime * (0.6 + dice);
  vSpark = pow(0.5 + 0.5 * sin(turn), 26.0) * min(1.0, uSunLight.r);
  gl_Position = vShown > 0.01 ? projectionMatrix * seen : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = max(2.0, uTall * projectionMatrix[1][1] * 0.5 * big * 2.0 * (0.5 + 0.5 * hangs) * (1.0 + 1.5 * vSpark) / far);
}`;

const CLINGING_INK = `
${FEN_AIR}
varying float vShown;
varying float vSpark;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  vec2 q = p * (1.0 + 1.5 * vSpark);
  float r = length(q);
  // A lens turns the world over: bright sky below, dark leaves above, and a hard white spark.
  vec3 sky = mix(uHaze, vec3(1.0), 0.35) * uNight;
  vec3 colour = mix(${ink(0x4b6a33)} * uNight, sky, smoothstep(-0.5, 0.75, q.y));
  colour *= 1.0 - 0.45 * smoothstep(0.62, 1.0, r);
  colour += uSunLight * 1.5 * smoothstep(0.3, 0.05, length(q - vec2(-0.34, -0.38)));
  colour += uSunLight * 0.5 * smoothstep(0.35, 0.0, length(q - vec2(0.3, 0.45)));
  float alpha = smoothstep(1.0, 0.82, r) * 0.85;
  // The flash has four thin rays.
  float rays = max(0.0, 1.0 - length(p)) * (exp(-22.0 * abs(p.x)) + exp(-22.0 * abs(p.y)));
  float flash = min(1.0, vSpark * rays);
  colour = mix(colour, vec3(1.0, 0.95, 0.82), flash);
  gl_FragColor = vec4(colour, max(alpha, flash) * vShown);
  #include <colorspace_fragment>
}`;
