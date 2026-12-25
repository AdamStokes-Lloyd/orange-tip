// Lets small plants appear grain by grain in the distance, rather than spring up
// in front of the player. Which grains are drawn is a fine fixed pattern on the
// screen, so nothing has to be sorted or blended.

import { InstancedBufferAttribute, type InstancedMesh, type Material } from 'three';

/** Call after the material's own onBeforeCompile and cache key are set. */
export function fadeIn(material: Material) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader =
      'attribute float instanceShown;\nvarying float vShown;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vShown = instanceShown;');
    shader.fragmentShader =
      'varying float vShown;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
  if (vShown < 0.99 && vShown <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`,
      );
  };
  material.customProgramCacheKey = () => `${key}|fade-in`;
}

/** How much of each copy is drawn, from none (0) to all (1). Needed by every mesh with such a material. */
export function shownOf(mesh: InstancedMesh): InstancedBufferAttribute {
  const shown = new InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count).fill(1), 1);
  mesh.geometry.setAttribute('instanceShown', shown);
  return shown;
}
