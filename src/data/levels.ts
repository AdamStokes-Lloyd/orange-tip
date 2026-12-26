// Every level in the game: one species, the place it lives, and the words that
// belong to that pairing. The page, the menus and the journal all read from
// here, so a new level arrives as an entry in this list.

import {
  BOG_ASPHODEL,
  BRAMBLE,
  COAST_HABITAT,
  COCKS_FOOT,
  COMMON_WASP,
  CUCKOOFLOWER,
  DOWNLAND_HABITAT,
  EMPEROR_MOTH_SPECIES,
  FEN_HABITAT,
  GARLIC_MUSTARD,
  GROUND_BEETLE,
  HAWKWEED,
  HEATHER,
  KNAPWEED,
  MARBLED_WHITE_SPECIES,
  MEADOW_BUTTERCUP,
  MILK_PARSLEY,
  MOOR_HABITAT,
  ORANGE_TIP_SPECIES,
  RAGGED_ROBIN,
  RED_FESCUE,
  STONECHAT,
  STRETCH_SPIDER,
  SWALLOWTAIL_SPECIES,
  WALL_BROWN_SPECIES,
  WOODLAND_EDGE_HABITAT,
  YORKSHIRE_FOG,
  type HabitatConfig,
  type SpeciesConfig,
} from './species';
import type { SeasonName } from '../game/seasons';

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

/** Names for the parts of the flight. */
export interface FlightWords {
  /** What is being counted, beside “1/3”. */
  badge: string;
  /** What runs down as they fly. */
  meter: string;
  /** “Fly over …” and “Land on … to drink”. Unused by an adult that cannot drink. */
  flowers: string;
  /** On the card at the end. */
  counted: string;
  wonTitle: string;
  /** A tick in the journal once the adult's part is done. */
  done: string;
}

export interface Level {
  /** Saved in players' journals, so it must never change. */
  id: string;
  number: number;
  wings: 'Butterfly' | 'Moth';
  species: SpeciesConfig;
  habitat: HabitatConfig;
  /** Short name of the place, for the title card and the journal. */
  place: string;
  /** When the crawl and the flight happen, for the birds. Spring for both, unless it says otherwise. */
  songs?: { crawl: SeasonName; flight: SeasonName };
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
    /** “Egg laid! 2 more, each on …” */
    eggSite: string;
    takeOff: string;
    /** While it goes up the stem to pupate. */
    climbing: string;
    /** Asks for a photo of the adult, near the end. */
    photo: string;
  };
  flight: FlightWords;
  guide: readonly GuideNote[];
  /** Added to the journal once she has laid her eggs. */
  journalNote: string;
  /** Models that can be turned about and looked at from its journal page. */
  study?: StudyModels;
}

export interface StudyModels {
  male: string;
  female: string;
  caterpillar: string;
}

/** A journal page for a future level. Its models can be studied before it is playable. */
export interface UpcomingLevel {
  number: number;
  commonName: string;
  scientificName: string;
  place: string;
  preview?: StudyModels;
}

