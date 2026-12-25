// The camera the player holds. The moment freezes, they frame it, press the
// shutter, and choose whether to keep what comes out.

import type { Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { createLens } from './lens';
import { createViewfinder, type Obstacle, type PhotoSubject } from './viewfinder';

export interface PhotoCall {
  subject: PhotoSubject;
  /** Where the player is looking from as the moment freezes. */
  eye: Vector3;
  obstacles: readonly Obstacle[];
  gladeRadius: number;
  /** Written under the finished photo. */
  title: string;
  caption: string;
  /** There is one in the journal already, and keeping this will replace it. */
  replaces: boolean;
}

export interface PhotoMode {
  isOpen(): boolean;
  readonly camera: PerspectiveCamera;
  open(call: PhotoCall): void;
  /** Call when the page changes size. */
  resize(): void;
}

export interface PhotoModeOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  onShutter(): void;
  onKeep(image: Blob): Promise<void>;
  onClose(): void;
}

const TURN_PER_PIXEL = 0.008;
const RISE_PER_PIXEL = 0.006;

export function createPhotoMode(options: PhotoModeOptions): PhotoMode {
  const { renderer, scene } = options;
  const finder = createViewfinder();
  const lens = createLens(renderer);

  const root = document.createElement('section');
  root.id = 'photo';
  root.className = 'photo hidden';
  root.setAttribute('aria-label', 'Camera');
  root.innerHTML = `
    <div id="photo-frame" class="photo-frame"><span class="photo-flash"></span></div>
    <button id="photo-back" class="photo-back" type="button">Back</button>
    <button id="photo-shoot" class="photo-shoot" type="button" aria-label="Take the photo"></button>
    <label class="photo-zoom">
      <span>Wide</span>
      <input id="photo-zoom" type="range" min="0" max="100" data-scrollable="true" aria-label="Closeness" />
      <span>Close</span>
    </label>
    <p id="photo-tip" class="photo-tip" role="status"></p>
    <div id="photo-print" class="overlay hidden">
      <div class="journal-card print-card" data-scrollable="true">
        <figure class="print big">
          <img id="photo-image" alt="" />
          <figcaption><strong id="photo-title"></strong><span id="photo-caption"></span></figcaption>
        </figure>
        <p id="photo-replaces" class="print-note">It will take the place of the one in your journal.</p>
        <div class="title-btns">
          <div class="btn-row">
            <button id="photo-keep" class="primary-btn" type="button">Keep It</button>
            <button id="photo-again" class="secondary-btn" type="button">Take Another</button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.append(root);

  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const frame = find<HTMLElement>('#photo-frame');
  const shoot = find<HTMLButtonElement>('#photo-shoot');
  const zoom = find<HTMLInputElement>('#photo-zoom');
  const tip = find<HTMLElement>('#photo-tip');
  const print = find<HTMLElement>('#photo-print');
  const image = find<HTMLImageElement>('#photo-image');
  const keep = find<HTMLButtonElement>('#photo-keep');

  let call: PhotoCall | null = null;
  let taken: Blob | null = null;
  let busy = false;
  /** Arrows and rings that belong to play, put out of sight for the photo. */
  let aside: Object3D[] = [];
  const fingers = new Map<number, { x: number; y: number }>();
  /** Whether anything here has been touched since it opened. */
  let touched = false;

  function resize() {
    if (!call) return;
    const { left, top, width } = frame.getBoundingClientRect();
    finder.fit(root.clientWidth, root.clientHeight, {
      x: left + width / 2,
      y: top + width / 2,
      size: width,
    });
  }

  function showPrint(blob: Blob | null) {
    if (image.src) URL.revokeObjectURL(image.src);
    taken = blob;
    if (blob) image.src = URL.createObjectURL(blob);
    else image.removeAttribute('src');
    print.classList.toggle('hidden', !blob);
  }

  function close() {
    if (!call) return;
    call = null;
    for (const object of aside) object.visible = true;
    aside = [];
    fingers.clear();
    showPrint(null);
    root.classList.add('hidden');
    options.onClose();
  }

  async function take() {
    if (!call || busy || taken) return;
    busy = true;
    options.onShutter();
    frame.classList.remove('flashing');
    void frame.offsetWidth;
    frame.classList.add('flashing');
    // Let the flash show before the picture is worked out.
    await new Promise((resolve) => setTimeout(resolve, 60));
    try {
      const blob = await lens.take(scene, finder.square(), finder.distance, call.subject.size * 0.42);
      if (call) showPrint(blob);
    } catch (error) {
      console.warn('[Photo] The photo did not come out.', error);
      tip.textContent = 'That one did not come out. Please try again.';
    }
    busy = false;
  }

  async function keepIt() {
    if (!taken || busy) return;
    busy = true;
    await options.onKeep(taken);
    busy = false;
    close();
  }

  shoot.addEventListener('click', () => void take());
  keep.addEventListener('click', () => void keepIt());
  find('#photo-back').addEventListener('click', close);
  find('#photo-again').addEventListener('click', () => showPrint(null));
  zoom.addEventListener('input', () => finder.setZoom(Number(zoom.value) / 100));

  function setZoom(next: number) {
    finder.setZoom(next);
    zoom.value = String(Math.round(finder.zoom * 100));
  }
  /** How far apart two fingers are, or null with only one. */
  function spread(): number | null {
    const [a, b] = fingers.values();
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
  }

  // The camera opens as a finger goes down, and the click comes as it lifts. That
  // click belongs to the button that was there before, not to the shutter now under it.
  root.addEventListener('pointerdown', () => (touched = true), true);
  root.addEventListener(
    'click',
    (event) => {
      // A keyboard or screen reader clicks without touching.
      if (touched || event.detail === 0) return;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );
  root.addEventListener('pointerdown', (event) => {
    if (event.target !== root && event.target !== frame) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    root.setPointerCapture(event.pointerId);
  });
  root.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const across = event.clientX - finger.x;
    const down = event.clientY - finger.y;
    const before = spread();
    finger.x = event.clientX;
    finger.y = event.clientY;
    const after = spread();
    if (before !== null && after !== null) setZoom(finder.zoom + (after - before) / 260);
    else finder.swing(-across * TURN_PER_PIXEL, down * RISE_PER_PIXEL);
  });
  const lift = (event: PointerEvent) => fingers.delete(event.pointerId);
  root.addEventListener('pointerup', lift);
  root.addEventListener('pointercancel', lift);
  root.addEventListener(
    'wheel',
    (event) => setZoom(finder.zoom - event.deltaY / 1500),
    { passive: true },
  );
  window.addEventListener('keydown', (event) => {
    if (!call || event.code !== 'Escape') return;
    if (taken) showPrint(null);
    else close();
  });

  return {
    isOpen: () => call !== null,
    camera: finder.camera,
    resize,
    open(next) {
      call = next;
      touched = false;
      scene.traverse((object) => {
        if (object.userData.playOnly && object.visible) aside.push(object);
      });
      for (const object of aside) object.visible = false;
      tip.textContent = 'Drag to look around';
      find('#photo-title').textContent = next.title;
      find('#photo-caption').textContent = next.caption;
      find('#photo-replaces').classList.toggle('hidden', !next.replaces);
      image.alt = `${next.title}, ${next.caption}`;
      root.classList.remove('hidden');
      finder.aim(next.subject, next.eye, next.obstacles, next.gladeRadius);
      zoom.value = String(Math.round(finder.zoom * 100));
      resize();
    },
  };
}
