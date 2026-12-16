// Keyboard (for trying the game on a computer) and the floating thumbstick
// (for a phone). The stick appears wherever you touch on the left half of
// the screen, and hides again when you let go.

export type MoveInput = {
  /** Right on the screen is positive. Range -1 to 1. */
  x: number;
  /** Up the screen is positive. Range -1 to 1. */
  y: number;
};

/** How far the knob can slide from the centre of the stick, in pixels. */
const STICK_RADIUS = 46;

/** A small resting zone, so a still thumb does not make the caterpillar creep. */
const DEAD_ZONE = 0.16;

const reading: MoveInput = { x: 0, y: 0 };

export function createInput(canvas: HTMLCanvasElement): { read: () => MoveInput } {
  const keys = new Set<string>();
  let activePointer: number | null = null;
  let originX = 0;
  let originY = 0;
  let stickX = 0;
  let stickY = 0;

  const stick = document.createElement('div');
  stick.id = 'stick';
  const knob = document.createElement('div');
  knob.id = 'knob';
  stick.append(knob);
  document.body.append(stick);

  function hideStick() {
    stick.style.display = 'none';
    knob.style.transform = 'translate(-50%, -50%)';
    stickX = 0;
    stickY = 0;
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!isMoveKey(event.code)) return;
    keys.add(event.code);
    event.preventDefault();
  }

  function onKeyUp(event: KeyboardEvent) {
    keys.delete(event.code);
  }

  function onPointerDown(event: PointerEvent) {
    if (activePointer !== null || event.button !== 0) return;
    // The right half of the screen is left alone for later (looking around, and so on).
    if (event.clientX >= window.innerWidth * 0.5) return;

    activePointer = event.pointerId;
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
      stickX = dx / STICK_RADIUS;
      // Screen y grows downwards, but "up the screen" should be positive.
      stickY = -dy / STICK_RADIUS;
    }
  }

  function onPointerEnd(event: PointerEvent) {
    if (event.pointerId !== activePointer) return;
    activePointer = null;
    hideStick();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  window.addEventListener('blur', () => {
    keys.clear();
    activePointer = null;
    hideStick();
  });

  // A backup for the CSS: never let a touch drag on the canvas scroll the page,
  // while still allowing scrollable Field Guide / Journal drawers to scroll.
  document.addEventListener(
    'touchmove',
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-scrollable="true"]')) return;
      event.preventDefault();
    },
    { passive: false },
  );

  window.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    read() {
      // While a finger is down, the thumbstick wins over the keyboard.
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
    },
  };
}

function isMoveKey(code: string): boolean {
  return (
    code === 'KeyW' ||
    code === 'KeyA' ||
    code === 'KeyS' ||
    code === 'KeyD' ||
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight'
  );
}
