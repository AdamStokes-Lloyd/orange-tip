// Natural history data for the species and habitats in the game.
// Keeping real UK ecology in plain data files makes it straightforward to add
// future levels (Small Heath, Cinnabar moth, Brimstone, or the parasitic wasp)
// without rewriting the simulation engine.

import type { ScentRules } from '../game/scent';
import type { SeasonName } from '../game/seasons';

export type PlantKind =
  | 'cuckooflower'
  | 'garlic_mustard'
  | 'buttercup'
  | 'heather'
  | 'bramble'
  | 'bog_asphodel';
/** Living fronds, and two kinds of fallen arch with a way through the middle. */
export type ShelterKind = 'fern' | 'oak_leaf' | 'birch_bark';

export interface PlantSpecies {
  id: PlantKind;
  commonName: string;
  scientificName: string;
  modelKey: string;
  isHost: boolean;
  /** Growth points gained per bite (out of 100 needed to pupate). */
  nutrition: number;
  /** How many bites a single plant cluster can supply before it is stripped. */
  bites: number;
  /** Solid core stalk radius the caterpillar slides around while feeding. */
  stalkRadius: number;
  /** Reserved for future species like the Cinnabar moth feeding on ragwort. */
  toxinGain: number;
  /** Short naturalist hint shown in the Field Guide and on discovery. */
  fieldNote: string;
}

export interface PredatorSpecies {
  id: string;
  commonName: string;
  scientificName: string;
  modelKey: string;
  /** Plain word for status messages, such as "wasp". */
  shortName: string;
  /** Search speed between plants, in units per second. */
  cruiseSpeed: number;
  cruiseHeight: number;
  /** Seconds spent searching each plant, on average. */
  inspectTime: number;
  spotRadius: number;
  /** Seconds of growing hum and closing hover before the strike. */
  warningDuration: number;
  /** How close it hovers just before striking. */
  hoverDistance: number;
  strikeDuration: number;
  strikeRadius: number;
  /** Rest after a strike or dodge before it can notice again. */
  cooldown: number;
  /** Naturalist note for the Field Guide. */
  fieldNote: string;
  /** Shown when it ends a run. */
  caughtNote: string;
}

/** The winged half of the life cycle. The player flies an egg-laying female, or a male following scent. */
export interface AdultStage {
  femaleModelKey: string;
  maleModelKey: string;
  /** World units per second with the stick fully pushed. */
  cruiseSpeed: number;
  /** Speed while a caught current carries her. */
  glideSpeed: number;
  /** Radians per second at full turn. */
  turnSpeed: number;
  cruiseHeight: number;
  /** Energy (out of 100) used per second of flapping flight. */
  flapCost: number;
  /** Energy one flower can give. */
  nectarPerFlower: number;
  /** Eggs to lay, each on its own plant. */
  eggsToLay: number;
  /** Energy each egg takes. */
  eggCost: number;
  /** Males fluttering around the clearing. They are company, not a threat. */
  maleCount: number;
  /** Shown the first time a male comes close. */
  maleNote: string;
  /** Shown on landing where another female has already laid. */
  takenNotes: readonly string[];
  /** Shown on landing on a plant that is no use at all. */
  wrongPlantNote: string;
  layingFact: string;
  exhaustedNote: string;
  /** Set for a male moth: he finds females by scent, and cannot feed. */
  scent?: ScentRules;
}

export interface SpeciesConfig {
  id: string;
  commonName: string;
  scientificName: string;
  caterpillarModelKey: string;
  chrysalisModelKey: string;
  /** How the caterpillar is coloured, where it borrows another one's model. */
  coat?: 'emperor';
  /** What it makes on the stem. */
  pupa: 'chrysalis' | 'cocoon';
  /** World units per second at full stick push. */
  maxSpeed: number;
  /** Radians per second when turning normally. */
  turnSpeed: number;
  /** Base physical collision radius at bodyScale = 1. */
  baseBodyRadius: number;
  /** Growth percentages (0-100) where instars L1..L5 begin. */
  instarThresholds: readonly [number, number, number, number, number];
  /** Visual body scale multiplier for instars L1..L5. */
  instarScales: readonly [number, number, number, number, number];
  /** Close-call vitality pips before a run ends. */
  maxVitality: number;
  hostPlants: readonly PlantSpecies[];
  distractorPlants: readonly PlantSpecies[];
  predator: PredatorSpecies;
  instarNotes: readonly [string, string, string, string, string];
  /** Shown one after another while the chrysalis waits for spring. */
  seasonNotes: Record<SeasonName, string>;
  emergenceNote: string;
  adult: AdultStage;
}

