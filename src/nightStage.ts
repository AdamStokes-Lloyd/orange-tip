// Everything in the scene that belongs only to a crawl by night: the stems to
// climb, and the bird that comes with the sun.

import type { Scene, Vector3 } from 'three';
import type { BitePoint } from './floraBite';
import type { CaterpillarState, NightState } from './game/simulation';
import { swayStems } from './game/stems';
import { createStemsStage } from './stemsStage';
import { createSwoopBird } from './swoopBird';

export interface NightStage {
  /** Where the jaws should be on the leaf that is being eaten. */
  biteTarget(): BitePoint | null;
  update(
    dt: number,
    time: number,
    caterpillar: Readonly<CaterpillarState>,
    mouth?: Readonly<Vector3>,
  ): void;
  /** Once the crawl is over there is only the breeze in the grass. */
  sway(dt: number, time: number): void;
  dispose(): void;
}

export function createNightStage(scene: Scene, night: NightState): NightStage {
  const stems = createStemsStage(scene, night.stems);
  const bird = createSwoopBird(scene);
  return {
    biteTarget: () => stems.biteTarget(night.eating),
    update(dt, time, caterpillar, mouth) {
      stems.update(dt, time, night.eating, caterpillar.munchProgress, mouth);
      bird.update(dt, time, night.bird, caterpillar);
    },
    sway(dt, time) {
      swayStems(night.stems, dt, time, null);
      stems.update(dt, time, null, 0);
    },
    dispose() {
      stems.dispose();
      bird.dispose();
    },
  };
}
