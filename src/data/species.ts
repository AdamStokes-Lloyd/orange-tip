// Natural history data for the species and habitats in the game.
// Keeping real UK ecology in plain data files makes it straightforward to add
// future levels (Small Heath, Cinnabar moth, Brimstone, or the parasitic wasp)
// without rewriting the simulation engine.

import type { ScentRules } from '../game/scent';
import type { SeasonName } from '../game/seasons';
import type { ShowerRules } from '../game/showers';
import type { SunlightRules } from '../game/sunlight';

export type PlantKind =
  | 'cuckooflower'
  | 'garlic_mustard'
  | 'buttercup'
  | 'heather'
  | 'bramble'
  | 'bog_asphodel'
  | 'red_fescue'
  | 'knapweed'
  | 'milk_parsley'
  | 'ragged_robin'
  | 'cocks_foot'
  | 'yorkshire_fog'
  | 'hawkweed';
/** Living fronds, thick old grass, and two kinds of fallen arch with a way through the middle. */
export type ShelterKind = 'fern' | 'tussock' | 'oak_leaf' | 'birch_bark';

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
  /** Over the view when it will not eat this: at most eight words, with the *right plant* picked out. */
  refusal?: string;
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
  /** Set for a female who drops her eggs into the grass as she flies. */
  scatter?: ScatterRules;
  /** Set for a female who lays only on plants that stand clear of the rest. */
  choosy?: ChoosyRules;
  /** Set for one who keeps her wings beating as she drinks. */
  sips?: SipRules;
  /** Set for a male who holds a sunny patch of ground, and then goes to look for a female. */
  territory?: TerritoryRules;
  /** Eggs unlike the tall pale ones of the Orange-tip: their colour, and height against width. */
  egg?: { colour: number; tall: number };
}

/** She looks for the tallest of the right plants, out in the open. */
export interface ChoosyRules {
  /** How tall the good ones are drawn, beside the ordinary size of 1. */
  tall: readonly [number, number];
  /** How tall the ones hidden in the sedge are. */
  low: readonly [number, number];
  /** Tall ones, always more than she needs. */
  tallCount: number;
  /** Shown one after another on landing on one that is too low. */
  lowNotes: readonly string[];
}

/** Drinking on the wing. Each beat with the other wing brings up more nectar. */
export interface SipRules {
  /** Energy per second with her wings still. */
  still: number;
  /** Energy for each beat, if it is the turn of that wing. */
  perBeat: number;
}

/** A caterpillar that lies still while it is small, and has a horn to raise once it is big. */
export interface HornRules {
  /** The first instar with bright colours, too big to go unnoticed and ready to fight back. */
  fromInstar: number;
  /** Seconds the horn stays out once it is raised. */
  out: number;
  /** Seconds before it can be raised again. */
  rest: number;
  /** Seconds a hunter that has met it stays away. */
  scares: number;
}

/** Eggs let fall among the right grass, instead of being placed on a plant. */
export interface ScatterRules {
  /** The most that count in any one patch of grass, so that she has to spread them out. */
  perPatch: number;
  /** Patches in the open country, always more than she needs. */
  patches: number;
  /** Smallest and largest radius of a patch. */
  size: readonly [number, number];
  /** Clear ground between one patch and the next, so that each is a flight away. */
  gap: number;
}

/** A caterpillar that is awake all winter, and has to keep warm. Warmth goes from 0 to 100. */
export interface WinterRules {
  /** Growth at which the frosts begin, and at which they are over. */
  winterFrom: number;
  springFrom: number;
  sunlight: SunlightRules;
  /** Radius of a pool of sun in autumn and in midwinter. */
  size: { autumn: number; winter: number };
  /** Warmth to begin with, and what is left after the frost has bitten. */
  start: number;
  afterFrost: number;
  /** Gained in a second of full sun, and lost in a second out of it. */
  sun: number;
  shade: { mild: number; winter: number; frost: number };
  /** Seconds of mild weather before the first frost and between them, of warning, and of frost. */
  frosts: { first: number; mild: number; coming: number; lasts: number };
  /** As warm as it gets by curling up in a tussock. */
  huddle: number;
  /** Its pace when it is almost frozen, beside its usual 1. */
  slowest: number;
  coldNote: string;
}

