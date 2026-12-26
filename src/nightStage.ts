// Everything in the scene that belongs only to a crawl by night: the stems to
// climb, and the bird that comes with the sun.

import type { Scene, Vector3 } from 'three';
import type { BitePoint } from './floraBite';
import type { CaterpillarState, NightState } from './game/simulation';
import { type GrassStem, swayStems } from './game/stems';
import { BECKONS } from './flora';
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
  /** One stem sways for a moment, to point it out. */
  beckon(plantId: string): void;
  /** Once the crawl is over there is only the breeze in the grass. */
  sway(dt: number, time: number): void;
  dispose(): void;
}

export function createNightStage(scene: Scene, night: NightState): NightStage {
  const stems = createStemsStage(scene, night.stems);
  const bird = createSwoopBird(scene);
  let called: GrassStem | undefined;
  let calling = 0;
  return {
    beckon(plantId) {
      called = night.stems.find((stem) => stem.plantId === plantId);
      calling = BECKONS;
    },
    biteTarget: () => stems.biteTarget(night.eating),
    update(dt, time, caterpillar, mouth) {
      // Pushed to and fro, it swings by the same rules as in a breeze. Never while it is being climbed.
      calling = Math.max(0, calling - dt);
      const found = caterpillar.posture?.grip && night.stems[caterpillar.posture.grip.stem] === called;
      if (found || !called?.leaves.some((leaf) => leaf.bitesLeft > 0)) called = undefined;
      if (called && calling > 0 && !caterpillar.posture?.grip) {
        const push = 9 * Math.sin(calling * 5) * dt;
        called.swayX += push;
        called.swayZ += push * 0.5;
      }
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
