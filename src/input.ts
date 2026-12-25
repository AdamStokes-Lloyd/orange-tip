// Keyboard (WASD / Arrows + Space/Shift to Hide) and floating left-half phone
// thumbstick, combined with the mobile Hide button state. Dragging the right
// side of the screen swings the camera, and C switches the view from above.
// In flight, Q and E are the left and right wings, and Space lets an egg fall.

import { type Camera, Vector3 } from 'three';
import type { WingSide } from './game/gusts';

export interface PlayerInputReading {
  /** Right on the screen is positive. Range -1 to 1. */
  x: number;
  /** Up the screen is positive. Range -1 to 1. */
  y: number;
  /** True while holding Hide (keyboard Space/Shift or mobile Hide button). */
  hideHeld: boolean;
}

export interface InputController {
  read(): PlayerInputReading;
  setExternalHide(held: boolean): void;
  pressWing(side: WingSide): void;
  /** Hands over a wing pressed since the last call. */
  takeWing(): WingSide | null;
  pressEgg(): void;
  /** Hands over an egg let go since the last call. */
  takeEgg(): boolean;
  /** Disables canvas/keyboard interception while an overlay (title, guide, journal) is open. */
  setOverlayActive(active: boolean): void;
  clearActiveInputs(): void;
  /** Hands over how far the view was dragged since the last call. */
  takeSwing(out: { turn: number; tilt: number }): void;
  /** Converts screen-relative stick input into a world-space X/Z wish direction. */
  toWorldWish(camera: Camera, out: { wishX: number; wishZ: number }): void;
  dispose(): void;
}

/** How far the knob can slide from the centre of the stick, in pixels. */
const STICK_RADIUS = 46;

/** A small resting zone, so a still thumb does not make the caterpillar creep. */
const DEAD_ZONE = 0.16;

/** A thumb resting beside the Hide button should not nudge the view, in pixels. */
const SWING_SLACK = 8;
const TURN_PER_PIXEL = 0.006;
const TILT_PER_PIXEL = 1 / 220;

