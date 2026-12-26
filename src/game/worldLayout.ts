// Generates the layout of a woodland-edge clearing: host plants, non-host
// wildflowers, broadleaf shelters, perimeter bushes, a sturdy pupation stem,
// and solid WorldColliders. Guarantees every host plant and the pupation stem
// has a reachable shelter nearby so escaping the wasp is always fair.

import {
  findPlantSpecies,
  type ChoosyRules,
  type HabitatConfig,
  type PlantKind,
  type ScatterRules,
  type ShelterKind,
  type SpeciesConfig,
} from '../data/species';
import type { WorldCollider } from './collision';
import type { GrassPatch } from './scatter';

export interface PlantInstance {
  id: string;
  kind: PlantKind;
  isHost: boolean;
  x: number;
  z: number;
  rotation: number;
  /** Feeding / nudge trigger radius around the stalks. */
  radius: number;
  /** Solid stalk core radius the caterpillar slides around. */
  solidRadius: number;
  bitesTotal: number;
  bitesRemaining: number;
  /** Drawn this much taller or shorter than the rest, where that matters. */
  size?: number;
}

/** Still water on the floor of the fen. The caterpillar goes round it. */
export interface Pool {
  id: string;
  x: number;
  z: number;
  /** It is this far across to the water's edge, and drawn with an uneven bank just outside that. */
  radius: number;
}

/** A bare rock in the grass. It holds the warmth of the sun, and a butterfly can sit on top. */
export interface Rock {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  rotation: number;
}

export interface ShelterInstance {
  id: string;
  kind: ShelterKind;
  x: number;
  z: number;
  rotation: number;
  /** Radius under the foliage where holding Hide camouflages the caterpillar. */
  coverRadius: number;
}

export interface PupationStem {
  /**
   * Which side the chrysalis hangs on, in radians from +X towards +Z. Set by
   * the caterpillar, which goes up whichever side it reaches first.
   */
  side: number;
  /** For one that lies loose on the ground: which way round the stem its head points. */
  turn?: 1 | -1;
  x: number;
  z: number;
  /** Trigger radius to start climbing the stem once mature. */
  radius: number;
  /** Solid woody trunk radius while still foraging. */
  solidRadius: number;
}

export interface PerimeterBush {
  id: string;
  x: number;
  z: number;
  rotation: number;
  scaleXZ: number;
  scaleY: number;
  solidRadius: number;
}

export interface WorldLayout {
  seed: number;
  gladeRadius: number;
  plants: PlantInstance[];
  shelters: ShelterInstance[];
  pupationStem: PupationStem;
  bushes: PerimeterBush[];
  colliders: WorldCollider[];
  /** None in most places. */
  pools: Pool[];
  /** None in most places. */
  rocks: Rock[];
}

type PlacedCircle = { x: number; z: number; r: number };

const STALK_HEIGHT: Record<PlantKind, number> = {
  cuckooflower: 1.65,
  garlic_mustard: 1.85,
  buttercup: 1.25,
  heather: 1.4,
  bramble: 1.2,
  bog_asphodel: 1.25,
  red_fescue: 1.6,
  knapweed: 1.6,
  milk_parsley: 1.8,
  ragged_robin: 1.4,
  cocks_foot: 1.5,
  yorkshire_fog: 1.3,
  hawkweed: 1.1,
};

const FERN_COVER_RADIUS = 1.85;
const OAK_COVER_RADIUS = 1.65;
/** Where the camera looks from at the start. The first thing to be seen has to be the caterpillar. */
const LINE_OF_SIGHT: PlacedCircle[] = [
  { x: 0, z: 3.4, r: 0.8 },
  { x: 0, z: 5, r: 0.8 },
];
const TUSSOCK_COVER_RADIUS = 1.35;
const OAK_END_OFFSET = 1.37;
const OAK_END_RADIUS = 0.26;
export const OAK_OPENING_HALF_WIDTH = OAK_END_OFFSET - OAK_END_RADIUS;
/** Maximum fair distance from any host/pupation stem edge to nearest shelter cover edge. */
const MAX_SHELTER_GAP = 2.45;
const PUPATION_ORBIT_CLEARANCE = 2.65;
/** Woody trunk the caterpillar cannot overlap. */
const PUPATION_STEM_SOLID_RADIUS = 0.16;
/**
 * Ground-distance trigger for host bites. Tightened from 1.2 so feeding
 * starts when the hatchling is close enough to lift onto the low bowed
 * pods, rather than stretching across most of a body-length. Automated
 * playthroughs stop steering at 0.72, so this ring still covers that
 * approach. The starter plant sits 0.9 to the left of spawn, so 0.95
 * still lets a mostly-forward crawl begin the first bite. Shelter
 * fairness is unchanged: it uses plant coordinates, not this trigger.
 */
