// The skins of the two caterpillars whose colours change as they grow.
//
// The Emperor Moth's picture shows it fully grown, and the clear channel of that
// picture holds the order in which each part turns from black: the band low on
// each side first (1), the hoops and bristles never (0).
//
// The Swallowtail's picture holds two whole coats, one above the other. At each
// moult the old one splits along the back and slides off over the tail.

import { Mesh, MeshStandardMaterial, type Object3D } from 'three';

export interface Coat {
  /** From newly hatched (0) to fully grown (1). */
  setAge(age: number): void;
  dispose(): void;
}

const PAINT = `
  {
    float order = sampledDiffuseColor.a;
    float due = 1.02 - uAge;
    float turned = smoothstep(due, due + 0.09, order);
    vec3 grown = diffuseColor.rgb;
    // The band is orange until the green has spread to meet it.
    float band = smoothstep(0.7, 0.8, order) * step(grown.r, grown.g);
    float lit = 0.55 + 0.75 * grown.g;
    grown = mix(grown, vec3(0.86, 0.25, 0.015) * lit, band * (1.0 - smoothstep(0.4, 0.68, uAge)));
    vec3 black = vec3(0.015, 0.017, 0.014) * (0.55 + 1.5 * diffuseColor.g);
    diffuseColor.rgb = mix(black, grown, turned);
  }`;

/** Null for a caterpillar with no such skin. */
export function wearEmperorCoat(model: Object3D): Coat | null {
  const age = { value: 0 };
  const made: MeshStandardMaterial[] = [];
  model.traverse((object) => {
    if (!(object instanceof Mesh) || object.material.name !== 'EmperorLarva') return;
    const material = (object.material as MeshStandardMaterial).clone();
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uAge = age;
      shader.fragmentShader =
        'uniform float uAge;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`);
    };
    material.customProgramCacheKey = () => 'emperor-coat';
    object.material = material;
    made.push(material);
  });
  if (!made.length) return null;
  return {
    setAge(next) {
      age.value = next;
    },
    dispose() {
      for (const material of made) material.dispose();
    },
  };
}

export interface Skins {
  /** Time passes, in this instar. True at the moment an old skin comes right off. */
  wear(dt: number, instar: number): boolean;
  dispose(): void;
}

/** The first instar in the green coat. */
const GREEN_FROM = 4;
/** Seconds for an old skin to slide off, and for the new one to dry. */
const SLIDE = 1.25;
const DRIES = 2.6;

/**
 * uSlide runs from 0 to 1 as the old skin goes, and stays at 1 between moults.
 * vBehind is how far this point is behind the edge of the old skin: above 0 it
 * is still covered. The body is about 1 long in the same measure, head to tail.
 */
const SHARED = `
  uniform float uSlide;
  uniform float uOldBlack;
  varying float vBehind;
  float slideEdge() { return mix(-0.26, 1.12, uSlide); }
`;

const SHAPE = `
  {
    float along = (position.z + 0.2) / 2.2;
    // It opens along the middle of the back first, a little way ahead of the rest.
    float seam = (1.0 - smoothstep(0.0, 0.12, abs(position.x))) * smoothstep(0.24, 0.36, position.y);
    vBehind = along - slideEdge() - 0.24 * seam;
    float covered = uSlide < 1.0 ? step(0.0, vBehind) : 0.0;

    // The bristles belong to the black coat. Under the green one they are drawn right in,
    // and they fold flat as a loose skin starts to slide.
    float bristle = step(0.947, uv.x) * step(uv.y, 0.557);
    float black = mix(uNewBlack, uOldBlack * (1.0 - smoothstep(0.08, 0.35, uSlide)), covered);
    vec2 middle = vec2(0.0, 0.215);
    transformed.xy = mix(transformed.xy, middle + (transformed.xy - middle) * 0.6, bristle * (1.0 - black));

    if (uSlide < 1.0) {
      // The old skin rides up in a roll at its edge, which thickens as more of it gathers.
      float roll = smoothstep(-0.035, 0.008, vBehind) * exp(-max(vBehind, 0.0) * 17.0);
      float gathered = smoothstep(0.02, 0.5, uSlide);
      transformed += objectNormal * (0.008 * covered + 0.042 * roll * gathered) * (1.0 - bristle);
    }
  }`;

