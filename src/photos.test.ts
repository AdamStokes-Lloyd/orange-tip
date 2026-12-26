import { afterEach, expect, it, vi } from 'vitest';
import { createPhotoAlbum } from './photos';

/** A database that holds these rows, and says so a moment later, as a real one does. */
function storing(rows: unknown[]) {
  const later = (result: unknown) => {
    const request = { result } as { result: unknown; onsuccess?: () => void };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  };
  const db = { transaction: () => ({ objectStore: () => ({ getAll: () => later(rows) }) }) };
  vi.stubGlobal('indexedDB', { open: () => later(db) });
}
afterEach(() => vi.unstubAllGlobals());

it('shows every good photo, whatever has happened to the others', async () => {
  const bytes = new Uint8Array([1, 2, 3]).buffer;
  const good = { levelId: 'orange_tip', stage: 'adult', takenOn: '2026-12-25', type: 'image/jpeg', bytes };
  storing([
    null,
    { ...good, stage: 'caterpillar', takenOn: null },
    { ...good, levelId: 'swallowtail', bytes: null },
    { ...good, levelId: 'marbled_white', type: { toString: null } },
    { ...good, levelId: 'emperor_moth', bytes: new ArrayBuffer(0) },
    good,
  ]);
  const album = createPhotoAlbum();
  await album.ready;
  expect(album.get('orange_tip', 'adult')?.image.size).toBe(3);
  expect(album.get('orange_tip', 'caterpillar')).toBeUndefined();
  expect(album.get('swallowtail', 'adult')).toBeUndefined();
  expect(album.get('emperor_moth', 'adult')).toBeUndefined();
});