export const HOST_FEED_RADIUS = 0.95;
/**
 * How far past body-to-bark contact pupation may begin.
 * Final-instar contact is this solid radius plus the grown body radius
 * (about 0.45 for the Orange-tip), so 0.25 of slack puts the trigger near 0.70.
 * The previous 1.5 radius started the climb while the larva was still a
 * body-length away from the trunk.
 */
export const PUPATION_TRIGGER_SLACK = 0.25;

function pupationTriggerRadius(species: SpeciesConfig): number {
  const scales = species.instarScales;
  const matureScale = scales[scales.length - 1] ?? 1;
  return (
    PUPATION_STEM_SOLID_RADIUS +
    species.baseBodyRadius * matureScale +
    PUPATION_TRIGGER_SLACK
  );
}

export function createWorldLayout(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number,
): WorldLayout {
  const rand = mulberry32(seed);
  const occupied: PlacedCircle[] = [
    // Keep the caterpillar's starting patch clear so it never spawns inside a stem.
    { x: 0, z: 0, r: 2.2 },
  ];

  const plants: PlantInstance[] = [];
  const shelters: ShelterInstance[] = [];

  // Place the pupation stem anywhere around the clearing perimeter so it isn't
  // stuck in one fixed compass quadrant.
  const stemAngle = rand() * Math.PI * 2;
  const pupationStem: PupationStem = {
    side: 0,
    x: Math.cos(stemAngle) * habitat.pupationStemDistance,
    z: Math.sin(stemAngle) * habitat.pupationStemDistance,
    radius: pupationTriggerRadius(species),
    solidRadius: PUPATION_STEM_SOLID_RADIUS,
  };
  // Reserve extra space so the r=2.8 victory camera orbit stays unobstructed.
  occupied.push({ x: pupationStem.x, z: pupationStem.z, r: PUPATION_ORBIT_CLEARANCE });

  const pools = habitat.pools ? placePools(rand, habitat.pools, habitat, occupied) : [];

  // Place a welcoming starter host plant and nearby fern ahead of spawn.
  const starterHost = species.hostPlants[0];
  if (starterHost) {
    const x = -0.9;
    const z = -3.7;
    plants.push({
      id: 'plant-0',
      kind: starterHost.id,
      isHost: true,
      x,
      z,
      rotation: rand() * Math.PI * 2,
      radius: HOST_FEED_RADIUS,
      solidRadius: starterHost.stalkRadius,
      bitesTotal: starterHost.bites,
      bitesRemaining: starterHost.bites,
    });
    occupied.push({ x, z, r: 1.45 });
  }

  if (habitat.shelterCount === 0) plantTufts(rand, species, habitat, plants, occupied);
  else {
    occupied.push(...LINE_OF_SIGHT);
    placeCoverAndFood(rand, species, habitat, stemAngle, pupationStem, plants, shelters, occupied);
  }

  if (habitat.tussocks) placeTussocks(rand, habitat.tussocks, habitat, shelters, occupied);
  const rocks = habitat.rocks ? placeRocks(rand, habitat.rocks, habitat, occupied) : [];

  // Place non-host wildflowers (Meadow Buttercups) as realistic distractions.
  for (let i = 0; i < habitat.distractorCount; i++) {
    const distractor =
      species.distractorPlants[i % species.distractorPlants.length];
    if (!distractor) break;
    const pos = placeNearAngle(
      rand,
      rand() * Math.PI * 2,
      3.5,
      habitat.gladeRadius - 2.1,
      1.3,
      habitat.gladeRadius - 1.9,
      occupied,
    );
    if (!pos) continue;

    plants.push({
      id: `plant-${plants.length}`,
      kind: distractor.id,
      isHost: false,
      x: pos.x,
      z: pos.z,
      rotation: rand() * Math.PI * 2,
      radius: 1.05,
      solidRadius: distractor.stalkRadius,
      bitesTotal: 0,
      bitesRemaining: 0,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 1.3 });
  }

  // Generate deterministic perimeter bushes cleanly outside the playable glade so
  // visuals and boundary collisions match with zero clipping.
  const bushes = buildPerimeterBushes(habitat.gladeRadius, seed ^ 0x51a7);
  const colliders = buildColliders(plants, shelters, pupationStem, bushes, pools, rocks);

  return {
    seed,
    gladeRadius: habitat.gladeRadius,
    plants,
    shelters,
    pupationStem,
    bushes,
    colliders,
    pools,
    rocks,
  };
}

