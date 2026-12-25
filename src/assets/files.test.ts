import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { forgetFile, readFile } from './files';

const URL_OF = './models/fern.glb';
const page = 'https://example.invalid/game/';
let kept: Map<string, Uint8Array<ArrayBuffer>>;
let asked: string[];

const bytes = (text: string) => new TextEncoder().encode(text);
const read = async (onData?: (loaded: number, total: number) => void) =>
  new TextDecoder().decode(await readFile(URL_OF, onData));
const version = (code: string) => vi.stubGlobal('gameFiles', { 'models/fern.glb': code });

beforeEach(() => {
  kept = new Map();
  asked = [];
  const full = (address: string) => new URL(address, page).href;
  const store = {
    match: async (address: string) => {
      const found = kept.get(full(address));
      return found && new Response(found);
    },
    put: async (address: string, response: Response) => {
      kept.set(full(address), new Uint8Array(await response.arrayBuffer()));
    },
    keys: async () => [...kept.keys()].map((url) => ({ url })),
    delete: async (address: string) => kept.delete(full(address)),
  };
  vi.stubGlobal('caches', { open: async () => store });
  vi.stubGlobal('location', { href: page });
  vi.stubGlobal('fetch', async (address: string) => {
    asked.push(address);
    return new Response(bytes(`contents of ${address}`));
  });
});
afterEach(() => vi.unstubAllGlobals());

it('fetches a file once, until its contents change', async () => {
  version('aaa');
  expect(await read()).toBe('contents of ./models/fern.glb?v=aaa');
  await vi.waitFor(() => expect(kept.size).toBe(1));
  expect(await read()).toBe('contents of ./models/fern.glb?v=aaa');
  expect(asked).toHaveLength(1);
  version('bbb');
  expect(await read()).toBe('contents of ./models/fern.glb?v=bbb');
  // The old one makes way for the new one.
  await vi.waitFor(() => expect([...kept.keys()]).toEqual([`${page}models/fern.glb?v=bbb`]));
  expect(asked).toHaveLength(2);
});

it('says how much has arrived, and hands over all of it', async () => {
  version('aaa');
  const seen: number[] = [];
  const text = await read((loaded) => seen.push(loaded));
  expect(seen.at(-1)).toBe(bytes(text).length);
});

it('works where nothing can be kept', async () => {
  version('aaa');
  vi.stubGlobal('caches', undefined);
  expect(await read()).toContain('fern');
  vi.stubGlobal('caches', { open: () => Promise.reject(new Error('Not allowed')) });
  expect(await read()).toContain('fern');
  expect(asked).toHaveLength(2);
});

it('never keeps a file that did not come, and can forget a bad one', async () => {
  version('aaa');
  await read();
  await vi.waitFor(() => expect(kept.size).toBe(1));
  await forgetFile(URL_OF);
  expect(kept.size).toBe(0);
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
  await expect(readFile(URL_OF)).rejects.toThrow('404');
  expect(kept.size).toBe(0);
});
