import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CaterpillarVisual } from './caterpillar';
import {
  ORANGE_TIP_SPECIES,
  WOODLAND_EDGE_HABITAT,
} from './data/species';
import { createFollowCamera } from './followCamera';
import { createGameSimulation } from './game/simulation';

const DT = 1 / 60;
const GLADE = WOODLAND_EDGE_HABITAT.gladeRadius;
const PORTRAIT = [412, 915] as const;
const LANDSCAPE = [915, 412] as const;
const calmSpecies = {
  ...ORANGE_TIP_SPECIES,
  predator: { ...ORANGE_TIP_SPECIES.predator, spotRadius: 0 },
};

function stubLarva(x = 0, z = 0, yaw = 0) {
  const state = { yaw };
  const visual: CaterpillarVisual = {
    groundTrail: [],
    position: new Vector3(x, 0.15, z),
    getYaw: () => state.yaw,
    getSideReach: () => 0,
    subject: () => ({ centre: new Vector3(), yaw: 0, size: 1 }),
    setShowThrough: () => {},
    resetTrail: () => {},
    shakeHead: () => {},
    update: () => {},
    dispose: () => {},
  };
  return { visual, state };
}

/** Largest turn of the view between two frames, in degrees. */
function turnMeter(camera: ReturnType<typeof createFollowCamera>['camera']) {
  const previous = camera.getWorldDirection(new Vector3());
  const current = new Vector3();
  return () => {
    camera.getWorldDirection(current);
    const degrees = (current.angleTo(previous) * 180) / Math.PI;
    previous.copy(current);
    return degrees;
  };
}

/** Steers a real simulation through the camera, exactly as the game loop does. */
function steer(
  size: readonly [number, number],
  seconds: number,
  stick: (time: number) => { x: number; y: number },
) {
  const sim = createGameSimulation(calmSpecies, WOODLAND_EDGE_HABITAT, 101);
  sim.start();
  const follow = createFollowCamera();
  follow.resize(...size);
  const { visual, state } = stubLarva();
  follow.snap(visual, GLADE);
  const turn = turnMeter(follow.camera);
  let nearest = Infinity;
  let worstTurn = 0;
  let furthestCamera = 0;
  let furthestLarva = 0;
  let travelled = 0;
  for (let t = 0; t < seconds; t += DT) {
    follow.camera.updateMatrixWorld();
    const m = follow.camera.matrixWorld.elements;
    const right = new Vector3(m[0], 0, m[2]).normalize();
    const forward = new Vector3(-m[8], 0, -m[10]).normalize();
    const { x, y } = stick(t);
    const wish = right.multiplyScalar(x).addScaledVector(forward, y);
    const beforeX = sim.caterpillar.x;
    const beforeZ = sim.caterpillar.z;
    sim.step(DT, { wishX: wish.x, wishZ: wish.z, hideHeld: false });
    travelled += Math.hypot(
      sim.caterpillar.x - beforeX,
      sim.caterpillar.z - beforeZ,
    );
    visual.position.set(sim.caterpillar.x, 0.15, sim.caterpillar.z);
    state.yaw = sim.caterpillar.yaw;
    follow.update(
      DT, t, 'playing', visual, sim.caterpillar.speed, false,
      sim.pupationStem, GLADE,
    );
    const eye = follow.camera.position;
    nearest = Math.min(
      nearest,
      Math.hypot(eye.x - visual.position.x, eye.z - visual.position.z),
    );
    furthestCamera = Math.max(furthestCamera, Math.hypot(eye.x, eye.z));
    furthestLarva = Math.max(
      furthestLarva,
      Math.hypot(visual.position.x, visual.position.z),
    );
    worstTurn = Math.max(worstTurn, turn());
  }
  return { nearest, worstTurn, furthestCamera, furthestLarva, travelled };
}