/** Evenly spread, so that there is a way to one from anywhere, but it is a walk. */
function placeTussocks(
  rand: () => number,
  count: number,
  habitat: HabitatConfig,
  shelters: ShelterInstance[],
  occupied: PlacedCircle[],
) {
  const most = habitat.gladeRadius - 2.4;
  for (let i = 0; i < count; i++) {
    const out = i === 0 ? 4.4 : Math.sqrt(25 + ((i + 0.3) / count) * (most ** 2 - 25));
    const at = placeNearAngle(rand, 0.35 + i * 2.39996, out - 1.2, out + 1.2, TUSSOCK_COVER_RADIUS, most, occupied);
    if (!at) continue;
    shelters.push(makeShelter(`shelter-${shelters.length}`, 'tussock', at.x, at.z, rand() * Math.PI * 2));
    occupied.push({ ...at, r: TUSSOCK_COVER_RADIUS + 0.2 });
  }
}

function placeRocks(
  rand: () => number,
  count: number,
  habitat: HabitatConfig,
  occupied: PlacedCircle[],
): Rock[] {
  const rocks: Rock[] = [];
  const most = habitat.gladeRadius - 1.8;
  // Leaves the first view of the caterpillar clear, from the camera behind it.
  const clear = [...occupied, { x: 0, z: 4.5, r: 2.6 }];
  for (let i = 0; i < count; i++) {
    const radius = 0.7 + 0.45 * rand();
    const out = Math.sqrt(16 + ((i + 0.5) / count) * (most ** 2 - 16));
    const at = placeNearAngle(rand, 1.6 + i * 2.39996, out - 1.5, out + 1.5, radius + 0.5, most, clear);
    if (!at) continue;
    rocks.push({ id: `rock-${rocks.length}`, ...at, radius, height: radius * (0.8 + 0.3 * rand()), rotation: rand() * Math.PI * 2 });
    occupied.push({ ...at, r: radius + 0.6 });
    clear.push({ ...at, r: radius + 0.6 });
  }
  return rocks;
}

/** Far enough apart, and from the edge, that there is always a way round. */
function placePools(
  rand: () => number,
  count: number,
  habitat: HabitatConfig,
  occupied: PlacedCircle[],
): Pool[] {
  const pools: Pool[] = [];
  const first = rand() * Math.PI * 2;
  // Leaves the way to the first plant clear.
  const start = { x: -0.9, z: -3.7, r: 2 };
  for (let i = 0; i < count; i++) {
    const radius = 1.25 + 0.95 * rand();
    const at = placeNearAngle(
      rand,
      first + (i / count) * Math.PI * 2,
      5.2,
      habitat.gladeRadius - radius - 3.2,
      radius + 1.1,
      habitat.gladeRadius - radius - 2.6,
      [...occupied, start],
    );
    if (!at) continue;
    pools.push({ id: `pool-${pools.length}`, ...at, radius });
    occupied.push({ ...at, r: radius + 0.75 });
  }
  return pools;
}

