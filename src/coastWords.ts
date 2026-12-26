// What the screen says on the cliff-top: to a caterpillar keeping warm through the
// winter, and to a male who guards his ground and then goes to find a female.

import { HER, type FlightSimulation } from './game/flight';
import type { GameEvent, GameSimulation } from './game/simulation';
import { COLD, FIT, READY, type TerritoryNews } from './game/territory';
import { CHILLY } from './game/winter';

export interface Pill {
  text: string;
  tone: 'safe' | 'danger' | 'golden';
}

export interface Note {
  text: string;
  tone: 'info' | 'warn' | 'good';
}

/** Where the arrow leads: to shelter before a frost, or to the sun when it is getting cold. */
export function wayToWarmth({ winter, caterpillar, layout }: GameSimulation) {
  if (!winter || winter.sheltered) return null;
  const { x, z } = caterpillar;
  const away = (spot: Readonly<{ x: number; z: number }>) => Math.hypot(spot.x - x, spot.z - z);
  if (winter.spell !== 'mild') {
    return layout.shelters.reduce((best, next) => (away(next) < away(best) ? next : best));
  }
  return winter.sun < 0.4 && winter.warmth < CHILLY + 8 ? winter.light.nearest(x, z) : null;
}

export function winterStatus(sim: GameSimulation): { goal: string; hide: string; pill: Pill | null } {
  const { caterpillar, phase } = sim;
  const { act, warmth, sun, sheltered, bird, spell } = sim.winter!;
  const lying = caterpillar.isHidden || caterpillar.isBlending;
  const hunted = bird.state === 'circling' || bird.state === 'diving';
  const goal =
    phase === 'ready_to_pupate'
      ? 'Find the glowing stem to pupate!'
      : caterpillar.isHiding && caterpillar.munchProgress > 0
        ? 'Bite paused…'
        : caterpillar.isMunching
          ? warmth < CHILLY
            ? 'Too cold to eat fast…'
            : 'Munching fresh grass…'
          : caterpillar.onEatenPlant
            ? 'All eaten here! Find a fresh tuft'
            : spell !== 'mild'
              ? 'Shelter from the frost'
            : act === 'winter'
              ? 'Eat while it is mild'
              : 'Eat fresh green grass';
  const hide = caterpillar.isHidden
    ? 'Curled up warm'
    : sheltered
      ? 'Hold: curl up'
      : caterpillar.isBlending
        ? 'Like a blade'
        : 'Hold to freeze';
  return { goal, hide, pill: pill() };

  function pill(): Pill | null {
    if (hunted) {
      return lying
        ? { text: 'Keep still. It is looking for you', tone: 'safe' }
        : { text: 'A bird! Stop beside grass and hold Hide', tone: 'danger' };
    }
    if (spell !== 'mild') {
      if (caterpillar.isHidden) return { text: 'Snug! Wait here until the frost has gone', tone: 'safe' };
      if (sheltered) return { text: 'Hold Hide to curl up out of the frost', tone: 'golden' };
      return spell === 'coming'
        ? { text: 'Frost is coming! Get to a tussock', tone: 'danger' }
        : { text: 'Freezing! Get into a tussock', tone: 'danger' };
    }
    if (caterpillar.isHidden && act === 'winter') return { text: 'It is mild again. Out you go and eat', tone: 'golden' };
    if (warmth < CHILLY && sun < 0.4) return { text: 'Freezing! Follow the circle to the sun', tone: 'danger' };
    if (phase === 'ready_to_pupate') return { text: 'Fully grown! Find the golden stem', tone: 'golden' };
    if (caterpillar.isBlending) return { text: 'Stretched along the grass, like a blade', tone: 'safe' };
    if (sun > 0.6 && warmth < 60) return { text: 'Warming up in the sun', tone: 'safe' };
    return null;
  }
}

export interface WinterNotes {
  /** What to say about this, if anything. */
  about(event: GameEvent, sim: GameSimulation): Note | null;
}