/** The flight of a male who keeps other males off his ground, and basks to stay warm enough to do it. */
export interface TerritoryRules {
  /** Other males to see off before the day turns hot. */
  rivals: number;
  rivalSpeed: number;
  /** Seconds between one and the next, if he is warm enough to be ready. */
  between: number;
  sunlight: SunlightRules;
  size: number;
  /** Warmth to begin with, gained in a second on a sunlit rock, and lost in a second in the air. */
  start: number;
  bask: number;
  airSun: number;
  airShade: number;
  /** Warmth that it takes to see one off. */
  sparCost: number;
  slowest: number;
  /** In the heat he flies this much faster, and at this share of his usual height. */
  hotPace: number;
  hotHeight: number;
  /** About how far off she is when the search begins. */
  search: number;
  /** Energy lost by flying into a rock. */
  bumpCost: number;
}

/** A caterpillar that hides by day, and climbs the grass to feed by night. */
export interface NightRules {
  /** Seconds from dusk to sunrise. */
  length: number;
  /** Seconds before sunrise when the sky begins to lighten and the first birds sing. */
  firstLight: number;
  /** Shortest and tallest grass stem to climb. */
  stemHeight: readonly [number, number];
  /** Leaves to eat on each stem, and bites in each leaf. */
  leaves: number;
  leafBites: number;
  /** World units per second up or down a stem. */
  climbSpeed: number;
  /** Shown when the sun catches it out in the open once too often. */
  birdNote: string;
}

export interface SpeciesConfig {
  id: string;
  commonName: string;
  scientificName: string;
  caterpillarModelKey: string;
  chrysalisModelKey: string;
  /** How the caterpillar's colours change as it grows, where one picture is not enough. */
  coat?: 'emperor' | 'swallowtail';
  /** What it makes on the stem, or loose on the ground beside it. */
  pupa: 'chrysalis' | 'cocoon' | 'loose' | 'hanging';
  /** Set if it feeds by night, up in the grass. */
  night?: NightRules;
  /** Set if it defends itself instead of hiding under something. */
  horn?: HornRules;
  /** Set if it stays awake through the winter. */
  winter?: WinterRules;
  /** How long it is a chrysalis: until next spring, or only for a few weeks of summer. */
  wait?: 'year' | 'weeks';
  /** For a wait of weeks: the months it begins and ends in. June and July, unless it says otherwise. */
  waitMonths?: readonly [string, string];
  /** World units per second at full stick push. */
  maxSpeed: number;
  /** Radians per second when turning normally. */
  turnSpeed: number;
  /** Base physical collision radius at bodyScale = 1. */
  baseBodyRadius: number;
  /** Growth percentages (0-100) where each instar begins. Most have five, and some only four. */
  instarThresholds: readonly number[];
  /** Visual body scale multiplier for each instar. */
  instarScales: readonly number[];
  /** Close-call vitality pips before a run ends. */
  maxVitality: number;
  hostPlants: readonly PlantSpecies[];
  distractorPlants: readonly PlantSpecies[];
  predator: PredatorSpecies;
  /** One for each instar. The first is how to begin: a few words over the view, with the *food* picked out. */
  instarNotes: readonly string[];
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
  /** None at all where the food plants themselves are the shelter. */
  shelterCount: number;
  pupationStemDistance: number;
  /** Models of the place itself: its shelters, its edge and its undergrowth. */
  modelKeys: readonly string[];
  /** What lies beyond the edge. */
  scenery: 'woodland' | 'moor' | 'downland' | 'fen' | 'coast';
  /** The stem it pupates on, if it is not a woody cane. */
  stemModelKey?: string;
  /** What lies about to crawl under, besides ferns. */
  fallenShelter: ShelterKind;
  /** Open country round about, for a flight that goes farther than the caterpillar did. */
  range?: {
    radius: number;
    plants: number;
    shelters: number;
    /** Flowers to drink from, where the food plant gives her nothing. */
    flowers?: number;
    /** Wide water, bigger than any pool the caterpillar met. */
    pools?: number;
    rocks?: number;
  };
  /** Bare rocks lying in the grass. */
  rocks?: number;
  /** Old tussocks to shelter in, set well apart, where the food plants give no cover. */
  tussocks?: number;
  /** Pools of water that have to be crawled round. */
  pools?: number;
  /** Rain that comes and goes. */
  showers?: ShowerRules;
  /** The water comes up over the chrysalis in winter. */
  floods?: boolean;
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
  refusal: 'Not buttercup! Find lilac *Cuckooflower*',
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
    'You have just hatched! Eat lilac *Cuckooflower* or white *Garlic Mustard*',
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
  refusal: 'Not this one! Find purple *Heather*',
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
  caterpillarModelKey: 'caterpillar.emperor',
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
    'Tiny, black and hungry! Eat purple *Heather* or pink *Bramble*',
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
  modelKeys: [
    'shelter.fern',
    'shelter.birch_bark',
    'habitat.hedgerow',
    'habitat.meadow',
    'habitat.pupation_stem',
    'habitat.gorse',
    'habitat.birch',
  ],
  scenery: 'moor',
  fallenShelter: 'birch_bark',
  range: { radius: 50, plants: 26, shelters: 14 },
};

