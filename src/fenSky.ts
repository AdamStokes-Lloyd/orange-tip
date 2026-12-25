// The sky over the fen, with reed beds, alder carr and drainage mills painted
// below it. Cloud, rain and the rainbow are worked out over the picture, and the
// water asks for the same sky, so whatever comes over is seen twice.

import {
  BackSide,
  BufferGeometry,
  CanvasTexture,
  type Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  RedFormat,
  RepeatWrapping,
  type Scene,
  ShaderMaterial,
  SRGBColorSpace,
  type Vector3,
} from 'three';
import {
  EYE_LEVEL,
  HEIGHT,
  HORIZON,
  paintClouds,
  RIDGE_FROM,
  RIDGE_SPAN,
  skyDome,
  TALL,
  WIDTH,
} from './downlandSky';
import { FEN_AIR, fenAir, ink } from './fenShade';
import { PLAY_HOUR } from './game/seasons';
import { mulberry32 } from './game/worldLayout';
import { seasonUniforms } from './seasonShade';

/**
 * How high the sun stands in play. Low, for long warm light, and because a
 * rainbow is a ring round the point opposite the sun: the lower the one, the
 * higher the other.
 */
const SUN_UP = (25 * Math.PI) / 180;
/** Where it comes up, as a heading: 0 is +Z, and positive towards +X. It is ahead of the caterpillar at the start. */
const SUNRISE = Math.atan2(-6, -4);

/** Points `out` at the sun for any hour. It crosses overhead, and drops to the horizon at either end. */
export function fenSunAt(hour: number, out: Vector3): Vector3 {
  const s = 1 - 2 * hour;
  const play = 1 - 2 * PLAY_HOUR;
  // Bent so that it stands where it should at the hour of play, and still sets on time.
  const bend = ((Math.PI / 2 - SUN_UP) / (Math.PI / 2) / play - 1) / (1 - play * play);
  const lean = (Math.PI / 2) * s * (1 + bend * (1 - s * s));
  return out.set(Math.sin(SUNRISE) * Math.sin(lean), Math.cos(lean), Math.cos(SUNRISE) * Math.sin(lean));
}

