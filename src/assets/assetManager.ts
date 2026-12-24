// Loads optional Blender .glb models declared in public/models/manifest.json
// and automatically normalises their height and ground pivot. If a model has no
// .glb configured (or fails to load), callers smoothly fall back to procedural meshes.

import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { isStrideRig } from '../stride';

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
  loadManifest(onProgress?: (fraction: number) => void): Promise<void>;
  /**
   * Returns a cloned Group (authored scale for Stride, normalised otherwise) if a custom .glb is loaded for `key`,
   * or null so the caller uses its procedural low-poly fallback.
   */
  instantiate(key: string): Group | null;
  hasCustomModel(key: string): boolean;
}

/**
 * Give up on a model after this long with no new data. A slow download that
 * keeps moving is never cut off; one that stops falls back to the built-in model.
 */
const STALL_MS = 15000;

/** Rejects once `start` has gone STALL_MS without calling its `alive` callback. */
function withStallLimit<T>(
  start: (alive: () => void) => Promise<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () => reject(new Error('The download stopped responding')),
        STALL_MS,
      );
    };
    alive();
    start(alive)
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

export function createAssetManager(
  manifestUrl = './models/manifest.json',
): AssetManager {
  const loader = new GLTFLoader();
  const prototypes = new Map<string, Group>();

  async function loadManifest(
    onProgress?: (fraction: number) => void,
  ): Promise<void> {
    let manifest: AssetManifest;
    try {
      const loaded = await withStallLimit(async () => {
        const response = await fetch(manifestUrl);
        return response.ok ? ((await response.json()) as AssetManifest) : null;
      });
      if (!loaded) return;
      manifest = loaded;
    } catch {
      // Running offline or manifest unavailable — procedural fallbacks handle everything.
      return;
    }

    const entries = Object.entries(manifest.assets ?? {}).filter(
      ([, entry]) => entry.glb,
    );
    const done = entries.map(() => 0);
    function report(index: number, fraction: number) {
      done[index] = Math.max(done[index], fraction);
      onProgress?.(done.reduce((sum, value) => sum + value, 0) / done.length);
    }
    await Promise.all(
      entries.map(async ([key, entry], index) => {
        try {
          const gltf = await withStallLimit((alive) =>
            loader.loadAsync(entry.glb!, (event) => {
              alive();
              // Compressed responses can report more bytes than their stated total.
              if (event.lengthComputable) {
                report(index, Math.min(0.95, event.loaded / event.total));
              }
            }),
          );
          gltf.scene.animations = gltf.animations;
          const normalised = normaliseModel(gltf.scene, entry);
          prototypes.set(key, normalised);
        } catch (error) {
          console.warn(
            `[AssetManager] Could not load "${entry.glb}" for "${key}"; using procedural fallback.`,
            error,
          );
        }
        report(index, 1);
      }),
    );
  }

  return {
    loadManifest,
    instantiate(key) {
      const proto = prototypes.get(key);
      if (!proto) return null;
      // Bone references must point into the new instance, never the prototype.
      return cloneSkeleton(proto) as Group;
    },
    hasCustomModel(key) {
      return prototypes.has(key);
    },
  };
}

function normaliseModel(root: Group, entry: AssetManifestEntry): Group {
  root.traverse((obj) => {
    if (obj instanceof Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // First Light plants have an authored crown origin and unit-length pod
  // arms. Bounding-box centring would shift their stems off their colliders.
  if (isStrideRig(root) || root.children.some(child => child.userData.firstLight)) return root;

  const wrapper = new Group();
  wrapper.add(root);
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
