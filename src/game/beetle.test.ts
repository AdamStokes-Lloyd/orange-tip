import { describe, expect, it } from 'vitest';
import { DOWNLAND_HABITAT, MARBLED_WHITE_SPECIES } from '../data/species';
import { createBeetle, type Beetle } from './beetle';
import type { Prey } from './wasp';
import { createWorldLayout } from './worldLayout';

const DT = 1 / 60;
const WINDOW = 90;

/** How often it goes right round on the spot, watched for `seconds`. */
function spins(beetle: Beetle, seconds: number, step: () => void) {
  const trail: { x: number; z: number; yaw: number }[] = [];
  let count = 0;
  for (let t = 0; t < seconds; t += DT) {
    step();
    const { x, z, yaw } = beetle.state;
    trail.push({ x, z, yaw });
    if (trail.length < WINDOW) continue;
    let turned = 0;
    for (let i = 1; i < WINDOW; i++) {
      const by = trail[i].yaw - trail[i - 1].yaw;
      turned += Math.atan2(Math.sin(by), Math.cos(by));
    }
    const far = Math.max(...trail.map((one) => Math.hypot(one.x - x, one.z - z)));
    if (Math.abs(turned) > Math.PI * 1.9 && far < 0.8) {
      count += 1;
      trail.length = 0;
    } else trail.shift();
  }
  return count;
}

function newBeetle(seed: number) {
  const layout = createWorldLayout(MARBLED_WHITE_SPECIES, DOWNLAND_HABITAT, seed);
  return { layout, beetle: createBeetle(MARBLED_WHITE_SPECIES.predator, layout) };
}

describe('the beetle', () => {
  it('finds its way round the tufts without turning on the spot', () => {
    let count = 0;
    for (let seed = 1; seed <= 45; seed++) {
      const { beetle } = newBeetle(seed);
      count += spins(beetle, 60, () => beetle.roam(DT));
    }
    expect(count).toBe(0);
  });

  it('looks about for something that has climbed away, without turning on the spot', () => {
    let count = 0;
    let lost = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { layout, beetle } = newBeetle(seed);
      const tuft = layout.plants.filter((plant) => plant.isHost)[seed % 5];
      const prey: Prey = {
        x: tuft.x + 0.4, y: 0, z: tuft.z, yaw: 0, speed: 1, graceTimer: 0,
        bodyRadius: 0.2, hiddenDuration: 0, inShelter: false, isHiding: false, isHidden: false, isBlending: false,
      };
      count += spins(beetle, 60, () => {
        const { state, warningProgress } = beetle.state;
        if (state === 'patrol') prey.y = 0;
        else if (warningProgress > 0.4) prey.y = 2;
        beetle.hunt(DT, prey, (outcome) => (lost += Number(outcome === 'dodged')));
      });
    }
    expect(lost).toBeGreaterThan(5);
    expect(count).toBe(0);
  });
});
