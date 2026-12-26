// What the player has finished, kept in this browser. Small facts only: the
// photos are far too big for this and live in photos.ts.

import type { Stage } from './data/levels';

export interface LevelRecord {
  /** The day each stage was first finished, as YYYY-MM-DD. */
  caterpillar?: string;
  adult?: string;
}

export interface Progress {
  of(levelId: string): Readonly<LevelRecord>;
  /** Notes the first time a stage is finished. Later times keep the first date. */
  finish(levelId: string, stage: Stage): void;
  /** The level to open with next time. */
  lastPlayed(): string | null;
  setLastPlayed(levelId: string): void;
}

const KEY = 'orange-tip.progress';

interface Saved {
  last: string | null;
  levels: Record<string, LevelRecord>;
}

export function createProgress(today: () => string = localDay): Progress {
  const saved = read();

  function write() {
    // The game may be open twice. What the other one has finished since then counts as well.
    for (const [id, theirs] of Object.entries(read().levels)) {
      const ours = (saved.levels[id] ??= {});
      for (const stage of ['caterpillar', 'adult'] as const) {
        const day = theirs[stage];
        if (day && !(ours[stage]! <= day)) ours[stage] = day;
      }
    }
    try {
      window.localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Private browsing. This visit still remembers.
    }
  }

  return {
    of: (levelId) => saved.levels[levelId] ?? {},
    finish(levelId, stage) {
      const record = (saved.levels[levelId] ??= {});
      if (record[stage]) return;
      record[stage] = today();
      write();
    },
    lastPlayed: () => saved.last,
    setLastPlayed(levelId) {
      if (saved.last === levelId) return;
      saved.last = levelId;
      write();
    },
  };
}

/** Anything unreadable is left out, rather than losing the rest or stopping the game. */
function read(): Saved {
  const saved: Saved = { last: null, levels: {} };
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    if (!isObject(raw)) return saved;
    if (typeof raw.last === 'string') saved.last = raw.last;
    for (const [id, entry] of Object.entries(isObject(raw.levels) ? raw.levels : {})) {
      if (!isObject(entry)) continue;
      const record: LevelRecord = {};
      if (isDay(entry.caterpillar)) record.caterpillar = entry.caterpillar;
      if (isDay(entry.adult)) record.adult = entry.adult;
      saved.levels[id] = record;
    }
  } catch {
    // Storage is optional, and so is what is in it.
  }
  return saved;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isDay(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value);
}

/** Today where the player is, not in Greenwich. */
export function localDay(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** “25 December 2026” */
export function longDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
