// Every level in the game: one species, the place it lives, and the words that
// belong to that pairing. The page, the menus and the journal all read from
// here, so a new level arrives as an entry in this list.

import {
  COMMON_WASP,
  CUCKOOFLOWER,
  GARLIC_MUSTARD,
  MEADOW_BUTTERCUP,
  ORANGE_TIP_SPECIES,
  WOODLAND_EDGE_HABITAT,
  type HabitatConfig,
  type SpeciesConfig,
} from './species';

/** The two halves of a life that a player lives, finishes and photographs. */
export type Stage = 'caterpillar' | 'adult';

/** One line of the Field Guide. */
export interface GuideNote {
  /** Names the colour spot beside it: `.swatch-…` in style.css. */
  swatch: string;
  name: string;
  scientificName?: string;
  /** Plain HTML. */
  text: string;
}

export interface Level {
  /** Saved in players' journals, so it must never change. */
  id: string;
  number: number;
  species: SpeciesConfig;
  habitat: HabitatConfig;
  /** Short name of the place, for the title card and the journal. */
  place: string;
  /** What to do, on the title card. Plain HTML. */
  intro: string;
  /** Words that finish the game's own messages. */
  words: {
    /** “Eat …” */
    food: string;
    /** “Get under …” */
    shelter: string;
    /** “Still beside …: harder to notice” */
    blend: string;
    /** “Fly over …” and “Land on … to drink” */
    flowers: string;
    /** “Egg laid! 2 more, each on …” */
    eggSite: string;
    takeOff: string;
  };
  guide: readonly GuideNote[];
  /** Added to the journal once she has laid her eggs. */
  journalNote: string;
}

/** A page that is still blank. It says what is on the way and cannot be played. */
export interface UpcomingLevel {
  number: number;
  commonName: string;
  scientificName: string;
  place: string;
}

const ORANGE_TIP: Level = {
  id: 'orange_tip',
  number: 1,
  species: ORANGE_TIP_SPECIES,
  habitat: WOODLAND_EDGE_HABITAT,
  place: 'Woodland Edge',
  intro: `
    Crawl through a sunlit spring clearing. Eat <strong>Cuckooflower</strong> (pale lilac)
    and <strong>Garlic Mustard</strong> (white clusters) to grow through five instars,
    duck under ferns or fallen oak leaves when a hunting <strong>${COMMON_WASP.shortName}</strong> hums
    close, and climb the sturdy stem to pupate. Then take wing as a butterfly and lay your eggs.`,
  words: {
    food: 'Cuckooflower & Garlic Mustard',
    shelter: 'a fern or fallen oak leaf',
    blend: 'the pods',
    flowers: 'a lilac or white flower',
    eggSite: 'a flower head of its own',
    takeOff: 'Spring again. Your wings are dry, so take to the air!',
  },
  guide: [
    {
      swatch: 'lilac',
      name: CUCKOOFLOWER.commonName,
      scientificName: CUCKOOFLOWER.scientificName,
      text: 'Host plant — pale lilac 4-petalled blooms &amp; seedpods. Crawl close to munch.',
    },
    {
      swatch: 'white',
      name: GARLIC_MUSTARD.commonName,
      scientificName: GARLIC_MUSTARD.scientificName,
      text: 'Host plant — white 4-petalled clusters &amp; heart-shaped leaves.',
    },
    {
      swatch: 'yellow',
      name: MEADOW_BUTTERCUP.commonName,
      scientificName: MEADOW_BUTTERCUP.scientificName,
      text: 'Not a host plant — bright yellow cups. Look elsewhere!',
    },
    {
      swatch: 'fern',
      name: 'Ferns &amp; Fallen Oak Leaves',
      text: `Shelter cover — crawl into the dappled shade and hold <strong>Hide</strong> (or <strong>Space</strong>) when the ${COMMON_WASP.shortName} closes in.`,
    },
    {
      swatch: 'wasp',
      name: COMMON_WASP.commonName,
      scientificName: COMMON_WASP.scientificName,
      text: `${COMMON_WASP.fieldNote} Holding <strong>Hide</strong> beside a host plant’s pods makes you harder to notice, but only cover will shake it off.`,
    },
    {
      swatch: 'chrysalis',
      name: 'Chrysalis',
      text: 'Shaped like a slender thorn and tied to a stem by a silk girdle. It turns from green to brown and waits through winter, about ten months in all.',
    },
    {
      swatch: 'male',
      name: 'Orange-tip, male',
      scientificName: ORANGE_TIP_SPECIES.scientificName,
      text: 'White wings with bright orange tips. Males flutter along the woodland edge looking for females.',
    },
    {
      swatch: 'female',
      name: 'Orange-tip, female',
      text: 'No orange at all: her wing tips are grey-black. Both sexes are mottled mossy green underneath, which hides them at rest.',
    },
    {
      swatch: 'egg',
      name: 'Eggs',
      text: 'One to a flower head. They are laid pale and turn orange within days, so an orange egg means the plant is taken.',
    },
  ],
  journalNote:
    'She lays a single egg on each flower head, and spends about ten months of her life as a chrysalis.',
};

export const LEVELS: readonly Level[] = [ORANGE_TIP];

export const UPCOMING_LEVELS: readonly UpcomingLevel[] = [
  {
    number: 2,
    commonName: 'Emperor Moth',
    scientificName: 'Saturnia pavonia',
    place: 'Heath and Moor',
  },
];

export function findLevel(id: string | null | undefined): Level | undefined {
  return LEVELS.find((level) => level.id === id);
}

/** Every model a level draws, so that nothing else is downloaded for it. */
export function modelKeys({ species, habitat }: Level): Set<string> {
  return new Set([
    species.caterpillarModelKey,
    species.chrysalisModelKey,
    species.predator.modelKey,
    species.adult.femaleModelKey,
    species.adult.maleModelKey,
    ...[...species.hostPlants, ...species.distractorPlants].map((plant) => plant.modelKey),
    ...habitat.modelKeys,
  ]);
}
