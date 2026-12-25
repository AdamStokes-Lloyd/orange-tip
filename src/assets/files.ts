// Fetches the models, pictures and sounds, and keeps them on the player's device.
// GitHub Pages marks every file as new with each upload, so without this a phone
// would fetch all of them again after every update to the game.

/** Written into the page by vite.config.ts: a short code that changes with a file's contents. */
interface Page {
  gameFiles?: Record<string, string>;
}

const STORE = 'orange-tip-files';

const versionOf = (url: string) => (globalThis as Page).gameFiles?.[url.replace(/^\.\//, '')];

/** Reads a file, from this device if it has the same version. `onData` hears how much has arrived. */
export async function readFile(
  url: string,
  onData?: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const version = versionOf(url);
  // Nothing is kept while the game is being worked on, as there is no list then.
  if (!version) return download(url, onData);
  const address = `${url}?v=${version}`;
  const store = await openStore();
  const kept = await store?.match(address).catch(() => undefined);
  if (kept) return kept.arrayBuffer();
  const bytes = await download(address, onData);
  if (store) void keep(store, address, bytes);
  return bytes;
}

/** Call when a file turned out to be no use, so that the next try fetches it afresh. */
export async function forgetFile(url: string): Promise<void> {
  const version = versionOf(url);
  if (!version) return;
  const store = await openStore();
  await store?.delete(`${url}?v=${version}`).catch(() => false);
}

/** Private browsing, or a page that is not secure, may have nowhere to keep things. */
async function openStore(): Promise<Cache | null> {
  try {
    return await globalThis.caches.open(STORE);
  } catch {
    return null;
  }
}

async function keep(store: Cache, address: string, bytes: ArrayBuffer) {
  try {
    await store.put(address, new Response(bytes));
    const { pathname, search } = new URL(address, globalThis.location.href);
    for (const { url } of await store.keys()) {
      const other = new URL(url);
      if (other.pathname === pathname && other.search !== search) await store.delete(url);
    }
  } catch {
    // The device is full, or will not keep it. It is fetched again next time.
  }
}

async function download(
  url: string,
  onData?: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`"${url}" answered ${response.status}`);
  if (!onData || !response.body) return response.arrayBuffer();
  const total = Number(response.headers.get('content-length')) || 0;
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onData(loaded, total);
  }
  const bytes = new Uint8Array(loaded);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes.buffer;
}
