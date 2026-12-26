// The player's own photos, one of each stage of each species. They are kept in
// this browser's database, on this device, and never sent anywhere.

import type { Stage } from './data/levels';
import { isDay } from './progress';

export interface Photo {
  levelId: string;
  stage: Stage;
  /** YYYY-MM-DD */
  takenOn: string;
  image: Blob;
}

export interface PhotoAlbum {
  /** Resolves once earlier photos are ready, or straight away if there can be none. */
  readonly ready: Promise<void>;
  get(levelId: string, stage: Stage): Photo | undefined;
  /** An address an <img> can show. */
  address(photo: Photo): string;
  /** Takes the place of any earlier photo. False if it will not outlast this visit. */
  keep(photo: Photo): Promise<boolean>;
}

const STORE = 'photos';

/** Plain bytes, as iPhones have lost pictures stored as Blobs. */
interface Row {
  levelId: string;
  stage: Stage;
  takenOn: string;
  type: string;
  bytes: ArrayBuffer;
}

export function createPhotoAlbum(): PhotoAlbum {
  const album = new Map<string, Photo>();
  const addresses = new WeakMap<Photo, string>();
  const name = (levelId: string, stage: Stage) => `${levelId}/${stage}`;
  const database = openDatabase();

  const ready = database
    .then((db) => (db ? answer(db.transaction(STORE).objectStore(STORE).getAll()) : []))
    .then((rows: unknown[]) => {
      // One damaged photo must not take the others with it.
      for (const { levelId, stage, takenOn, type, bytes } of rows.filter(isRow)) {
        const key = name(levelId, stage);
        // One taken while these were loading is newer.
        if (album.has(key)) continue;
        album.set(key, { levelId, stage, takenOn, image: new Blob([bytes], { type }) });
      }
    })
    .catch((error: unknown) => console.warn('[Photos] Could not read the album.', error));

  return {
    ready,
    get: (levelId, stage) => album.get(name(levelId, stage)),
    address(photo) {
      let address = addresses.get(photo);
      if (!address) addresses.set(photo, (address = URL.createObjectURL(photo.image)));
      return address;
    },
    async keep(photo) {
      const { levelId, stage, takenOn, image } = photo;
      const old = album.get(name(levelId, stage));
      const address = old && addresses.get(old);
      if (address) URL.revokeObjectURL(address);
      album.set(name(levelId, stage), photo);
      try {
        const db = await database;
        if (!db) return false;
        const row: Row = {
          levelId,
          stage,
          takenOn,
          type: image.type,
          bytes: await image.arrayBuffer(),
        };
        const change = db.transaction(STORE, 'readwrite');
        const written = new Promise<void>((resolve, reject) => {
          change.oncomplete = () => resolve();
          change.onerror = change.onabort = () => reject(change.error);
        });
        change.objectStore(STORE).put(row, name(levelId, stage));
        await written;
        // Asks the browser not to clear the album when space runs short.
        void navigator.storage?.persist?.().catch(() => {});
        return true;
      } catch (error) {
        console.warn('[Photos] Could not save the photo.', error);
        return false;
      }
    },
  };
}

function isRow(row: unknown): row is Row {
  const { levelId, stage, takenOn, type, bytes } = (row ?? {}) as Partial<Row>;
  return (
    typeof levelId === 'string' &&
    (stage === 'caterpillar' || stage === 'adult') &&
    isDay(takenOn) &&
    typeof type === 'string' &&
    bytes instanceof ArrayBuffer &&
    bytes.byteLength > 0
  );
}

/** Null where there is no database, as in some private windows. */
async function openDatabase(): Promise<IDBDatabase | null> {
  try {
    const request = indexedDB.open('orange-tip', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    return await answer(request);
  } catch (error) {
    console.warn('[Photos] No album in this browser.', error);
    return null;
  }
}

function answer<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
