// The sky over the downs at any hour, with painted hills below it, and the light
// that goes with it. By day it is a picture. By night the same picture is dimmed,
// and the moon, the stars and the coming dawn are worked out over it.

import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  Points,
  PointsMaterial,
  RedFormat,
  RepeatWrapping,
  type Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import type { SkyLook } from './game/night';
import { PLAY_HOUR, ramp } from './game/seasons';
import { mulberry32 } from './game/worldLayout';
import { followSeasons } from './seasonShade';

export const WIDTH = 2048;
export const HEIGHT = 512;
/** The painted horizon, counting down from the top of the picture. */
export const HORIZON = HEIGHT * 0.8;
/** How tall the picture stands, in world units, and how high its horizon is. */
export const TALL = 49;
export const EYE_LEVEL = 2.4;
/** The hilltops are stored as one byte each, between these two heights up the picture. */
export const RIDGE_FROM = 0.18;
export const RIDGE_SPAN = 0.42;

/** Where the sun comes up, and the moon's path from dusk to sunrise, as headings: 0 is -Z, and positive towards +X. */
const SUNRISE = Math.atan2(-6, 4);
const MOONRISE = 0.1;
const MOONSET = 2.05;

/** The light for one moment, ready to hand to the lamps. */
export interface SkyLight {
  /** The sun or the moon, whichever is stronger just then. */
  key: Color;
  keyLevel: number;
  /** Towards it, one unit long. */
  from: Vector3;
  ambient: Color;
  ambientLevel: number;
  above: Color;
  below: Color;
  skyLevel: number;
  /** Tints for the ground and for the grass on it. By moonlight a green is hardly green. */
  groundCast: Color;
  grassCast: Color;
  haze: Color;
  near: number;
  far: number;
}

/** The same lamps by day, so that the night hands back exactly what it was given. */
export interface DayLight extends SkyLight {
  /** How far round and up the sun stands at PLAY_HOUR. */
  sunUp: number;
}

export function emptyLight(): SkyLight {
  return {
    key: new Color(),
    keyLevel: 0,
    from: new Vector3(),
    ambient: new Color(),
    ambientLevel: 0,
    above: new Color(),
    below: new Color(),
    skyLevel: 0,
    groundCast: new Color(1, 1, 1),
    grassCast: new Color(1, 1, 1),
    haze: new Color(),
    near: 0,
    far: 0,
  };
}

const NIGHT = {
  moon: new Color(0xbcd0ff),
  moonLevel: 1.95,
  ambient: new Color(0x7f9ce6),
  ambientLevel: 0.36,
  above: new Color(0x7496ee),
  below: new Color(0x3a4864),
  skyLevel: 0.8,
  groundCast: new Color(0.98, 0.96, 2),
  grassCast: new Color(0.8, 0.98, 1.2),
  haze: new Color(0x344a6c),
  near: 8,
  far: 62,
};
/** Between the two, with no shadows at all. */
const DAWN = {
  ambient: new Color(0xe2ddec),
  ambientLevel: 0.58,
  above: new Color(0xd3def5),
  below: new Color(0x98a096),
  skyLevel: 1.42,
  haze: new Color(0xb7bfc6),
  near: 10,
  far: 72,
};
const LOW_SUN = new Color(0xff9d52);
const ROSE = new Color(0xffb9a0);