/** Ferns and fallen leaves all round, with every food plant within reach of one. */
function placeCoverAndFood(
  rand: () => number,
  species: SpeciesConfig,
  habitat: HabitatConfig,
  stemAngle: number,
  pupationStem: Readonly<PupationStem>,
  plants: PlantInstance[],
  shelters: ShelterInstance[],
  occupied: PlacedCircle[],
) {
  const starterShelter = makeShelter('shelter-0', 'fern', 2.2, -3.5, rand() * Math.PI * 2);
  shelters.push(starterShelter);
  occupied.push({
    x: starterShelter.x,
    z: starterShelter.z,
    r: starterShelter.coverRadius + 0.35,
  });

  // Guarantee a shelter within fair reach of the pupation stem while keeping the
  // r = 2.75 victory camera orbit unobstructed (4.65 - 1.65 = 3.00 > 2.75).
  const stemShelterAngle = stemAngle + (rand() < 0.5 ? 0.42 : -0.42);
  const stemShelterPos = placeNearTarget(
    rand,
    pupationStem.x,
    pupationStem.z,
    PUPATION_ORBIT_CLEARANCE + OAK_COVER_RADIUS + 0.35,
    PUPATION_ORBIT_CLEARANCE + OAK_COVER_RADIUS + 0.85,
    OAK_COVER_RADIUS + 0.3,
    habitat.gladeRadius - 2.0,
    occupied,
    stemShelterAngle,
  );
  if (stemShelterPos) {
    const sh = makeShelter(
      `shelter-${shelters.length}`,
      habitat.fallenShelter,
      stemShelterPos.x,
      stemShelterPos.z,
      rand() * Math.PI * 2,
    );
    shelters.push(sh);
    occupied.push({ x: sh.x, z: sh.z, r: sh.coverRadius + 0.3 });
  }

  // Distribute remaining shelters evenly across inner & outer rings so cover is everywhere.
  const remainingShelters = Math.max(0, habitat.shelterCount - shelters.length);
  for (let i = 0; i < remainingShelters; i++) {
    const ringAngle =
      ((i + 0.5) / remainingShelters) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const isOuter = i % 2 === 1;
    const minR = isOuter ? 8.2 : 4.2;
    const maxR = isOuter ? habitat.gladeRadius - 2.4 : 8.2;
    const kind: ShelterKind = i % 2 === 0 ? habitat.fallenShelter : 'fern';
    const coverR = kind === 'fern' ? FERN_COVER_RADIUS : OAK_COVER_RADIUS;

    const pos = placeNearAngle(
      rand,
      ringAngle,
      minR,
      maxR,
      coverR + 0.35,
      habitat.gladeRadius - 2.1,
      occupied,
    );
    if (!pos) continue;

    const sh = makeShelter(
      `shelter-${shelters.length}`,
      kind,
      pos.x,
      pos.z,
      rand() * Math.PI * 2,
    );
    shelters.push(sh);
    occupied.push({ x: sh.x, z: sh.z, r: coverR + 0.35 });
  }

  // Place host plants near shelters so no host plant ever becomes an unfair death trap.
  const remainingHosts = Math.max(0, habitat.hostPlantCount - plants.length);
  for (let i = 0; i < remainingHosts; i++) {
    const plantSpecies =
      species.hostPlants[(i + 1) % species.hostPlants.length];

    let pos: { x: number; z: number } | null = null;
    for (let sOffset = 0; sOffset < shelters.length && !pos; sOffset++) {
      const anchorShelter = shelters[(i + 1 + sOffset) % shelters.length];
      const desiredMin = anchorShelter.coverRadius + 1.45;
      const desiredMax = anchorShelter.coverRadius + MAX_SHELTER_GAP + 0.5;
      pos = placeNearTarget(
        rand,
        anchorShelter.x,
        anchorShelter.z,
        desiredMin,
        desiredMax,
        1.35,
        habitat.gladeRadius - 1.9,
        occupied,
      );
    }
    if (!pos) continue;

    plants.push({
      id: `plant-${plants.length}`,
      kind: plantSpecies.id,
      isHost: true,
      x: pos.x,
      z: pos.z,
      rotation: rand() * Math.PI * 2,
      radius: HOST_FEED_RADIUS,
      solidRadius: plantSpecies.stalkRadius,
      bitesTotal: plantSpecies.bites,
      bitesRemaining: plantSpecies.bites,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 1.4 });
  }

  // Guarantee enough total host nutrition (>= 100) even in compact custom habitats.
  let totalHostNutrition = plants.reduce((sum, p) => {
    if (!p.isHost) return sum;
    const info = findPlantSpecies(species, p.kind);
    return sum + info.nutrition * p.bitesTotal;
  }, 0);
  let fallbackAttempts = 0;
  while (
    totalHostNutrition < 100 &&
    species.hostPlants.length > 0 &&
    fallbackAttempts < 12
  ) {
    const plantSpecies =
      species.hostPlants[fallbackAttempts % species.hostPlants.length];
    const anchorShelter = shelters[fallbackAttempts % shelters.length];
    const pos = placeNearTarget(
      rand,
      anchorShelter.x,
      anchorShelter.z,
      anchorShelter.coverRadius + 1.35,
      anchorShelter.coverRadius + MAX_SHELTER_GAP + 0.5,
      1.15,
      habitat.gladeRadius - 1.6,
      occupied,
    );
    fallbackAttempts++;
    if (!pos) continue;
    plants.push({
      id: `plant-${plants.length}`,
      kind: plantSpecies.id,
      isHost: true,
      x: pos.x,
      z: pos.z,
      rotation: rand() * Math.PI * 2,
      radius: HOST_FEED_RADIUS,
      solidRadius: plantSpecies.stalkRadius,
      bitesTotal: plantSpecies.bites,
      bitesRemaining: plantSpecies.bites,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 1.2 });
    totalHostNutrition += plantSpecies.nutrition * plantSpecies.bites;
  }
}

