import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createBodyTrail } from './bodyTrail';
import { DOWNLAND_HABITAT, MARBLED_WHITE_SPECIES } from './data/species';
import { createGameSimulation, type SimInput } from './game/simulation';
import { alongStem } from './game/stems';

const DT = 1 / 60;
const UP: SimInput = { wishX: 0, wishZ: 0, hideHeld: false, climb: 1 };

function climber() {
  const sim = createGameSimulation(MARBLED_WHITE_SPECIES, DOWNLAND_HABITAT, 3);
  sim.reset(3);
  const { caterpillar } = sim;
  const night = sim.night!;
  const trail = createBodyTrail();
  // It is drawn growing a little at a time, as here, and not all at once.
  let scale = caterpillar.bodyScale;
  const long = () => 1.89 * scale;
  trail.reset(caterpillar.x, caterpillar.z, 2.36);
  const play = (seconds: number, input: () => SimInput, check = () => {}) => {
    for (let t = 0; t < seconds; t += DT) {
      sim.step(DT, input());
      scale += (caterpillar.bodyScale - scale) * (1 - Math.exp(-5 * DT));
      trail.follow(caterpillar, scale, long(), {
        posture: caterpillar.posture!,
        stems: night.stems,
      });
      check();
    }
  };
  const onto = (): SimInput => {
    const dx = night.stems[0].x - caterpillar.x;
    const dz = night.stems[0].z - caterpillar.z;
    const far = Math.hypot(dx, dz) || 1;
    return { wishX: dx / far, wishZ: dz / far, hideHeld: false, climb: 1 };
  };
  play(2.5, onto);
  return { sim, night, trail, long, play };
}

describe('the body of a climber', () => {
  it('stays on the stem as it sways, with its back to the outside', () => {
    const { night, trail, long, play } = climber();
    play(9, () => UP);
    expect(night.height).toBeGreaterThan(2.4);
    const here = new Vector3();
    const back = new Vector3();
    const middle = { x: 0, y: 0, z: 0 };
    play(3, () => UP, () => {
      for (let along = 0; along <= long(); along += 0.2) {
        trail.along(along, here);
        trail.normal(along, back);
        if (here.y < 1.3) continue;
        alongStem(night.stems[0], here.y, middle);
        const out = new Vector3(here.x - middle.x, 0, here.z - middle.z);
        expect(out.length()).toBeLessThan(0.13);
        expect(out.dot(back)).toBeGreaterThan(-0.01);
      }
    });
  });

  it('never leaves a gap or jumps, all the way up, over and down', () => {
    const { trail, long, play } = climber();
    const spots = [0, 0.25, 0.5, 0.75, 1];
    const last = spots.map(() => new Vector3());
    const here = new Vector3();
    let first = true;
    const steady = () => {
      spots.forEach((spot, i) => {
        trail.along(spot * long(), here);
        if (!first) expect(here.distanceTo(last[i])).toBeLessThan(0.14);
        last[i].copy(here);
      });
      first = false;
    };
    play(5, () => UP, steady);
    play(7, () => ({ ...UP, climb: -1 }), steady);
  });

  it('lands in a ring on its side, and gets up again', () => {
    const { sim, night, trail, long, play } = climber();
    play(9, () => UP);
    play(1.6, () => ({ ...UP, climb: 0, hideHeld: true }));
    expect(night.footing).toBe('ring');
    const head = new Vector3();
    const tail = new Vector3();
    const back = new Vector3();
    trail.at(0, head);
    trail.at(long(), tail);
    // Nose to tail.
    expect(head.distanceTo(tail)).toBeLessThan(0.3 * long());
    trail.normal(long() / 2, back);
    expect(Math.abs(back.y)).toBeLessThan(0.01);
    play(2, () => ({ ...UP, climb: 0 }));
    expect(sim.caterpillar.y).toBe(0);
    trail.normal(long() / 2, back);
    expect(back.y).toBeGreaterThan(0.99);
  });
});