/** Works out the lamps for any moment. Cheap enough for every frame, and makes nothing new. */
export function lightAt(look: Readonly<SkyLook>, day: Readonly<DayLight>, out: SkyLight) {
  const { light, glow, hour, moon } = look;
  const early = Math.min(1, light / 0.5);
  const late = ramp(light, 0.45, 1);

  const sunAngle = sunAt(hour, day.sunUp, out.from);
  let sun =
    day.keyLevel * ramp(light, 0.2, 0.85) * ramp(hour, -0.03, 0.06) * (1 - ramp(hour, 0.94, 1.03));
  const moonlight = NIGHT.moonLevel * (1 - ramp(light, 0.1, 0.5));
  // One lamp serves both. It is dark at the moment that it changes hands, so no
  // shadow ever jumps from one side to the other.
  if (moonlight > sun) {
    moonAt(moon, out.from);
    // Raised a little above the moon that is drawn, or its shadows would never end.
    out.from.y = Math.tan(0.56 + 0.1 * Math.sin(Math.PI * moon));
    out.from.normalize();
    out.key.copy(NIGHT.moon);
  } else {
    const low = 1 - ramp(sunAngle, 0.1, 0.8);
    out.key.copy(day.key).lerp(LOW_SUN, low);
    // Level ground hardly catches a low sun, so give it a little more.
    sun *= 1 + 0.9 * low;
    if (low > 0) out.from.setY(Math.max(out.from.y, 0.26)).normalize();
  }
  out.keyLevel = Math.abs(moonlight - sun);

  out.ambient.copy(NIGHT.ambient).lerp(DAWN.ambient, early).lerp(day.ambient, late);
  out.ambientLevel = mix(mix(NIGHT.ambientLevel, DAWN.ambientLevel, early), day.ambientLevel, late);
  out.above.copy(NIGHT.above).lerp(DAWN.above, early).lerp(day.above, late).lerp(ROSE, glow * 0.16);
  out.below.copy(NIGHT.below).lerp(DAWN.below, early).lerp(day.below, late);
  out.skyLevel = mix(mix(NIGHT.skyLevel, DAWN.skyLevel, early), day.skyLevel, late);
  out.groundCast.copy(NIGHT.groundCast).lerp(day.groundCast, early);
  out.grassCast.copy(NIGHT.grassCast).lerp(day.grassCast, early);
  out.haze.copy(NIGHT.haze).lerp(DAWN.haze, early).lerp(day.haze, late).lerp(ROSE, glow * 0.12);
  out.near = mix(mix(NIGHT.near, DAWN.near, early), day.near, late);
  out.far = mix(mix(NIGHT.far, DAWN.far, early), day.far, late);
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Points `out` at the sun, and returns how high it is in radians. */
function sunAt(hour: number, sunUp: number, out: Vector3): number {
  // The path crosses overhead, and drops to the horizon at either end.
  const lean = ((Math.PI / 2 - sunUp) / (1 - 2 * PLAY_HOUR)) * (1 - 2 * hour);
  const low = 0.32 * (1 - ramp(hour, 0, PLAY_HOUR)) - 0.32 * ramp(hour, 1 - PLAY_HOUR, 1);
  const from = lean + low;
  out.set(Math.sin(SUNRISE) * Math.sin(from), Math.cos(from), -Math.cos(SUNRISE) * Math.sin(from));
  return Math.PI / 2 - Math.abs(from);
}

/** Where the moon is drawn: low, and climbing only a little. */
function moonAt(moon: number, out: Vector3) {
  const heading = MOONRISE + (MOONSET - MOONRISE) * moon;
  const up = 0.2 + 0.1 * Math.sin(Math.PI * moon);
  return out.set(Math.sin(heading) * Math.cos(up), Math.sin(up), -Math.cos(heading) * Math.cos(up));
}

/** A picture of the whole horizon, wrapped round the player, with its own sky closed over the top. */
export function skyDome(radius: number) {
  const geo = new CylinderGeometry(radius, radius, TALL, 72, 3, true);
  // Plain sky closes over the top of the picture, for when the camera looks up.
  const { position, uv } = geo.attributes;
  const rings = [
    { out: 0, up: 1.09 },
    { out: 0.62, up: 0.9 },
    { out: 1, up: TALL / radius - (1 - HORIZON / HEIGHT) * (TALL / radius) },
  ];
  for (let i = 0; i < uv.count; i++) {
    const ring = rings[Math.round(3 * (1 - uv.getY(i)))];
    if (!ring) continue;
    position.setXYZ(i, position.getX(i) * ring.out, ring.up * radius + TALL * (0.5 - HORIZON / HEIGHT), position.getZ(i) * ring.out);
    uv.setY(i, 1);
  }
  return geo;
}

export function buildDownSkyline(scene: Scene, radius: number) {
  const { canvas, ridge } = paintDowns(radius);
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;
  picture.wrapS = RepeatWrapping;
  const hilltops = new DataTexture(ridge, WIDTH, 1, RedFormat);
  hilltops.magFilter = hilltops.minFilter = LinearFilter;
  hilltops.wrapS = RepeatWrapping;
  hilltops.needsUpdate = true;

  const geo = skyDome(radius);
  const uniforms = {
    uRidge: { value: hilltops },
    /** 1 by night, 0 in full daylight. */
    uDark: { value: 0 },
    uDawn: { value: 1 },
    /** The first blue-green light, and then the rose and gold. */
    uFirst: { value: 0 },
    uGlow: { value: 0 },
    uSun: { value: new Vector3(0, 1, 0) },
    uSunLight: { value: 0 },
    uMoon: { value: new Vector3(0, 1, 0) },
    uMoonLight: { value: 0 },
    /** How much of the hills' own colour is left. */
    uLand: { value: new Color(1, 1, 1) },
    uHaze: { value: new Color() },
  };
  const mat = new MeshBasicMaterial({ map: picture, side: BackSide, fog: false, toneMapped: false });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'varying vec3 vRay;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vRay = vec3(position.x, position.y - ${(TALL * (0.5 - HORIZON / HEIGHT)).toFixed(3)}, position.z);`,
      );
    shader.fragmentShader =
      SKY_PARTS + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${SKY}`);
  };
  mat.customProgramCacheKey = () => 'down-sky';
  followSeasons(mat, true);
  const hills = new Mesh(geo, mat);
  // The painted horizon stands level with a butterfly's eye.
  hills.position.y = EYE_LEVEL + TALL * (HORIZON / HEIGHT - 0.5);
  scene.add(hills);
  const stars = buildStars(scene, radius, ridge);

  return {
    /** The hills are too far off to come any closer. */
    follow(camera: PerspectiveCamera) {
      hills.position.x = stars.points.position.x = camera.position.x;
      hills.position.z = stars.points.position.z = camera.position.z;
    },
    setSky(look: Readonly<SkyLook>, light: Readonly<SkyLight>, sunUp: number) {
      const early = Math.min(1, look.light / 0.5);
      // A little of the dawn stays in the sky while the sun is low.
      const low = 1 - ramp(look.hour, 0, PLAY_HOUR) * (1 - ramp(look.hour, 1 - PLAY_HOUR, 1));
      uniforms.uDark.value = 1 - ramp(look.light, 0.45, 1) * (1 - 0.45 * low);
      uniforms.uDawn.value = early;
      uniforms.uFirst.value = Math.min(1, look.glow * 2) * ramp(look.light, 0, 0.16) * (1 - ramp(look.light, 0.2, 0.5));
      uniforms.uGlow.value = look.glow * ramp(look.light, 0.08, 0.32);
      const up = sunAt(look.hour, sunUp, uniforms.uSun.value);
      uniforms.uSunLight.value = ramp(up, 0.02, 0.2) * ramp(look.light, 0.25, 0.7);
      moonAt(look.moon, uniforms.uMoon.value);
      uniforms.uMoonLight.value = 1 - ramp(look.light, 0.15, 0.85);
      uniforms.uLand.value.setRGB(0.055 + 0.5 * early, 0.085 + 0.46 * early, 0.17 + 0.42 * early);
      uniforms.uHaze.value.copy(light.haze);
      stars.setBrightness(1 - ramp(look.light, 0.06, 0.55));
    },
    dispose() {
      scene.remove(hills);
      picture.dispose();
      hilltops.dispose();
      geo.dispose();
      mat.dispose();
      stars.dispose();
    },
  };
}

/** A colour from the page's own scale, as the shader's numbers. */
function ink(hex: number): string {
  const { r, g, b } = new Color(hex);
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
}

const SKY_PARTS = `
varying vec3 vRay;
uniform sampler2D uRidge;
uniform float uDark, uDawn, uFirst, uGlow, uSunLight, uMoonLight;
uniform vec3 uSun, uMoon, uLand, uHaze;
`;

const SKY = `
  // The foot of the hills is always the colour of the air, so the ground runs into them.
  float foot = 1.0 - smoothstep(${(1 - HORIZON / HEIGHT - 0.03).toFixed(3)}, ${(1 - HORIZON / HEIGHT + 0.022).toFixed(3)}, vMapUv.y);
  vec3 land = diffuseColor.rgb;
  if (uDark > 0.001) {
    vec3 ray = normalize(vRay);
    float up = max(ray.y, 0.0);
    vec2 round = normalize(ray.xz);
    float open = smoothstep(-0.0035, 0.0035,
      vMapUv.y - ${RIDGE_FROM.toFixed(2)} - ${RIDGE_SPAN.toFixed(2)} * texture2D(uRidge, vec2(vMapUv.x, 0.5)).r);
    // Right overhead, no side is nearer the sun than another.
    float sunward = 0.5 + 0.5 * min(1.0, 2.0 * length(ray.xz)) * dot(round, normalize(uSun.xz + 1e-4));
    // The day's own cloud, told from the blue by how white it is.
    float cloud = smoothstep(0.5, 1.25, diffuseColor.r / max(diffuseColor.b, 0.001)) * smoothstep(0.05, 0.16, up);

    vec3 night = mix(${ink(0x0b1a3d)}, ${ink(0x3d5b88)}, exp(-up * 5.0));
    float moonward = max(dot(ray, uMoon), 0.0);
    float halo = 0.5 * pow(moonward, 900.0) + 0.2 * pow(moonward, 90.0) + 0.1 * pow(moonward, 10.0);
    night += cloud * ${ink(0x4d6390)} * (0.3 + 1.5 * pow(moonward, 24.0));

    // Blue-green first, then rose and gold on the side the sun will come from.
    vec3 dawn = mix(${ink(0x4f86bc)}, ${ink(0xb9dcd6)}, exp(-up * 3.6));
    dawn = mix(dawn, ${ink(0xdcbcc6)}, exp(-up * 7.0) * (1.0 - sunward) * 0.5);
    dawn = mix(dawn, mix(${ink(0xe8d6dc)}, ${ink(0xffc9a4)}, sunward * uGlow), cloud * 0.7);
    float side = sunward * sunward * sunward;
    vec3 heavens = mix(night, dawn, uDawn);
    heavens = mix(heavens, ${ink(0x8fd2cb)}, uFirst * exp(-up * 6.5) * (0.12 + 0.75 * side));
    float gold = pow(max(sunward, 0.0), 7.0) * exp(-up * 8.0);
    float blush = uGlow * exp(-up * 3.4) * side;
    heavens = mix(heavens, mix(${ink(0xf2918f)}, ${ink(0xffc455)}, min(1.0, gold * 1.7)), clamp(blush * 1.15, 0.0, 0.97));
    float sunAt = max(dot(ray, normalize(uSun)), 0.0);
    heavens += uSunLight * (${ink(0xffd9a0)} * (0.55 * pow(sunAt, 60.0) + 0.22 * pow(sunAt, 9.0)) + smoothstep(0.99955, 0.9998, sunAt));

    // The moon: a pale disc with soft grey seas, in a ring of lit mist.
    heavens += uMoonLight * halo * ${ink(0xb9cdf2)};
    if (moonward > 0.9992) {
      vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uMoon));
      vec2 face = vec2(dot(ray, side), dot(ray, cross(uMoon, side))) / 0.029;
      float seas = 0.24 * smoothstep(0.42, 0.1, length(face - vec2(0.3, 0.3)))
        + 0.2 * smoothstep(0.34, 0.08, length(face - vec2(-0.12, 0.44)))
        + 0.22 * smoothstep(0.5, 0.12, length(face - vec2(-0.42, 0.02)))
        + 0.12 * smoothstep(0.3, 0.05, length(face - vec2(0.12, -0.3)));
      float disc = smoothstep(1.0, 0.9, length(face));
      heavens = mix(heavens, ${ink(0xfffaf0)} * (1.0 - seas), disc * uMoonLight * 0.97);
    }

    float bright = dot(land, vec3(0.3, 0.59, 0.11));
    vec3 dim = mix(vec3(bright), land, 0.35 + 0.35 * uDawn) * uLand;
    // Mist lies along the bottom of the hills, brightest under the moon or the dawn.
    float mist = exp(-up * 16.0);
    dim = mix(dim, uHaze * (1.0 + 0.7 * uMoonLight * pow(moonward, 6.0) * (1.0 - uDawn)), 0.08 + 0.6 * mist);
    dim += uGlow * blush * ${ink(0xd98a6a)} * 0.3;
    land = mix(land, mix(dim, heavens, open), uDark);
  }
  diffuseColor.rgb = mix(land, uHaze, foot);