/** What a ray meets: `fenHeavens` for a point on the painted picture, `fenMirror` for any ray at all. */
export const FEN_SKY = `
uniform sampler2D uPicture, uRidge;
vec3 fenHeavens(vec3 seen, vec2 at, vec3 ray) {
  float up = max(ray.y, 0.0);
  vec2 round = ray.xz / max(length(ray.xz), 0.001);
  float lum = dot(seen, vec3(0.3, 0.59, 0.11));
  float open = smoothstep(-0.004, 0.004, at.y - ${RIDGE_FROM.toFixed(2)} - ${RIDGE_SPAN.toFixed(2)} * texture2D(uRidge, vec2(at.x, 0.5)).r);

  // Cloud comes over from one side, thickest where there is cloud already.
  float white = smoothstep(0.45, 1.0, seen.r / max(seen.b, 0.001));
  float cover = smoothstep(0.0, 1.0, uCloud * 2.3 - 1.1 * (0.5 + 0.5 * dot(round, vec2(0.8, -0.6))) - 0.25 * (1.0 - white) * (1.0 - uCloud));

  // A shower moves off away from the sun, so it is still dark behind the bow.
  cover = max(cover, 0.8 * uBow * smoothstep(0.2, 0.85, -dot(round, normalize(uSun.xz + 0.0001))) * smoothstep(0.62, 0.3, up));

  vec3 land = mix(seen, lum * vec3(1.95, 1.36, 0.56), uStraw * 0.8);
  land = mix(land, lum * vec3(0.92, 0.98, 1.06) + 0.03, uFrost * 0.7);
  land *= mix(vec3(1.0), vec3(0.42, 0.48, 0.52), cover);

  vec3 air = mix(seen, lum * vec3(0.9, 0.96, 1.02), uFrost * 0.75);
  float sunward = max(dot(ray, uSun), 0.0);
  float clear = 1.0 - 0.96 * cover;
  float shining = min(1.0, uSunLight.r) * clear;
  air = mix(air, ${ink(0xffe3b0)}, shining * (0.34 * pow(sunward, 5.0) + 0.5 * pow(sunward, 44.0)));
  air = mix(air, ${ink(0xfffbec)}, shining * max(smoothstep(0.99935, 0.99975, sunward), 0.85 * pow(sunward, 700.0)));
  vec3 deck = mix(${ink(0xb4bfc3)}, ${ink(0x66747f)}, smoothstep(0.02, 0.5, up)) * (0.72 + 0.5 * white * smoothstep(0.0, 0.2, up));
  air = mix(air, deck, cover * 0.96);

  vec3 sky = mix(land, air, open);
  // Far-off rain hangs in curtains, a little aslant.
  float folds = 0.5 + 0.28 * sin(at.x * 81.68 - up * 6.0 + uAirTime * 0.12) + 0.22 * sin(at.x * 201.06 - up * 11.0 - uAirTime * 0.2);
  float veil = uRain * (0.3 + 0.62 * exp(-5.0 * up)) * (0.72 + 0.28 * folds);
  sky = mix(sky, ${ink(0xa2adb0)} * (0.9 + 0.12 * folds), veil);

  // A bow stands round the point opposite the sun, red outside, and the sky within it is brighter.
  if (uBow > 0.004) {
    float away = degrees(acos(clamp(-dot(ray, uSun), -1.0, 1.0)));
    vec3 band = clamp(1.0 - abs((away - 39.9) / 3.0 - vec3(0.8, 0.5, 0.18)) * vec3(2.7, 2.9, 2.6), 0.0, 1.0);
    vec3 second = clamp(1.0 - abs((away - 50.4) / 4.4 - vec3(0.2, 0.5, 0.82)) * vec3(2.7, 2.9, 2.6), 0.0, 1.0);
    float within = smoothstep(41.0, 34.0, away) * 0.045 - 0.04 * smoothstep(42.6, 44.0, away) * smoothstep(51.0, 49.0, away);
    vec3 bow = band * band * (3.0 - 2.0 * band) * vec3(0.36, 0.27, 0.34) + second * second * 0.06 + within;
    sky += uBow * bow * mix(0.5, 1.0, open) * smoothstep(-0.01, 0.04, ray.y);
  }
  return sky * uNight;
}
vec3 fenMirror(vec3 ray, float blur) {
  float level = max(length(ray.xz), 0.001);
  vec2 at = vec2(atan(ray.x, ray.z) / 6.2831853, ${(1 - HORIZON / HEIGHT).toFixed(4)} + ray.y / level * RISE);
  return fenHeavens(textureLod(uPicture, at, blur).rgb, at, normalize(ray));
}
`;

const skyParts = (radius: number) =>
  `${FEN_AIR}\nuniform float uStraw, uFrost;\n${FEN_SKY.replace('RISE', (radius / TALL).toFixed(4))}`;

export const skyUniforms = {
  ...fenAir,
  uStraw: seasonUniforms.uAutumn,
  uFrost: seasonUniforms.uCold,
};
/** The same sky for the water and the wet ground. The picture stands this far off. */
export const FEN_SKY_RADIUS = 77;
export const FEN_SKY_PARTS = skyParts(FEN_SKY_RADIUS);

