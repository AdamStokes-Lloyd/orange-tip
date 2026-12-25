import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { placeStemMarker } from './stemMarker';

/** Looks down from above with -z towards the top of the screen. */
function cameraAbove(width: number, height: number) {
  const camera = new PerspectiveCamera(50, width / height, 0.08, 90);
  camera.position.set(0, 13, 4);
  camera.lookAt(new Vector3(0, 0, 0));
  return camera;
}

describe('stem marker', () => {
  for (const [width, height] of [[412, 915], [915, 412]] as const) {
    it(`points the right way from inside the frame at ${width}x${height}`, () => {
      const camera = cameraAbove(width, height);
      for (let k = 0; k < 32; k++) {
        const a = (k / 32) * Math.PI * 2;
        const marker = placeStemMarker(
          camera, { x: Math.cos(a) * 25, z: Math.sin(a) * 25 }, width, height,
        );
        expect(marker.inView).toBe(false);
        expect(marker.x).toBeGreaterThanOrEqual(34 - 1e-6);
        expect(marker.x).toBeLessThanOrEqual(width - 34 + 1e-6);
        expect(marker.y).toBeGreaterThanOrEqual(104 - 1e-6);
        expect(marker.y).toBeLessThanOrEqual(height - (width > height ? 84 : 250) + 1e-6);
        // World +x is right and +z is down the screen, as the stick sees them.
        if (Math.abs(Math.cos(a)) > 0.1) {
          expect(Math.sign(Math.cos(marker.angle))).toBe(Math.sign(Math.cos(a)));
        }
        if (Math.abs(Math.sin(a)) > 0.3) {
          expect(Math.sign(Math.sin(marker.angle))).toBe(Math.sign(Math.sin(a)));
        }
      }
    });
  }

  it('never points from on top of the camera button', () => {
    // Its middle, from the right and from the bottom: upright, and on its side.
    for (const [width, height, right, bottom] of [[412, 915, 66, 285], [390, 664, 66, 285], [915, 412, 129, 198]]) {
      const camera = cameraAbove(width, height);
      for (let k = 0; k < 90; k++) {
        const a = (k / 90) * Math.PI * 2;
        const { x, y } = placeStemMarker(
          camera, { x: Math.cos(a) * 25, z: Math.sin(a) * 25 }, width, height,
        );
        expect(Math.hypot(x - (width - right), y - (height - bottom))).toBeGreaterThanOrEqual(45);
      }
    }
  });

  it('sits on the stem itself once that is in view', () => {
    const camera = cameraAbove(412, 915);
    const marker = placeStemMarker(camera, { x: 0.5, z: -1 }, 412, 915);
    const stem = new Vector3(0.5, 1, -1).project(camera);
    expect(marker.inView).toBe(true);
    expect(marker.x).toBeCloseTo((stem.x + 1) * 206);
    expect(marker.y).toBeCloseTo((1 - stem.y) * 457.5);
  });

  it('still points the right way when the stem is behind the camera', () => {
    const camera = new PerspectiveCamera(50, 1, 0.08, 90);
    camera.position.set(0, 4, 0);
    camera.lookAt(new Vector3(0, 1, -4));
    const marker = placeStemMarker(camera, { x: 3, z: 14 }, 600, 600);
    expect(marker.inView).toBe(false);
    expect(marker.x).toBeGreaterThan(300);
    expect(marker.y).toBeGreaterThan(300);
  });
});