export function createInput(
  canvas: HTMLCanvasElement,
  onToggleView: () => void = () => {},
): InputController {
  const keys = new Set<string>();
  let activePointer: number | null = null;
  let originX = 0;
  let originY = 0;
  let stickX = 0;
  let stickY = 0;
  let swingPointer: number | null = null;
  let swingX = 0;
  let swingY = 0;
  let swinging = false;
  let turn = 0;
  let tilt = 0;
  let externalHide = false;
  let wing: WingSide | null = null;
  let egg = false;
  let overlayActive = true;

  const reading: PlayerInputReading = { x: 0, y: 0, hideHeld: false };
  const camForward = new Vector3();
  const camRight = new Vector3();
  const wish = new Vector3();

  const stick = document.createElement('div');
  stick.id = 'stick';
  const knob = document.createElement('div');
  knob.id = 'knob';
  stick.append(knob);
  document.body.append(stick);

  // Until the stick has been used, a faint one rests where the left thumb goes.
  // Otherwise "push the stick" is asking for something that is not there.
  let stickUsed = !window.matchMedia('(pointer: coarse)').matches;

  function hideStick() {
    const resting = !stickUsed && !overlayActive;
    stick.classList.toggle('resting', resting);
    stick.style.left = '';
    stick.style.top = '';
    stick.style.display = resting ? 'block' : 'none';
    knob.style.transform = 'translate(-50%, -50%)';
    stickX = 0;
    stickY = 0;
  }

  function stopSwing() {
    swingPointer = null;
    swinging = false;
    turn = 0;
    tilt = 0;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.code === 'KeyC' && !overlayActive && !event.repeat) {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) onToggleView();
      return;
    }
    if (!overlayActive && !event.repeat && (event.code === 'KeyQ' || event.code === 'KeyE')) {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        wing = event.code === 'KeyQ' ? 'left' : 'right';
      }
      return;
    }
    if (overlayActive || !isControlKey(event.code)) return;
    if (event.code === 'Space' && !event.repeat) egg = true;
    keys.add(event.code);
    event.preventDefault();
  }

  function onKeyUp(event: KeyboardEvent) {
    keys.delete(event.code);
  }

  function onPointerDown(event: PointerEvent) {
    if (overlayActive || event.button !== 0) return;
    const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
    // Left half of the screen spawns the thumbstick; the right half swings the view.
    if (event.clientX >= viewportWidth * 0.55) {
      if (swingPointer !== null) return;
      swingPointer = event.pointerId;
      swingX = event.clientX;
      swingY = event.clientY;
      swinging = false;
      canvas.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (activePointer !== null) return;

    activePointer = event.pointerId;
    stick.classList.remove('resting');
    originX = event.clientX;
    originY = event.clientY;
    stickX = 0;
    stickY = 0;
    stick.style.display = 'block';
    stick.style.left = `${originX}px`;
    stick.style.top = `${originY}px`;
    knob.style.transform = 'translate(-50%, -50%)';
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerId === swingPointer) {
      const acrossBy = event.clientX - swingX;
      const downBy = event.clientY - swingY;
      if (!swinging && Math.hypot(acrossBy, downBy) < SWING_SLACK) return;
      // Start from here, so the view does not jump by the slack.
      if (swinging) {
        turn += acrossBy * TURN_PER_PIXEL;
        tilt += downBy * TILT_PER_PIXEL;
      }
      swinging = true;
      swingX = event.clientX;
      swingY = event.clientY;
      return;
    }
    if (event.pointerId !== activePointer) return;

    let dx = event.clientX - originX;
    let dy = event.clientY - originY;
    const distance = Math.hypot(dx, dy);
    if (distance > STICK_RADIUS) {
      dx = (dx / distance) * STICK_RADIUS;
      dy = (dy / distance) * STICK_RADIUS;
    }

    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

    if (distance < STICK_RADIUS * DEAD_ZONE) {
      stickX = 0;
      stickY = 0;
    } else {
      stickUsed = true;
      stickX = dx / STICK_RADIUS;
      // Screen y grows downwards, but "up the screen" should be positive.
      stickY = -dy / STICK_RADIUS;
    }
  }

  function onPointerEnd(event: PointerEvent) {
    if (event.pointerId === swingPointer) {
      // Keep what was already dragged. The next frame still has to read it.
      swingPointer = null;
      swinging = false;
      return;
    }
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    hideStick();
  }

  function clearActiveInputs() {
    keys.clear();
    activePointer = null;
    externalHide = false;
    wing = null;
    egg = false;
    stopSwing();
    hideStick();
  }

  function onBlur() {
    clearActiveInputs();
  }

  function onVisibilityChange() {
    if (document.hidden) clearActiveInputs();
  }

  function onTouchMove(event: TouchEvent) {
    // Allow scrollable Field Guide / Journal overlays to scroll while locking the canvas.
    if (
      event.target instanceof Element &&
      event.target.closest('[data-scrollable="true"]')
    ) {
      return;
    }
    event.preventDefault();
  }

  function onContextMenu(event: MouseEvent) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  canvas.addEventListener('lostpointercapture', onPointerEnd);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('contextmenu', onContextMenu);

  function read(): PlayerInputReading {
    const keyHide =
      keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    reading.hideHeld = externalHide || keyHide;

    if (activePointer !== null) {
      reading.x = stickX;
      reading.y = stickY;
      return reading;
    }

    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;

    const length = Math.hypot(x, y);
    if (length > 0) {
      reading.x = x / length;
      reading.y = y / length;
    } else {
      reading.x = 0;
      reading.y = 0;
    }
    return reading;
  }

  return {
    read,
    setExternalHide(held) {
      externalHide = held;
    },
    pressWing(side) {
      wing = side;
    },
    takeWing() {
      const pressed = wing;
      wing = null;
      return pressed;
    },
    pressEgg() {
      egg = true;
    },
    takeEgg() {
      const pressed = egg;
      egg = false;
      return pressed;
    },
    setOverlayActive(active) {
      const changed = overlayActive !== active;
      overlayActive = active;
      if (active) clearActiveInputs();
      else if (changed && activePointer === null) hideStick();
    },
    clearActiveInputs,
    takeSwing(out) {
      out.turn = turn;
      out.tilt = tilt;
      turn = 0;
      tilt = 0;
    },
    toWorldWish(camera, out) {
      const current = read();
      if (Math.hypot(current.x, current.y) < 0.01) {
        out.wishX = 0;
        out.wishZ = 0;
        return;
      }

      camera.updateMatrixWorld();
      const m = camera.matrixWorld.elements;
      camRight.set(m[0], 0, m[2]);
      camForward.set(-m[8], 0, -m[10]);
      if (camRight.lengthSq() < 1e-8) camRight.set(1, 0, 0);
      else camRight.normalize();
      if (camForward.lengthSq() < 1e-8) camForward.set(0, 0, -1);
      else camForward.normalize();

      wish
        .copy(camRight)
        .multiplyScalar(current.x)
        .addScaledVector(camForward, current.y);
      out.wishX = wish.x;
      out.wishZ = wish.z;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
      canvas.removeEventListener('lostpointercapture', onPointerEnd);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('contextmenu', onContextMenu);
      stick.remove();
    },
  };
}

function isControlKey(code: string): boolean {
  return (
    code === 'KeyW' ||
    code === 'KeyA' ||
    code === 'KeyS' ||
    code === 'KeyD' ||
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight' ||
    code === 'Space' ||
    code === 'ShiftLeft' ||
    code === 'ShiftRight'
  );
}