/** Open grassland: the food plants are the shelter too, so they only have to be spread out. */
function plantTufts(
  rand: () => number,
  species: SpeciesConfig,
  habitat: HabitatConfig,
  plants: PlantInstance[],
  occupied: PlacedCircle[],
) {
  const count = habitat.hostPlantCount;
  const least = 4;
  const most = habitat.gladeRadius - 2;
  for (let i = plants.length; i < count; i++) {
    const plant = species.hostPlants[i % species.hostPlants.length];
    // A turn of the golden angle at a time leaves no big gap to cross.
    const out = Math.sqrt(least ** 2 + (i / count) * (most ** 2 - least ** 2));
    const at = placeNearAngle(rand, i * 2.39996, out - 0.8, out + 0.8, 1.5, most, occupied);
    if (!at) continue;
    plants.push({
      id: `plant-${plants.length}`,
      kind: plant.id,
      isHost: true,
      ...at,
      rotation: rand() * Math.PI * 2,
      radius: HOST_FEED_RADIUS,
      solidRadius: plant.stalkRadius,
      bitesTotal: plant.bites,
      bitesRemaining: plant.bites,
    });
    occupied.push({ ...at, r: 1.5 });
  }
}

/**
 * The same clearing with the open country round it, for a flight that goes
 * farther. Everything the caterpillar knew is still where it was.
 */