export const RED_FESCUE: PlantSpecies = {
  id: 'red_fescue',
  commonName: 'Red Fescue',
  scientificName: 'Festuca rubra',
  modelKey: 'plant.red_fescue',
  isHost: true,
  nutrition: 5,
  bites: 6,
  stalkRadius: 0.12,
  toxinGain: 0,
  fieldNote: 'Red Fescue — tufts of fine, wiry leaves, with reddish flower heads on tall stems.',
};

export const KNAPWEED: PlantSpecies = {
  id: 'knapweed',
  commonName: 'Common Knapweed',
  scientificName: 'Centaurea nigra',
  modelKey: 'plant.knapweed',
  isHost: false,
  nutrition: 0,
  bites: 0,
  stalkRadius: 0.16,
  toxinGain: 0,
  fieldNote: 'Common Knapweed — not a food plant for a caterpillar! Climb the tall grass instead.',
  refusal: 'Not knapweed! Climb the tall *grass*',
};

/** Sources are in docs/species-list.json and docs/design-notes.md. */
export const GROUND_BEETLE: PredatorSpecies = {
  id: 'violet_ground_beetle',
  commonName: 'Violet Ground Beetle',
  scientificName: 'Carabus violaceus',
  modelKey: 'predator.ground_beetle',
  shortName: 'beetle',
  cruiseSpeed: 1.5,
  cruiseHeight: 0,
  inspectTime: 1.3,
  spotRadius: 2.7,
  warningDuration: 2.3,
  hoverDistance: 1.45,
  strikeDuration: 0.42,
  strikeRadius: 0.85,
  cooldown: 5,
  fieldNote:
    'It hunts on the ground at night for soft-bodied prey such as insect larvae, slugs and worms. It cannot fly.',
  caughtNote:
    'Violet Ground Beetles hunt on foot in the dark. Next time, listen for the rustle, and get up a stem or into the foot of a tuft.',
};

