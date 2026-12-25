// Turns the greens to rust and lays snow on whatever faces the sky. The same
// few numbers drive every plant, the ground and the distant trees, so a season
// passes over the whole clearing at once. In play they are all zero.

import type { IUniform, Material } from 'three';

export const seasonUniforms = {
  uAutumn: { value: 0 },
  uSnow: { value: 0 },
  uCold: { value: 0 },
};

/** A place with weather of its own can have its surfaces drawn another way. */
export interface Surface {
  /** Goes in front of the shader, and takes the place of the usual lines. */
  head: string;
  body: string;
  uniforms: Record<string, IUniform>;
}
let place: Surface | null = null;

/** Call before anything is built. Null for the usual seasons. */
export function setSurface(surface: Surface | null) {
  place = surface;
}

/**
 * Call straight after setting the material's own onBeforeCompile and cache key.
 * `far` is for the painted backdrop, which has no surface for snow to lie on.
 * `own` holds a plant to a season of its own.
 */
export function followSeasons(material: Material, far = false, own: Partial<typeof seasonUniforms> = {}) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  const near = far ? null : place;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, seasonUniforms, near?.uniforms, own);
    const at = far ? '#include <color_fragment>' : '#include <normal_fragment_maps>';
    shader.fragmentShader =
      'uniform float uAutumn;\nuniform float uSnow;\nuniform float uCold;\n' +
      (near?.head ?? '') +
      shader.fragmentShader.replace(at, `${at}\n${far ? BACKDROP : (near?.body ?? SURFACE)}`);
  };
  material.customProgramCacheKey = () => `${key}|season-${far ? 'far' : near ? 'own' : 'near'}`;
}

const BACKDROP = `
  if (uAutumn + uCold > 0.001) {
    float seasonLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(diffuseColor.rgb, seasonLum * vec3(1.85, 0.98, 0.26), uAutumn * 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, seasonLum * vec3(0.8, 0.88, 0.98) + vec3(0.1, 0.11, 0.13), uCold);
  }`;

const SURFACE = `
  if (uAutumn + uSnow > 0.001) {
    vec3 seasonAt = cameraPosition - vViewPosition * mat3(viewMatrix);
    float seasonPatch = 0.5 + 0.3 * sin(seasonAt.x * 1.7 + 1.4 * sin(seasonAt.z * 1.3))
      + 0.12 * sin(seasonAt.z * 5.3 - seasonAt.x * 3.8 + 2.0 * seasonAt.y)
      + 0.08 * sin(seasonAt.x * 17.0 + 3.0 * sin(seasonAt.z * 13.0));
    float seasonLum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    vec3 seasonDry = seasonLum * mix(vec3(1.75, 1.12, 0.4), vec3(2.1, 0.86, 0.3), seasonPatch);
    diffuseColor.rgb = mix(diffuseColor.rgb, seasonDry, uAutumn * 0.85);
    vec3 seasonUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    // Settles in patches that spread and join, and thaws the same way.
    float seasonSnow = smoothstep(seasonPatch * 0.8, seasonPatch * 0.8 + 0.16, uSnow)
      * smoothstep(-0.05, 0.5, abs(dot(normal, seasonUp)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.57, 0.68) * (0.86 + 0.8 * seasonLum), seasonSnow);
  }`;