export function openOut(
  layout: WorldLayout,
  species: SpeciesConfig,
  { radius, plants, shelters, flowers = 0, pools = 0, rocks = 0 }: NonNullable<HabitatConfig['range']>,
): WorldLayout {
  const rand = mulberry32(layout.seed ^ 0x3007);
  const occupied: PlacedCircle[] = [];
  const inner = layout.gladeRadius + 4;
  const wide: WorldLayout = {
    ...layout,
    gladeRadius: radius,
    plants: [...layout.plants],
    shelters: [...layout.shelters],
    pools: [...layout.pools],
    rocks: [...layout.rocks],
  };
  // A turn of the golden angle at a time spreads them evenly, with no rows.
  const spot = (i: number, count: number, r: number) => {
    const angle = i * 2.39996 + rand() * 0.5;
    const out = Math.sqrt(inner ** 2 + ((i + 0.5) / count) * ((radius - 3) ** 2 - inner ** 2));
    return placeNearAngle(rand, angle, out - 1.5, out + 1.5, r, radius - 3, occupied);
  };
  for (let i = 0; i < pools; i++) {
    const r = 3.2 + 2.6 * rand();
    const at = spot(i + 0.3, pools, r + 0.6);
    if (!at) continue;
    occupied.push({ ...at, r: r + 0.6 });
    wide.pools.push({ id: `far-pool-${i}`, ...at, radius: r });
  }
  for (let i = 0; i < rocks; i++) {
    const r = 0.8 + 0.8 * rand();
    const at = spot(i + 0.15, rocks, r + 1.4);
    if (!at) continue;
    occupied.push({ ...at, r: r + 1.4 });
    wide.rocks.push({ id: `far-rock-${i}`, ...at, radius: r, height: r * (0.75 + 0.35 * rand()), rotation: rand() * Math.PI * 2 });
  }
  for (let i = 0; i < plants; i++) {
    const kind = species.hostPlants[i % species.hostPlants.length];
    const at = spot(i, plants, 1.6);
    if (!at) continue;
    occupied.push({ ...at, r: 1.6 });
    wide.plants.push({
      id: `far-plant-${i}`,
      kind: kind.id,
      isHost: true,
      ...at,
      rotation: rand() * Math.PI * 2,
      radius: HOST_FEED_RADIUS,
      solidRadius: kind.stalkRadius,
      bitesTotal: kind.bites,
      bitesRemaining: kind.bites,
    });
  }
  for (let i = 0; i < flowers; i++) {
    const kind = species.distractorPlants[i % species.distractorPlants.length];
    const at = spot(i + 0.7, flowers, 1.4);
    if (!at) continue;
    occupied.push({ ...at, r: 1.4 });
    wide.plants.push({
      id: `far-flower-${i}`,
      kind: kind.id,
      isHost: false,
      ...at,
      rotation: rand() * Math.PI * 2,
      radius: 1.05,
      solidRadius: kind.stalkRadius,
      bitesTotal: 0,
      bitesRemaining: 0,
    });
  }
  for (let i = 0; i < shelters; i++) {
    const at = spot(i + 0.5, shelters, 2.2);
    if (!at) continue;
    occupied.push({ ...at, r: 2.2 });
    const kind = layout.shelters[0]?.kind === 'tussock' ? 'tussock' : 'fern';
    wide.shelters.push(makeShelter(`far-shelter-${i}`, kind, at.x, at.z, rand() * Math.PI * 2));
  }
  return wide;
}

/**
 * Lets some of the food plants stand clear of the rest, for a female who lays
 * only on those. The tall ones are as far from each other as they can be.
 */
export function growUneven(
  layout: WorldLayout,
  { tall, low, tallCount }: ChoosyRules,
): WorldLayout {
  const rand = mulberry32(layout.seed ^ 0x7a11);
  const between = ([least, most]: readonly [number, number]) => least + rand() * (most - least);
  const hosts = layout.plants.filter((plant) => plant.isHost);
  // Not beside the empty chrysalis, or she would have nothing to look for.
  const chosen: { x: number; z: number }[] = [layout.pupationStem];
  const picked = new Set<string>();
  while (picked.size < Math.min(tallCount, hosts.length)) {
    let best = hosts[0];
    let bestGap = -1;
    for (const plant of hosts) {
      if (picked.has(plant.id)) continue;
      const gap = Math.min(...chosen.map((at) => Math.hypot(at.x - plant.x, at.z - plant.z)));
      if (gap > bestGap) [best, bestGap] = [plant, gap];
    }
    picked.add(best.id);
    chosen.push(best);
  }
  return {
    ...layout,
    plants: layout.plants.map((plant) =>
      plant.isHost ? { ...plant, size: between(picked.has(plant.id) ? tall : low) } : plant,
    ),
  };
}

/** Open country with the food plant in separate patches. */
export interface PatchyLayout extends WorldLayout {
  patches: GrassPatch[];
}

const TUFTS_PER_PATCH = 3;

/**
 * The same clearing with open grassland round it, for a female who scatters her
 * eggs. The food plant grows in thick patches, and `plants` flowers stand between
 * them, besides the ones already in the clearing.
 * Everything the caterpillar knew is still where it was.
 */
