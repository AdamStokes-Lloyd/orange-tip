// Two things that stop a newcomer, and that the picture alone does not explain: food
// that is passed too quickly to bite, and an edge that nothing shows. No page here,
// so that it can be tested.

export interface CrawlMoment {
  /** Against the edge of the world, and still pushing outwards. */
  atEdge: boolean;
  munching: boolean;
  /** Whole bites so far in this life. */
  bites: number;
  /** Hiding, hunted, or not feeding any more. No time for hints. */
  busy: boolean;
}

/** Pushing at the edge for this long is more than a brush with it (s). */
const STUCK = 1.4;
/** Then nothing more about it for a while (s). */
const QUIET = 9;

export const EDGE_HINT = 'This is the edge! Turn round to find *food*';
export const EATING_HINT = 'Too quick! Let go beside your food to *eat*';

export function createCrawlHints() {
  let stuck = 0;
  let quiet = 0;
  let nibbled = false;
  let wasMunching = false;
  let told = false;
  return {
    /** Something to say, or null. */
    step(dt: number, { atEdge, munching, bites, busy }: CrawlMoment): string | null {
      if (wasMunching && !munching && !busy) nibbled = true;
      wasMunching = munching;
      quiet = Math.max(0, quiet - dt);
      stuck = atEdge && !busy ? stuck + dt : 0;
      if (busy || munching) return null;
      if (bites === 0 && nibbled && !told) {
        told = true;
        return EATING_HINT;
      }
      if (stuck < STUCK || quiet > 0) return null;
      quiet = QUIET;
      return EDGE_HINT;
    },
  };
}
