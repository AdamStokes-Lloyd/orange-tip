// What the screen says during a crawl by night: where to climb, when to come
// down, and what the Hide button does at each height.

import type { GameEvent, GameSimulation } from './game/simulation';
import { HIDE_HEIGHT } from './game/nightSimulation';

export interface NightStatus {
  goal: string;
  hide: { title: string; note: string };
  /** The line above the controls, or null for none. */
  pill: { text: string; tone: 'safe' | 'danger' | 'golden' } | null;
}

export function nightStatus(sim: GameSimulation): NightStatus {
  return { goal: goal(sim), hide: hide(sim), pill: pill(sim) };
}

const isUp = (sim: GameSimulation) => {
  const { footing } = sim.night!;
  return footing === 'stem' || footing === 'turn' || footing === 'mount';
};

function goal(sim: GameSimulation): string {
  const { caterpillar, phase, night } = sim;
  if (night!.clock.part === 'asleep') return 'Asleep until dark…';
  if (phase === 'ready_to_pupate') {
    return isUp(sim) ? 'Full! Climb back down' : 'Find the soft moss to pupate!';
  }
  if (caterpillar.isMunching) return 'Munching a leaf…';
  if (!isUp(sim)) return caterpillar.onEatenPlant ? 'All eaten! Find a fresh tuft' : 'Push into a tuft to climb';
  return caterpillar.onEatenPlant ? 'All eaten! Pull down' : 'Push up to climb and eat';
}

function hide(sim: GameSimulation): NightStatus['hide'] {
  const { caterpillar, night } = sim;
  if (isUp(sim) && night!.height > HIDE_HEIGHT) return { title: 'Let go', note: 'Drop down' };
  if (caterpillar.isHidden) return { title: 'Hide', note: 'Hidden in the grass' };
  if (caterpillar.inShelter) return { title: 'Hide', note: 'In the grass · hold!' };
  // Lying still in the open does not fool a bird.
  if (night!.clock.part === 'day') return { title: 'Hide', note: 'Get into a tuft' };
  return { title: 'Hide', note: caterpillar.isBlending ? 'Lying still' : 'Hold to freeze' };
}

/** What to do about the daylight. */
function shelterWords(sim: GameSimulation) {
  if (sim.caterpillar.inShelter) return 'Hold Hide';
  return isUp(sim) ? 'Get down and hide' : 'Hide in a tuft';
}

function pill(sim: GameSimulation): NightStatus['pill'] {
  const { caterpillar, predator, phase, species } = sim;
  const { clock, bird, footing } = sim.night!;
  if (clock.part === 'asleep') return { text: 'Sleeping the day away…', tone: 'safe' };
  if (clock.part === 'day') {
    if (caterpillar.isHidden) return { text: 'Hidden. Stay still until dark', tone: 'safe' };
    if (bird.state === 'away' || bird.state === 'leaving') {
      return { text: `The sun is up! ${shelterWords(sim)}`, tone: 'danger' };
    }
    const high = isUp(sim) && sim.night!.height > HIDE_HEIGHT;
    return { text: `A bird! ${high ? 'Let go now!' : shelterWords(sim)}`, tone: 'danger' };
  }
  if (predator.state === 'warning' || predator.state === 'strike') {
    const name = species.predator.shortName;
    if (caterpillar.isHidden) {
      return { text: `Hidden. Stay still until the ${name} leaves`, tone: 'safe' };
    }
    if (isUp(sim) && !(caterpillar.inShelter && sim.night!.height <= HIDE_HEIGHT)) {
      return { text: `A ${name} is below. Keep climbing!`, tone: 'danger' };
    }
    return {
      text: caterpillar.inShelter
        ? 'In the grass: hold Hide now!'
        : `A ${name}! Climb, or hide in a tuft`,
      tone: 'danger',
    };
  }
  if (clock.dawning) {
    if (caterpillar.isHidden) return { text: 'Hidden. Stay still until dark', tone: 'safe' };
    return {
      text: `Sunrise in ${Math.ceil(clock.untilSunrise)}. ${shelterWords(sim)}`,
      tone: 'golden',
    };
  }
  if (phase === 'ready_to_pupate') return { text: 'Fully grown! Find the soft moss', tone: 'golden' };
  if (footing === 'ring' && caterpillar.isHidden) {
    return { text: caterpillar.isHiding ? 'Hidden. Let go of Hide to uncurl' : 'Curled up and hidden', tone: 'safe' };
  }
  if (caterpillar.isHidden) return { text: 'Hidden at the foot of the grass', tone: 'safe' };
  return null;
}

/** Said the first time each of these happens, and never again in the same life. */
const ONCE: Partial<Record<GameEvent['type'], string>> = {
  climbing: 'Hold the stick up to climb, and down to turn round and come back.',
  landed: 'You curled into a ring, as the real caterpillar does. Hold Hide to stay curled up.',
};

export interface NightNotes {
  /** What to say about this, if anything. */
  about(event: GameEvent, sim: GameSimulation): { text: string; tone: 'info' | 'warn' | 'good' } | null;
}

export function createNightNotes(): NightNotes {
  const said = new Set<string>();
  return {
    about(event, sim) {
      const once = ONCE[event.type];
      if (once) {
        if (said.has(event.type)) return null;
        said.add(event.type);
        return { text: once, tone: 'info' };
      }
      const { night, caterpillar, species } = sim;
      const name = species.predator.shortName;
      switch (event.type) {
        case 'first_light':
          // One thing at a time: the beetle first, and then the light.
          return caterpillar.isHidden || sim.predator.state === 'warning' || sim.predator.state === 'strike'
            ? null
            : { text: 'The birds are waking up, and dawn is coming. Get down and hide!', tone: 'warn' };
        case 'sunrise':
          return { text: 'Sunrise! Hold Hide at the foot of the grass before a bird sees you.', tone: 'warn' };
        case 'nightfall':
          return { text: `Night ${night!.clock.nights}. You slept all day, and now you are hungry!`, tone: 'good' };
        case 'bird_missed':
          return { text: 'The bird has lost you. Stay hidden!', tone: 'good' };
        case 'predator_dodged':
          return {
            text: caterpillar.isHidden
              ? `The ${name} moved on. Well hidden!`
              : isUp(sim)
                ? `Out of reach! The ${name} cannot climb after you.`
                : `The ${name} missed. Keep moving!`,
            tone: 'good',
          };
        case 'player_hit':
          if (event.vitalityRemaining === 0) return null;
          return {
            text:
              night!.clock.part === 'day'
                ? 'Pecked! That cost you a leaf. Hide at the foot of the grass until dark.'
                : `Nipped! That cost you a leaf. Climb out of the ${name}’s reach, or hide in a tuft.`,
            tone: 'warn',
          };
        case 'pupation_ready':
          return {
            text: 'Full size! Climb down, then tap View to look from above and find the moss.',
            tone: 'good',
          };
        default:
          return null;
      }
    },
  };
}