export function openGrassland(
  layout: WorldLayout,
  species: SpeciesConfig,
  { radius, plants }: NonNullable<HabitatConfig['range']>,
  { patches: count, size, gap }: ScatterRules,
): PatchyLayout {
  const rand = mulberry32(layout.seed ^ 0xfe5c);
  const [grass] = species.hostPlants;
  const { pupationStem } = layout;
  const wide: PatchyLayout = {
    ...layout,
    gladeRadius: radius,
    plants: [...layout.plants],
    patches: [],
  };
  const far = radius - 3;
  // Leaves the empty chrysalis in the open.
  const occupied: PlacedCircle[] = [{ x: pupationStem.x, z: pupationStem.z, r: 0.5 }];

  function addPatch(at: { x: number; z: number }, r: number) {
    const patch = { id: `patch-${wide.patches.length}`, x: at.x, z: at.z, radius: r };
    wide.patches.push(patch);
    occupied.push({ ...at, r: r + gap / 2 });
    const first = rand() * Math.PI * 2;
    let tufts = 0;
    for (let attempt = 0; attempt < 30 && tufts < TUFTS_PER_PATCH; attempt++) {
      const angle = first + (attempt / TUFTS_PER_PATCH) * Math.PI * 2 + (rand() - 0.5) * 0.7;
      const out = r * (0.35 + 0.35 * rand());
      const x = at.x + Math.cos(angle) * out;
      const z = at.z + Math.sin(angle) * out;
      // Something may have grown here since the caterpillar's day.
      if (wide.plants.some((plant) => Math.hypot(plant.x - x, plant.z - z) < 1.2)) continue;
      wide.plants.push({
        id: `${patch.id}-tuft-${tufts++}`,
        kind: grass.id,
        isHost: true,
        x,
        z,
        rotation: rand() * Math.PI * 2,
        radius: HOST_FEED_RADIUS,
        solidRadius: grass.stalkRadius,
        bitesTotal: grass.bites,
        bitesRemaining: grass.bites,
      });
    }
  }

  // The first is in the middle of the clearing, straight ahead as she takes off.
  const tufts = layout.plants.filter((plant) => plant.isHost);
  const middle = tufts.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
  addPatch(middle ?? { x: 0, z: 0 }, size[0]);
  const inner = 13;
  // A turn of the golden angle at a time spreads them evenly, with no rows.
  for (let i = 0; i < count - 1; i++) {
    const r = size[0] + rand() * (size[1] - size[0]);
    const most = far - r;
    const out = Math.sqrt(inner ** 2 + ((i + 0.5) / (count - 1)) * (most ** 2 - inner ** 2));
    const at = placeNearAngle(rand, i * 2.39996, out - 2, out + 2, r + gap / 2, most, occupied);
    if (at) addPatch(at, r);
  }

  const taken = wide.patches.map(({ x, z, radius: r }) => ({ x, z, r }));
  for (let i = 0; i < plants; i++) {
    const flower = species.distractorPlants[i % species.distractorPlants.length];
    const out = Math.sqrt(inner ** 2 + ((i + 0.5) / plants) * (far ** 2 - inner ** 2));
    const at = placeNearAngle(rand, i * 2.39996 + 1.2, out - 2, out + 2, 1.6, far, taken);
    if (!at) continue;
    taken.push({ ...at, r: 1.6 });
    wide.plants.push({
      id: `far-flower-${i}`,
      kind: flower.id,
      isHost: false,
      ...at,
      rotation: rand() * Math.PI * 2,
      radius: 1.05,
      solidRadius: flower.stalkRadius,
      bitesTotal: 0,
      bitesRemaining: 0,
    });
  }
  return wide;
}

function makeShelter(
  id: string,
  kind: ShelterKind,
  x: number,
  z: number,
  rotation: number,
): ShelterInstance {
  const coverRadius =
    kind === 'fern' ? FERN_COVER_RADIUS : kind === 'tussock' ? TUSSOCK_COVER_RADIUS : OAK_COVER_RADIUS;
  return { id, kind, x, z, rotation, coverRadius };
}

function buildPerimeterBushes(
  gladeRadius: number,
  seed: number,
): PerimeterBush[] {
  const rand = mulberry32(seed);
  const count = 46;
  const bushes: PerimeterBush[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const scaleXZ = 0.95 + rand() * 0.65;
    const scaleY = 0.65 + rand() * 0.45;
    const visualRadius = 1.15 * scaleXZ;
    // Place bush centres far enough out that foliage frames the edge cleanly
    // without intruding into the playable glade radius.
    const r = gladeRadius + visualRadius + 0.35 + rand() * 1.1;
    bushes.push({
      id: `bush-${i}`,
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      rotation: rand() * Math.PI * 2,
      scaleXZ,
      scaleY,
      solidRadius: visualRadius * 0.85,
    });
  }
  return bushes;
}