/** Sources are in docs/species-list.json. What is still uncertain is in docs/design-notes.md. */
export const MARBLED_WHITE_SPECIES: SpeciesConfig = {
  id: 'marbled_white',
  commonName: 'Marbled White',
  scientificName: 'Melanargia galathea',
  caterpillarModelKey: 'caterpillar.marbled_white',
  chrysalisModelKey: 'chrysalis.marbled_white',
  pupa: 'loose',
  wait: 'weeks',
  maxSpeed: 1.95,
  turnSpeed: 4.8,
  baseBodyRadius: 0.24,
  instarThresholds: [0, 18, 38, 62, 84],
  instarScales: [0.72, 0.84, 0.96, 1.08, 1.2],
  maxVitality: 3,
  hostPlants: [RED_FESCUE],
  distractorPlants: [KNAPWEED],
  predator: GROUND_BEETLE,
  night: {
    length: 38,
    firstLight: 11,
    stemHeight: [3.5, 5.6],
    leaves: 3,
    leafBites: 2,
    climbSpeed: 1.7,
    birdNote:
      'Birds hunt by sight as soon as the sun is up. Next time, listen for the dawn chorus, climb down, and hold Hide at the foot of a tuft before sunrise.',
  },
  instarNotes: [
    'You slept all winter without a meal! Night is falling. Climb a tall *grass stem* and eat',
    'You have grown out of your first skin. A beetle hunts on the ground. Listen for its rustle, and climb.',
    'Half grown. Keep climbing by night, and hide by day.',
    'Nearly full size. The birds will be up at sunrise, so leave time to climb down.',
    'Your last skin! Finish feeding, then find the soft moss.',
  ],
  seasonNotes: {
    summer: 'It lies loose in the moss, tied to nothing at all.',
    autumn: '',
    winter: '',
    spring: '',
  },
  emergenceNote: 'About three weeks later, she climbs out and spreads her soft wings to dry.',
  adult: {
    femaleModelKey: 'butterfly.marbled_white_female',
    maleModelKey: 'butterfly.marbled_white_male',
    cruiseSpeed: 3.6,
    glideSpeed: 6.4,
    turnSpeed: 2.1,
    cruiseHeight: 2.75,
    flapCost: 5.6,
    nectarPerFlower: 45,
    eggsToLay: 18,
    eggCost: 1.5,
    maleCount: 3,
    maleNote:
      'A male! He looks much the same as you. Females are a little larger, with a yellowish tinge under the wings.',
    takenNotes: [],
    wrongPlantNote: 'Nothing to drink in the grass. Look for purple flowers.',
    layingFact:
      'A female Marbled White does not stick her eggs to a plant. She lets them fall among the grass, one by one, from a perch or on the wing. Each hatches in about three weeks, and the tiny caterpillar goes straight to sleep until spring, without a single meal.',
    exhaustedNote:
      'Flying takes a lot of energy. Next time, let go of the stick above a purple flower to land and drink, and catch the currents to rest your wings.',
    scatter: { perPatch: 3, patches: 10, size: [3, 4.4], gap: 12 },
  },
};

export const DOWNLAND_HABITAT: HabitatConfig = {
  id: 'downland',
  name: 'Chalk Downland',
  gladeRadius: 16,
  hostPlantCount: 15,
  distractorCount: 8,
  shelterCount: 0,
  pupationStemDistance: 10.6,
  modelKeys: ['habitat.meadow'],
  scenery: 'downland',
  fallenShelter: 'oak_leaf',
  range: { radius: 54, plants: 7, shelters: 0 },
};

export const MILK_PARSLEY: PlantSpecies = {
  id: 'milk_parsley',
  commonName: 'Milk-parsley',
  scientificName: 'Peucedanum palustre',
  modelKey: 'plant.milk_parsley',
  isHost: true,
  nutrition: 3.5,
  bites: 3,
  stalkRadius: 0.2,
  toxinGain: 0,
  fieldNote: 'Milk-parsley — tall and ferny, with flat heads of tiny white flowers.',
};

export const RAGGED_ROBIN: PlantSpecies = {
  id: 'ragged_robin',
  commonName: 'Ragged-Robin',
  scientificName: 'Silene flos-cuculi',
  modelKey: 'plant.ragged_robin',
  isHost: false,
  nutrition: 0,
  bites: 0,
  stalkRadius: 0.15,
  toxinGain: 0,
  fieldNote: 'Ragged-Robin — not a food plant for a caterpillar! Look for ferny Milk-parsley.',
  refusal: 'Not this flower! Find ferny *Milk-parsley*',
};

