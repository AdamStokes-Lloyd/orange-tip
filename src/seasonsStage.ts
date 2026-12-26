// Plays the time in the chrysalis: steps the season's clock, brings the
// weather, and moves the camera round the stem and on to the butterfly.

import { type PerspectiveCamera, type Scene, Vector3 } from 'three';
import { ramp, type SeasonLook, type Wait } from './game/seasons';
import { chrysalisStand, chrysalisViews } from './followCamera';
import type { PupationStem } from './game/worldLayout';
import { createWeather } from './weather';

export interface SeasonsStage {
  readonly time: number;
  readonly look: Readonly<SeasonLook>;
  readonly finished: boolean;
  advance(dt: number): void;
  /** Pass the butterfly's own view and height once there is one. The move ends exactly on it. */
  moveCamera(ending: Readonly<{ eye: Vector3; look: Vector3; height: number }> | null): void;
  dispose(): void;
}

export function createSeasonsStage(
  scene: Scene,
  camera: PerspectiveCamera,
  stem: Readonly<PupationStem>,
  wait: Wait,
): SeasonsStage {
  const { emergeAt, length } = wait;
  const weather = wait.weather ? createWeather(scene, stem) : null;
  let time = 0;
  let look = wait.look(0);

  // Round the chrysalis to begin with, and round the stem as she climbs it.
  const stand = chrysalisStand(stem);
  const startAngle = Math.atan2(camera.position.x - stand.x, camera.position.z - stand.z);
  const startRadius = Math.hypot(camera.position.x - stand.x, camera.position.z - stand.z);
  const startHeight = camera.position.y;
  // Pass slowly in front of the chrysalis, from the view on one side to the other.
  const across = chrysalisViews(stem.side, startAngle)[1] - startAngle;
  const target = new Vector3();
  // Where the fen floods, the water comes up over the chrysalis, and is seen from above.
  const floods = scene.userData.scenery === 'fen';

  return {
    get time() {
      return time;
    },
    get look() {
      return look;
    },
    get finished() {
      return time >= length;
    },
    advance(dt) {
      time = Math.min(length, time + dt);
      look = wait.look(time);
      weather?.update(time, look, camera.position);
    },
    moveCamera(ending) {
      // Stand back for the year going by, then come in close to see her climb out.
      const close = ramp(time, emergeAt - 4.3, emergeAt);
      const wide = ramp(time, 0, Math.min(6, emergeAt - 4.3)) * (1 - close);
      let angle = startAngle + across * ramp(time, 0, emergeAt);
      let radius = startRadius + (3.7 - startRadius) * wide + (2.15 - startRadius) * close;
      let height = startHeight + 0.15 * wide + 0.1 * close;
      const climb = ramp(time, emergeAt + 0.6, emergeAt + 3);
      const centreX = stand.x + (stem.x - stand.x) * climb;
      const centreZ = stand.z + (stem.z - stand.z) * climb;
      target.set(centreX, stand.look + 0.3 * wide + 0.15 * close, centreZ);
      if (floods) {
        // Rise well ahead of the water, and look down through it. Come down again only once it is going.
        const above = ramp(time, 5.6, 9.6) * (1 - ramp(time, 14.4, emergeAt));
        height += 1.75 * above;
        radius -= 0.75 * above;
        target.y -= 0.3 * above;
      }
      // Look up with her as she climbs, and give her raised wings room.
      target.y += (1.65 - stand.look) * climb;
      height += 0.3 * climb;
      radius += 0.7 * climb;
      if (ending) {
        const t = ramp(time, emergeAt + 1.2, length - 0.3);
        const dx = ending.eye.x - centreX;
        const dz = ending.eye.z - centreZ;
        // Round the stem, never through it.
        angle += wrap(Math.atan2(dx, dz) - angle) * t;
        radius += (Math.hypot(dx, dz) - radius) * t;
        height += (ending.eye.y - height) * t;
        target.lerp(ending.look, t);
        // Out of the moss she comes along the ground first. Look no higher until she climbs.
        if (stem.turn !== undefined) {
          const highest = ending.height + 0.32 - 0.3 * ramp(time, emergeAt, emergeAt + 1);
          target.y -= Math.max(0, target.y - highest) * (1 - ramp(time, length - 2.2, length - 0.3));
        }
      }
      camera.position.set(
        centreX + Math.sin(angle) * radius,
        height,
        centreZ + Math.cos(angle) * radius,
      );
      camera.lookAt(target);
    },
    dispose() {
      weather?.dispose();
    },
  };
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