/** The body fills the picture from its tail (0) to its neck (this). */
const NECK = '0.7755';

const COLOUR = `
  float oldSkin = 0.0;
  {
    // Half a picture away is the other coat.
    vec3 coat = texture2D(map, vMapUv - vec2(0.0, 0.5 * uNewBlack)).rgb;
    // New skin is paler, until it has dried.
    coat = mix(coat, coat * 1.22 + vec3(0.02, 0.03, 0.012), uWet);
    if (uSlide < 1.0) {
      vec2 at = vMapUv - vec2(0.0, 0.5 * uOldBlack);
      // What is left of the old skin is pushed together towards the tail.
      float left = clamp(1.0 - slideEdge(), 0.16, 1.0);
      float place = at.x / ${NECK};
      if (place < 1.0) at.x = ${NECK} * min(0.995, place / left);
      vec3 old = texture2D(map, at).rgb;
      float gathered = 1.0 - left;
      old *= 1.0 - 0.6 * gathered * (0.5 + 0.5 * sin(place / left * 150.0 + 2.0 * sin(vMapUv.y * 44.0)));
      float ragged = vBehind + 0.007 * sin(vMapUv.y * 71.0) + 0.005 * sin(vMapUv.y * 163.0 + 1.0);
      oldSkin = smoothstep(0.0, 0.005, ragged);
      // Its rim is dry and pale, with a shadow on the fresh skin in front.
      old = mix(old + vec3(0.13, 0.11, 0.08), old, smoothstep(0.004, 0.028, ragged));
      coat *= 1.0 - 0.5 * smoothstep(-0.05, 0.0, ragged);
      coat = mix(coat, old, oldSkin);
    }
    diffuseColor.rgb *= coat;
  }`;

/** The black coat is as dull as a dropping. New skin is wet. */
const SHEEN = `
  roughnessFactor = mix(mix(0.62, 0.94, uNewBlack), 0.24, uWet);
  roughnessFactor = mix(roughnessFactor, 0.95, oldSkin);`;

/** Null for a caterpillar with no such skin. */
export function wearSwallowtailCoats(model: Object3D): Skins | null {
  const uniforms = {
    uSlide: { value: 1 },
    uWet: { value: 0 },
    uOldBlack: { value: 1 },
    uNewBlack: { value: 1 },
  };
  const made: MeshStandardMaterial[] = [];
  model.traverse((object) => {
    if (!(object instanceof Mesh) || object.material.name !== 'SwallowtailLarva') return;
    const material = (object.material as MeshStandardMaterial).clone();
    // Seen from behind, the hoops are close together and would blur into one colour.
    if (material.map) material.map.anisotropy = 4;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        `uniform float uNewBlack;\n${SHARED}` +
        shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHAPE}`);
      shader.fragmentShader =
        `uniform float uNewBlack;\nuniform float uWet;\n${SHARED}` +
        shader.fragmentShader
          .replace('#include <map_fragment>', COLOUR)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${SHEEN}`);
    };
    material.customProgramCacheKey = () => 'swallowtail-coats';
    object.material = material;
    made.push(material);
  });
  if (!made.length) return null;

  let worn = 1;
  let since = Infinity;
  const black = (instar: number) => Number(instar < GREEN_FROM);
  return {
    wear(dt, instar) {
      const before = since;
      since += dt;
      if (instar > worn) {
        uniforms.uOldBlack.value = black(worn);
        since = 0;
      } else if (instar < worn) {
        // A new life has begun.
        since = Infinity;
      }
      worn = instar;
      uniforms.uNewBlack.value = black(instar);
      const t = Math.min(1, since / SLIDE);
      uniforms.uSlide.value = t * t * (3 - 2 * t);
      uniforms.uWet.value = 1 - Math.min(1, Math.max(0, since - SLIDE) / DRIES);
      return before < SLIDE && since >= SLIDE && since < Infinity;
    },
    dispose() {
      for (const material of made) material.dispose();
    },
  };
}
