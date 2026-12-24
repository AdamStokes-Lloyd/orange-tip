// Full screen on phones. A browser only allows it from a tap, so it goes along
// with the first Begin. iPhones don't offer it to web pages at all: there the
// address bar only goes away when the game is opened from the Home Screen.

export interface FullscreenControl {
  /** 'button' can be switched here, 'home-screen' needs installing, 'none' needs nothing. */
  readonly kind: 'button' | 'home-screen' | 'none';
  /** Call from a tap. Only the first call counts, so leaving is respected. */
  enterOnce(): void;
  toggle(): void;
  isOn(): boolean;
}

const KEY = 'orange-tip.fullscreen';

export function createFullscreen(onChange: () => void): FullscreenControl {
  const page = document.documentElement;
  const matches = (query: string) => window.matchMedia(query).matches;
  // Asked once, on loading. Later on, our own full screen would match as well.
  const installed =
    matches('(display-mode: standalone)') ||
    matches('(display-mode: fullscreen)') ||
    (navigator as { standalone?: boolean }).standalone === true;
  const offered = !!document.fullscreenEnabled && !!page.requestFullscreen;
  const kind = installed
    ? 'none'
    : offered
      ? 'button'
      : /iPhone|iPod/.test(navigator.userAgent)
        ? 'home-screen'
        : 'none';
  let tried = false;

  const isOn = () => !!document.fullscreenElement;
  async function set(on: boolean) {
    try {
      if (on) await page.requestFullscreen({ navigationUI: 'hide' });
      else await document.exitFullscreen();
    } catch {
      // Refused by the browser. The game plays the same without it.
    }
  }
  if (kind === 'button') document.addEventListener('fullscreenchange', onChange);

  return {
    kind,
    isOn,
    enterOnce() {
      if (tried || kind !== 'button' || isOn()) return;
      tried = true;
      // A desktop window is left as it is. The Field Guide has the button.
      if (matches('(pointer: coarse)') && readChoice() !== 'off') void set(true);
    },
    toggle() {
      if (kind !== 'button') return;
      const on = !isOn();
      tried = true;
      try {
        window.localStorage.setItem(KEY, on ? 'on' : 'off');
      } catch {
        // Still switches now. It just won't be remembered.
      }
      void set(on);
    },
  };
}

function readChoice(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
