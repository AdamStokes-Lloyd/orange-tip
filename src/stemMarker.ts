// Rings the pupation stem in the view from above, or points to it from the edge
// of the screen while it is out of sight.

import { type PerspectiveCamera, Vector3 } from 'three';

export interface StemMarker {
  /** True when this marks the stem itself, false when it points towards it. */
  inView: boolean;
  /** Pixels from the top left of the screen. */
  x: number;
  y: number;
  /** Clockwise turn for an arrow drawn pointing right, in radians. */
  angle: number;
}

/** The corner that the camera button needs, up from the bottom and in from the right. */
const CAMERA = { wide: 112, high: 336 };

const point = new Vector3();

export function placeStemMarker(
  camera: PerspectiveCamera,
  stem: Readonly<{ x: number; z: number }>,
  width: number,
  height: number,
): StemMarker {
  // Keep clear of the top bar, the thumb buttons and the status line.
  const inset = {
    top: 104,
    bottom: width > height ? 84 : 250,
    left: 34,
    right: width > height ? 176 : 34,
  };
  camera.updateMatrixWorld();
  point.set(stem.x, 1, stem.z).applyMatrix4(camera.matrixWorldInverse);
  // The camera looks along -z. Anything behind it still has a true left and right.
  const depth = Math.max(0.001, Math.abs(point.z));
  const inFront = point.z < 0;
  const projection = camera.projectionMatrix.elements;
  const across = (point.x * projection[0] * width) / (2 * depth);
  const down = (-point.y * projection[5] * height) / (2 * depth);
  const centreX = width / 2;
  const centreY = height / 2;
  const room = {
    x: across < 0 ? centreX - inset.left : centreX - inset.right,
    y: down < 0 ? centreY - inset.top : centreY - inset.bottom,
  };
  // How far along the line from the centre to the stem the frame is reached.
  const reach = Math.min(
    Math.max(1, room.x) / Math.max(1e-6, Math.abs(across)),
    Math.max(1, room.y) / Math.max(1e-6, Math.abs(down)),
  );
  const inView = inFront && reach >= 1;
  const along = inView ? 1 : reach;
  const x = centreX + across * along;
  let y = centreY + down * along;
  // On an upright phone the camera button stands above the others, at the right-hand edge.
  if (!inView && height > width && x > width - CAMERA.wide) y = Math.min(y, height - CAMERA.high);
  return {
    inView,
    x,
    y,
    angle: Math.atan2(down, across),
  };
}
