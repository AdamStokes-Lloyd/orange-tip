import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createFullscreen } from './fullscreen';

let media: string[];
let saved: Map<string, string>;
let page: { requestFullscreen?: ReturnType<typeof vi.fn> };
let doc: { documentElement: typeof page; fullscreenEnabled?: boolean; fullscreenElement: unknown } & Record<string, unknown>;

beforeEach(() => {
  media = ['(pointer: coarse)'];
  saved = new Map();
  page = { requestFullscreen: vi.fn(async () => void (doc.fullscreenElement = page)) };
  doc = {
    documentElement: page,
    fullscreenEnabled: true,
    fullscreenElement: null,
    exitFullscreen: vi.fn(async () => void (doc.fullscreenElement = null)),
    addEventListener: vi.fn(),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', { userAgent: 'Android' });
  vi.stubGlobal('window', {
    matchMedia: (query: string) => ({ matches: media.includes(query) }),
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

it('fills a phone on the first tap, and leaves the player to it after that', async () => {
  const screen = createFullscreen(() => {});
  screen.enterOnce();
  expect(screen.isOn()).toBe(true);
  // Swiped away. Starting again must not drag them back.
  doc.fullscreenElement = null;
  screen.enterOnce();
  expect(page.requestFullscreen).toHaveBeenCalledTimes(1);
});

it('remembers being turned off', () => {
  createFullscreen(() => {}).toggle();
  createFullscreen(() => {}).toggle();
  expect(saved.get('orange-tip.fullscreen')).toBe('off');
  doc.fullscreenElement = null;
  page.requestFullscreen!.mockClear();
  createFullscreen(() => {}).enterOnce();
  expect(page.requestFullscreen).not.toHaveBeenCalled();
});

it('leaves desktop windows and the installed game alone', () => {
  media = [];
  createFullscreen(() => {}).enterOnce();
  media = ['(pointer: coarse)', '(display-mode: fullscreen)'];
  const installed = createFullscreen(() => {});
  installed.enterOnce();
  expect(installed.kind).toBe('none');
  expect(page.requestFullscreen).not.toHaveBeenCalled();
});

it('points an iPhone to its Home Screen instead', () => {
  delete page.requestFullscreen;
  doc.fullscreenEnabled = undefined;
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' });
  const screen = createFullscreen(() => {});
  screen.enterOnce();
  screen.toggle();
  expect(screen.kind).toBe('home-screen');
});