export interface HabitatConfig {
  id: string;
  name: string;
  /** Radius of the playable woodland-edge clearing in world units. */
  gladeRadius: number;
  hostPlantCount: number;
  distractorCount: number;
  shelterCount: number;
  pupationStemDistance: number;
  /** Models of the place itself: its shelters, its edge and its undergrowth. */
  modelKeys: readonly string[];
  /** What lies beyond the edge. */
  scenery: 'woodland' | 'moor';
  /** What lies about to crawl under, besides ferns. */
  fallenShelter: ShelterKind;
  /** Open country round about, for a flight that goes farther than the caterpillar did. */
  range?: { radius: number; plants: number; shelters: number };
}

export const CUCKOOFLOWER: PlantSpecies = {
  id: 'cuckooflower',
  commonName: 'Cuckooflower',
  scientificName: 'Cardamine pratensis',
  modelKey: 'plant.cuckooflower',
  isHost: true,
  nutrition: 10,
  bites: 3,
  stalkRadius: 0.2,
  toxinGain: 0,
  fieldNote:
    'Cuckooflower — pale lilac four-petalled blooms and tender seedpods, a favourite of Orange-tip larvae.',
};

export const GARLIC_MUSTARD: PlantSpecies = {
  id: 'garlic_mustard',
  commonName: 'Garlic Mustard',
  scientificName: 'Alliaria petiolata',
  modelKey: 'plant.garlic_mustard',
  isHost: true,
  nutrition: 9,
  bites: 3,
  stalkRadius: 0.22,
  toxinGain: 0,
  fieldNote:
    'Garlic Mustard — crisp white cross-shaped flowers and heart-shaped leaves along shady woodland edges.',
};

export const MEADOW_BUTTERCUP: PlantSpecies = {
  id: 'buttercup',
  commonName: 'Meadow Buttercup',
  scientificName: 'Ranunculus acris',
  modelKey: 'plant.buttercup',
  isHost: false,
  nutrition: 0,
  bites: 0,
  stalkRadius: 0.18,
  toxinGain: 0,
  fieldNote:
    'Meadow Buttercup — not a host plant! Look for pale lilac Cuckooflower or white Garlic Mustard.',
};

/**
 * See docs/predator-research.md. A naturalist has watched wasps take Orange-tip
 * caterpillars, but did not name the species. Common Wasp is our inference.
 */
export const COMMON_WASP: PredatorSpecies = {
  id: 'common_wasp',
  commonName: 'Common Wasp',
  scientificName: 'Vespula vulgaris',
  modelKey: 'predator.common_wasp',
  shortName: 'wasp',
  cruiseSpeed: 3.6,
  cruiseHeight: 1.9,
  inspectTime: 1.4,
  spotRadius: 3.6,
  warningDuration: 2.65,
  hoverDistance: 1.25,
  strikeDuration: 0.38,
  strikeRadius: 0.8,
  cooldown: 4,
  fieldNote:
    'Social wasps have been seen taking Orange-tip caterpillars from garlic mustard. They search from plant to plant and learn to check nibbled leaves.',
  caughtNote:
    'Wasps hunt caterpillars to feed the grubs in their nest. Next time, listen for the hum, get beneath a fern or fallen oak leaf and hold Hide.',
};

