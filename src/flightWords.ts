// What the screen says during a flight: once for a butterfly laying her eggs,
// once for a moth on the trail of a scent, and once for a butterfly who lets her
// eggs fall into the grass.

import { territoryBadge, territoryGoal, territoryPill } from './coastWords';
import type { FlightWords } from './data/levels';
import { TIRED, type FlightSimulation } from './game/flight';
import type { LandedEgg } from './game/scatter';

export interface FlightStatus {
  badge: string;
  meter: string;
  goal: string;
  /** The line above the controls, or null for none. */
  pill: { text: string; tone: 'safe' | 'danger' | 'golden' } | null;
}

export function flightStatus(flight: FlightSimulation, words: FlightWords): FlightStatus {
  const { butterfly, stats, adult } = flight;
  const energy = Math.round(butterfly.energy);
  const [goal, pill] = flight.scent
    ? [mothGoal(flight), mothPill(flight, energy)]
    : flight.scatter
      ? [scatterGoal(flight), scatterPill(flight, words, energy)]
      : flight.territory
        ? [territoryGoal(flight), guardPill(flight, words)]
        : [butterflyGoal(flight), butterflyPill(flight, words)];
  return {
    badge: flight.territory
      ? territoryBadge(flight)
      : `${words.badge} ${stats.eggsLaid}/${adult.eggsToLay}`,
    meter: `${words.meter} ${energy}%`,
    goal,
    pill,
  };
}

export const isTired = (flight: FlightSimulation) => Math.round(flight.butterfly.energy) < TIRED;

function guardPill(flight: FlightSimulation, words: FlightWords): FlightStatus['pill'] {
  if (flight.phase === 'waiting') return { text: 'Push the stick to fly', tone: 'golden' };
  // What is right beside him comes first, then a drink, and then the wind.
  if (flight.inReach?.kind === 'female' || flight.territory!.sparring) return territoryPill(flight);
  return tiredPill(flight, words.flowers) ?? windPill(flight) ?? territoryPill(flight);
}

function butterflyGoal({ butterfly, adult, drink }: FlightSimulation) {
  if (butterfly.mode === 'laying') return 'Laying an egg…';
  if (butterfly.drinking) return 'Drinking nectar…';
  if (drink) return 'Find a drink';
  return adult.choosy ? 'Find the tallest Milk-parsley' : 'Find plants with no egg';
}

/** Too tired to go on: the arrow leads to a drink, and then she must be told to stop for it. */
function tiredPill({ butterfly, drink, inReach }: FlightSimulation, where: string): FlightStatus['pill'] {
  if (butterfly.mode !== 'flying' || Math.round(butterfly.energy) >= TIRED) return null;
  const { weary } = butterfly;
  const left = weary === null ? '' : `: ${Math.ceil(weary)}`;
  if (inReach && inReach.nectar > 0) return { text: `Let go of the stick to drink${left}`, tone: 'golden' };
  const state = weary === null ? 'Tired!' : 'Worn out!';
  const way = drink ? 'Follow the circle to a drink' : `Let go above ${where}`;
  return { text: `${state} ${way}${left}`, tone: 'danger' };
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

function butterflyPill(flight: FlightSimulation, words: FlightWords): FlightStatus['pill'] {
  const { phase, butterfly, stats, adult, weather } = flight;
  if (phase === 'waiting') return { text: 'Push the stick to fly', tone: 'golden' };
  if (butterfly.mode === 'laying') return { text: 'Laying a single egg…', tone: 'golden' };
  if (butterfly.mode !== 'flying') {
    if (butterfly.drinking && adult.sips) {
      return { text: 'Beat your wings: Left, Right, Left…', tone: 'golden' };
    }
    const plant = flight.flowers.find(({ id }) => id === butterfly.plantId);
    if (plant?.isHost && !plant.visited && !butterfly.drinking) {
      return { text: 'Checking the plant…', tone: 'safe' };
    }
    if (butterfly.mode === 'settling') return null;
    if (weather && weather.rain > 0.4) return { text: 'Sheltering until the rain stops', tone: 'safe' };
    return { text: butterfly.drinking ? 'Drinking nectar' : 'Push the stick to fly on', tone: 'safe' };
  }
  const tired = tiredPill(flight, adult.choosy ? words.flowers : 'a host plant');
  if (tired) return tired;
  const landing = { text: 'Let go of the stick to land', tone: 'golden' } as const;
  // The first flower is worth more than the first wind.
  if (flight.inReach && stats.flowersVisited < 1) return landing;
  const wind = windPill(flight);
  if (wind) return wind;
  if (flight.inReach && stats.flowersVisited < 4) return landing;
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
      ? { text: 'Follow the circle back to the scent', tone: 'golden' }
      : { text: 'Scent lost: swing from side to side', tone: 'danger' };
  }
  const wind = windPill(flight);
  if (wind) return wind;
  return energy < TIRED ? { text: 'His strength is fading', tone: 'danger' } : null;
}

