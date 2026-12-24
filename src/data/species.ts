// Natural history data for the species and habitats in the game.
// Keeping real UK ecology in plain data files makes it straightforward to add
// future levels (Small Heath, Cinnabar moth, Brimstone, or the parasitic wasp)
// without rewriting the simulation engine.

export type PlantKind = 'cuckooflower' | 'garlic_mustard' | 'buttercup';
export type ShelterKind = 'fern' | 'oak_leaf';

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

export interface SpeciesConfig {
  id: string;
  commonName: string;
  scientificName: string;
  caterpillarModelKey: string;
  chrysalisModelKey: string;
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
  pupationFact: string;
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
  pupationFact:
    'An Orange-tip chrysalis looks like a slender green-brown thorn tied to a stem by a fine silk girdle. It rests quietly through winter before emerging next spring.',
};

export const WOODLAND_EDGE_HABITAT: HabitatConfig = {
  id: 'woodland_edge',
  name: 'Spring Woodland Edge',
  gladeRadius: 16,
  hostPlantCount: 14,
  distractorCount: 8,
  shelterCount: 12,
  pupationStemDistance: 10.6,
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