export function createWinterNotes(): WinterNotes {
  const said = new Set<string>();
  function once(key: string, text: string, tone: Note['tone'] = 'info'): Note | null {
    if (said.has(key)) return null;
    said.add(key);
    return { text, tone };
  }
  return {
    about(event, sim) {
      switch (event.type) {
        case 'chilled':
          return sim.winter?.spell === 'mild'
            ? once('cold', 'You slow down as you get cold. Move into the sun to warm up.', 'warn')
            : null;
        case 'frost_coming':
          return once('frost', 'The sun is going in, and a hard frost is on its way. Get into a tussock and hold Hide!', 'warn');
        case 'thaw':
          return event.safe
            ? once('thaw', 'Snug and safe! The real caterpillar feeds in every mild spell, all winter long.', 'good')
            : null;
        case 'bird_seen':
          return once('bird', 'A bird! Stop beside some grass, or in a tussock, and hold Hide.', 'warn');
        case 'bird_missed':
          return { text: 'It never saw you. You look just like a blade of grass!', tone: 'good' };
        case 'player_hit':
          if (event.vitalityRemaining === 0) return null;
          return {
            text:
              sim.winter?.caughtBy === 'cold'
                ? 'The frost bit! Stay in the sun, or shelter in a tussock before the cold gets in.'
                : 'Pecked! That cost you a leaf. When a bird comes, stop beside some grass and hold Hide.',
            tone: 'warn',
          };
        case 'pupation_ready':
          return { text: 'Full size! Tap View to look from above and find the golden stem.', tone: 'good' };
        default:
          return null;
      }
    },
  };
}

export function territoryBadge({ territory, adult }: FlightSimulation): string {
  const { act, seenOff } = territory!;
  return act === 'hot' ? 'Find her' : `Rivals ${seenOff}/${adult.territory!.rivals}`;
}

export function territoryGoal({ butterfly, territory, drink }: FlightSimulation): string {
  const { act, warmth, rival, sparring } = territory!;
  if (butterfly.mode === 'laying') return 'You found her!';
  if (sparring) return 'Up you go!';
  if (butterfly.drinking) return 'Drinking nectar…';
  if (drink) return 'Find a drink';
  if (act === 'hot') return 'Fast and low: find a female';
  if (warmth < READY && butterfly.mode === 'perched') return 'Basking in the sun…';
  if (warmth < FIT) return 'Bask on a sunny rock';
  return rival?.part === 'about' ? 'Fly at the other male' : 'Keep warm, and watch';
}

export function territoryPill(flight: FlightSimulation): Pill | null {
  const { butterfly, inReach, stats } = flight;
  const { act, warmth, sun, rival, sparring, her } = flight.territory!;
  if (sparring) return { text: 'Round and round, up and up!', tone: 'golden' };
  if (butterfly.mode === 'laying') return { text: 'She has seen you', tone: 'golden' };
  if (butterfly.mode === 'settling' || butterfly.plantId === HER) return null;
  if (butterfly.mode === 'perched') {
    if (butterfly.drinking) return { text: 'Drinking nectar', tone: 'safe' };
    if (act === 'hot') return { text: 'Too hot to sit about. Push the stick to fly', tone: 'golden' };
    if (sun < 0.4) return { text: 'No sun here now. Find a sunny rock', tone: 'danger' };
    return warmth < READY
      ? { text: 'Wings open, warming up…', tone: 'safe' }
      : { text: 'Warm and ready! Push the stick to fly', tone: 'golden' };
  }
  if (inReach?.kind === 'female') return { text: 'There she is! Let go of the stick', tone: 'golden' };
  if (act === 'hot') {
    return her && flight.hint
      ? { text: 'Follow the circle to her', tone: 'golden' }
      : { text: 'Look for a flash of orange in the grass', tone: 'safe' };
  }
  if (inReach?.kind === 'rock' && warmth < READY) {
    return sun > 0.5 ? { text: 'Let go of the stick to bask', tone: 'golden' } : null;
  }
  if (warmth < FIT) {
    return warmth < COLD || rival
      ? { text: 'Too cold! Find a sunny rock', tone: 'danger' }
      : null;
  }
  if (rival?.part === 'about' && stats.eggsLaid < 2) return { text: 'Follow the circle to the other male', tone: 'safe' };
  return null;
}

/** What to say as things happen on his ground. `first` is true until one rival has been seen off. */
export function territoryNote(news: TerritoryNews, first: boolean): Note | null {
  switch (news.type) {
    case 'rival_near':
      return first
        ? { text: 'Another male is on your ground! Get warm, then fly right up to him.', tone: 'info' }
        : { text: 'Here comes another one.', tone: 'info' };
    case 'seen_off':
      return news.left > 0 ? { text: `Off he goes! ${news.left} more to see off.`, tone: 'good' } : null;
    case 'heat':
      return { text: 'The clouds have gone and the ground is hot. Fly fast and low, and find a female!', tone: 'good' };
    case 'outflown':
      return { text: 'He is too quick for your cold wings! Bask on a sunny rock first.', tone: 'warn' };
    default:
      return null;
  }
}