export function buildFenSkyline(scene: Scene) {
  const { canvas, ridge } = paintFen();
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;
  picture.wrapS = RepeatWrapping;
  const treetops = new DataTexture(ridge, WIDTH, 1, RedFormat);
  treetops.magFilter = treetops.minFilter = LinearFilter;
  treetops.wrapS = RepeatWrapping;
  treetops.needsUpdate = true;
  fenAir.uPicture.value = picture;
  fenAir.uRidge.value = treetops;

  const geo = skyDome(FEN_SKY_RADIUS);
  const mat = new MeshBasicMaterial({ map: picture, side: BackSide, fog: false, toneMapped: false });
  const lift = TALL * (0.5 - HORIZON / HEIGHT);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyUniforms);
    shader.vertexShader =
      'varying vec3 vRay;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n  vRay = vec3(position.x, position.y - ${lift.toFixed(3)}, position.z);`,
      );
    shader.fragmentShader =
      `varying vec3 vRay;\n${FEN_SKY_PARTS}` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  diffuseColor.rgb = fenHeavens(diffuseColor.rgb, vMapUv, normalize(vRay));
  // The foot of the land is always the colour of the air, so the ground runs into it.
  float foot = 1.0 - smoothstep(${(1 - HORIZON / HEIGHT - 0.03).toFixed(3)}, ${(1 - HORIZON / HEIGHT + 0.012).toFixed(3)}, vMapUv.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHaze, foot);`,
      );
  };
  mat.customProgramCacheKey = () => 'fen-sky';
  const dome = new Mesh(geo, mat);
  // The painted horizon stands level with a butterfly's eye.
  dome.position.y = EYE_LEVEL - lift;
  scene.add(dome);
  const marks = buildMarks(scene);

  return {
    /** The land is too far off to come any closer. */
    follow(camera: PerspectiveCamera) {
      dome.position.x = marks.mesh.position.x = camera.position.x;
      dome.position.z = marks.mesh.position.z = camera.position.z;
    },
    setLight(light: number, glow: number) {
      fenAir.uNight.value.setRGB(
        0.13 + 0.87 * light + 0.16 * glow,
        0.17 + 0.83 * light,
        0.3 + 0.7 * light - 0.12 * glow,
      );
    },
    dispose() {
      scene.remove(dome);
      picture.dispose();
      treetops.dispose();
      geo.dispose();
      mat.dispose();
      marks.dispose();
      fenAir.uPicture.value = fenAir.uRidge.value = null;
    },
  };
}

/** Where the landmarks stand, as a share of the way round the picture. The start faces 0.5, and left is more. */
const MARKS = {
  mill: { at: 0.462, tall: 6.4 },
  farMill: { at: 0.905, tall: 3.9 },
  sail: { at: 0.252, tall: 3.5 },
};
const MARK_SHEET = 256;

/**
 * Two drainage mills and a sail on the river, as sharp little cards in front of
 * the painted skyline. The arms of the mills go round, slowly.
 */
function buildMarks(scene: Scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MARK_SHEET;
  const ctx = canvas.getContext('2d')!;
  paintTower(ctx);
  paintArms(ctx);
  paintBoat(ctx);
  const picture = new CanvasTexture(canvas);
  picture.colorSpace = SRGBColorSpace;

  const position: number[] = [];
  const uv: number[] = [];
  const hub: number[] = [];
  const turn: number[] = [];
  const index: number[] = [];
  const radius = FEN_SKY_RADIUS - 3;
  /** One card, standing on the horizon. `cut` is its place on the sheet: left, top, width and height. */
  function card(at: number, aside: number, low: number, wide: number, high: number, cut: readonly number[], spin = 0, near = 0) {
    const angle = at * Math.PI * 2;
    const out = [Math.sin(angle), Math.cos(angle)];
    // To the right, as seen from the middle.
    const right = [-out[1], out[0]];
    const first = position.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const x = aside + (u - 0.5) * wide;
      position.push(out[0] * (radius - near) + right[0] * x, low + v * high, out[1] * (radius - near) + right[1] * x);
      hub.push(out[0] * (radius - near) + right[0] * aside, low + high / 2, out[1] * (radius - near) + right[1] * aside);
      uv.push((cut[0] + u * cut[2]) / MARK_SHEET, 1 - (cut[1] + (1 - v) * cut[3]) / MARK_SHEET);
      turn.push(spin);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  for (const [mill, spin] of [[MARKS.mill, 0.42], [MARKS.farMill, -0.34]] as const) {
    const t = mill.tall;
    card(mill.at, 0, 0, t * 0.62, t, [0, 0, 124, 200]);
    card(mill.at, t * 0.045, t * 0.36, t * 1.02, t * 1.02, [128, 0, 128, 128], spin, 0.3);
  }
  card(MARKS.sail.at, 0, 0, MARKS.sail.tall * 0.95, MARKS.sail.tall, [128, 132, 118, 124]);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(position, 3));
  geo.setAttribute('hub', new Float32BufferAttribute(hub, 3));
  geo.setAttribute('turn', new Float32BufferAttribute(turn, 1));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const mat = new ShaderMaterial({
    uniforms: { ...skyUniforms, uMarks: { value: picture } },
    vertexShader: `
