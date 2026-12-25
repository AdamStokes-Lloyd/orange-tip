// How the plants and the ground of the fen are drawn: wind that crosses the reeds
// in long waves, beads of rain on the leaves, and holes in the ground for the water.

import type { MeshLambertMaterial, MeshPhongMaterial, Vector4 } from 'three';
import { CELLS } from './downlandPlants';
import { FEN_AIR, FEN_FLOOR, FEN_NOISE, FEN_SHORE, FEN_SURFACE, fenAir } from './fenShade';
import { FEN_SKY_PARTS, skyUniforms } from './fenSky';
import { setSurface } from './seasonShade';

/** Call before anything of the fen is built, so that every surface in it knows the weather. */
export function readyFen() {
  setSurface({ head: `${FEN_AIR}\n`, body: FEN_SURFACE, uniforms: fenAir });
}

/** The ground has shading of its own, with holes in it where the water is. Call before followSeasons. */
export function asFenFloor(ground: MeshPhongMaterial) {
  ground.defines = { ...ground.defines, FEN_FLOOR: 1 };
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyUniforms);
    shader.vertexShader =
      'varying vec2 vFloor;\nvarying vec3 vFloorAt;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vFloorAt = (modelMatrix * vec4(position, 1.0)).xyz;
  vFloor = vFloorAt.xz;`,
      );
    shader.fragmentShader =
      `varying vec2 vFloor;\nvarying vec3 vFloorAt;\n${FEN_NOISE}\n${FEN_SHORE}\n${FEN_SKY_PARTS.replace(FEN_AIR, '')}\n` +
      shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FEN_FLOOR}`);
  };
  ground.customProgramCacheKey = () => 'fen-floor';
}

export interface FoliageLook {
  /** Whatever is nearer the lens than this is thinned out, so that it never fills the screen. */
  clear: number;
  /** How far it bends in the wind. Still without it. */
  sway?: number;
  /** The way from the lens to whoever is being followed, which is kept clear. */
  lane?: { value: Vector4 };
  /** Each copy picks its own plant from the sheet. */
  cells?: boolean;
}

/** Lights both sides of a leaf alike, moves it with the wind, and hangs beads of rain on it. Call before followSeasons. */
export function asFoliage(material: MeshLambertMaterial, { clear, sway, lane, cells }: FoliageLook) {
  material.onBeforeCompile = (shader) => {
    if (cells) {
      shader.vertexShader =
        'attribute vec2 instanceCell;\n' +
        shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n  vMapUv = (instanceCell + vMapUv) / ${CELLS}.0;`);
    }
    if (sway && lane) {
      Object.assign(shader.uniforms, { uLane: lane, uAirTime: fenAir.uAirTime, uRain: fenAir.uRain });
      shader.vertexShader =
        'uniform vec4 uLane;\nuniform float uAirTime, uRain;\nvarying float vGust;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${wind(sway)}`);
    }
    shader.fragmentShader = `${sway ? 'varying float vGust;\n' : ''}${FEN_NOISE}\n${shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${thinNear(clear)}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  // Thin stems fade away in the smaller copies of the picture. Thicken them again.
  vec2 texels = vMapUv * 1024.0;
  vec2 across = dFdx(texels);
  vec2 down = dFdy(texels);
  diffuseColor.a *= 1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(across, across), dot(down, down))));
  ${sway ? 'diffuseColor.rgb *= 1.0 + 0.3 * vGust;' : ''}`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
      )
      .replace('#include <opaque_fragment>', `${BEADS}\n#include <opaque_fragment>`)}`;
  };
  material.customProgramCacheKey = () => `fen-${clear}-${sway ?? 0}-${cells ? 'cells' : 'whole'}`;
}

const wind = (sway: number) => `
  vec2 root = instanceMatrix[3].xz;
  // Whatever stands between the lens and the one it follows lies down.
  vec2 path = uLane.xy - uLane.zw;
  float along = clamp(dot(root - uLane.zw, path) / max(dot(path, path), 0.01), 0.0, 1.0);
  transformed.y *= mix(0.2, 1.0, smoothstep(0.25, 1.25, length(root - uLane.zw - along * path)));
  // The wind comes in long waves. Every clump in one bends the same way, and shows its paler side.
  float gust = 0.5 + 0.5 * sin(uAirTime * 1.05 - dot(root, vec2(0.17, 0.11)) + 0.6 * sin(dot(root, vec2(-0.07, 0.13))));
  gust *= gust;
  float flutter = sin(uAirTime * 2.7 + dot(root, vec2(0.9, -0.7)));
  vGust = gust * position.y;
  float bend = (0.02 + 0.13 * gust + 0.018 * flutter) * (1.0 + 0.5 * uRain) * ${sway.toFixed(2)};
  vec3 push = vec3(0.86, -0.25 * bend, 0.5) * bend * position.y * position.y;
  mat3 axes = mat3(instanceMatrix);
  transformed += push * axes / dot(axes[0], axes[0]);`;

const thinNear = (clear: number) => `
  float toLeaf = 1.0 / gl_FragCoord.w;${clear > 0 ? `
  if (toLeaf < ${clear.toFixed(2)} && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= smoothstep(${(clear * 0.5).toFixed(2)}, ${clear.toFixed(2)}, toLeaf)) discard;` : ''}`;

/** Each holds the light of the sky, upside down, with a spark from the sun. */
const BEADS = `
  if (uWet > 0.02 && toLeaf < 9.0) {
    vec2 bead = texels / 11.0;
    float dice = fenDice(floor(bead));
    if (dice > 0.74) {
      vec2 off = fract(bead) - 0.5;
      float size = (0.16 + 0.28 * fract(dice * 57.0)) * min(1.0, uWet * 1.6);
      float drop = smoothstep(size, size * 0.72, length(off)) * smoothstep(9.0, 5.0, toLeaf);
      vec3 lens = mix(uHaze * uNight * 0.95, outgoingLight * 0.7, smoothstep(-size, size, -off.y));
      lens += uSunLight * smoothstep(size * 0.42, 0.0, length(off - vec2(-0.3, -0.35) * size)) * 1.4;
      outgoingLight = mix(outgoingLight, lens, drop * 0.8);
    }
  }`;
