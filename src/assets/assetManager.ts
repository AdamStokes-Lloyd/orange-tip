// Loads optional Blender .glb models declared in public/models/manifest.json
// and automatically normalises their height and ground pivot. If a model has no
// .glb configured (or fails to load), callers smoothly fall back to procedural meshes.

import { Box3, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { isStrideRig } from '../stride';
import { forgetFile, readFile } from './files';

export interface AssetManifestEntry {
  glb: string | null;
  targetHeight: number;
  yOffset?: number;
  rotationY?: number;
  /** Not needed to begin, so it is fetched once everything else has arrived. */
  later?: boolean;
}

interface AssetManifest {
  assets: Record<string, AssetManifestEntry>;
}

export interface AssetManager {
  /** Preload the .glb models that `wanted` names, except those marked for later. */
  loadManifest(
    wanted: ReadonlySet<string>,
    onProgress?: (fraction: number) => void,
    /** Called once every model has been asked for, so later downloads queue behind them. */
    onRequested?: () => void,
  ): Promise<void>;
  /** Fetches the models marked for later. Every call returns the one download. */
  loadLater(): Promise<void>;
  /**
   * Returns a cloned Group (authored scale for Stride, normalised otherwise) if a custom .glb is loaded for `key`,
   * or null so the caller uses its procedural low-poly fallback.
   */
  instantiate(key: string): Group | null;
  hasCustomModel(key: string): boolean;
}

/** Long enough for a phone to finish changing from Wi-Fi to mobile data. */
const RETRY_AFTER_MS = 800;

/** One hiccup should not leave the plain built-in models up for the whole visit. */
async function tryTwice<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    return load();
  }
}

/** Stop waiting once nothing at all has arrived for this long. */
const STALL_MS = 15000;

/**
 * Watches a group of downloads that share one connection. Data for any of them
 * keeps them all waiting, because a model with no data yet may only be queued
 * behind the others. When everything goes quiet, the unfinished ones fail.
 */
function createStallGuard() {
  const waiting = new Set<(error: Error) => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function alive() {
    clearTimeout(timer);
    if (waiting.size === 0) return;
    timer = setTimeout(() => {
      for (const fail of [...waiting]) {
        fail(new Error('The download stopped responding'));
      }
    }, STALL_MS);
  }

  function watch<T>(download: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      waiting.add(reject);
      alive();
      download.then(resolve, reject).finally(() => {
        waiting.delete(reject);
        alive();
      });
    });
  }

  return { alive, watch };
}

export function createAssetManager(
  manifestUrl = './models/manifest.json',
): AssetManager {
  const loader = new GLTFLoader();
  const prototypes = new Map<string, Group>();
  let later: [string, AssetManifestEntry][] = [];
  let laterDownload: Promise<void> | null = null;

  async function loadManifest(
    wanted: ReadonlySet<string>,
    onProgress?: (fraction: number) => void,
    onRequested?: () => void,
  ): Promise<void> {
    const guard = createStallGuard();
    let manifest: AssetManifest;
    try {
      const loaded = await guard.watch(
        // The finished game carries the list with it. While working on it, always check for a newer one.
        tryTwice(async () => {
          const { gameModels } = globalThis as { gameModels?: AssetManifest };
          if (gameModels) return gameModels;
          const response = await fetch(manifestUrl, { cache: 'no-cache' });
          if (!response.ok) throw new Error(`The model list answered ${response.status}`);
          return (await response.json()) as AssetManifest;
        }),
      );
      manifest = loaded;
    } catch {
      // Running offline or manifest unavailable — procedural fallbacks handle everything.
      return;
    }

    const entries = Object.entries(manifest.assets ?? {}).filter(
      ([key, entry]) => entry.glb && wanted.has(key),
    );
    later = entries.filter(([, entry]) => entry.later);
    const downloads = download(
      entries.filter(([, entry]) => !entry.later),
      guard,
      onProgress,
    );
    onRequested?.();
    await downloads;
  }

  async function download(
    entries: [string, AssetManifestEntry][],
    guard: ReturnType<typeof createStallGuard>,
    onProgress?: (fraction: number) => void,
  ): Promise<void> {
    const done = entries.map(() => 0);
    function report(index: number, fraction: number) {
      done[index] = Math.max(done[index], fraction);
      onProgress?.(done.reduce((sum, value) => sum + value, 0) / done.length);
    }
    const downloads = entries.map(async ([key, entry], index) => {
      try {
        const gltf = await guard.watch(
          tryTwice(async () => {
            try {
              const bytes = await readFile(entry.glb!, (loaded, total) => {
                guard.alive();
                // Compressed responses can hold more bytes than their stated total.
                if (total > 0) report(index, Math.min(0.95, loaded / total));
              });
              return await loader.parseAsync(bytes, '');
            } catch (error) {
              await forgetFile(entry.glb!);
              throw error;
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
    });
    await Promise.all(downloads);
  }

  return {
    loadManifest,
    loadLater() {
      laterDownload ??= download(later, createStallGuard());
      return laterDownload;
    },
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
