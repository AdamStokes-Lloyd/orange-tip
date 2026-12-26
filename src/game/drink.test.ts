import { describe, expect, it } from 'vitest';
import { flightStatus } from '../flightWords';
import { LEVELS } from '../data/levels';
import { createFlightSimulation, TIRED, type FlightInput } from './flight';

const DT = 1 / 60;
const LET_GO: FlightInput = { steerX: 0, steerY: 0, press: null };
/** Round and round, so that her strength runs down wherever she is. */
const CIRCLE: FlightInput = { steerX: 0.8, steerY: 0.6, press: null };

// The Emperor Moth cannot feed.
const levels = LEVELS.filter((level) => !level.species.adult.scent);

function tired(level: (typeof LEVELS)[number], seed: number) {
  const sim = createFlightSimulation(level.species, level.habitat, seed);
  for (let t = 0; t < 120 && sim.butterfly.energy >= TIRED - 1; t += DT) sim.step(DT, CIRCLE);
  return sim;
}

describe.each(levels)('a tired butterfly in $id', (level) => {
  it('is not sent for a drink while she is strong', () => {
    const sim = createFlightSimulation(level.species, level.habitat, 3);
    for (let t = 0; t < 2; t += DT) sim.step(DT, CIRCLE);
    expect(sim.drink).toBeNull();
    // A cold male's arrow points to a rock in the sun instead.
    if (!sim.territory) expect(sim.hint).toBeNull();
  });

  it('reaches a drink in time by going only where the arrow points', () => {
    const lost: number[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const sim = tired(level, seed);
      const { butterfly } = sim;
      expect(sim.hint).toBe(sim.drink);
      expect(sim.drink!.nectar).toBeGreaterThan(0);
      for (let t = 0; t < 30 && !butterfly.drinking && sim.phase === 'flying'; t += DT) {
        const { hint, inReach } = sim;
        if (!hint || (inReach && inReach.nectar > 0)) {
          sim.step(DT, LET_GO);
          continue;
        }
        const angle = Math.atan2(hint.x - butterfly.x, butterfly.z - hint.z) - butterfly.yaw;
        sim.step(DT, { steerX: Math.sin(angle), steerY: Math.max(0.2, Math.cos(angle)), press: null });
      }
      if (!butterfly.drinking) lost.push(seed);
    }
    expect(lost).toEqual([]);
  });

  it('is told about the arrow, and then when to let go', () => {
    const sim = tired(level, 4);
    const pill = () => flightStatus(sim, level.flight).pill!.text;
    if (!sim.inReach) expect(pill()).toContain('Follow the circle to a drink');
    const { x, z } = sim.drink!;
    Object.assign(sim.butterfly, { x, z });
    expect(pill()).toContain('Let go of the stick to drink');
  });
});