/**
 * No page we found names what hunts Swallowtail caterpillars in Britain, apart
 * from one parasitic wasp. A stretch-spider in the fen is our inference. The
 * horn is known to put off small spiders and insects.
 */
export const STRETCH_SPIDER: PredatorSpecies = {
  id: 'stretch_spider',
  commonName: 'Stretch-spider',
  scientificName: 'Tetragnatha extensa',
  modelKey: 'predator.stretch_spider',
  shortName: 'spider',
  cruiseSpeed: 2.3,
  cruiseHeight: 1.15,
  inspectTime: 0,
  spotRadius: 2.7,
  warningDuration: 2.1,
  hoverDistance: 1.25,
  strikeDuration: 0.36,
  strikeRadius: 0.85,
  cooldown: 5,
  fieldNote:
    'It stretches its long legs out along a stem, until it looks like part of the plant. It lives in damp places and catches insects.',
  caughtNote:
    'A spider feels you coming. While you are small, stop and hold Hide until it settles. Once you have your horn, raise it just as the spider pounces.',
};

/** Sources are in docs/species-list.json and docs/design-notes.md. */
export const SWALLOWTAIL_SPECIES: SpeciesConfig = {
  id: 'swallowtail',
  commonName: 'Swallowtail',
  scientificName: 'Papilio machaon',
  caterpillarModelKey: 'caterpillar.swallowtail',
  chrysalisModelKey: 'chrysalis.swallowtail',
  coat: 'swallowtail',
  pupa: 'chrysalis',
  maxSpeed: 1.95,
  turnSpeed: 4.8,
  baseBodyRadius: 0.24,
  // The third moult, which changes everything here, comes at about the half-way point.
  instarThresholds: [0, 14, 30, 48, 76],
  instarScales: [0.68, 0.82, 0.98, 1.14, 1.3],
  maxVitality: 3,
  hostPlants: [MILK_PARSLEY],
  distractorPlants: [RAGGED_ROBIN],
  predator: STRETCH_SPIDER,
  horn: { fromInstar: 4, out: 0.9, rest: 3.4, scares: 24 },
  instarNotes: [
    'You look like a bird dropping! Find ferny *Milk-parsley* to eat',
    'Growing! A spider can feel you walk. If one stirs, hold Hide and keep still.',
    'You still pass for a bird dropping. Move while it rains, when the spiders cannot feel you.',
    'New colours! You are too bright to hide now, but you have a horn. Tap Horn as a spider pounces.',
    'Your last skin! Finish feeding, then find the old reed stem.',
  ],
  seasonNotes: {
    summer: 'A silk girdle holds the chrysalis low on an old reed.',
    autumn: 'The fen turns to straw, and the chrysalis waits.',
    winter: 'The fen floods. The chrysalis can live through a spell under water.',
    spring: 'Late May, and the fen is green again.',
  },
  emergenceNote: 'She climbs out, and spreads her great yellow wings to dry.',
  adult: {
    femaleModelKey: 'butterfly.swallowtail_female',
    maleModelKey: 'butterfly.swallowtail_male',
    cruiseSpeed: 4,
    glideSpeed: 7,
    turnSpeed: 2.1,
    cruiseHeight: 2.95,
    flapCost: 4.6,
    nectarPerFlower: 45,
    eggsToLay: 5,
    eggCost: 8,
    maleCount: 2,
    maleNote: 'A male! He looks much the same as you. Females are a little larger.',
    takenNotes: [],
    wrongPlantNote: 'Good to drink from, but no place for an egg. Look for tall Milk-parsley.',
    layingFact:
      'Female Swallowtails lay their eggs one at a time, on tall Milk-parsley that stands out in the open. Each egg is yellow to begin with, darkens as the caterpillar grows inside, and hatches in just over a week. In Britain they breed only in the Norfolk Broads.',
    exhaustedNote:
      'Flying takes a lot of energy. Next time, let go of the stick above a pink flower to drink, and keep her wings beating while she does.',
    choosy: {
      tall: [1.12, 1.28],
      low: [0.58, 0.7],
      tallCount: 11,
      lowNotes: [
        'Too low, down among the sedge. She wants one that stands out in the open.',
        'Another low one. Look for white flower heads above everything else.',
        'Not this one. The tallest plants are the best.',
      ],
    },
    sips: { still: 9, perBeat: 6 },
    egg: { colour: 0xf2d544, tall: 0.94 },
  },
};

