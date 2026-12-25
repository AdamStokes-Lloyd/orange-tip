// What the screen says during a flight: once for a butterfly laying her eggs,
// once for a moth on the trail of a scent, and once for a butterfly who lets her
// eggs fall into the grass.

import type { FlightWords } from './data/levels';
import type { FlightSimulation } from './game/flight';
import type { LandedEgg } from './game/scatter';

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
  const [goal, pill] = flight.scent
    ? [mothGoal(flight), mothPill(flight, energy)]
    : flight.scatter
      ? [scatterGoal(flight), scatterPill(flight, words, energy)]
      : [butterflyGoal(flight), butterflyPill(flight, words, energy)];
  return {
    badge: `${words.badge} ${stats.eggsLaid}/${adult.eggsToLay}`,
    meter: `${words.meter} ${energy}%`,
    goal,
    pill,
  };
}

export const isTired = (flight: FlightSimulation) => Math.round(flight.butterfly.energy) < TIRED;

function butterflyGoal({ butterfly, adult }: FlightSimulation) {
  if (butterfly.mode === 'laying') return 'Laying an egg…';
  if (butterfly.drinking) return 'Drinking nectar…';
  return adult.choosy ? 'Find the tallest Milk-parsley' : 'Find plants with no egg';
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
  const { phase, butterfly, stats, adult, weather } = flight;
  if (phase === 'waiting') return { text: 'Push the stick to fly', tone: 'golden' };
  if (butterfly.weary !== null && butterfly.mode === 'flying') {
    return { text: `Worn out! Land on a flower: ${Math.ceil(butterfly.weary)}`, tone: 'danger' };
  }
  if (butterfly.mode === 'laying') return { text: 'Laying a single egg…', tone: 'golden' };
  if (butterfly.mode !== 'flying') {
    if (butterfly.drinking && adult.sips) {
      return { text: 'Beat your wings: Left, Right, Left…', tone: 'golden' };
    }
    if (weather && weather.rain > 0.4) return { text: 'Sheltering until the rain stops', tone: 'safe' };
    return { text: butterfly.drinking ? 'Drinking nectar' : 'Push the stick to fly on', tone: 'safe' };
  }
  if (energy < TIRED) {
    const where = adult.choosy ? words.flowers : 'a host plant';
    return { text: `Tired: let go above ${where} to drink`, tone: 'danger' };
  }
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

/** The first few eggs are talked through. After that the button and the mark are enough. */
const LEARNING_EGGS = 4;

function scatterGoal({ butterfly, scatter, stats }: FlightSimulation) {
  if (butterfly.drinking) return 'Drinking nectar…';
  const patch = scatter!.over;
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
  if (butterfly.weary !== null && butterfly.mode === 'flying') {
    return { text: `Worn out! Land and drink: ${Math.ceil(butterfly.weary)}`, tone: 'danger' };
  }
  if (butterfly.mode !== 'flying') {
    if (butterfly.drinking) return { text: 'Drinking nectar', tone: 'safe' };
    return scatter!.over
      ? { text: 'Tap Egg to let one fall', tone: 'golden' }
      : { text: 'Push the stick to fly on', tone: 'safe' };
  }
  // Over the right grass for only a moment, so this comes before anything else.
  if (scatter!.over && stats.eggsLaid < LEARNING_EGGS) return { text: 'Now! Tap Egg', tone: 'golden' };
  if (energy < TIRED) {
    return { text: `Tired: let go above ${words.flowers} to drink`, tone: 'danger' };
  }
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
      : { text: 'This patch has enough. Fly on.', tone: 'good' };
  }
  if (egg.where === 'sown') return { text: 'This patch has enough already.', tone: 'info' };
  // Only while it is new. After that the dull ring says it.
  return stats.eggsLaid < LEARNING_EGGS
    ? { text: 'Lost! Aim the ring at the red grass. An egg flies on a little way with you.', tone: 'warn' }
    : null;
}