export const ORANGE_TIP_SPECIES: SpeciesConfig = {
  id: 'orange_tip',
  commonName: 'Orange-tip',
  scientificName: 'Anthocharis cardamines',
  caterpillarModelKey: 'caterpillar.orange_tip',
  chrysalisModelKey: 'chrysalis.orange_tip',
  pupa: 'chrysalis',
  maxSpeed: 1.9,
  turnSpeed: 4.8,
  baseBodyRadius: 0.24,
  instarThresholds: [0, 18, 38, 62, 84],
  instarScales: [0.72, 0.84, 0.96, 1.08, 1.2],
  maxVitality: 3,
  hostPlants: [CUCKOOFLOWER, GARLIC_MUSTARD],
  distractorPlants: [MEADOW_BUTTERCUP],
  predator: COMMON_WASP,
  instarNotes: [
    '1st Instar — freshly hatched! Find Cuckooflower or Garlic Mustard to feed.',
    '2nd Instar — moulted and growing. Your blue-green skin blends in with seedpods.',
    '3rd Instar — a wasp searches the flowers one by one. Listen for its hum.',
    '4th Instar — nearly full size! Duck under ferns or fallen oak leaves to hide.',
    '5th Instar — final moult! Finish feeding, then climb the sturdy pupation stem.',
  ],
  seasonNotes: {
    summer: 'A fine silk girdle holds the chrysalis to its stem.',
    autumn: 'It has turned brown, and passes for a thorn.',
    winter: 'Nothing stirs. It waits out the cold.',
    spring: 'After ten months, the wait is over.',
  },
  emergenceNote: 'She climbs out, and spreads her soft wings to dry.',
  adult: {
    femaleModelKey: 'butterfly.orange_tip_female',
    maleModelKey: 'butterfly.orange_tip_male',
    cruiseSpeed: 3.4,
    glideSpeed: 6.2,
    turnSpeed: 2.1,
    cruiseHeight: 2.75,
    flapCost: 4.8,
    nectarPerFlower: 45,
    eggsToLay: 3,
    eggCost: 12,
    maleCount: 3,
    maleNote:
      'A male! Only males have the bright orange wing tips. You are a female, so yours are grey-black.',
    takenNotes: [
      'An orange egg! Another female was here first. Each flower head can feed only one caterpillar.',
      'Taken. She left a scent that warns you not to lay here too.',
      'Another orange egg. Look for a host plant without one.',
    ],
    wrongPlantNote:
      'Meadow Buttercup is no use for an egg. Look for Cuckooflower or Garlic Mustard.',
    layingFact:
      'Female Orange-tips lay one egg on each flower head, because the caterpillars will eat each other. The pale egg turns bright orange within days, and a tiny caterpillar hatches in a week or two.',
    exhaustedNote:
      'Flying takes a lot of energy. Next time, let go of the stick above a cuckooflower or garlic mustard to land and drink, and catch the currents to rest your wings.',
  },
};

export const WOODLAND_EDGE_HABITAT: HabitatConfig = {
  id: 'woodland_edge',
  name: 'Spring Woodland Edge',
  gladeRadius: 16,
  hostPlantCount: 14,
  distractorCount: 8,
  shelterCount: 12,
  pupationStemDistance: 10.6,
  modelKeys: [
    'shelter.fern',
    'shelter.oak_leaf',
    'habitat.hedgerow',
    'habitat.meadow',
    'habitat.pupation_stem',
  ],
  scenery: 'woodland',
  fallenShelter: 'oak_leaf',
};

export const HEATHER: PlantSpecies = {
  id: 'heather',
  commonName: 'Heather',
  scientificName: 'Calluna vulgaris',
  modelKey: 'plant.heather',
  isHost: true,
  nutrition: 9,
  bites: 3,
  stalkRadius: 0.24,
  toxinGain: 0,
  fieldNote: 'Heather — wiry stems with tiny leaves, and purple bells in late summer.',
};

export const BRAMBLE: PlantSpecies = {
  id: 'bramble',
  commonName: 'Bramble',
  scientificName: 'Rubus fruticosus',
  modelKey: 'plant.bramble',
  isHost: true,
  nutrition: 10,
  bites: 3,
  stalkRadius: 0.22,
  toxinGain: 0,
  fieldNote: 'Bramble — arching stems, with leaves in threes and fives and pale pink flowers.',
};

export const BOG_ASPHODEL: PlantSpecies = {
  id: 'bog_asphodel',
  commonName: 'Bog Asphodel',
  scientificName: 'Narthecium ossifragum',
  modelKey: 'plant.bog_asphodel',
  isHost: false,
  nutrition: 0,
  bites: 0,
  stalkRadius: 0.16,
  toxinGain: 0,
  fieldNote: 'Bog Asphodel — not a food plant! Look for purple Heather or pink Bramble.',
};