export const FEN_HABITAT: HabitatConfig = {
  id: 'fen',
  name: 'Norfolk Broads',
  gladeRadius: 16,
  hostPlantCount: 15,
  distractorCount: 8,
  shelterCount: 0,
  pupationStemDistance: 10.6,
  modelKeys: ['habitat.reed_stem'],
  stemModelKey: 'habitat.reed_stem',
  scenery: 'fen',
  fallenShelter: 'oak_leaf',
  range: { radius: 50, plants: 14, shelters: 0, flowers: 15, pools: 7 },
  pools: 4,
  showers: { first: [16, 24], dry: [26, 38], length: [10, 14] },
  floods: true,
};

/** The same two grasses are food here and nothing else: the shelter is in the old tussocks between them. */
export const COCKS_FOOT: PlantSpecies = {
  id: 'cocks_foot',
  commonName: 'Cock’s-foot',
  scientificName: 'Dactylis glomerata',
  modelKey: 'plant.cocks_foot',
  isHost: true,
  nutrition: 3,
  bites: 3,
  stalkRadius: 0.2,
  toxinGain: 0,
  fieldNote: 'Cock’s-foot — a tufted grass with heads shaped a little like a bird’s foot.',
};

export const YORKSHIRE_FOG: PlantSpecies = {
  id: 'yorkshire_fog',
  commonName: 'Yorkshire-fog',
  scientificName: 'Holcus lanatus',
  modelKey: 'plant.yorkshire_fog',
  isHost: true,
  nutrition: 3,
  bites: 3,
  stalkRadius: 0.2,
  toxinGain: 0,
  fieldNote: 'Yorkshire-fog — a soft, downy grey-green grass.',
};

export const HAWKWEED: PlantSpecies = {
  id: 'hawkweed',
  commonName: 'Mouse-ear Hawkweed',
  scientificName: 'Pilosella officinarum',
  modelKey: 'plant.hawkweed',
  isHost: false,
  nutrition: 0,
  bites: 0,
  stalkRadius: 0.14,
  toxinGain: 0,
  fieldNote: 'Mouse-ear Hawkweed — not a food plant for a caterpillar! Look for tufts of fresh green grass.',
  refusal: 'Not hawkweed! Find fresh green *grass*',
};

/**
 * No page we found names what hunts Wall Brown caterpillars. The Stonechat is our
 * inference: it lives on the coast, drops on insects from a perch, and feeds
 * caterpillars to its chicks.
 */
export const STONECHAT: PredatorSpecies = {
  id: 'stonechat',
  commonName: 'Stonechat',
  scientificName: 'Saxicola rubicola',
  modelKey: 'predator.stonechat',
  shortName: 'bird',
  cruiseSpeed: 0,
  cruiseHeight: 4,
  inspectTime: 1,
  spotRadius: 0,
  warningDuration: 2.4,
  hoverDistance: 1,
  strikeDuration: 0.55,
  strikeRadius: 0.8,
  cooldown: 8,
  fieldNote: 'It watches from a perch and drops on insects below. Caterpillars are one of the main foods of its chicks.',
  caughtNote:
    'Birds hunt by sight. Next time, when one appears, stop beside some grass and hold Hide. Stretched out along a blade, you hardly show.',
};