/** The first few eggs are talked through. After that the button and the mark are enough. */
const LEARNING_EGGS = 4;

function scatterGoal({ butterfly, scatter, stats, drink }: FlightSimulation) {
  if (butterfly.drinking) return 'Drinking nectar…';
  const patch = scatter!.over;
  if (drink && !patch) return 'Find a drink';
  if (patch) return patch.eggs > 0 ? `${scatter!.perPatch - patch.eggs} more here` : 'Drop eggs here';
  return stats.eggsLaid > 0 ? 'Find more red grass' : 'Drop eggs in the red grass';
}

function scatterPill(
  flight: FlightSimulation,
  words: FlightWords,
  energy: number,
): FlightStatus['pill'] {
  const { phase, butterfly, stats, scatter, inReach } = flight;
  if (phase === 'waiting') return { text: 'Push the stick to fly', tone: 'golden' };
  if (butterfly.mode !== 'flying') {
    if (butterfly.drinking) return { text: 'Drinking nectar', tone: 'safe' };
    if (butterfly.mode === 'settling') return null;
    return scatter!.over
      ? { text: 'Tap Egg to let one fall', tone: 'golden' }
      : { text: 'Push the stick to fly on', tone: 'safe' };
  }
  // Over the right grass for only a moment, so this comes before anything else.
  if (scatter!.over && stats.eggsLaid < LEARNING_EGGS && butterfly.weary === null) {
    return { text: 'Now! Tap Egg', tone: 'golden' };
  }
  const tired = tiredPill(flight, words.flowers);
  if (tired) return tired;
  const wind = windPill(flight);
  if (wind) return wind;
  if (inReach && inReach.nectar > 0 && energy < 70 && stats.flowersVisited < 4) {
    return { text: 'Let go of the stick to land and drink', tone: 'golden' };
  }
  return stats.eggsLaid < 1 ? { text: 'Fly over the red grass', tone: 'safe' } : null;
}

export interface EggMessage {
  text: string;
  tone: 'info' | 'warn' | 'good';
}

/** Out of date as soon as the ring is over a patch with room in it. */
export const FULL_PATCH = 'This patch has enough';

/** What to say about an egg that has just landed. Most need no words at all. */
export function eggMessage(egg: Readonly<LandedEgg>, flight: FlightSimulation): EggMessage | null {
  const { stats, scatter } = flight;
  if (flight.phase !== 'flying') return null;
  if (egg.where === 'counted') {
    if (stats.eggsLaid === 1) {
      return { text: 'In the right grass! The egg is greenish now, and soon turns white.', tone: 'good' };
    }
    if (egg.left > 0) return null;
    const sown = scatter!.patches.filter((patch) => patch.eggs === scatter!.perPatch).length;
    return sown === 1
      ? { text: `That is enough here: ${scatter!.perPatch} to a patch. Fly on to more red grass.`, tone: 'good' }
      : { text: `${FULL_PATCH}. Fly on.`, tone: 'good' };
  }
  if (egg.where === 'sown') return { text: `${FULL_PATCH} already.`, tone: 'info' };
  // Only while it is new. After that the dull ring says it.
  return stats.eggsLaid < LEARNING_EGGS
    ? { text: 'Lost! Aim the ring at the red grass. An egg flies on a little way with you.', tone: 'warn' }
    : null;
}
