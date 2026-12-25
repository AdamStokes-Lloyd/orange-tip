// The scent a resting female moth sends downwind, and how a male follows it.
// It leaves her as a thin stream, spreads and weakens as it goes, and wavers
// from side to side. Pure rules, like flight.ts.

export interface ScentRules {
  /** Females to track down. All but the last have already paired. */
  trails: number;
  /** How far away the next one is, nearest and farthest. */
  distance: readonly [number, number];
  /** Half the width of the stream beside her, and how much it gains per unit. */
  width: number;
  spread: number;
  /** How far its middle strays to either side. */
  waver: number;
}

export interface Place {
  x: number;
  z: number;
}

export interface ScentTrail {
  /** The female at the start of the stream, on a plant of this id. */
  readonly source: Readonly<Place & { id: string }>;
  /** The way the wind blows, from her towards him. */
  readonly windX: number;
  readonly windZ: number;
  /** 0 for the first trail. */
  readonly index: number;
  /** Clean air (0) to right in the stream (1). */
  strengthAt(x: number, z: number): number;
  /** The middle of the stream, this far downwind of her. */
  middleAt(along: number, out: Place): Place;
  /** How far downwind of her a place is. Below zero is past her. */
  downwind(x: number, z: number): number;
  /** Half the width of the stream, this far downwind. */
  widthAt(along: number): number;
}

/** Within this she can be smelt whichever way the wind blows. */
const CLOSE = 2.6;

export function createScentTrail(
  rules: ScentRules,
  source: Readonly<Place & { id: string }>,
  from: Readonly<Place>,
  index: number,
  rand: () => number,
): ScentTrail {
  const gap = Math.hypot(from.x - source.x, from.z - source.z) || 1;
  // It reaches him a little to one side, so he has to cast about to pick it up.
  // The first one blows straight to him, to show what it looks like.
  const aside = index === 0 ? 0 : (rand() < 0.5 ? -1 : 1) * (0.12 + 0.1 * rand());
  const bearing = Math.atan2(from.z - source.z, from.x - source.x) + aside;
  const windX = Math.cos(bearing);
  const windZ = Math.sin(bearing);
  const bend = 0.17 + 0.05 * rand();
  const turn = rand() * Math.PI * 2;
  // Starting the waves from him keeps the middle of the first stream on him.
  const reach = index === 0 ? gap : gap * 0.7;

  /** Where the middle of the stream is, to the side of a straight line. */
  function stray(along: number) {
    const grown = Math.min(1, Math.max(0, along) / 9);
    const wave =
      Math.sin((along - reach) * bend) + 0.35 * Math.sin((along - reach) * bend * 2.3 + turn) -
      0.35 * Math.sin(turn);
    return wave * rules.waver * grown;
  }
  const downwind = (x: number, z: number) => (x - source.x) * windX + (z - source.z) * windZ;
  const widthAt = (along: number) => rules.width + rules.spread * Math.max(0, along);

  return {
    source,
    windX,
    windZ,
    index,
    downwind,
    widthAt,
    strengthAt(x, z) {
      const near = Math.hypot(x - source.x, z - source.z);
      const beside = Math.max(0, 1 - Math.max(0, near - CLOSE * 0.5) / (CLOSE * 0.5));
      const along = downwind(x, z);
      if (along < 0) return beside;
      const across = -(x - source.x) * windZ + (z - source.z) * windX;
      const off = (across - stray(along)) / widthAt(along);
      return Math.max(beside, Math.exp(-off * off));
    },
    middleAt(along, out) {
      const across = stray(along);
      out.x = source.x + windX * along - windZ * across;
      out.z = source.z + windZ * along + windX * across;
      return out;
    },
  };
}

/** Picks the next female: far enough to be a journey, and never back where he came from. */
export function chooseSource<T extends Place & { id: string }>(
  places: readonly T[],
  from: Readonly<Place>,
  used: ReadonlySet<string>,
  [nearest, farthest]: readonly [number, number],
  rand: () => number,
): T | null {
  const free = places.filter((place) => !used.has(place.id));
  const gap = (place: T) => Math.hypot(place.x - from.x, place.z - from.z);
  const fair = free.filter((place) => gap(place) >= nearest && gap(place) <= farthest);
  if (fair.length > 0) return fair[Math.floor(rand() * fair.length)];
  return free.sort((a, b) => gap(b) - gap(a))[0] ?? null;
}