/** Sources are in docs/design-notes.md. The numbers are a first try. */
export const WALL_BROWN_SPECIES: SpeciesConfig = {
  id: 'wall_brown',
  commonName: 'Wall Brown',
  scientificName: 'Lasiommata megera',
  caterpillarModelKey: 'caterpillar.wall_brown',
  chrysalisModelKey: 'chrysalis.wall_brown',
  pupa: 'hanging',
  wait: 'weeks',
  waitMonths: ['April', 'May'],
  maxSpeed: 2.05,
  turnSpeed: 4.8,
  baseBodyRadius: 0.24,
  // It moults only three times, and goes into the winter in its third skin.
  instarThresholds: [0, 12, 27, 75],
  instarScales: [0.7, 0.84, 1, 1.18],
  maxVitality: 3,
  hostPlants: [COCKS_FOOT, YORKSHIRE_FOG],
  distractorPlants: [HAWKWEED],
  predator: STONECHAT,
  winter: {
    winterFrom: 27,
    springFrom: 75,
    sunlight: { pools: 3, extra: 3, drift: 0.62 },
    size: { autumn: 5.6, winter: 4 },
    start: 82,
    afterFrost: 46,
    sun: 17,
    shade: { mild: 3, winter: 5, frost: 15 },
    frosts: { first: 9, mild: 13, coming: 6.5, lasts: 7 },
    huddle: 60,
    slowest: 0.5,
    coldNote:
      'The real caterpillar spends the winter awake, and feeds whenever the weather is mild enough. Next time, move with the sun, and tuck into a tussock before the cold gets in.',
  },
  instarNotes: [
    'You have just hatched, in autumn! Eat fresh green *grass*, and stay in the *sunshine*',
    'Growing! Clouds are coming over. Follow the pools of sun from one meal to the next.',
    'Winter, and you are still awake. Feed in the mild spells, and shelter in a tussock before each frost.',
    'Your last skin, and it is spring! The cold is over, but a bird is watching.',
  ],
  seasonNotes: {
    summer: '',
    autumn: '',
    winter: '',
    spring: 'The chrysalis hangs head down for about two weeks.',
  },
  emergenceNote: 'He climbs out, and spreads his orange wings to dry.',
  adult: {
    femaleModelKey: 'butterfly.wall_brown_female',
    maleModelKey: 'butterfly.wall_brown_male',
    cruiseSpeed: 4.2,
    glideSpeed: 7,
    turnSpeed: 2.3,
    cruiseHeight: 2.7,
    flapCost: 3.6,
    nectarPerFlower: 45,
    // Three males to see off, and then one female to find.
    eggsToLay: 4,
    eggCost: 0,
    maleCount: 0,
    maleNote: '',
    takenNotes: [],
    wrongPlantNote: '',
    layingFact:
      'In cool weather a male Wall Brown basks on bare ground and rocks, and flies up at anything that might be a rival or a mate. In hot weather he gives that up, and flies fast and low to look for females. Walls have gone from much of inland Britain, and most now live near the coast. Nobody is quite sure why.',
    exhaustedNote:
      'Flying takes a lot of energy. Next time, let go of the stick above a yellow flower to drink, and catch the currents to rest your wings.',
    territory: {
      rivals: 3,
      rivalSpeed: 2.9,
      between: 6,
      sunlight: { pools: 8, extra: 0, drift: 0.7 },
      size: 9,
      start: 30,
      bask: 20,
      airSun: 1.2,
      airShade: 5,
      sparCost: 14,
      slowest: 0.55,
      hotPace: 1.55,
      hotHeight: 0.36,
      search: 34,
      bumpCost: 6,
    },
  },
};

export const COAST_HABITAT: HabitatConfig = {
  id: 'coast',
  name: 'Cliff-top',
  gladeRadius: 16,
  hostPlantCount: 18,
  distractorCount: 7,
  shelterCount: 0,
  tussocks: 7,
  rocks: 6,
  pupationStemDistance: 10.6,
  modelKeys: ['habitat.meadow', 'habitat.pupation_stem', 'habitat.coast_rock', 'shelter.tussock'],
  scenery: 'coast',
  fallenShelter: 'oak_leaf',
  range: { radius: 44, plants: 10, shelters: 8, flowers: 13, rocks: 26 },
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
