// Recolours the Orange-tip caterpillar as a young Emperor Moth until that has a
// model of its own: black at first with a band of orange, and later bright green
// with black hoops and rows of coloured warts.

import { Mesh, type Material, type Object3D } from 'three';

export interface Coat {
  /** From newly hatched (0) to fully grown (1). */
  setAge(age: number): void;
  dispose(): void;
}

const PAINT = `
  {
    // The model lies along z, from its head at -0.19 to its tail at 1.96.
    float ring = fract((vCoat.z + 0.06) / 0.172);
    float inRing = 1.0 - smoothstep(0.13, 0.2, abs(ring - 0.5));
    float round = atan(vCoat.x, vCoat.y - 0.2) / 0.7854;
    float wart = length(vec2(fract(round + 0.5) - 0.5, (ring - 0.5) * 1.35));
    float body = smoothstep(0.0, 0.05, vCoat.z);
    float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    float relief = 0.62 + 0.75 * grey;
    vec3 green = mix(vec3(0.2, 0.42, 0.06), vec3(0.36, 0.62, 0.1), smoothstep(0.05, 0.35, vCoat.y)) * relief;
    vec3 black = vec3(0.022, 0.024, 0.02) * relief;
    // The black draws back to the hoops as it grows.
    float hoop = mix(1.0, inRing, smoothstep(0.3, 0.72, uAge + 0.12 * sin(vCoat.z * 9.0)));
    // The head stays black until its last skins.
    vec3 coat = mix(green, black, mix(1.0 - smoothstep(0.55, 0.9, uAge), hoop, body));
    float side = 1.0 - smoothstep(0.03, 0.07, abs(vCoat.y - 0.17));
    coat = mix(coat, vec3(0.78, 0.26, 0.02) * relief, side * body * (1.0 - smoothstep(0.35, 0.6, uAge)) * smoothstep(0.08, 0.2, uAge));
    vec3 spot = mix(vec3(0.95, 0.6, 0.05), vec3(0.86, 0.22, 0.24), step(0.5, fract(round * 0.5 + 0.25)));
    coat = mix(coat, spot, (1.0 - smoothstep(0.13, 0.19, wart)) * body * smoothstep(0.02, 0.09, vCoat.y));
    diffuseColor.rgb = coat;
  }`;

export function wearEmperorCoat(model: Object3D): Coat {
  const age = { value: 0 };
  const made: Material[] = [];
  model.traverse((object) => {
    if (!(object instanceof Mesh) || Array.isArray(object.material)) return;
    const material: Material = object.material.clone();
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uAge = age;
      shader.vertexShader =
        'varying vec3 vCoat;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCoat = position;');
      shader.fragmentShader =
        'varying vec3 vCoat;\nuniform float uAge;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`);
    };
    material.customProgramCacheKey = () => 'emperor-coat';
    object.material = material;
    made.push(material);
  });
  return {
    setAge(next) {
      age.value = next;
    },
    dispose() {
      for (const material of made) material.dispose();
    },
  };
}
