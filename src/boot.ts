// The loading screen written into index.html. It is on the page before this
// script runs, so a slow connection never shows an empty clearing.

export interface BootScreen {
  /** Share of the models downloaded so far, from 0 to 1. */
  setProgress(fraction: number): void;
  /** Removes the screen. Safe to call on every frame. */
  finish(): void;
  /** Explains that the game could not start and offers a reload. */
  fail(): void;
}

export function createBootScreen(): BootScreen {
  const root = document.querySelector<HTMLElement>('#boot');
  const message = root?.querySelector<HTMLElement>('#boot-message');
  const progress = root?.querySelector<HTMLProgressElement>('#boot-progress');
  const retry = root?.querySelector<HTMLButtonElement>('#boot-retry');
  let finished = false;

  // The script has arrived, so take back the page's own "not loading" message.
  window.clearTimeout((window as { bootLate?: number }).bootLate);
  if (retry && !retry.hidden) {
    retry.hidden = true;
    if (progress) progress.hidden = false;
    if (message) message.textContent = 'Waking the woodland…';
  }

  return {
    setProgress(fraction) {
      if (progress) progress.value = fraction;
    },
    finish() {
      if (finished) return;
      finished = true;
      root?.remove();
    },
    fail() {
      if (message) {
        message.textContent =
          'The woodland could not start. This game needs 3D graphics (WebGL 2). Try again, or open it in an up-to-date browser.';
      }
      if (progress) progress.hidden = true;
      if (retry) {
        retry.hidden = false;
        retry.onclick = () => window.location.reload();
      }
    },
  };
}
