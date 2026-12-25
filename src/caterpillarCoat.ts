// Ages the skin of the Emperor Moth caterpillar. Its picture shows it fully grown,
// and the clear channel of that picture holds the order in which each part turns
// from black: the band low on each side first (1), the hoops and bristles never (0).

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