function buildColliders(
  plants: readonly PlantInstance[],
  shelters: readonly ShelterInstance[],
  pupationStem: PupationStem,
  bushes: readonly PerimeterBush[],
  pools: readonly Pool[],
  rocks: readonly Rock[],
): WorldCollider[] {
  const colliders: WorldCollider[] = [];

  for (const { id, x, z, radius, height } of rocks) {
    colliders.push({ id, kind: 'rock', x, z, radius, height });
  }

  for (const { id, x, z, radius } of pools) {
    colliders.push({ id, kind: 'pool', x, z, radius, height: 0 });
  }

  for (const plant of plants) {
    colliders.push({
      id: plant.id,
      kind: 'plant_stem',
      x: plant.x,
      z: plant.z,
      radius: plant.solidRadius,
      height: STALK_HEIGHT[plant.kind],
    });
  }

  for (const { id, kind, x, z, rotation } of shelters) {
    if (kind === 'fern' || kind === 'tussock') {
      colliders.push({ id, kind: 'shelter_crown', x, z, radius: 0.16, height: 1.35 });
      continue;
    }
    // OakCurl rests on the stalk end and the tip. The two low edges run
    // along local Z, leaving a clear passage through the middle of the roll.
    const sin = Math.sin(rotation);
    const cos = Math.cos(rotation);
    for (const side of [-1, 1]) {
      colliders.push({
        id: id + (side < 0 ? '-base' : '-tip'),
        kind: 'shelter_crown',
        x: x + side * OAK_END_OFFSET * cos,
        z: z - side * OAK_END_OFFSET * sin,
        axis: { x: sin, z: cos, halfLength: 0.67 },
        radius: OAK_END_RADIUS,
        height: 0.66,
      });
    }
  }

  colliders.push({
    id: 'pupation-stem',
    kind: 'pupation_stem',
    x: pupationStem.x,
    z: pupationStem.z,
    radius: pupationStem.solidRadius,
    height: 2.7,
  });

  for (const bush of bushes) {
    colliders.push({
      id: bush.id,
      kind: 'bush',
      x: bush.x,
      z: bush.z,
      radius: bush.solidRadius,
      height: bush.scaleY * 1.6,
    });
  }

  return colliders;
}

function placeNearTarget(
  rand: () => number,
  targetX: number,
  targetZ: number,
  minDist: number,
  maxDist: number,
  ownRadius: number,
  hardMaxRadius: number,
  occupied: PlacedCircle[],
  preferredAngle?: number,
): { x: number; z: number } | null {
  for (let attempt = 0; attempt < 40; attempt++) {
    const angle =
      preferredAngle !== undefined && attempt < 12
        ? preferredAngle + (rand() - 0.5) * 0.5
        : rand() * Math.PI * 2;
    const dist = minDist + rand() * Math.max(0.1, maxDist - minDist);
    const x = targetX + Math.cos(angle) * dist;
    const z = targetZ + Math.sin(angle) * dist;
    if (Math.hypot(x, z) > hardMaxRadius) continue;

    if (isClear(x, z, ownRadius, occupied)) return { x, z };
  }
  return null;
}

function placeNearAngle(
  rand: () => number,
  preferredAngle: number,
  minRadius: number,
  maxRadius: number,
  ownRadius: number,
  hardMaxRadius: number,
  occupied: PlacedCircle[],
): { x: number; z: number } | null {
  const upper = Math.min(maxRadius, hardMaxRadius);
  const lower = Math.min(minRadius, upper);
  for (let attempt = 0; attempt < 40; attempt++) {
    const angle =
      attempt < 14
        ? preferredAngle + (rand() - 0.5) * 0.6
        : rand() * Math.PI * 2;
    const dist = lower + rand() * Math.max(0, upper - lower);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    if (isClear(x, z, ownRadius, occupied)) return { x, z };
  }
  return null;
}

function isClear(
  x: number,
  z: number,
  ownRadius: number,
  occupied: PlacedCircle[],
): boolean {
  for (const item of occupied) {
    if (Math.hypot(x - item.x, z - item.z) < ownRadius + item.r) {
      return false;
    }
  }
  return true;
}

/** Simple, fast seeded pseudo-random generator (returns 0..1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
