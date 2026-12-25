// The water of the fen: one still sheet just under the ground, seen wherever the
// ground has a hole in it. In winter the same sheet rises over the floor.

import {
  DataTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGFormat,
  type Scene,
  ShaderMaterial,
  type Texture,
  UniformsLib,
  UniformsUtils,
  DataUtils,
  Vector2,
} from 'three';
import { FEN_NOISE, FEN_SHORE, fenAir, ink, POOL_SPAN, WATER_LEVEL } from './fenShade';
import { FEN_SKY_PARTS, skyUniforms } from './fenSky';
import type { Pool } from './game/worldLayout';

const MAP = 512;
/** Anything farther from the water than this is simply dry. */
const DRY = 4;

/** Wide water has tall reeds on its banks, and a pool in the clearing only moss and rushes. */
export const isWide = (pool: Readonly<Pool>) => pool.radius > 2.6;

export function buildWater(scene: Scene) {
  const field = new Uint16Array(MAP * MAP * 2);
  const map = new DataTexture(field, MAP, MAP, RGFormat, HalfFloatType);
  map.magFilter = map.minFilter = LinearFilter;
  fenAir.uPools.value = map;

  /** Writes down how far every spot is from the nearest water: less than nothing in it. */
  function setPools(pools: readonly Pool[]) {
    const dry = DataUtils.toHalfFloat(DRY);
    for (let i = 0; i < field.length; i += 2) {
      field[i] = dry;
      field[i + 1] = 0;
    }
    const step = POOL_SPAN / MAP;
    const away = new Float32Array(MAP * MAP).fill(DRY);
    for (const pool of pools) {
      const reach = pool.radius + DRY;
      const tall = DataUtils.toHalfFloat(isWide(pool) ? 1.5 : 0.42);
      const cell = (at: number) => Math.max(0, Math.min(MAP - 1, Math.floor(at / step + MAP / 2)));
      for (let row = cell(pool.z - reach); row <= cell(pool.z + reach); row++) {
        for (let column = cell(pool.x - reach); column <= cell(pool.x + reach); column++) {
          const x = (column + 0.5 - MAP / 2) * step - pool.x;
          const z = (row + 0.5 - MAP / 2) * step - pool.z;
          // Not quite round, and never inside the circle that the rules know.
          const turn = Math.atan2(z, x);
          const uneven = 0.11 + 0.055 * pool.radius * (1 + Math.sin(turn * 3 + pool.x) * 0.6 + Math.sin(turn * 2 - pool.z) * 0.4);
          const d = Math.hypot(x, z) - pool.radius - uneven;
          const i = row * MAP + column;
          if (d >= away[i]) continue;
          away[i] = d;
          field[2 * i] = DataUtils.toHalfFloat(d);
          field[2 * i + 1] = tall;
        }
      }
    }
    map.needsUpdate = true;
  }

  const floor = { value: null as Texture | null };
  const level = { value: WATER_LEVEL };
  const stem = { value: new Vector2() };
  const mat = new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...skyUniforms, uPools: fenAir.uPools, uFloor: floor, uLevel: level, uStem: stem },
    vertexShader: `
varying vec3 vAt;
#include <fog_pars_vertex>
void main() {
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `
#include <common>
#include <fog_pars_fragment>
varying vec3 vAt;
uniform sampler2D uFloor;
uniform float uLevel;
uniform vec2 uStem;
${FEN_SKY_PARTS}
${FEN_NOISE}
${FEN_SHORE}
${WATER}`,
    // Drawn after everything solid, so only the water that can be seen is ever worked out.
    transparent: true,
    toneMapped: false,
    fog: true,
  });
  const geo = new PlaneGeometry(264, 264);
  geo.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  mesh.renderOrder = -1;
  scene.add(mesh);

  return {
    setPools,
    /** The reed that holds the chrysalis stands in the flood, and the ripples run out from it. */
    setStem(x: number, z: number) {
      stem.value.set(x, z);
    },
    /** What lies on the bed, once its picture has been painted. */
    setFloor(texture: Texture) {
      floor.value = texture;
    },
    /** In play it never moves. Above the ground it is a flood. */
    setLevel(y: number) {
      mesh.position.y = level.value = y;
      fenAir.uFlood.value = y > 0 ? y : -1;
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
      map.dispose();
      fenAir.uPools.value = null;
    },
  };
}

const WATER = `
/** Rings from the raindrops, as a tilt of the surface. */
vec2 fenRings(vec2 p) {
  vec2 push = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float layer = float(i);
    vec2 cells = p * (1.5 + 0.7 * layer) + 17.3 * layer;
    vec2 id = floor(cells);
    float dice = fenDice(id + 31.0 * layer);
    float beat = uAirTime * (0.95 + 0.6 * dice) + dice * 9.0;
    float throwNow = fenDice(id * 1.7 + floor(beat) * 7.0);
    if (throwNow > uRain) continue;
    float t = fract(beat);
    vec2 from = fract(cells) - 0.5 - 0.4 * (vec2(fenDice(id + floor(beat)), throwNow / max(uRain, 0.01)) - 0.5);
    float r = max(length(from), 0.001);
    float ring = r - 0.4 * t;
    push += from / r * sin(ring * 62.0) * exp(-260.0 * ring * ring) * (1.0 - t) * (1.0 - t) * smoothstep(0.5, 0.36, r);
  }
  return push;
}
void main() {
  vec2 p = vAt.xz;
  vec2 pool = fenPool(p);
  float within = -pool.x;
  float flood = max(uLevel, 0.0);
  // A flood creeps out from the pools, and finds the low places first.
  float lie = 0.015 + (0.05 + 0.13 * fenSoft(p * 0.7) + 0.06 * fenSoft(p * 2.3)) * smoothstep(0.0, 3.0, pool.x);
  float deep = within > 0.0 ? within * 0.55 + 0.07 + uLevel : uLevel - lie;
  if (uLevel > 0.0 && deep < 0.0) discard;

  vec3 toEye = cameraPosition - vAt;
  float far = length(toEye);
  vec3 view = toEye / far;

  // Small wind ripples come and go in patches, and lie flat where the reeds shelter them.
  float puff = smoothstep(0.35, 0.95, fenSoft(p * 0.23 - uAirTime * vec2(0.22, 0.14)));
  float open = smoothstep(0.0, 1.6, within + flood * 2.0);
  float rough = (0.007 + 0.036 * puff * open + 0.02 * uRain) / (1.0 + 0.07 * far);
  vec2 bend = p + 0.5 * vec2(sin(p.y * 1.3 + 0.7 * sin(p.x * 2.9)), sin(p.x * 1.1 + 0.8 * sin(p.y * 2.3)));
  vec2 tilt = rough * (vec2(0.86, 0.5) * cos(dot(bend, vec2(0.86, 0.5)) * 9.0 - uAirTime * 2.6)
    + vec2(0.6, -0.8) * 0.8 * cos(dot(bend, vec2(0.6, -0.8)) * 14.0 - uAirTime * 3.3 + 1.0)
    + vec2(0.98, -0.17) * 0.7 * cos(dot(bend, vec2(0.98, -0.17)) * 22.0 + uAirTime * 3.9 + 2.0));
  if (uRain > 0.01 && far < 26.0) tilt += 0.2 * fenRings(p) * smoothstep(26.0, 10.0, far);
  float drowned = smoothstep(0.02, 0.3, flood);
  if (drowned > 0.0) {
    vec2 out2 = p - uStem;
    float r = length(out2);
    tilt += drowned * out2 / max(r, 0.05) * 0.13 * sin(r * 21.0 - uAirTime * 3.4) * exp(-1.5 * r);
  }
  vec3 lie3 = normalize(vec3(tilt.x, 1.0, tilt.y));
  vec3 ray = reflect(-view, lie3);
  ray.y = max(abs(ray.y), 0.015);

  // The bank and its reeds stand between this spot and the sky. Two strides find how far off they are.
  vec3 mirror = fenMirror(ray, 1.0 + 1.5 * uRain);
  if (pool.y > 0.0 && within > 0.0) {
    vec2 dir = normalize(ray.xz);
    float go = within;
    go += max(0.0, -texture2D(uPools, (p + dir * go) / ${POOL_SPAN.toFixed(1)} + 0.5).r);
    go += max(0.0, -texture2D(uPools, (p + dir * go) / ${POOL_SPAN.toFixed(1)} + 0.5).r);
    vec2 bank = p + dir * go;
    float up = ray.y / length(ray.xz) * go;
    float along = dot(bank, vec2(-dir.y, dir.x));
    float tall = pool.y * (0.35 + 0.75 * fenSoft(bank * 1.9)) * (0.82 + 0.18 * sin(along * 31.0 + 2.0 * sin(along * 13.0)));
    float hidden = smoothstep(tall, tall * 0.62, up);
    vec3 reeds = mix(${ink(0x2f3f1f)}, ${ink(0x76864a)}, clamp(up / max(tall, 0.01), 0.0, 1.0) * (0.7 + 0.3 * sin(along * 47.0)));
    reeds = mix(reeds, dot(reeds, vec3(0.3, 0.59, 0.11)) * vec3(1.9, 1.36, 0.62), uStraw * 0.85);
    reeds *= (0.55 + 0.5 * uSunLight.r) * mix(1.0, 0.7, uCloud) * uNight;
    mirror = mix(mirror, reeds, hidden * 0.92);
  }

  // Looking down into it: moss and peat near the bank, and brown dark water farther in.
  float steep = clamp(view.y, 0.0, 1.0);
  float way = max(deep, 0.02) / max(steep, 0.2);
  vec2 sunk = p - view.xz / max(view.y, 0.25) * min(deep, 0.6) * 0.6 + tilt * 0.6;
  vec3 bed = texture2D(uFloor, sunk / 5.0).rgb * vec3(0.8, 0.84, 0.5);
  bed = mix(bed, ${ink(0x2a2f1a)}, 1.0 - exp(-1.5 * way));
  bed *= (0.3 + 0.62 * uSunLight.r * steep + 0.22) * mix(1.0, 0.72, uCloud) * uNight;
  bed *= 0.35 + 0.65 * smoothstep(0.02, 0.4, within + flood * 4.0);
  // Over the drowned floor the real ground is seen through it, and needs no picture of one.
  vec3 tint = mix(${ink(0x5b7876)}, ${ink(0x43605c)}, clamp(deep, 0.0, 1.0)) * (0.35 + 0.5 * uSunLight.r) * uNight;
  float through = uLevel > 0.0 ? mix(1.0, 0.07, within > 0.0 ? drowned : 1.0) : 1.0;
  vec3 body = mix(bed, tint, drowned);

  float glance = 1.0 - clamp(dot(view, lie3), 0.0, 1.0);
  float shine = mix(0.13 + 0.07 * drowned, 1.0, glance * glance * glance);
  // Each ripple turns a little towards the light, or away from it.
  mirror *= 1.0 + drowned * clamp(9.0 * dot(tilt, vec2(0.8, 0.6)), -0.8, 2.4);
  shine = min(shine, 0.94);
  // Every shade of the bank's own shadow lies along the very edge.
  float edge = smoothstep(-0.02, 0.05, within + max(deep, 0.0) * 2.0);
  vec3 colour = body * (1.0 - shine) * through + mirror * shine * edge;
  float cover = 1.0 - (1.0 - shine * edge) * (1.0 - through);

  float glint = max(dot(ray, uSun), 0.0);
  colour += uSunLight * ${ink(0xffe2b0)} * edge * (0.9 * pow(glint, 420.0) + 0.16 * pow(glint, 40.0)) * uNight;

  // Duckweed gathers out of the wind, a small round leaf at a time.
  float raft = smoothstep(0.62, 0.9, fenSoft(p * 1.3 + 3.0) * 0.8 + 0.42 * exp(-2.2 * abs(within - 0.12))) * step(0.03, within)
    * (1.0 - uFrost) * (1.0 - drowned);
  if (raft > 0.01) {
    vec2 leaf = p * 21.0;
    vec2 id = floor(leaf);
    vec2 off = fract(leaf) - 0.5 - 0.34 * (vec2(fenDice(id), fenDice(id + 7.7)) - 0.5);
    float dice = fenDice(id + 3.1);
    float size = 0.3 + 0.14 * dice;
    float one = smoothstep(size, size - 0.1, length(off)) * step(dice, raft);
    float weed = mix(one, raft * 0.62, smoothstep(5.0, 14.0, far));
    vec3 green = mix(${ink(0x4f7a24)}, ${ink(0xa3c04a)}, fract(dice * 7.0)) * (0.42 + 0.62 * uSunLight.r) * uNight;
    colour = mix(colour, green, weed);
    cover = mix(cover, 1.0, weed);
  }

  // A soft edge where a flood thins out over the ground.
  if (within < 0.0 && uLevel > 0.0) cover *= smoothstep(0.0, 0.035, deep);
  gl_FragColor = vec4(colour / max(cover, 0.001), cover);
  #include <colorspace_fragment>
#ifdef USE_FOG
  // It gleams a little farther off than the land does.
  float mist = 0.8 * smoothstep(fogNear, fogFar, vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(uHaze, 1.0)).rgb, mist);
#endif
}`;