/** Wasps hunt many kinds of caterpillar. No page we found names one for this species. */
const MOOR_WASP: PredatorSpecies = {
  ...COMMON_WASP,
  fieldNote:
    'Social wasps hunt caterpillars to feed the grubs in their nest. They search from plant to plant.',
  caughtNote:
    'Wasps hunt caterpillars to feed the grubs in their nest. Next time, listen for the hum, get beneath bracken or a curl of birch bark and hold Hide.',
};

/** Sources are in docs/species-list.json. What is still uncertain is in docs/design-notes.md. */
export const EMPEROR_MOTH_SPECIES: SpeciesConfig = {
  id: 'emperor_moth',
  commonName: 'Emperor Moth',
  scientificName: 'Saturnia pavonia',
  // Borrowed, and recoloured in caterpillarCoat.ts, until it has a model of its own.
  caterpillarModelKey: 'caterpillar.orange_tip',
  chrysalisModelKey: 'cocoon.emperor',
  coat: 'emperor',
  pupa: 'cocoon',
  maxSpeed: 1.95,
  turnSpeed: 4.8,
  baseBodyRadius: 0.24,
  instarThresholds: [0, 18, 38, 62, 84],
  instarScales: [0.72, 0.86, 1, 1.12, 1.25],
  maxVitality: 3,
  hostPlants: [HEATHER, BRAMBLE],
  distractorPlants: [BOG_ASPHODEL],
  predator: MOOR_WASP,
  instarNotes: [
    '1st Instar — tiny, and black! Find Heather or Bramble to feed.',
    '2nd Instar — moulted and growing, with a band of orange.',
    '3rd Instar — green shows through. A wasp is searching. Listen for its hum.',
    '4th Instar — bright green with black hoops. Duck under bracken or birch bark to hide.',
    '5th Instar — final moult! Eat all you can. You will never eat again as a moth.',
  ],
  seasonNotes: {
    summer: 'It has spun a papery cocoon, shaped like a pear.',
    autumn: 'Inside, the caterpillar has turned into a chrysalis.',
    winter: 'A ring of stiff spines closes the way in.',
    spring: 'April, and the moor is warming up.',
  },
  emergenceNote: 'He pushes out between the spines, and spreads his soft wings to dry.',
  adult: {
    femaleModelKey: 'moth.emperor_female',
    maleModelKey: 'moth.emperor_male',
    cruiseSpeed: 3.9,
    glideSpeed: 6.7,
    turnSpeed: 2.2,
    cruiseHeight: 2.75,
    flapCost: 1.2,
    nectarPerFlower: 0,
    eggsToLay: 4,
    eggCost: 0,
    maleCount: 0,
    maleNote: '',
    takenNotes: [
      'A female! But another male is here already. The wind turns, with a new scent on it.',
      'Too late again. Lift off, and find the next trail.',
      'Beaten to it once more. One last scent is drifting over the moor.',
    ],
    wrongPlantNote: 'Nothing to drink here. He has no working mouth, so every wingbeat counts.',
    layingFact:
      'An adult Emperor Moth never eats. Everything he did today was powered by what he ate as a caterpillar. Males fly by day, following a scent on the wind with their feathery antennae. Females fly at night, and lay their eggs on heather and other plants.',
    exhaustedNote:
      'He cannot feed, so his strength only ever runs down. Next time, stay on the scent, where the winds come close together, and ride as many as you can.',
    scent: { trails: 4, distance: [34, 72], width: 1.7, spread: 0.028, waver: 2.4 },
  },
};

export const MOOR_HABITAT: HabitatConfig = {
  id: 'moor',
  name: 'Heather Moor',
  gladeRadius: 16,
  hostPlantCount: 14,
  distractorCount: 7,
  shelterCount: 12,
  pupationStemDistance: 10.6,
  modelKeys: ['shelter.fern', 'habitat.hedgerow', 'habitat.meadow', 'habitat.pupation_stem'],
  scenery: 'moor',
  fallenShelter: 'birch_bark',
  range: { radius: 50, plants: 26, shelters: 14 },
};

export function findPlantSpecies(
  species: SpeciesConfig,
  kind: PlantKind,
): PlantSpecies {
  const match =
    species.hostPlants.find((p) => p.id === kind) ??
    species.distractorPlants.find((p) => p.id === kind);
  if (!match) {
    throw new Error(`Unknown plant species "${kind}" for ${species.id}`);
  }
  return match;
}
