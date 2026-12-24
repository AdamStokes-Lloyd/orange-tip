// Plays the months in the chrysalis: steps the season's clock, brings the
// weather, and moves the camera round the stem and on to the butterfly.

import { type PerspectiveCamera, type Scene, Vector3 } from 'three';
import { EMERGE_AT, SEASONS_LENGTH, ramp, seasonsAt, type SeasonLook } from './game/seasons';
import { chrysalisViews } from './followCamera';
import type { PupationStem } from './game/worldLayout';
import { createWeather } from './weather';

export interface SeasonsStage {
  readonly time: number;
  readonly look: Readonly<SeasonLook>;
  readonly finished: boolean;
  advance(dt: number): void;
  /** Pass the butterfly's own view once there is one. The move ends exactly on it. */
  moveCamera(ending: Readonly<{ eye: Vector3; look: Vector3 }> | null): void;
  dispose(): void;
}

export function createSeasonsStage(
  scene: Scene,
  camera: PerspectiveCamera,
  stem: Readonly<PupationStem>,
  calm: boolean,
): SeasonsStage {
  const weather = createWeather(scene, stem);
  let time = 0;
  let look = seasonsAt(0, calm);

  const startAngle = Math.atan2(camera.position.x - stem.x, camera.position.z - stem.z);
  const startRadius = Math.hypot(camera.position.x - stem.x, camera.position.z - stem.z);
  const startHeight = camera.position.y;
  // Pass slowly in front of the chrysalis, from the view on one side to the other.
  const across = chrysalisViews(startAngle)[1] - startAngle;
  const target = new Vector3();

  return {
    get time() {
      return time;
    },
    get look() {
      return look;
    },
    get finished() {
      return time >= SEASONS_LENGTH;
    },
    advance(dt) {
      time = Math.min(SEASONS_LENGTH, time + dt);
      look = seasonsAt(time, calm);
      weather.update(time, look);
    },
    moveCamera(ending) {
      // Stand back for the year going by, then come in close to see her climb out.
      const wide = ramp(time, 0, 6) * (1 - ramp(time, 13.5, 17.8));
      const close = ramp(time, 13.5, 17.8);
      let angle = startAngle + across * ramp(time, 0, EMERGE_AT);
      let radius = startRadius + (3.7 - startRadius) * wide + (2.15 - startRadius) * close;
      let height = startHeight + 0.15 * wide + 0.1 * close;
      target.set(stem.x, 1.05 + 0.3 * wide + 0.15 * close, stem.z);
      // Look up with her as she climbs, and give her raised wings room.
      const climb = ramp(time, EMERGE_AT + 0.6, EMERGE_AT + 3);
      target.y += 0.6 * climb;
      height += 0.3 * climb;
      radius += 0.7 * climb;
      if (ending) {
        const t = ramp(time, EMERGE_AT + 1.2, SEASONS_LENGTH - 0.3);
        const dx = ending.eye.x - stem.x;
        const dz = ending.eye.z - stem.z;
        // Round the stem, never through it.
        angle += wrap(Math.atan2(dx, dz) - angle) * t;
        radius += (Math.hypot(dx, dz) - radius) * t;
        height += (ending.eye.y - height) * t;
        target.lerp(ending.look, t);
      }
      camera.position.set(
        stem.x + Math.sin(angle) * radius,
        height,
        stem.z + Math.cos(angle) * radius,
      );
      camera.lookAt(target);
    },
    dispose() {
      weather.dispose();
    },
  };
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