`;

function buildStars(scene: Scene, radius: number, ridge: Uint8Array) {
  const rand = mulberry32(88);
  const position: number[] = [];
  const colour: number[] = [];
  const size: number[] = [];
  while (size.length < 420) {
    const angle = rand() * Math.PI * 2;
    const up = 0.09 + 0.95 * rand() ** 1.5;
    const y = Math.tan(up);
    // Never in front of a hill. The picture goes round the same way as the angle.
    const top = RIDGE_FROM + (RIDGE_SPAN * ridge[Math.floor((angle / (Math.PI * 2)) * WIDTH)]) / 255;
    if (1 - HORIZON / HEIGHT + (y * radius) / TALL < top + 0.02) continue;
    const r = (radius - 2) * Math.cos(up);
    position.push(Math.sin(angle) * r, EYE_LEVEL + Math.sin(up) * (radius - 2), Math.cos(angle) * r);
    const bright = 0.36 + 0.64 * rand() ** 3;
    // Fainter in the thick air low down.
    const seen = bright * ramp(up, 0.08, 0.4);
    const warm = rand();
    colour.push(seen * (0.8 + 0.2 * warm), seen * 0.92, seen * (1.06 - 0.22 * warm));
    size.push(0.8 + 1.4 * bright);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colour, 3));
  geo.setAttribute('pointSize', new Float32BufferAttribute(size, 1));
  const mat = new PointsMaterial({
    size: 2.1,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float pointSize;\n' +
      shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * pointSize;');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_particle_fragment>',
      'diffuseColor.a *= smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));',
    );
  };
  mat.customProgramCacheKey = () => 'stars';
  const points = new Points(geo, mat);
  points.visible = false;
  points.frustumCulled = false;
  scene.add(points);
  return {
    points,
    setBrightness(amount: number) {
      mat.opacity = amount;
      points.visible = amount > 0.01;
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Rounded chalk hills in July sun. The picture is stretched sideways when it is
 * wrapped round, so everything on it is painted narrow by the same amount.
 */
function paintDowns(radius: number) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(2207);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const narrow = TALL / HEIGHT / ((2 * Math.PI * radius) / WIDTH);

  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
  // It hardly changes near the top, where the plain sky takes over.
  sky.addColorStop(0, '#4d8dc8');
  sky.addColorStop(0.14, '#5292ca');
  sky.addColorStop(0.45, '#86b8df');
  sky.addColorStop(0.8, '#bcd9e8');
  sky.addColorStop(1, '#e3ebe4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  /** Drawn again at the far end where it crosses the join. */
  function around(x: number, reach: number, draw: (x: number) => void) {
    for (const dx of [-WIDTH, 0, WIDTH]) {
      if (x + dx + reach >= 0 && x + dx - reach <= WIDTH) draw(x + dx);
    }
  }
  function puff(x: number, y: number, r: number, paint: string, alpha: number, flat = 1) {
    around(x, r * narrow, (at) => {
      ctx.save();
      ctx.translate(at, y);
      ctx.scale(narrow, flat);
      const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      soft.addColorStop(0, `rgba(${paint},${alpha})`);
      soft.addColorStop(0.55, `rgba(${paint},${alpha * 0.72})`);
      soft.addColorStop(1, `rgba(${paint},0)`);
      ctx.fillStyle = soft;
      ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.restore();
    });
  }

  paintClouds(ctx, rand, narrow);

  // Each row of hills is a set of low domes, melted together.
  const highest = new Float32Array(WIDTH).fill(HEIGHT);
  type Dome = [at: number, wide: number, high: number];
  function ridgeOf(domes: Dome[], low: number): Float32Array {
    const top = new Float32Array(WIDTH);
    for (let x = 0; x < WIDTH; x++) {
      let sum = low ** 3;
      for (const [at, wide, high] of domes) {
        let d = Math.abs(x / WIDTH - at);
        d = Math.min(d, 1 - d) / wide;
        if (d < 1) sum += (high * (1 - d * d) ** 1.6) ** 3;
      }
      top[x] = HORIZON - Math.cbrt(sum);
      highest[x] = Math.min(highest[x], top[x]);
    }
    return top;
  }
  function trace(top: Float32Array) {
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x < WIDTH; x += 2) ctx.lineTo(x, top[x]);
    ctx.lineTo(WIDTH, top[0]);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
  }
  function fillHills(top: Float32Array, rise: number, stops: [number, string][]) {
    const shade = ctx.createLinearGradient(0, HORIZON - rise, 0, HORIZON + 8);
    for (const [at, paint] of stops) shade.addColorStop(at, paint);
    ctx.fillStyle = shade;
    trace(top);
    ctx.fill();
  }
  /** A clump of trees, running together, darker on the side away from the sun. */
  function copse(top: Float32Array, at: number, count: number, size: number, dark: string, light: string, down = 0) {
    const crowns = Array.from({ length: count === 1 ? 1 : count * 2 }, (_, i) => {
      const t = count === 1 ? 0 : rand() * 2 - 1;
      const x = (at * WIDTH + t * count * 0.55 * size * narrow + WIDTH) % WIDTH;
      const r = size * between(0.62, 1.15) * (1 - 0.35 * t * t);
      return { x, r, y: top[Math.floor(x)] + down - r * (i % 2 ? 0.35 : 0.8) };
    }).sort((a, b) => a.y - b.y);
    const dab = (x: number, y: number, r: number) =>
      around(x, r, (px) => {
        ctx.beginPath();
        ctx.ellipse(px, y, r * narrow * 1.15, r * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    ctx.fillStyle = dark;
    for (const { x, y, r } of crowns) dab(x, y, r);
    // Sun on the tops, in many small touches, so that no crown is a plain ball.
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.34;
    for (const { x, y, r } of crowns) {
      for (let i = 0; i < 9; i++) {
        const a = rand() * Math.PI * 2;
        const out = 0.62 * Math.sqrt(rand());
        dab(x + Math.cos(a) * out * r * narrow, y + (Math.sin(a) * out - 0.24) * r, r * between(0.16, 0.36));
      }
    }
    ctx.globalAlpha = 1;
    for (const { x, y, r } of crowns) {
      const reach = r * narrow * 1.15;
      for (let px = Math.ceil(x - reach); px <= x + reach; px++) {
        const d = (px - x) / reach;
        const column = (px + WIDTH) % WIDTH;
        highest[column] = Math.min(highest[column], y - r * 0.92 * Math.sqrt(Math.max(0, 1 - d * d)));
      }
    }
  }
  /** A line of bushes along the slope, this far below the top. */
  function hedge(top: Float32Array, from: number, to: number, down: number, fall: number, size: number, paint: string) {
    ctx.fillStyle = paint;
    for (let x = from * WIDTH; x < to * WIDTH; x += size * 0.7 * narrow) {
      const t = (x / WIDTH - from) / (to - from);
      const r = size * between(0.6, 1.1);
      const column = Math.floor((x + WIDTH) % WIDTH);
      around(column, r, (px) => {
        ctx.beginPath();
        ctx.ellipse(px, top[column] + down + fall * t, r * narrow, r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  /** Soft folds and sunlit shoulders, kept inside the hill they belong to. */
  function model(top: Float32Array, count: number, rise: number, paints: [string, number][]) {
    ctx.save();
    trace(top);
    ctx.clip();
    for (let i = 0; i < count; i++) {
      const x = rand() * WIDTH;
      const here = HORIZON - top[Math.floor(x)];
      if (here < rise * 0.25) continue;
      const [paint, alpha] = paints[i % paints.length];
      const y = top[Math.floor(x)] + here * between(0.05, 0.75);
      puff(x, y, here * between(0.4, 0.95), paint, alpha * between(0.5, 1), between(0.45, 0.9));
    }
    ctx.restore();
  }

  /** Rough grass, scrub and sheep paths, too far off to make out. */
  function flecks(top: Float32Array, count: number, paints: readonly string[]) {
    ctx.save();
    trace(top);
    ctx.clip();
    ctx.globalAlpha = 0.2;
    for (let i = 0; i < count; i++) {
      const x = rand() * WIDTH;
      const y = top[Math.floor(x)] + rand() ** 1.4 * 110;
      ctx.fillStyle = paints[i % paints.length];
      ctx.fillRect(x, y, between(2, 9), between(0.7, 1.8));
    }
    ctx.restore();
  }

  const far = ridgeOf(
    Array.from({ length: 9 }, (_, i): Dome => [(i + rand() * 0.7) / 9, between(0.09, 0.17), between(34, 58)]),
    20,
  );
  fillHills(far, 58, [[0, '#a4bccb'], [0.6, '#bccfd2'], [1, '#cfdad2']]);
  copse(far, 0.09, 6, 5, '#8fa8b3', '#9cb4bb');
  copse(far, 0.71, 9, 5, '#8fa8b3', '#9cb4bb');

  const middle = ridgeOf(
    [[0.06, 0.13, 66], [0.2, 0.1, 44], [0.33, 0.12, 60], [0.55, 0.1, 58], [0.66, 0.12, 78], [0.8, 0.1, 52], [0.92, 0.09, 70]],
    13,
  );
  fillHills(middle, 78, [[0, '#a3b997'], [0.5, '#b9c8a6'], [1, '#ced6bd']]);
  model(middle, 60, 60, [['122,150,128', 0.26], ['214,220,170', 0.3], ['206,198,142', 0.22]]);
  hedge(middle, 0.01, 0.1, 30, -6, 2.4, '#7d977f');
  hedge(middle, 0.6, 0.71, 34, 8, 2.6, '#7d977f');
  hedge(middle, 0.88, 0.95, 26, 6, 2.4, '#7d977f');
  copse(middle, 0.052, 8, 7, '#6f8c78', '#87a184');
  copse(middle, 0.345, 5, 6.5, '#6f8c78', '#87a184');
  copse(middle, 0.672, 11, 7, '#6f8c78', '#87a184', 3);
  copse(middle, 0.905, 6, 7, '#6f8c78', '#87a184');

  const near = ridgeOf(
    [[0.425, 0.095, 112], [0.5, 0.075, 66], [0.265, 0.075, 62], [0.13, 0.085, 88], [0.61, 0.06, 40], [0.755, 0.09, 94], [0.86, 0.06, 58], [0.985, 0.07, 48]],
    7,
  );
  fillHills(near, 112, [[0, '#a9b96f'], [0.45, '#bac585'], [0.85, '#c8cf9f'], [1, '#ccd3b0']]);
  model(near, 210, 70, [['112,138,82', 0.22], ['228,226,162', 0.32], ['122,146,92', 0.2], ['212,192,122', 0.24]]);
  flecks(near, 5200, ['#8da05c', '#d6d496', '#9dae68', '#c9b97c']);
  hedge(near, 0.36, 0.415, 74, 18, 3.4, '#667f52');
  hedge(near, 0.44, 0.5, 64, -14, 3.2, '#667f52');
  hedge(near, 0.1, 0.17, 46, 14, 3.4, '#667f52');
  hedge(near, 0.72, 0.785, 54, -10, 3.4, '#667f52');
  hedge(near, 0.84, 0.88, 32, 6, 3, '#667f52');
  copse(near, 0.118, 7, 10, '#55704a', '#7c9560');
  copse(near, 0.512, 9, 9, '#55704a', '#7c9560', 2);
  copse(near, 0.772, 10, 10, '#55704a', '#7c9560');
  copse(near, 0.272, 4, 8, '#55704a', '#7c9560', 14);
  copse(near, 0.975, 5, 8, '#5b7650', '#809864', 3);
  // Lone thorns on the open slopes.
  for (let i = 0; i < 54; i++) {
    const at = rand();
    const here = HORIZON - near[Math.floor(at * WIDTH)];
    if (here > 24 && Math.abs(at - 0.425) > 0.022) copse(near, at, 1, between(2.4, 4.4), '#647d50', '#839a62', here * between(0.15, 0.8));
  }

  chalkTrack(ctx, near);
  chalkButterfly(ctx, 0.425 * WIDTH, near[Math.floor(0.425 * WIDTH)] + 38, narrow);

  const closest = ridgeOf(
    [[0.03, 0.08, 15], [0.19, 0.09, 22], [0.35, 0.07, 14], [0.48, 0.08, 19], [0.68, 0.08, 23], [0.83, 0.07, 15]],
    5,
  );
  fillHills(closest, 23, [[0, '#b3bd7c'], [1, '#c6cda4']]);
  hedge(closest, 0.15, 0.23, 1, 2, 3.8, '#6f8656');
  hedge(closest, 0.55, 0.64, 1, 0, 3.6, '#6f8656');
  hedge(closest, 0.79, 0.83, 1, 1, 3.6, '#6f8656');
  copse(closest, 0.64, 5, 8, '#5f7a4c', '#849b63', 3);
  copse(closest, 0.33, 4, 8, '#5f7a4c', '#849b63', 3);

  const ridge = new Uint8Array(WIDTH);
  highest.forEach((y, x) => {
    ridge[x] = Math.round(255 * Math.max(0, Math.min(1, (1 - y / HEIGHT - RIDGE_FROM) / RIDGE_SPAN)));
  });
  return { canvas, ridge };
}

/**
 * Fair-weather cloud: heaped on top, flat and a little grey underneath, and
 * smaller towards the horizon. Worked out dot by dot at half size.
 */
export function paintClouds(ctx: CanvasRenderingContext2D, rand: () => number, narrow: number) {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = WIDTH / 2);
  const h = (canvas.height = 176);
  const g = canvas.getContext('2d')!;
  const picture = g.createImageData(w, h);
  const dice = Float32Array.from({ length: 4096 }, rand);
  /** Smooth noise from 0 to 1, with `cells` of it round the whole sky. */
  function noise(x: number, y: number, cells: number) {
    const u = (x / w) * cells;
    const v = y * 2 * narrow * (cells / w);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const s = a * a * (3 - 2 * a);
    const t = b * b * (3 - 2 * b);
    const at = (p: number, q: number) => dice[((((p % cells) + cells) % cells) * 131 + q * 977) & 4095];
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * s;
    const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * s;
    return top + (low - top) * t;
  }
  const count = 17;
  const clouds = Array.from({ length: count }, (_, i) => {
    const base = 46 + 118 * ((i * 0.618) % 1);
    const near = 1 - (base - 46) / 165;
    const wide = 14 + (18 + 44 * rand()) * near;
    return { x: ((i + rand() * 0.7) / count) * w, base, wide, high: wide * (0.4 + 0.32 * rand()) + 4 };
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let body = -1;
      let up = 0;
      for (const cloud of clouds) {
        let dx = Math.abs(x - cloud.x);
        dx = Math.min(dx, w - dx) / cloud.wide;
        if (dx > 1.25) continue;
        const rise = (cloud.base - y) / cloud.high;
        const here = 1 - dx * dx - (rise > 0 ? rise * rise * 0.9 + rise * 0.25 : -rise * 7);
        if (here <= body) continue;
        body = here;
        up = rise;
      }
      // A few thin streaks, very high.
      const streak = noise(x, y * 5, 24) * noise(x + 300, y * 9, 60);
      let alpha = Math.max(0, streak - 0.42) * 0.8 * Math.max(0, 1 - y / 120);
      let bright = 1;
      if (body > -0.7) {
        const lumps =
          0.5 * noise(x, y, 64) + 0.27 * noise(x, y, 148) + 0.15 * noise(x, y, 330) + 0.08 * noise(x, y, 700);
        const thick = body * 0.75 + (lumps - 0.52) * 1.5;
        const cover = ramp(thick, 0.02, 0.36);
        if (cover > alpha) {
          alpha = cover * 0.96;
          bright = Math.max(0, Math.min(1, 0.34 + 0.8 * up + (lumps - 0.5) * 0.9));
        }
      }
      // Nothing touches the top edge, or it would be drawn on up the sky as a beam.
      alpha *= ramp(y, 2, 26);
      const k = 4 * (y * w + x);
      picture.data[k] = 196 + 59 * bright;
      picture.data[k + 1] = 208 + 46 * bright;
      picture.data[k + 2] = 222 + 28 * bright;
      picture.data[k + 3] = 255 * alpha;
    }
  }
  g.putImageData(picture, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, WIDTH, h * 2);
}

/** A white track over the shoulder of the hill, narrower as it climbs away. */
function chalkTrack(ctx: CanvasRenderingContext2D, top: Float32Array) {
  const bends: [number, number][] = [[0.79, 0.98], [0.772, 0.84], [0.784, 0.68], [0.766, 0.52], [0.752, 0.36], [0.757, 0.2], [0.748, 0.02]];
  const points = bends.map(([at, down]) => {
    const x = at * WIDTH;
    const crest = top[Math.floor(x)];
    return new Vector2(x, crest + (HORIZON - crest) * down);
  });
  ctx.strokeStyle = '#f1eddd';
  ctx.lineCap = 'round';
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    ctx.lineWidth = 3.4 * (1 - i / 8);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.bezierCurveTo(from.x, (from.y + to.y) / 2, to.x, (from.y + to.y) / 2, to.x, to.y);
    ctx.stroke();
  }
}

/** Cut into the turf like the old chalk hill figures. */
function chalkButterfly(ctx: CanvasRenderingContext2D, x: number, y: number, narrow: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(narrow * 0.7, 0.64);
  ctx.rotate(-0.1);
  ctx.fillStyle = ctx.strokeStyle = '#eff0dd';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(3.5, -3);
    ctx.quadraticCurveTo(12, -29, 37, -31);
    ctx.quadraticCurveTo(42, -15, 28, -3);
    ctx.quadraticCurveTo(14, 1, 3.5, -3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(3.5, 2);
    ctx.quadraticCurveTo(22, 0, 30, 7);
    ctx.quadraticCurveTo(30, 23, 17, 26);
    ctx.quadraticCurveTo(6, 21, 3.5, 2);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(1, -14);
    ctx.quadraticCurveTo(3, -26, 12, -34);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
