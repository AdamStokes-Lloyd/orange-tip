// What the screen says during a flight: once for a butterfly laying her eggs,
// and once for a moth on the trail of a scent.

import type { FlightWords } from './data/levels';
import type { FlightSimulation } from './game/flight';

export interface FlightStatus {
  badge: string;
  meter: string;
  goal: string;
  /** The line above the controls, or null for none. */
  pill: { text: string; tone: 'safe' | 'danger' | 'golden' } | null;
}

const TIRED = 30;

export function flightStatus(flight: FlightSimulation, words: FlightWords): FlightStatus {
  const { butterfly, stats, adult } = flight;
  const energy = Math.round(butterfly.energy);
  return {
    badge: `${words.badge} ${stats.eggsLaid}/${adult.eggsToLay}`,
    meter: `${words.meter} ${energy}%`,
    goal: flight.scent ? mothGoal(flight) : butterflyGoal(flight),
    pill: flight.scent ? mothPill(flight, energy) : butterflyPill(flight, words, energy),
  };
}

export const isTired = (flight: FlightSimulation) => Math.round(flight.butterfly.energy) < TIRED;

function butterflyGoal({ butterfly }: FlightSimulation) {
  if (butterfly.mode === 'laying') return 'Laying an egg…';
  return butterfly.drinking ? 'Drinking nectar…' : 'Find plants with no egg';
}

function windPill({ gust, butterfly, stats }: FlightSimulation): FlightStatus['pill'] {
  // Only until the idea is clear. After that the wing itself is enough.
  if (gust.active && stats.currentsCaught < 3) {
    return gust.ripe
      ? { text: `Now! Tap ${gust.side === 'left' ? 'Left' : 'Right'}`, tone: 'golden' }
      : { text: `Wind from the ${gust.side}: get ready`, tone: 'safe' };
  }
  if (butterfly.glide > 0) {
    return {
      text: butterfly.chain > 1 ? `Riding the wind ×${butterfly.chain}` : 'Riding the wind',
      tone: 'golden',
    };
  }
  return null;
}

function butterflyPill(
  flight: FlightSimulation,
  words: FlightWords,
  energy: number,
): FlightStatus['pill'] {
  const { phase, butterfly, stats } = flight;
  if (phase === 'waiting') return { text: 'Push the stick to fly', tone: 'golden' };
  if (butterfly.weary !== null && butterfly.mode === 'flying') {
    return { text: `Worn out! Land on a flower: ${Math.ceil(butterfly.weary)}`, tone: 'danger' };
  }
  if (butterfly.mode === 'laying') return { text: 'Laying a single egg…', tone: 'golden' };
  if (butterfly.mode !== 'flying') {
    return { text: butterfly.drinking ? 'Drinking nectar' : 'Push the stick to fly on', tone: 'safe' };
  }
  if (energy < TIRED) return { text: 'Tired: let go above a host plant to drink', tone: 'danger' };
  const wind = windPill(flight);
  if (wind) return wind;
  if (flight.inReach && stats.flowersVisited < 4) {
    return { text: 'Let go of the stick to land', tone: 'golden' };
  }
  return stats.flowersVisited < 1 ? { text: `Fly over ${words.flowers}`, tone: 'safe' } : null;
}

/** Out of the scent this long, he needs telling how to find it again. */
const LOST = 0.9;

function mothGoal({ butterfly, scent }: FlightSimulation) {
  if (butterfly.mode === 'laying') return 'Found her in time!';
  if (scent!.besideHer) return 'There she is!';
  return scent!.lostFor > LOST ? 'Find the scent again' : 'Follow the scent';
}

function mothPill(flight: FlightSimulation, energy: number): FlightStatus['pill'] {
  const { phase, butterfly, scent } = flight;
  if (phase === 'waiting') return { text: 'Push the stick to fly', tone: 'golden' };
  if (butterfly.weary !== null && butterfly.mode === 'flying') {
    return { text: `Almost spent! ${Math.ceil(butterfly.weary)}`, tone: 'danger' };
  }
  if (butterfly.mode === 'laying') return { text: 'She is still waiting. At last!', tone: 'golden' };
  if (butterfly.mode !== 'flying') {
    return scent!.besideHer ? null : { text: 'Push the stick to fly on', tone: 'safe' };
  }
  if (scent!.besideHer) return { text: 'Let go of the stick to land beside her', tone: 'golden' };
  if (scent!.lostFor > LOST) {
    return flight.hint
      ? { text: 'The arrow points back to the scent', tone: 'golden' }
      : { text: 'Scent lost: swing from side to side', tone: 'danger' };
  }
  const wind = windPill(flight);
  if (wind) return wind;
  return energy < TIRED ? { text: 'His strength is fading', tone: 'danger' } : null;
}
