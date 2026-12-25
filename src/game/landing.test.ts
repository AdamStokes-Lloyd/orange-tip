import { describe, expect, it } from 'vitest';
import { flightStatus } from '../flightWords';
import { LEVELS } from '../data/levels';
import { createFlightSimulation, type FlightInput } from './flight';

const DT = 1 / 60;
const LET_GO: FlightInput = { steerX: 0, steerY: 0, press: null };
const AHEAD: FlightInput = { steerX: 0, steerY: 1, press: null };

/** Rushing past a flower on the wind, and already on the way out of its reach. */
function rushingPast(level: (typeof LEVELS)[number], seed: number) {
  const sim = createFlightSimulation(level.species, level.habitat, seed);
  sim.step(DT, AHEAD);
  const goal = sim.scent ? sim.goals[0] : sim.flowers.find((flower) => flower.nectar > 0)!;
  // Towards the middle of the glade, so that nothing turns it back.
  const yaw = Math.atan2(-goal.x, goal.z);
  Object.assign(sim.butterfly, {
    x: goal.x + Math.sin(yaw),
    z: goal.z - Math.cos(yaw),
    yaw,
    speed: sim.adult.glideSpeed,
    glide: 2,
  });
  sim.step(DT, AHEAD);
  return sim;
}

describe.each(LEVELS)('landing in $id', (level) => {
  it('always follows from letting go above a flower, however fast she is going', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const sim = rushingPast(level, seed);
      expect(sim.inReach).not.toBeNull();
      const target = sim.inReach!.id;
      for (let t = 0; t < 1.5 && sim.butterfly.mode === 'flying'; t += DT) sim.step(DT, LET_GO);
      expect(sim.butterfly.mode).not.toBe('flying');
      expect(sim.butterfly.plantId).toBe(target);
    }
  });

  it('is called off by pushing the stick again', () => {
    const sim = rushingPast(level, 2);
    sim.step(DT, LET_GO);
    for (let t = 0; t < 1; t += DT) sim.step(DT, AHEAD);
    expect(sim.butterfly.mode).toBe('flying');
  });
});

it('never tells her to fly on before she knows whether a plant will do', () => {
  const level = LEVELS.find(({ id }) => id === 'swallowtail')!;
  const sim = createFlightSimulation(level.species, level.habitat, 5);
  sim.step(DT, AHEAD);
  const { x, z } = sim.goals[0];
  Object.assign(sim.butterfly, { x, z, speed: 0 });
  const said = new Set<string | undefined>();
  for (let t = 0; t < 2 && sim.butterfly.mode !== 'laying'; t += DT) {
    sim.step(DT, LET_GO);
    if (sim.butterfly.mode !== 'flying') said.add(flightStatus(sim, level.flight).pill?.text);
  }
  expect(sim.butterfly.mode).toBe('laying');
  expect([...said]).toEqual(['Checking the plant…', 'Laying a single egg…']);
});
