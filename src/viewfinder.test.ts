import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { bestBearing, createViewfinder } from './viewfinder';

const subject = { centre: new Vector3(0, 0.2, 0), yaw: 0, size: 2 };
/** Where something in the world lands on the screen, in pixels from the top left. */
function onScreen(point: Vector3, camera: ReturnType<typeof createViewfinder>['camera'], w: number, h: number) {
  const p = point.clone().project(camera);
  return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
}

it('shows the same picture inside the frame as the photo will hold', () => {
  for (const [w, h, frame] of [
    [412, 780, { x: 206, y: 330, size: 380 }],
    [780, 330, { x: 300, y: 165, size: 290 }],
  ] as const) {
    const finder = createViewfinder();
    finder.fit(w, h, frame);
    finder.aim(subject, new Vector3(1, 2, 5), [], 16);
    const photo = finder.square();
    for (const point of [new Vector3(0, 0.2, 0), new Vector3(0.4, 0.5, 0.3), new Vector3(-0.5, 0, 0.6)]) {
      const seen = onScreen(point, finder.camera, w, h);
      const kept = onScreen(point, photo, frame.size, frame.size);
      expect(seen.x - (frame.x - frame.size / 2)).toBeCloseTo(kept.x, 3);
      expect(seen.y - (frame.y - frame.size / 2)).toBeCloseTo(kept.y, 3);
    }
  }
});

it('starts where the face can be seen, on the side the player was looking from', () => {
  // Facing -Z, so the camera should stand on that side of it.
  const right = bestBearing(subject, 4, { x: 5, z: 1 }, [], 16);
  const left = bestBearing(subject, 4, { x: -5, z: 1 }, [], 16);
  expect(Math.cos(right)).toBeLessThan(-0.5);
  expect(Math.sin(right)).toBeGreaterThan(0.5);
  expect(Math.sin(left)).toBeLessThan(-0.5);
});

it('steps round a plant in the way, but not one the subject is under', () => {
  const first = bestBearing(subject, 4, { x: 5, z: 1 }, [], 16);
  const plant = { x: Math.sin(first) * 2, z: Math.cos(first) * 2, radius: 0.5, height: 2 };
  const round = bestBearing(subject, 4, { x: 5, z: 1 }, [plant], 16);
  expect(round).not.toBeCloseTo(first, 1);
  const fern = { x: 0.2, z: 0.1, radius: 1.8, height: 2 };
  expect(bestBearing(subject, 4, { x: 5, z: 1 }, [fern], 16)).toBeCloseTo(first);
  const low = { ...plant, height: 1 };
  const flying = { ...subject, centre: new Vector3(0, 3, 0) };
  expect(bestBearing(flying, 4, { x: 5, z: 1 }, [low], 16)).toBeCloseTo(first);
});

it('stays above the ground and in reach however it is dragged', () => {
  const finder = createViewfinder();
  finder.aim(subject, new Vector3(0, 1, 5), [], 16);
  for (let i = 0; i < 200; i++) {
    finder.setZoom(Math.random() * 1.4 - 0.2);
    finder.swing(Math.random() * 2 - 1, (Math.random() - 0.5) * 3);
    expect(finder.camera.position.y).toBeGreaterThan(0.1);
    const away = finder.camera.position.distanceTo(subject.centre);
    expect(away).toBeGreaterThan(1.5);
    expect(away).toBeLessThan(8);
    expect(away).toBeCloseTo(finder.distance);
  }
});