describe('follow camera', () => {
  it('starts play behind the caterpillar however long the title was open', () => {
    const { visual } = stubLarva();
    const stem = createGameSimulation(calmSpecies, WOODLAND_EDGE_HABITAT, 101)
      .pupationStem;
    for (let wait = 0.5; wait < 30; wait += 0.5) {
      const follow = createFollowCamera();
      follow.resize(...PORTRAIT);
      follow.snap(visual, GLADE);
      let t = 0;
      for (; t < wait; t += DT) {
        follow.update(DT, t, 'title', visual, 0, false, stem, GLADE);
      }
      // The first frame of play cuts to the player.
      follow.update(DT, t, 'playing', visual, 0, false, stem, GLADE);
      const turn = turnMeter(follow.camera);
      for (let i = 0; i < 120; i++, t += DT) {
        follow.update(DT, t, 'playing', visual, 0, false, stem, GLADE);
        expect(turn()).toBeLessThan(1);
      }
      expect(follow.camera.position.z).toBeGreaterThan(5);
    }
  });

  it('keeps the low macro view beside the caterpillar at the woodland edge', () => {
    const diagonal = Math.SQRT1_2;
    const sticks = [
      [0, 1], [diagonal, diagonal], [1, 0], [diagonal, -diagonal],
      [0, -1], [-diagonal, -diagonal], [-1, 0], [-diagonal, diagonal],
    ];
    for (const size of [PORTRAIT, LANDSCAPE]) {
      for (const [x, y] of sticks) {
        const run = steer(size, 40, () => ({ x, y }));
        expect(run.nearest).toBeGreaterThan(3.5);
        expect(run.worstTurn).toBeLessThan(4);
        expect(run.furthestCamera).toBeLessThan(GLADE);
      }
      // Holding straight down has to reach the edge, or this proves nothing.
      expect(steer(size, 40, () => ({ x: 0, y: -1 })).furthestLarva)
        .toBeGreaterThan(GLADE - 2);
    }
  });

  it('stays steady when the player reverses back and forth across the edge', () => {
    const run = steer(PORTRAIT, 60, (t) => ({
      x: Math.sin(t * 0.9) * 0.5,
      y: Math.floor(t / 6) % 3 === 2 ? 1 : -1,
    }));
    expect(run.nearest).toBeGreaterThan(3);
    expect(run.worstTurn).toBeLessThan(4);
    expect(run.travelled).toBeGreaterThan(50);
  });

  it('eases into the pupation orbit from any side, at any time', () => {
    const stem = { x: 6, z: -4, radius: 0.7, solidRadius: 0.16, side: 0 };
    for (let k = 0; k < 24; k++) {
      const angle = (k / 24) * Math.PI * 2;
      const x = stem.x + Math.cos(angle) * 0.65;
      const z = stem.z + Math.sin(angle) * 0.65;
      const yaw = Math.atan2(stem.x - x, -(stem.z - z));
      const { visual } = stubLarva(x, z, yaw);
      const follow = createFollowCamera();
      follow.resize(...PORTRAIT);
      follow.snap(visual, GLADE);
      const turn = turnMeter(follow.camera);
      const start = 20 + k * 3.7;
      for (let i = 0; i < 360; i++) {
        follow.update(
          DT, start + i * DT, i < 216 ? 'pupating' : 'complete', visual,
          0, false, stem, GLADE,
        );
        expect(turn()).toBeLessThan(2);
      }
      // By the time the chrysalis forms, the stem must not be hiding it.
      const { position } = follow.camera;
      const side = Math.atan2(position.z - stem.z, position.x - stem.x);
      expect(Math.abs(side)).toBeLessThan(0.8);
    }
  });

  describe('view from above', () => {
    const stem = { x: 6, z: -4, radius: 0.7, solidRadius: 0.16, side: 0 };
    const heading = (follow: ReturnType<typeof createFollowCamera>) => {
      const view = follow.camera.getWorldDirection(new Vector3());
      return Math.atan2(view.x, -view.z);
    };

    it('rises over the caterpillar and returns without turning the controls', () => {
      for (const size of [PORTRAIT, LANDSCAPE]) {
        for (const yaw of [0, 1.1, -2.6]) {
          const { visual } = stubLarva(1, -2, yaw);
          const follow = createFollowCamera();
          follow.resize(size[0], size[1]);
          follow.snap(visual, GLADE);
          const start = heading(follow);
          const macro = follow.camera.position.clone();
          const run = () => {
            const turn = turnMeter(follow.camera);
            for (let t = 0; t < 4; t += DT) {
              follow.update(DT, t, 'playing', visual, 0, false, stem, GLADE);
              expect(turn()).toBeLessThan(4);
              const off = heading(follow) - start;
              expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))))
                .toBeLessThan(0.03);
            }
          };
          follow.toggleOverhead();
          run();
          expect(follow.isOverhead()).toBe(true);
          expect(follow.camera.position.y).toBeGreaterThan(11);
          follow.toggleOverhead();
          run();
          expect(follow.camera.position.distanceTo(macro)).toBeLessThan(0.05);
        }
      }
    });

    it('keeps its heading while the caterpillar crawls in any direction', () => {
      const { visual, state } = stubLarva();
      const follow = createFollowCamera();
      follow.resize(...PORTRAIT);
      follow.snap(visual, GLADE);
      follow.toggleOverhead();
      for (let t = 0; t < 40; t += DT) {
        state.yaw = t * 0.5;
        // Out to the bushes, where the macro view would have to swing round.
        const r = Math.min(GLADE - 1, t);
        visual.position.set(Math.sin(t * 0.1) * r, 0.15, Math.cos(t * 0.1) * r);
        follow.update(DT, t, 'playing', visual, 1.9, false, stem, GLADE);
        if (t > 2) expect(Math.abs(heading(follow))).toBeLessThan(0.03);
      }
    });

    it('lets a drag turn the view and leave it part way up', () => {
      const { visual } = stubLarva();
      const follow = createFollowCamera();
      follow.resize(...PORTRAIT);
      follow.snap(visual, GLADE);
      follow.swing(0.8, 0.3);
      for (let t = 0; t < 4; t += DT) {
        follow.update(DT, t, 'playing', visual, 0, false, stem, GLADE);
      }
      expect(heading(follow)).toBeCloseTo(0.8, 1);
      expect(follow.camera.position.y).toBeGreaterThan(2.5);
      expect(follow.camera.position.y).toBeLessThan(5);
      follow.swing(0, -5);
      expect(follow.isOverhead()).toBe(false);
      for (let t = 0; t < 4; t += DT) {
        follow.update(DT, t, 'playing', visual, 0, false, stem, GLADE);
      }
      expect(follow.camera.position.y).toBeLessThan(1.8);
    });

    it('comes back to the macro view for pupation and the next run', () => {
      const { visual } = stubLarva(5.4, -4, Math.PI / 2);
      const follow = createFollowCamera();
      follow.resize(...PORTRAIT);
      follow.snap(visual, GLADE);
      follow.toggleOverhead();
      let t = 0;
      for (; t < 4; t += DT) {
        follow.update(DT, t, 'ready_to_pupate', visual, 0, false, stem, GLADE);
      }
      expect(follow.camera.position.y).toBeGreaterThan(16);
      for (; t < 8; t += DT) {
        follow.update(DT, t, 'pupating', visual, 0, false, stem, GLADE);
      }
      expect(follow.camera.position.y).toBeLessThan(1.6);
      expect(follow.isOverhead()).toBe(false);
      follow.toggleOverhead();
      follow.snap(visual, GLADE);
      expect(follow.isOverhead()).toBe(false);
      expect(follow.getTilt()).toBe(0);
    });
  });
});
