import {
  Color,
  DodecahedronGeometry,
  DoubleSide,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  Sphere,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import type { SeasonLook } from './game/seasons';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import { followSeasons } from './seasonShade';

const shrubs = ['Hawthorn', 'Bramble', 'Bilberry', 'Thicket'];
const parts = ['Wood', 'Leaves', 'Flowers', 'Fruit'] as const;

// Seen across the clearing the haze would hide the hedge completely, and leave
// the pale rim of the ground against the darker painted woods. It never quite does.
const MOST_HAZE = 0.72;

/** Call before followSeasons, which keeps what is already here. */
function showThroughHaze(material: MeshLambertMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor,
          min(smoothstep(fogNear, fogFar, vFogDepth), ${MOST_HAZE}));
      #endif`,
    );
  };
  material.customProgramCacheKey = () => 'hedge';
}

/** Keep the original low-poly boundary if the optional model didn't load. */
export function addHedgerow(
  scene: Scene,
  layout: WorldLayout,
  assets?: AssetManager,
  /** Scattered scrub with a wide view between, instead of a wood's edge. */
  open = false,
) {
  const model = assets?.instantiate('habitat.hedgerow');
  const sources = shrubs.map((name) =>
    parts.slice(0, name === 'Thicket' ? 2 : 4).map((part) => {
      const mesh = model?.getObjectByName(name + part);
      return mesh instanceof Mesh && mesh.geometry.index ? mesh : null;
    }),
  );
  const surface = sources[0][1]?.material;
  const atlas = surface instanceof MeshStandardMaterial ? surface.map : null;
  const authored = !!atlas && sources.every((group) => group.every(Boolean));
  const random = mulberry32(layout.seed ^ 0x75a3);
  const dummy = new Object3D();
  const groups = Array.from({ length: authored ? shrubs.length : 1 }, () => ({
    plants: [] as { matrix: Matrix4; bounds: Sphere; tint: Color }[],
    meshes: [] as InstancedMesh[],
    last: [] as number[],
  }));
  function place(
    group: (typeof groups)[number],
    x: number,
    z: number,
    rotation: number,
    width: number,
    height: number,
    shade = 1,
  ) {
    dummy.position.set(x, authored ? 0 : 0.45, z);
    dummy.rotation.y = rotation;
    dummy.scale.set(width, height, width);
    dummy.updateMatrix();
    const light = shade * (0.8 + random() * 0.2);
    group.plants.push({
      matrix: dummy.matrix.clone(),
      bounds: new Sphere(new Vector3(x, 0.9 * height, z), Math.hypot(1.15 * width, 1.2 * height)),
      tint: authored
        ? new Color(light * (0.79 + random() * 0.21), light, light * (0.75 + random() * 0.25))
        : new Color(0xffffff),
    });
  }

  for (const [i, b] of layout.bushes.entries()) {
    if (open && i % 3) continue;
    const group = authored ? groups[Math.floor(random() * 3)] : groups[0];
    place(group, b.x, b.z, b.rotation, b.scaleXZ, b.scaleY);
  }
  if (authored && !open) {
    // Scenery beyond the colliders, just inside the painted tree line.
    for (let i = 0; i < 40; i++) {
      const angle = ((i + random() * 0.54) * 2 * Math.PI) / 40;
      const distance = layout.gladeRadius + 5.1 + random() * 1.1;
      place(
        groups[3],
        Math.cos(angle) * distance,
        Math.sin(angle) * distance,
        random() * Math.PI * 2,
        2.05 + random() * 0.44,
        1.08 + random() * 1.26,
        0.63,
      );
    }
  }

  const wood = new MeshLambertMaterial({
    color: authored ? 0xffffff : 0x2a572b,
    vertexColors: authored,
    flatShading: !authored,
  });
  showThroughHaze(wood);
  followSeasons(wood);
  const leaves = new MeshLambertMaterial({
    map: atlas,
    vertexColors: true,
    side: DoubleSide,
    alphaTest: 0.39,
  });
  // Keep red haws and dark blackberries distinct as the foliage turns.
  const fruit = leaves.clone();
  showThroughHaze(leaves);
  showThroughHaze(fruit);
  followSeasons(leaves);
  const fallback = authored ? null : new DodecahedronGeometry(1.15, 0);
  for (const [i, group] of groups.entries()) {
    for (const [j, part] of parts.entries()) {
      if (fallback ? j !== 0 : !sources[i][j]) continue;
      // Each world owns its draw ranges. Never shorten a cached prototype.
      const geometry = fallback ?? sources[i][j]!.geometry.clone();
      const material = part === 'Wood' ? wood : part === 'Fruit' ? fruit : leaves;
      const mesh = new InstancedMesh(geometry, material, group.plants.length);
      mesh.name = fallback ? 'Boundary bushes' : shrubs[i] + part;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      group.meshes.push(mesh);
      scene.add(mesh);
    }
  }

  const frustum = new Frustum();
  const clip = new Matrix4();
  function focus(camera?: PerspectiveCamera) {
    if (camera) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
    }
    for (const { plants, meshes, last } of groups) {
      let count = 0;
      let changed = false;
      for (let i = 0; i < plants.length; i++) {
        const { matrix, bounds, tint } = plants[i];
        if (camera && !frustum.intersectsSphere(bounds)) continue;
        if (last[count] !== i) {
          for (const mesh of meshes) {
            mesh.setMatrixAt(count, matrix);
            mesh.setColorAt(count, tint);
          }
          last[count] = i;
          changed = true;
        }
        count++;
      }
      for (const mesh of meshes) {
        mesh.count = count;
        if (changed) {
          mesh.instanceMatrix.needsUpdate = true;
          mesh.instanceColor!.needsUpdate = true;
        }
      }
    }
  }

  // The exporter shuffles each layer in whole sprays of four triangles.
  function show(mesh: InstancedMesh, fraction: number) {
    const count = Math.round((mesh.geometry.index!.count / 12) * fraction) * 12;
    mesh.geometry.setDrawRange(0, count);
    mesh.visible = count > 0;
  }
  function setSeason(look: Readonly<SeasonLook> | null) {
    if (fallback) return;
    const growth = look?.growth ?? 1;
    const autumn = look?.autumn ?? 0;
    for (const { meshes } of groups) {
      show(meshes[1], growth);
      if (meshes.length === 2) continue;
      show(meshes[2], growth * growth * (1 - autumn));
      show(
        meshes[3],
        look && (look.season === 'summer' || look.season === 'autumn')
          ? autumn * (1 - look.cold)
          : 0,
      );
    }
  }
  focus();
  setSeason(null);
  return {
    focus,
    setSeason,
    dispose() {
      for (const { meshes } of groups) {
        for (const mesh of meshes) {
          scene.remove(mesh);
          mesh.dispose();
          mesh.geometry.dispose();
        }
      }
      wood.dispose();
      leaves.dispose();
      fruit.dispose();
    },
  };
}
