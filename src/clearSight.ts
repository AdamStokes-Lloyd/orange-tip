// Milk-parsley is tall and bushy, and the camera trails some way behind the
// caterpillar. Whatever stands between the two thins out round the line of sight,
// so that the caterpillar, and a spider in front of it, can always be seen.

import { type Material, type Vector3, Vector4 } from 'three';

/** Where the caterpillar is. The last number is 1 while it needs to be seen, and 0 otherwise. */
const keep = { value: new Vector4() };

/** Call once a frame, with nothing when there is no caterpillar. */
export function keepInSight(at?: Readonly<Vector3>) {
  if (at) keep.value.set(at.x, at.y + 0.25, at.z, 1);
  else keep.value.w = 0;
}

/** Call after the material's own onBeforeCompile and cache key are set. */
export function clearSight(material: Material) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.uKeep = keep;
    shader.fragmentShader =
      'uniform vec4 uKeep;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
  if (uKeep.w > 0.5) {
    vec3 sightTo = (viewMatrix * vec4(uKeep.xyz, 1.0)).xyz;
    float sightLong = length(sightTo);
    float sightAlong = dot(-vViewPosition, sightTo / sightLong);
    float sightOff = length(-vViewPosition - sightTo / sightLong * sightAlong);
    // A cone from the lens, as wide as the caterpillar at its far end.
    float sightWide = 0.25 + 0.65 * sightAlong / sightLong;
    float sightKept = max(smoothstep(sightWide * 0.6, sightWide, sightOff), smoothstep(sightLong - 0.75, sightLong - 0.45, sightAlong));
    // Never quite all of it, so that the plant can still be made out.
    if (max(sightKept, 0.16) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
  }`,
      );
  };
  material.customProgramCacheKey = () => `${key}|clear-sight`;
}
