// Generates the layout of a woodland-edge clearing: host plants, non-host
// wildflowers, broadleaf shelters, and a sturdy stem for pupation.
// Uses a seeded random number generator so layouts are repeatable in tests.

import type {
  HabitatConfig,
  PlantKind,
  ShelterKind,
  SpeciesConfig,
} from '../data/species';

export interface PlantInstance {
  id: string;
  kind: PlantKind;
  isHost: boolean;
  x: number;
  z: number;
  rotation: number;
  radius: number;
  bitesTotal: number;
  bitesRemaining: number;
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
  x: number;
  z: number;
  radius: number;
}

export interface WorldLayout {
  seed: number;
  gladeRadius: number;
  plants: PlantInstance[];
  shelters: ShelterInstance[];
  pupationStem: PupationStem;
}

type PlacedCircle = { x: number; z: number; r: number };

export function createWorldLayout(
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number,
): WorldLayout {
  const rand = mulberry32(seed);
  const occupied: PlacedCircle[] = [
    // Keep the caterpillar's starting patch clear so it never spawns inside a stem.
    { x: 0, z: 0, r: 2.3 },
  ];

  const plants: PlantInstance[] = [];
  const shelters: ShelterInstance[] = [];

  // Place the pupation stem near the sunlit edge of the clearing.
  const stemAngle = -Math.PI * 0.35 + (rand() - 0.5) * 0.9;
  const pupationStem: PupationStem = {
    x: Math.cos(stemAngle) * habitat.pupationStemDistance,
    z: Math.sin(stemAngle) * habitat.pupationStemDistance,
    radius: 1.45,
  };
  occupied.push({ x: pupationStem.x, z: pupationStem.z, r: 2.3 });

  // Place one welcoming host plant and one shelter just ahead of spawn so the
  // player immediately sees food and cover on their first glance.
  const starterHost = species.hostPlants[0];
  if (starterHost) {
    const x = -0.9;
    const z = -3.8;
    plants.push({
      id: 'plant-0',
      kind: starterHost.id,
      isHost: true,
      x,
      z,
      rotation: rand() * Math.PI * 2,
      radius: 1.15,
      bitesTotal: starterHost.bites,
      bitesRemaining: starterHost.bites,
    });
    occupied.push({ x, z, r: 1.9 });
  }

  const starterShelter: ShelterInstance = {
    id: 'shelter-0',
    kind: 'fern',
    x: 2.5,
    z: -3.2,
    rotation: rand() * Math.PI * 2,
    coverRadius: 1.65,
  };
  shelters.push(starterShelter);
  occupied.push({ x: starterShelter.x, z: starterShelter.z, r: 2.2 });

  // Distribute remaining shelters evenly around the glade so cover is always reachable.
  const remainingShelters = Math.max(0, habitat.shelterCount - 1);
  for (let i = 0; i < remainingShelters; i++) {
    const ringAngle =
      ((i + 0.5) / remainingShelters) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const minR = i % 2 === 0 ? 4.2 : 8.2;
    const maxR = i % 2 === 0 ? 8.2 : habitat.gladeRadius - 2.6;
    const pos = placeNearAngle(
      rand,
      ringAngle,
      minR,
      maxR,
      2.3,
      habitat.gladeRadius - 2.0,
      occupied,
    );
    if (!pos) continue;

    const kind: ShelterKind = i % 2 === 0 ? 'oak_leaf' : 'fern';
    shelters.push({
      id: `shelter-${shelters.length}`,
      kind,
      x: pos.x,
      z: pos.z,
      rotation: rand() * Math.PI * 2,
      coverRadius: kind === 'fern' ? 1.65 : 1.45,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 2.2 });
  }

  // Place remaining host plants, alternating between Cuckooflower and Garlic Mustard.
  const remainingHosts = Math.max(0, habitat.hostPlantCount - plants.length);
  for (let i = 0; i < remainingHosts; i++) {
    const plantSpecies =
      species.hostPlants[(i + 1) % species.hostPlants.length];
    const angle =
      ((i + 0.3) / Math.max(1, remainingHosts)) * Math.PI * 2 +
      (rand() - 0.5) * 0.6;
    const pos = placeNearAngle(
      rand,
      angle,
      3.5,
      habitat.gladeRadius - 2.2,
      1.8,
      habitat.gladeRadius - 1.9,
      occupied,
    );
    if (!pos) continue;

    plants.push({
      id: `plant-${plants.length}`,
      kind: plantSpecies.id,
      isHost: true,
      x: pos.x,
      z: pos.z,
      rotation: rand() * Math.PI * 2,
      radius: 1.15,
      bitesTotal: plantSpecies.bites,
      bitesRemaining: plantSpecies.bites,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 1.8 });
  }

  // Guarantee enough total host nutrition (>= 100) even in compact custom habitats.
  let totalHostNutrition = plants.reduce((sum, p) => {
    if (!p.isHost) return sum;
    const info = species.hostPlants.find((h) => h.id === p.kind);
    return sum + (info ? info.nutrition * p.bitesTotal : 0);
  }, 0);
  let fallbackAttempts = 0;
  while (
    totalHostNutrition < 100 &&
    species.hostPlants.length > 0 &&
    fallbackAttempts < 12
  ) {
    const plantSpecies =
      species.hostPlants[fallbackAttempts % species.hostPlants.length];
    const pos = placeNearAngle(
      rand,
      rand() * Math.PI * 2,
      2.6,
      habitat.gladeRadius - 1.5,
      1.1,
      habitat.gladeRadius - 1.4,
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
      radius: 1.15,
      bitesTotal: plantSpecies.bites,
      bitesRemaining: plantSpecies.bites,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 1.2 });
    totalHostNutrition += plantSpecies.nutrition * plantSpecies.bites;
  }

  // Place non-host wildflowers (Meadow Buttercups) as realistic distractions.
  for (let i = 0; i < habitat.distractorCount; i++) {
    const distractor =
      species.distractorPlants[i % species.distractorPlants.length];
    if (!distractor) break;
    const angle = rand() * Math.PI * 2;
    const pos = placeNearAngle(
      rand,
      angle,
      3.4,
      habitat.gladeRadius - 2.2,
      1.6,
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
      bitesTotal: 0,
      bitesRemaining: 0,
    });
    occupied.push({ x: pos.x, z: pos.z, r: 1.6 });
  }

  return {
    seed,
    gladeRadius: habitat.gladeRadius,
    plants,
    shelters,
    pupationStem,
  };
}

function placeNearAngle(
  rand: () => number,
  preferredAngle: number,
  minRadius: number,
  maxRadius: number,
  clearance: number,
  hardMaxRadius: number,
  occupied: PlacedCircle[],
): { x: number; z: number } | null {
  const upper = Math.min(maxRadius, hardMaxRadius);
  const lower = Math.min(minRadius, upper);
  for (let attempt = 0; attempt < 36; attempt++) {
    const angle =
      attempt < 12
        ? preferredAngle + (rand() - 0.5) * 0.7
        : rand() * Math.PI * 2;
    const dist = lower + rand() * Math.max(0, upper - lower);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    let clear = true;
    for (const item of occupied) {
      if (Math.hypot(x - item.x, z - item.z) < clearance + item.r * 0.55) {
        clear = false;
        break;
      }
    }
    if (clear) return { x, z };
  }
  return null;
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
