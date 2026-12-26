// What the screen says during a crawl in the fen: what the spiders are doing,
// when the rain covers a caterpillar's footsteps, and what the right-hand button
// does before and after it grows its horn.

import type { GameEvent, GameSimulation } from './game/simulation';
import { HORN_WORKS_FROM, STIRS_AT } from './game/spiders';

export interface FenStatus {
  goal: string;
  button: {
    title: string;
    note: string;
    look: 'calm' | 'ready' | 'now' | 'out' | 'resting';
    /** How far through its rest the horn is, from 0 to 1. */
    rested: number;
  };
  /** The line above the controls, or null for none. */
  pill: { text: string; tone: 'safe' | 'danger' | 'golden' } | null;
}

export function fenStatus(sim: GameSimulation): FenStatus {
  return { goal: goal(sim), button: button(sim), pill: pill(sim) };
}

function goal({ caterpillar, phase }: GameSimulation): string {
  if (phase === 'ready_to_pupate') return 'Full! Find the old reed stem';
  if (caterpillar.isHiding && caterpillar.munchProgress > 0) return 'Bite paused…';
  if (caterpillar.isMunching) return 'Munching ferny leaves…';
  return caterpillar.onEatenPlant ? 'All eaten here! Find a fresh plant' : 'Eat Milk-parsley';
}

const hunting = ({ predator }: GameSimulation) =>
  predator.state === 'warning' || predator.state === 'strike';

/** Close enough now for the horn to put it off. */
const inReach = ({ predator }: GameSimulation) =>
  predator.state === 'strike' ||
  (predator.state === 'warning' && predator.warningProgress >= HORN_WORKS_FROM - 0.08);

function button(sim: GameSimulation): FenStatus['button'] {
  const { horn } = sim.fen!;
  if (!horn.grown) {
    const note = sim.caterpillar.isBlending ? 'Like a dropping' : 'Hold: lie still';
    return { title: 'Hide', note, look: hunting(sim) ? 'now' : 'calm', rested: 1 };
  }
  const rested = 1 - horn.rest / sim.species.horn!.rest;
  if (horn.out > 0) return { title: 'Horn', note: 'Out!', look: 'out', rested: 0 };
  if (horn.rest > 0) return { title: 'Horn', note: 'Resting…', look: 'resting', rested };
  return inReach(sim)
    ? { title: 'Horn', note: 'Now!', look: 'now', rested }
    : { title: 'Horn', note: 'Tap to raise', look: 'ready', rested };
}

function pill(sim: GameSimulation): FenStatus['pill'] {
  const { caterpillar, phase, predator } = sim;
  const { horn, spiders, weather } = sim.fen!;
  if (hunting(sim)) {
    if (!horn.grown) {
      return caterpillar.isBlending
        ? { text: 'Lie still. It thinks you are a bird dropping', tone: 'safe' }
        : { text: 'A spider is coming! Hold Hide', tone: 'danger' };
    }
    if (horn.rest > 0) return { text: 'Your horn is resting. Run!', tone: 'danger' };
    return inReach(sim)
      ? { text: 'Now! Raise your horn', tone: 'golden' }
      : { text: 'A spider is coming! Get ready…', tone: 'danger' };
  }
  if (weather.rain > 0.5) return { text: 'Rain! The spiders cannot feel you', tone: 'safe' };
  if (predator.state === 'patrol' && spiders.some((spider) => spider.alert >= STIRS_AT)) {
    return horn.grown
      ? { text: 'A spider stirs', tone: 'danger' }
      : { text: 'A spider stirs. Stop for a moment', tone: 'danger' };
  }
  if (phase === 'ready_to_pupate') return { text: 'Fully grown! Find the old reed stem', tone: 'golden' };
  return caterpillar.isBlending ? { text: 'Lying still, like a bird dropping', tone: 'safe' } : null;
}

export interface FenNote {
  text: string;
  tone: 'info' | 'warn' | 'good';
}

export interface FenNotes {
  /** What to say about this, if anything. */
  about(event: GameEvent, sim: GameSimulation): FenNote | null;
}

export function createFenNotes(): FenNotes {
  const said = new Set<string>();
  /** Said the first time only, and never again in the same visit. */
  function once(key: string, text: string, tone: FenNote['tone'] = 'info'): FenNote | null {
    if (said.has(key)) return null;
    said.add(key);
    return { text, tone };
  }
  return {
    about(event, sim) {
      const grown = !!sim.fen?.horn.grown;
      switch (event.type) {
        case 'spider_stirs':
          return grown
            ? null
            : once('stirs', 'A spider felt you walk. Stop, and it will settle down again.', 'warn');
        case 'predator_dodged':
          return grown
            ? { text: 'Out of its reach! It has gone back to its stem.', tone: 'good' }
            : { text: 'It has lost you. Nobody looks twice at a bird dropping!', tone: 'good' };
        case 'horn_worked':
          return (
            once('horn', 'It worked! Your horn smells of rotting pineapple, and the spider ran.', 'good') ?? {
              text: 'Your horn put it off!',
              tone: 'good',
            }
          );
        case 'horn_tired':
          return once('tired', 'Your horn needs a rest before you can raise it again.');
        case 'rain_starts':
          return once('rain', 'Rain! It drums on the leaves, so the spiders cannot feel you walk.', 'good');
        case 'player_hit':
          if (event.vitalityRemaining === 0) return null;
          return {
            text: grown
              ? 'Bitten! That cost you a leaf. Wait until the spider is right beside you, then tap Horn.'
              : 'Bitten! That cost you a leaf. When a spider comes, hold Hide and let go of the stick.',
            tone: 'warn',
          };
        case 'pupation_ready':
          return { text: 'Full size! Tap View to look from above and find the old reed stem.', tone: 'good' };
        default:
          return null;
      }
    },
  };
}
