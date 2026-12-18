// Loads optional Blender .glb models declared in public/models/manifest.json
// and automatically normalises their height and ground pivot. If a model has no
// .glb configured (or fails to load), callers smoothly fall back to procedural meshes.

import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface AssetManifestEntry {
  glb: string | null;
  targetHeight: number;
  yOffset?: number;
  rotationY?: number;
}

interface AssetManifest {
  assets: Record<string, AssetManifestEntry>;
}

export interface AssetManager {
  /** Preload any configured .glb models listed in manifest.json. */
  loadManifest(): Promise<void>;
  /**
   * Returns a cloned, height-normalised Group if a custom .glb is loaded for `key`,
   * or null so the caller uses its procedural low-poly fallback.
   */
  instantiate(key: string): Group | null;
  hasCustomModel(key: string): boolean;
}

export function createAssetManager(
  manifestUrl = './models/manifest.json',
): AssetManager {
  const loader = new GLTFLoader();
  const prototypes = new Map<string, Group>();

  async function loadManifest(): Promise<void> {
    let manifest: AssetManifest;
    try {
      const response = await fetch(manifestUrl);
      if (!response.ok) return;
      manifest = (await response.json()) as AssetManifest;
    } catch {
      // Running offline or manifest unavailable — procedural fallbacks handle everything.
      return;
    }

    const entries = Object.entries(manifest.assets ?? {});
    await Promise.all(
      entries.map(async ([key, entry]) => {
        if (!entry.glb) return;
        try {
          const gltf = await loader.loadAsync(entry.glb);
          const normalised = normaliseModel(gltf.scene, entry);
          prototypes.set(key, normalised);
        } catch (error) {
          console.warn(
            `[AssetManager] Could not load "${entry.glb}" for "${key}"; using procedural fallback.`,
            error,
          );
        }
      }),
    );
  }

  return {
    loadManifest,
    instantiate(key) {
      const proto = prototypes.get(key);
      return proto ? proto.clone(true) : null;
    },
    hasCustomModel(key) {
      return prototypes.has(key);
    },
  };
}

function normaliseModel(root: Group, entry: AssetManifestEntry): Group {
  const wrapper = new Group();
  wrapper.add(root);

  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const box = new Box3().setFromObject(root);
  if (box.isEmpty()) return wrapper;
  const size = new Vector3();
  const centre = new Vector3();
  box.getSize(size);
  box.getCenter(centre);

  const height = Math.max(0.001, size.y);
  const scale = entry.targetHeight / height;
  root.scale.multiplyScalar(scale);

  // Re-measure after scaling so the base sits cleanly on y = 0 and centred on X/Z.
  box.setFromObject(root);
  box.getCenter(centre);
  root.position.set(
    root.position.x - centre.x,
    root.position.y - box.min.y + (entry.yOffset ?? 0),
    root.position.z - centre.z,
  );

  if (entry.rotationY) {
    wrapper.rotation.y = entry.rotationY;
  }

  return wrapper;
}