const ORANGE_TIP: Level = {
  id: 'orange_tip',
  number: 1,
  wings: 'Butterfly',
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
    eggSite: 'a flower head of its own',
    takeOff: 'Spring again. Your wings are dry, so take to the air!',
    climbing: 'Up the stem, to spin a girdle of silk…',
    photo: 'One egg to go. Tap the camera for a photo of her to keep in your journal.',
  },
  flight: {
    badge: 'Eggs',
    meter: 'Energy',
    flowers: 'a lilac or white flower',
    counted: 'Eggs laid',
    wonTitle: 'The Cycle Begins Again',
    done: 'Eggs laid',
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

const EMPEROR_MOTH: Level = {
  id: 'emperor_moth',
  number: 2,
  wings: 'Moth',
  species: EMPEROR_MOTH_SPECIES,
  habitat: MOOR_HABITAT,
  place: 'Heather Moor',
  intro: `
    Eat all the <strong>Heather</strong> and <strong>Bramble</strong> you can, because an Emperor
    Moth never eats again. Hide from the <strong>${COMMON_WASP.shortName}</strong> under bracken or
    birch bark, then spin your cocoon. In spring, fly out over the moor by day and follow a
    <strong>scent on the wind</strong> to find a female.`,
  words: {
    food: 'Heather & Bramble',
    shelter: 'bracken or a curl of birch bark',
    blend: 'its food plant',
    eggSite: 'heather',
    takeOff: 'April on the moor. A female is out there, and her scent is on the wind!',
    climbing: 'Up the stem, to spin a cocoon…',
    photo: 'Tap the camera for a photo of him to keep in your journal.',
  },
  flight: {
    badge: 'Found',
    meter: 'Strength',
    flowers: 'heather',
    counted: 'Females found',
    wonTitle: 'He Got There First',
    done: 'Mate found',
  },
  guide: [
    {
      swatch: 'heather',
      name: HEATHER.commonName,
      scientificName: HEATHER.scientificName,
      text: 'Food plant — wiry clumps with tiny leaves, and purple bells in late summer.',
    },
    {
      swatch: 'white',
      name: BRAMBLE.commonName,
      scientificName: BRAMBLE.scientificName,
      text: 'Food plant — arching stems with toothed leaves and pale pink flowers.',
    },
    {
      swatch: 'yellow',
      name: BOG_ASPHODEL.commonName,
      scientificName: BOG_ASPHODEL.scientificName,
      text: 'Not a food plant — spikes of yellow stars. Look elsewhere!',
    },
    {
      swatch: 'fern',
      name: 'Bracken &amp; Birch Bark',
      text: `Shelter — crawl right under and hold <strong>Hide</strong> (or <strong>Space</strong>) when the ${COMMON_WASP.shortName} closes in.`,
    },
    {
      swatch: 'wasp',
      name: COMMON_WASP.commonName,
      scientificName: COMMON_WASP.scientificName,
      text: 'Wasps hunt many kinds of caterpillar to feed the grubs in their nest.',
    },
    {
      swatch: 'emperor-young',
      name: 'Caterpillar',
      text: 'Black and orange when small. Later it is green with black hoops and coloured spots.',
    },
    {
      swatch: 'cocoon',
      name: 'Cocoon',
      text: 'Papery, brown and shaped like a pear. A ring of spines lets the moth out, and keeps others from getting in.',
    },
    {
      swatch: 'emperor-male',
      name: 'Emperor Moth, male',
      scientificName: EMPEROR_MOTH_SPECIES.scientificName,
      text: 'Bright orange hindwings and broad, feathery antennae. He flies fast by day, following scent.',
    },
    {
      swatch: 'emperor-female',
      name: 'Emperor Moth, female',
      text: 'Larger, and pale grey. She rests by day and gives off a scent that males can follow from far away. She flies at night.',
    },
    {
      swatch: 'scent',
      name: 'The scent',
      text: 'It drifts downwind from her, so fly <strong>into</strong> the wind. If you lose it, swing from side to side until you cross it again. The winds come closest together on the trail.',
    },
  ],
  journalNote:
    'He never eats as a moth. All his strength comes from what he ate as a caterpillar.',
};

const MARBLED_WHITE: Level = {
  id: 'marbled_white',
  number: 3,
  wings: 'Butterfly',
  species: MARBLED_WHITE_SPECIES,
  habitat: DOWNLAND_HABITAT,
  place: 'Chalk Downland',
  songs: { crawl: 'spring', flight: 'summer' },
  intro: `
    By night, push into a tuft of <strong>Red Fescue</strong> to climb its tall stem, and eat the
    leaves. A <strong>beetle</strong> hunts on the ground below. When the birds begin to sing, dawn
    is coming: climb down and hold <strong>Hide</strong> at the foot of the grass before sunrise.
    Then fly over the summer flowers, and scatter your eggs.`,
  words: {
    food: 'the leaves up the tall grass',
    shelter: 'the foot of a grass tuft',
    blend: 'the grass',
    eggSite: 'Red Fescue',
    takeOff: 'July, and the downs are in flower. Take to the air!',
    climbing: 'Into the moss, to turn into a chrysalis…',
    photo: 'Tap the camera for a photo of her to keep in your journal.',
  },
  flight: {
    badge: 'Eggs',
    meter: 'Energy',
    flowers: 'a tall purple flower',
    counted: 'Eggs in the right grass',
    wonTitle: 'Sown Across the Downs',
    done: 'Eggs scattered',
  },
  guide: [
    {
      swatch: 'fescue',
      name: RED_FESCUE.commonName,
      scientificName: RED_FESCUE.scientificName,
      text: 'Food plant — push into a tuft to climb its tall stem, and eat the leaves on the way up. Its foot is also your hiding place: hold <strong>Hide</strong> there (or <strong>Space</strong>).',
    },
    {
      swatch: 'knapweed',
      name: KNAPWEED.commonName,
      scientificName: KNAPWEED.scientificName,
      text: 'No use to a caterpillar, but Marbled White butterflies love purple flowers.',
    },
    {
      swatch: 'dawn',
      name: 'Sunrise',
      text: 'Birds hunt by sight. When they start to sing, climb down and hide until it is dark again.',
    },
    {
      swatch: 'dropping',
      name: 'Letting go',
      text: 'High on a stem, <strong>Hide</strong> lets go. You fall, curl into a ring and lie still for a moment, as the real caterpillar does. It is the fastest way down.',
    },
    {
      swatch: 'beetle',
      name: GROUND_BEETLE.commonName,
      scientificName: GROUND_BEETLE.scientificName,
      text: `${GROUND_BEETLE.fieldNote} Climb out of its reach, or hide in the foot of a tuft.`,
    },
    {
      swatch: 'fescue-young',
      name: 'Caterpillar',
      text: 'Green or brown, with pale lines and a light brown head. It hatches in summer, sleeps until spring, and only then has its first proper meal.',
    },
    {
      swatch: 'loose-case',
      name: 'Chrysalis',
      text: 'It lies loose on the ground in moss, for about three weeks.',
    },
    {
      swatch: 'marbled',
      name: 'Marbled White',
      scientificName: MARBLED_WHITE_SPECIES.scientificName,
      text: 'Chequered black and white. Males and females look alike from above. She is larger, with a yellowish tinge under her wings.',
    },
    {
      swatch: 'white-egg',
      name: 'Eggs',
      text: 'She does not stick them to a plant. She lets them fall among the grass, from a perch or as she flies.',
    },
  ],
  journalNote:
    'The caterpillar goes to sleep for the winter as soon as it hatches, and eats nothing until spring.',
};

const SWALLOWTAIL: Level = {
  id: 'swallowtail',
  number: 4,
  wings: 'Butterfly',
  species: SWALLOWTAIL_SPECIES,
  habitat: FEN_HABITAT,
  place: 'Norfolk Broads',
  songs: { crawl: 'summer', flight: 'spring' },
  intro: `
    Eat ferny <strong>Milk-parsley</strong> among the reeds. <strong>Spiders</strong> wait along the
    stems, and feel you walk. While you are small, stop and hold <strong>Hide</strong> when one stirs.
    Once you have your bright colours, raise your <strong>Horn</strong> just as it pounces. Then fly
    over the fen, drink from pink flowers, and lay your eggs on the tallest plants.`,
  words: {
    food: 'Milk-parsley',
    shelter: 'nothing at all',
    blend: 'the leaves',
    eggSite: 'a tall Milk-parsley',
    takeOff: 'Late May on the Broads. Lay on the tallest *white heads*, and drink from *pink flowers*',
    climbing: 'Up the old reed, to spin a girdle of silk…',
    photo: 'One egg to go. Tap the camera for a photo of her to keep in your journal.',
  },
  flight: {
    badge: 'Eggs',
    meter: 'Energy',
    flowers: 'a pink flower',
    counted: 'Eggs laid',
    wonTitle: 'High Above the Reeds',
    done: 'Eggs laid',
  },
  guide: [
    {
      swatch: 'milk-parsley',
      name: MILK_PARSLEY.commonName,
      scientificName: MILK_PARSLEY.scientificName,
      text: 'The only plant British Swallowtail caterpillars eat. Tall and ferny, with flat heads of tiny white flowers.',
    },
    {
      swatch: 'ragged-robin',
      name: RAGGED_ROBIN.commonName,
      scientificName: RAGGED_ROBIN.scientificName,
      text: 'No use to a caterpillar, but Swallowtail butterflies love pink flowers.',
    },
    {
      swatch: 'stretch-spider',
      name: STRETCH_SPIDER.commonName,
      scientificName: STRETCH_SPIDER.scientificName,
      text: `${STRETCH_SPIDER.fieldNote} In the game it feels you move, so rain hides your footsteps.`,
    },
    {
      swatch: 'dropping',
      name: 'Young caterpillar',
      text: 'Black with a white saddle, so that it passes for a bird dropping. Hold <strong>Hide</strong> (or <strong>Space</strong>) to keep still.',
    },
    {
      swatch: 'horn',
      name: 'The horn',
      text: 'A forked orange organ that pops out behind the head and smells of rotting pineapple. It puts off insects and small spiders. It needs a rest after each time.',
    },
    {
      swatch: 'swallowtail-larva',
      name: 'Grown caterpillar',
      text: 'After the third moult it is bright green, with black bands and orange spots.',
    },
    {
      swatch: 'reed',
      name: 'Chrysalis',
      text: 'Held low on a reed by a silk girdle all winter. It can live through a spell under water.',
    },
    {
      swatch: 'swallowtail',
      name: 'Swallowtail',
      scientificName: SWALLOWTAIL_SPECIES.scientificName,
      text: 'Our largest butterfly, yellow and black with a tail on each hind wing. She keeps her wings beating even while she drinks: tap <strong>Left</strong> and <strong>Right</strong> in turn.',
    },
    {
      swatch: 'yellow',
      name: 'Eggs',
      text: 'Laid one at a time, on Milk-parsley that stands out in the open. Yellow at first, and darker as they get ready to hatch.',
    },
  ],
  journalNote:
    'In Britain the Swallowtail breeds only in the Norfolk Broads. Its chrysalis can live through a spell under water.',
};

const WALL_BROWN: Level = {
  id: 'wall_brown',
  number: 5,
  wings: 'Butterfly',
  species: WALL_BROWN_SPECIES,
  habitat: COAST_HABITAT,
  place: 'Sea Cliffs',
  songs: { crawl: 'autumn', flight: 'spring' },
  intro: `
    Winter is coming to the cliff-top, and you will be awake for all of it. Eat <strong>fresh green
    grass</strong> where the <strong>sun</strong> falls. When the cold comes, hold <strong>Hide</strong>
    in a straw-coloured <strong>tussock</strong> to stay warm. Then fly as a male: bask on the rocks, see
    off your rivals, and find a female.`,
  words: {
    food: 'fresh green grass',
    shelter: 'a straw-coloured tussock',
    blend: 'the grass',
    eggSite: 'the grass',
    takeOff: 'May on the cliffs. Your wings are dry. Find a rock in the sun and warm them!',
    climbing: 'Up the stem, to hang head down from a pad of silk…',
    photo: 'She must be close by. Tap the camera for a photo of him to keep in your journal.',
  },
  flight: {
    badge: 'Rivals',
    meter: 'Energy',
    flowers: 'a yellow flower',
    counted: 'Rivals seen off',
    wonTitle: 'Low Over the Hot Ground',
    done: 'Found her',
  },
  guide: [
    {
      swatch: 'fresh-grass',
      name: `${COCKS_FOOT.commonName} and ${YORKSHIRE_FOG.commonName}`,
      scientificName: `${COCKS_FOOT.scientificName}, ${YORKSHIRE_FOG.scientificName}`,
      text: 'Two of the grasses it eats. Look for soft green tufts among the short turf.',
    },
    {
      swatch: 'sun-pool',
      name: 'Pools of sun',
      text: 'The sunny gaps between the clouds drift over the cliff. Keep up with them: warmth keeps you quick.',
    },
    {
      swatch: 'tussock',
      name: 'Tussock',
      text: 'An old, straw-coloured clump. Hold <strong>Hide</strong> (or <strong>Space</strong>) inside one to curl up out of the frost.',
    },
    {
      swatch: 'wall-larva',
      name: 'Caterpillar',
      text: 'Green with pale lines, and very hard to see along a blade of grass. It does not sleep through the winter: it feeds whenever the weather is mild.',
    },
    {
      swatch: 'stonechat',
      name: STONECHAT.commonName,
      scientificName: STONECHAT.scientificName,
      text: `${STONECHAT.fieldNote} Stop beside some grass and hold <strong>Hide</strong>.`,
    },
    {
      swatch: 'yellow',
      name: HAWKWEED.commonName,
      scientificName: HAWKWEED.scientificName,
      text: 'No use to the caterpillar, but the butterfly drinks from its yellow flowers.',
    },
    {
      swatch: 'rock',
      name: 'Sunny rocks',
      text: 'Let go of the stick above one to bask with your wings open. Cold wings are slow.',
    },
    {
      swatch: 'wall-male',
      name: 'Wall Brown, male',
      scientificName: WALL_BROWN_SPECIES.scientificName,
      text: 'Bright orange, with a dark band of scent scales across each front wing. Other males look just the same. Fly right up to one to send him off.',
    },
    {
      swatch: 'wall-female',
      name: 'Wall Brown, female',
      text: 'Paler, and without the dark band. She sits low in the grass, so fly low to find her.',
    },
  ],
  journalNote:
    'The caterpillar feeds through mild spells all winter. Walls were once common inland, but most in Britain now live near the coast.',
  study: {
    male: 'butterfly.wall_brown_male',
    female: 'butterfly.wall_brown_female',
    caterpillar: 'caterpillar.wall_brown',
  },
};

export const LEVELS: readonly Level[] = [
  ORANGE_TIP,
  EMPEROR_MOTH,
  MARBLED_WHITE,
  SWALLOWTAIL,
  WALL_BROWN,
];

export const UPCOMING_LEVELS: readonly UpcomingLevel[] = [];

export function findLevel(id: string | null | undefined): Level | undefined {
  return LEVELS.find((level) => level.id === id);
}

/** Every model a level draws, so that nothing else is downloaded for it. */
export function modelKeys({ species, habitat }: Level): Set<string> {
  return new Set([
    species.caterpillarModelKey,
    // Stands in for any caterpillar whose own model does not load. One with a
    // changing coat has only its own.
    ...(species.coat ? [] : ['caterpillar.orange_tip']),
    species.chrysalisModelKey,
    species.predator.modelKey,
    species.adult.femaleModelKey,
    species.adult.maleModelKey,
    ...[...species.hostPlants, ...species.distractorPlants].map((plant) => plant.modelKey),
    ...habitat.modelKeys,
  ]);
}