attribute vec3 hub;
attribute float turn;
uniform float uAirTime;
varying vec2 vUv;
varying float vUp;
void main() {
  vUv = uv;
  vec3 p = position - hub;
  vec3 side = normalize(vec3(-hub.z, 0.0, hub.x));
  vec2 flat2 = vec2(dot(p, side), p.y);
  float a = uAirTime * turn;
  flat2 = turn == 0.0 ? flat2 : vec2(flat2.x * cos(a) - flat2.y * sin(a), flat2.x * sin(a) + flat2.y * cos(a));
  p = hub + side * flat2.x + vec3(0.0, flat2.y, 0.0);
  vUp = p.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `
${FEN_AIR}
uniform sampler2D uMarks;
varying vec2 vUv;
varying float vUp;
void main() {
  vec4 mark = texture2D(uMarks, vUv);
  vec3 colour = mix(mark.rgb, uHaze, 0.16 + 0.5 * exp(-1.6 * max(vUp, 0.0)));
  colour *= mix(vec3(1.0), vec3(0.5, 0.56, 0.6), uCloud) * uNight;
  gl_FragColor = vec4(colour, mark.a * (1.0 - 0.72 * uRain));
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.position.y = EYE_LEVEL - 0.35;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    mesh,
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
      picture.dispose();
    },
  };
}

/** A tapering brick tower with a white cap like an upturned boat, in evening-warm brick. */
function paintTower(ctx: CanvasRenderingContext2D) {
  const wall = ctx.createLinearGradient(26, 0, 98, 0);
  wall.addColorStop(0, '#6a4a3c');
  wall.addColorStop(0.45, '#8f6650');
  wall.addColorStop(1, '#c08f6c');
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(24, 200);
  ctx.lineTo(41, 48);
  ctx.lineTo(83, 48);
  ctx.lineTo(100, 200);
  ctx.fill();
  // Courses of brick, too fine to count.
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#3a2a24';
  for (let y = 54; y < 200; y += 5) ctx.fillRect(24, y, 76, 1.4);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#3c3431';
  for (const [x, y, w, h] of [[56, 78, 9, 13], [60, 122, 9, 14], [54, 172, 15, 28]]) ctx.fillRect(x, y, w, h);
  const cap = ctx.createLinearGradient(34, 0, 92, 0);
  cap.addColorStop(0, '#b9bdb8');
  cap.addColorStop(1, '#f4efe2');
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.moveTo(33, 50);
  ctx.quadraticCurveTo(35, 24, 62, 20);
  ctx.quadraticCurveTo(89, 24, 92, 50);
  ctx.fill();
  // The little wheel behind, that keeps it facing the wind.
  ctx.strokeStyle = '#dcd8cb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(38, 40);
  ctx.lineTo(16, 26);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(16, 26);
    ctx.lineTo(16 + 5 * Math.cos(a), 26 + 11 * Math.sin(a));
    ctx.stroke();
  }
}

/** Four arms with their shutters, crossing in the middle of a square. */
function paintArms(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(192, 64);
  ctx.rotate(0.42);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#efe9da';
    ctx.fillRect(-1.6, 0, 3.2, 62);
    ctx.globalAlpha = 0.82;
    ctx.fillRect(1.6, 12, 11, 49);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#8d8a80';
    for (let y = 16; y < 60; y += 5) ctx.fillRect(1.6, y, 11, 1.5);
  }
  ctx.fillStyle = '#5d564c';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A sail above the reeds. The hull is hidden by them. */
function paintBoat(ctx: CanvasRenderingContext2D) {
  const cloth = ctx.createLinearGradient(140, 0, 236, 0);
  cloth.addColorStop(0, '#e9dcc0');
  cloth.addColorStop(1, '#fffaf0');
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(176, 136);
  ctx.quadraticCurveTo(222, 180, 234, 240);
  ctx.quadraticCurveTo(205, 246, 178, 244);
  ctx.fill();
  ctx.fillStyle = '#e2d3b4';
  ctx.beginPath();
  ctx.moveTo(171, 150);
  ctx.quadraticCurveTo(160, 200, 138, 242);
  ctx.quadraticCurveTo(156, 246, 171, 242);
  ctx.fill();
  ctx.fillStyle = '#6d5238';
  ctx.fillRect(172.5, 134, 2.6, 122);
  ctx.fillStyle = '#7b4a32';
  ctx.fillRect(140, 248, 96, 8);
}

/**
 * Flat country and a great deal of sky. The picture is stretched sideways when it
 * is wrapped round, so everything on it is painted narrow by the same amount.
 */
function paintFen() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(5150);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const some = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const narrow = TALL / HEIGHT / ((2 * Math.PI * FEN_SKY_RADIUS) / WIDTH);

  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, '#4c8bc4');
  sky.addColorStop(0.14, '#5190c8');
  sky.addColorStop(0.42, '#82b4dc');
  sky.addColorStop(0.72, '#bcd8e3');
  sky.addColorStop(0.9, '#ecead2');
  sky.addColorStop(1, '#f6e6c2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  paintClouds(ctx, rand, narrow);

  const highest = new Float32Array(WIDTH).fill(HORIZON + 2);
  /** Drawn again at the far end where it crosses the join. */
  function dab(x: number, y: number, rx: number, ry: number) {
    for (const dx of [-WIDTH, 0, WIDTH]) {
      if (x + dx + rx < 0 || x + dx - rx > WIDTH) continue;
      ctx.beginPath();
      ctx.ellipse(x + dx, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function note(x: number, y: number, rx: number, ry: number) {
    for (let px = Math.ceil(x - rx); px <= x + rx; px++) {
      const column = ((px % WIDTH) + WIDTH) % WIDTH;
      const d = (px - x) / rx;
      highest[column] = Math.min(highest[column], y - ry * Math.sqrt(Math.max(0, 1 - d * d)));
    }
  }

  /** Trees and scrub that run together, with the light on the side towards the sun. */
  function carr(at: number, wide: number, high: number, dark: readonly string[], light: readonly string[], touches: number) {
    const count = Math.ceil((wide * WIDTH) / (high * 0.3 * narrow));
    const crowns = Array.from({ length: count }, (_, i) => {
      const t = ((i + rand()) / count) * 2 - 1;
      const r = high * between(0.24, 0.42);
      const top = high * (0.42 + 0.58 * rand()) * Math.sqrt(1 - 0.85 * t * t);
      return { x: (at + t * wide * 0.5) * WIDTH, y: HORIZON - top + r, r };
    }).sort((a, b) => a.y - b.y);
    for (const { x, y, r } of crowns) {
      ctx.fillStyle = some(dark);
      dab(x, y, r * narrow * 1.2, r);
      note(x, y, r * narrow * 1.2, r);
      ctx.fillRect(x - r * narrow, y, 2 * r * narrow, HORIZON - y + 4);
    }
    ctx.globalAlpha = 0.42;
    for (const { x, y, r } of crowns) {
      for (let i = 0; i < touches; i++) {
        ctx.fillStyle = some(light);
        const a = rand() * Math.PI * 2;
        const out = 0.8 * Math.sqrt(rand());
        dab(x + Math.cos(a) * out * r * narrow, y + (Math.sin(a) * out - 0.2) * r, r * between(0.1, 0.24) * narrow * 1.4, r * between(0.1, 0.22));
      }
    }
    ctx.globalAlpha = 1;
  }

  // The far shore: a thin blue line, never quite level.
  ctx.fillStyle = '#a3b8b8';
  for (let x = 0; x < WIDTH; x += 3) {
    const h = 6.4 + 3 * Math.sin((x / WIDTH) * 6.283 * 5) + 2.4 * Math.sin((x / WIDTH) * 6.283 * 23) + 3 * rand();
    dab(x, HORIZON - h * 0.4, 5, h);
    note(x, HORIZON - h * 0.4, 5, h);
  }
  // Carr in clumps, with wide gaps between to see out through.
  const far: [number, number, number][] = [[0.035, 0.05, 18], [0.16, 0.08, 15], [0.31, 0.05, 20], [0.4, 0.05, 16], [0.545, 0.06, 19], [0.69, 0.09, 17], [0.82, 0.05, 21], [0.965, 0.05, 16]];
  for (const [at, wide, high] of far) carr(at, wide, high, ['#87a08f', '#8fa793', '#7e9a8b'], ['#a7ba9a', '#b7c4a0'], 5);
  const near: [number, number, number][] = [[0.075, 0.055, 36], [0.185, 0.03, 27], [0.345, 0.07, 41], [0.585, 0.045, 33], [0.735, 0.075, 44], [0.85, 0.03, 28]];
  for (const [at, wide, high] of near) carr(at, wide, high, ['#4f6e50', '#5a7a56', '#476650'], ['#7f9a5e', '#96ab66', '#aebb74'], 11);

  // The mills and the sail again, softly, for the water to find.
  ctx.fillStyle = '#8d7260';
  for (const { at, tall } of [MARKS.mill, MARKS.farMill]) {
    const h = (tall / TALL) * HEIGHT;
    ctx.beginPath();
    ctx.moveTo(at * WIDTH - h * 0.2 * narrow, HORIZON);
    ctx.lineTo(at * WIDTH - h * 0.1 * narrow, HORIZON - h * 0.84);
    ctx.lineTo(at * WIDTH + h * 0.1 * narrow, HORIZON - h * 0.84);
    ctx.lineTo(at * WIDTH + h * 0.2 * narrow, HORIZON);
    ctx.fill();
  }

  // Reed beds along the foot of it all: buff plumes over fresh green, stem by stem.
  for (let row = 0; row < 3; row++) {
    const greens = [['#a4ae7a', '#b2b583', '#9aa874'], ['#8f9d5c', '#a3a968', '#869858'], ['#7c8f4a', '#93a058', '#6f8544']][row];
    const plumes = ['#c9b98c', '#bda878', '#d6c79c'];
    for (let x = 0; x < WIDTH; x += 1.1) {
      const t = (x / WIDTH) * Math.PI * 2;
      const bed = 0.5 + 0.3 * Math.sin(t * (3 + row) + row * 2) + 0.2 * Math.sin(t * (11 + 4 * row) + row);
      const h = (7 + 5 * row) * (0.55 + 0.7 * bed) * between(0.75, 1.15);
      const foot = HORIZON + 3 + row * 4;
      ctx.strokeStyle = some(greens);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x, foot + 12);
      ctx.lineTo(x + between(-0.7, 0.7), foot - h);
      ctx.stroke();
      if (rand() < 0.34) {
        ctx.fillStyle = some(plumes);
        dab(x, foot - h, 0.9, 2.2);
      }
      const column = Math.floor(x);
      highest[column] = Math.min(highest[column], foot - h);
    }
  }

  const ridge = new Uint8Array(WIDTH);
  highest.forEach((y, x) => {
    ridge[x] = Math.round(255 * Math.max(0, Math.min(1, (1 - y / HEIGHT - RIDGE_FROM) / RIDGE_SPAN)));
  });
  return { canvas, ridge };
}

/** Warms a colour of the light for the time just after rain, when the sun comes back through it. */
export function afterRain(light: Color, gold: Color, bow: number, wet: number): Color {
  return light.lerp(gold, 0.6 * bow + 0.3 * wet * (1 - bow));
}
