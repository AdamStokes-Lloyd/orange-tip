// Builds the woodland-edge plants, broadleaf shelters, and the pupation stem.
// Shelter arches sit comfortably above L5 caterpillar height so nothing clips,
// dappled shade discs stay stationary on the moss, and every species supports
// drop-in Blender .glb swaps via AssetManager.

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  Curve,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
  type Scene,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import {
  HOST_FRUIT_STEMS,
  hostFruitLocalTip,
  nearestHostBiteIndexFromMask,
  writeHostFruitWorldTip,
  type BitePoint,
} from './floraBite';
import {
  isChrysalisVisible,
  PUPATION_CHRYSALIS,
  PUPATION_CLIMB_END,
} from './game/simulation';
import { bogAsphodel, brambleBush, heatherBush, outOfFlower } from './moorPlants';
import { clearSight, keepInSight } from './clearSight';
import { buildCocoon } from './cocoon';
import { inBud, PARSLEY_FROND, takeSedge, wholeParsley } from './milkParsley';
import { freshTuft, hawkweedPlant, tussock } from './coast';
import { dryStalk, fescueTuft, knapweedPlant } from './downlandPlants';
import { milkParsley, raggedRobin } from './fenPlants';
import { thinNearLens } from './fadeIn';
import { buildLooseCase, buildMoss, CASE_HEIGHT } from './looseCase';
import { followSeasons } from './seasonShade';
import type { SpeciesConfig } from './data/species';
import { MOSS_OUT } from './game/burrow';
import type {
  PlantInstance,
  PupationStem,
  ShelterInstance,
  WorldLayout,
} from './game/worldLayout';

/** The middle of the flower to land on, where the model marks one. */
function markedBloom(plant: Group): Vector3 | null {
  const mark = plant.getObjectByName('Bloom');
  if (!mark) return null;
  plant.updateWorldMatrix(true, true);
  return plant.worldToLocal(mark.getWorldPosition(new Vector3()));
}

/** What the year has done to the plants and the chrysalis. */
export interface FloraSeason {
  /** 0 died right back, 1 full height. */
  growth: number;
  /** 0 a green new chrysalis, 1 a brown one. */
  brown: number;
  /** 0 closed, 1 an empty papery case. */
  hatched: number;
  /** How hard the case is shaking. */
  stir: number;
  /** 1 when the wings inside are ready, and show dark through the case. */
  ripe?: number;
}

export interface FloraVisuals {
  /** Centre of an open flower on the moving plant, when known. */
  bloomPosition(id: string, out: Vector3): boolean;
  setSeason(season: Readonly<FloraSeason>): void;
  /** One plant sways for a moment, as if to say: over here. */
  beckon(id: string): void;
  update(
    time: number,
    plants: readonly PlantInstance[],
    pupationReady: boolean,
    pupationProgress: number,
    munchTargetId: string | null,
    munchProgress: number,
    mouth?: Vector3,
    player?: Vector3,
    /** Something flying close enough to disturb the plants. */
    stirrer?: Readonly<{ x: number; z: number }>,
  ): void;
  getActiveBiteTarget(
    plants: readonly PlantInstance[],
    munchTargetId: string | null,
    fromX: number,
    fromZ: number,
  ): BitePoint | null;
  dispose(): void;
}

/** How long a plant sways for (s), and how far it leans (radians). */
export const BECKONS = 2.8;
const BECKON_LEAN = 0.17;

interface PlantVisualEntry {
  id: string;
  root: Group;
  edibleParts: Group[];
  stemVisible: boolean[];
  authoredPods: boolean;
  bloom: Vector3 | null;
  activeStem: number;
  swayPhase: number;
  lastBites: number;
  /** Full size once grown. Smaller after bites on plants with no pods to remove. */
  size: number;
}

export interface PupaModels {
  chrysalis: string;
  stem: string;
}

const WOODLAND_PUPA: PupaModels = {
  chrysalis: 'chrysalis.orange_tip',
  stem: 'habitat.pupation_stem',
};

export function createFloraVisuals(
  scene: Scene,
  layout: WorldLayout,
  assets: AssetManager,
  pupa: SpeciesConfig['pupa'] = 'chrysalis',
  /** Heather is not in flower in spring. */
  spring = false,
  /** The models of the chrysalis and of the stem it is on. */
  { chrysalis, stem }: PupaModels = WOODLAND_PUPA,
): FloraVisuals {
  const container = new Group();
  scene.add(container);

  // Shared geometries & materials keep draw setup light and prevent restart leaks.
  const stemGeo = new CylinderGeometry(0.025, 0.038, 1, 5);
  const fruitStemGeo = new CylinderGeometry(0.02, 0.028, 1, 5);
  const petalGeo = new SphereGeometry(0.11, 5, 4);
  const leafGeo = new SphereGeometry(0.22, 6, 4);
  const podGeo = new CylinderGeometry(0.012, 0.016, 0.34, 4);
  const centreGeo = new SphereGeometry(0.055, 5, 4);
  const shadeGeo = new CircleGeometry(1, 20);
  const fernCrownGeo = new CylinderGeometry(0.12, 0.16, 0.72, 6);
  const fernFrondGeo = new ConeGeometry(0.42, 1.95, 4);
  const oakCanopyGeo = oakBlade();

  const stemMat = new MeshLambertMaterial({
    color: 0x4c8a36,
    flatShading: true,
  });
  const fruitMat = new MeshLambertMaterial({
    color: 0x7eae4a,
    flatShading: true,
  });
  const podMat = new MeshLambertMaterial({
    color: 0xc5d978,
    flatShading: true,
  });
  const darkLeafMat = new MeshLambertMaterial({
    color: 0x3b742c,
    flatShading: true,
  });
  const lilacPetalMat = new MeshLambertMaterial({
    color: 0xf1c2e6,
    emissive: 0x4a2444,
    emissiveIntensity: 0.18,
    flatShading: true,
  });
  const whitePetalMat = new MeshLambertMaterial({
    color: 0xfffcf5,
    emissive: 0x3a382c,
    emissiveIntensity: 0.14,
    flatShading: true,
  });
  const yellowPetalMat = new MeshLambertMaterial({
    color: 0xf5c528,
    emissive: 0x5c3c00,
    emissiveIntensity: 0.18,
    flatShading: true,
  });
  const stamenMat = new MeshLambertMaterial({
    color: 0xebd36a,
    flatShading: true,
  });
  const fernMat = new MeshLambertMaterial({
    color: 0x3e7d34,
    flatShading: true,
  });
  const fernCrownMat = new MeshLambertMaterial({
    color: 0x4e462d,
    flatShading: true,
  });
  const oakLeafMat = new MeshLambertMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  // The same arch as the oak leaf, in white bark.
  const birchBarkMat = new MeshLambertMaterial({
    color: 0xc9c2b3,
    vertexColors: false,
    side: DoubleSide,
    map: paintBirchBark(),
  });
  const woodyStemMat = new MeshLambertMaterial({
    color: 0x6f5737,
    flatShading: true,
  });

  // The moor's plants are each a single coloured mesh, made the first time one is needed.
  const coloured = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide });
  const bellMat = new MeshLambertMaterial({ vertexColors: true, emissive: 0x3c1c38, emissiveIntensity: 0.3 });
  const moorGeos = new Map<string, BufferGeometry[]>();
  function moorPlant(kind: PlantInstance['kind']): BufferGeometry[] {
    let shapes = moorGeos.get(kind);
    if (!shapes) {
      if (kind === 'heather') {
        const { leaves, flowers } = heatherBush(!spring);
        shapes = spring ? [leaves] : [leaves, flowers];
      } else if (kind === 'red_fescue') shapes = [fescueTuft()];
      else if (kind === 'knapweed') shapes = [knapweedPlant()];
      else if (kind === 'milk_parsley') shapes = [milkParsley()];
      else if (kind === 'ragged_robin') shapes = [raggedRobin()];
      else if (kind === 'cocks_foot' || kind === 'yorkshire_fog') shapes = [freshTuft(kind)];
      else if (kind === 'hawkweed') shapes = [hawkweedPlant()];
      else shapes = [kind === 'bramble' ? brambleBush(!spring) : bogAsphodel(!spring)];
      moorGeos.set(kind, shapes);
    }
    return shapes;
  }

  /** Last summer's bells, faded to brown. One copy serves every plant. */
  let faded: BufferGeometry | null = null;
  function overBloom(geo: BufferGeometry): BufferGeometry {
    if (faded) return faded;
    faded = geo.clone();
    const ink = faded.getAttribute('color');
    for (let i = 0; ink && i < ink.count; i++) {
      const light = ink.getX(i);
      if (light > ink.getY(i) * 1.3 && ink.getZ(i) > ink.getY(i)) {
        ink.setXYZ(i, light * 0.42, light * 0.27, light * 0.16);
      }
    }
    return faded;
  }

  /** For the flight: one shape for all the tall Milk-parsley, and one for all the low. */
  const wholeGeos = new Map<string, BufferGeometry>();
  function drawWhole(model: Group, sedge: Mesh | null, low: boolean) {
    const key = low ? 'low' : 'tall';
    const whole = wholeGeos.get(key) ?? wholeParsley(model, sedge, low);
    const plant = model.getObjectByName('MilkParsley');
    if (!whole || !(plant instanceof Mesh)) return;
    wholeGeos.set(key, whole);
    plant.geometry = whole;
    model.getObjectByName(PARSLEY_FROND)?.removeFromParent();
  }

  const shadeMat = createDappledShadeMaterial();
  const plantEntries: PlantVisualEntry[] = [];
  /** Tall enough to hide the caterpillar from the camera. */
  const seeThrough = new Set<Material>();
  const biteScratch: BitePoint = { x: 0, y: 0, z: 0 };

  for (let i = 0; i < layout.plants.length; i++) {
    const plant = layout.plants[i];
    const root = new Group();
    root.position.set(plant.x, 0, plant.z);
    root.rotation.y = plant.rotation;
    root.scale.setScalar(plant.size ?? 1);

    const modelKey = `plant.${plant.kind}`;
    const custom = assets.instantiate(modelKey);
    const edibleParts: Group[] = [];
    if (custom && plant.kind === 'heather' && spring) {
      custom.traverse((part) => {
        if (part instanceof Mesh) part.geometry = overBloom(part.geometry);
      });
    }

    if (custom && spring && (plant.kind === 'bramble' || plant.kind === 'bog_asphodel')) {
      custom.traverse((part) => {
        if (part instanceof Mesh) part.geometry = outOfFlower(part.geometry, plant.kind === 'bog_asphodel');
      });
    }

    if (custom && plant.kind === 'milk_parsley') {
      const sedge = takeSedge(custom);
      if (spring) drawWhole(custom, sedge, (plant.size ?? 1) < 1);
    }

    // What the caterpillar bites: a stalk of pods, or a low ferny frond.
    const arm = custom?.getObjectByName('SiliqueArm') ?? custom?.getObjectByName(PARSLEY_FROND);
    if (custom) {
      root.add(custom);
      if (arm) {
        arm.removeFromParent();
        for (let j = 0; j < HOST_FRUIT_STEMS.length; j++) {
          const pivot = new Group();
          pivot.add(arm.clone());
          root.add(pivot);
          edibleParts.push(pivot);
        }
      }
    } else if (plant.kind === 'cuckooflower') {
      buildCuckooflower(
        root,
        edibleParts,
        stemGeo,
        leafGeo,
        petalGeo,
        podGeo,
        centreGeo,
        stemMat,
        lilacPetalMat,
        stamenMat,
        fruitStemGeo,
        fruitMat,
        podMat,
      );
    } else if (plant.kind === 'garlic_mustard') {
      buildGarlicMustard(
        root,
        edibleParts,
        stemGeo,
        leafGeo,
        petalGeo,
        podGeo,
        centreGeo,
        darkLeafMat,
        whitePetalMat,
        stamenMat,
        fruitStemGeo,
        fruitMat,
        podMat,
      );
    } else if (plant.kind !== 'buttercup') {
      moorPlant(plant.kind).forEach((geo, part) => {
        const mesh = new Mesh(geo, part ? bellMat : coloured);
        mesh.castShadow = mesh.receiveShadow = true;
        root.add(mesh);
      });
    } else {
      buildButtercup(
        root,
        stemGeo,
        leafGeo,
        petalGeo,
        centreGeo,
        darkLeafMat,
        yellowPetalMat,
        stamenMat,
      );
    }

    if (!spring && (plant.kind === 'milk_parsley' || plant.kind === 'ragged_robin')) {
      root.traverse((part) => {
        if (part instanceof Mesh) seeThrough.add(part.material);
      });
    }

    container.add(root);
    plantEntries.push({
      id: plant.id,
      root,
      edibleParts,
      authoredPods: !!arm,
      // Local centres from blossom 3 in first_light.py and flower 5 in
      // shelter_and_mustard.py, with Blender's Z converted to Three's Y.
      bloom: custom?.getObjectByName('Cuckooflower')
        ? new Vector3(-0.352, 1.774, 0.176)
        : custom?.getObjectByName('GarlicMustard')
          ? new Vector3(0.159, 2.29, 0.006)
          : markedBloom(root),
      stemVisible: edibleParts.map(() => true),
      activeStem: Math.max(0, edibleParts.length - 1),
      swayPhase: i * 1.17,
      lastBites: plant.bitesRemaining,
      size: plant.size ?? 1,
    });
  }

  const deadFronds = new Map<MeshLambertMaterial, MeshLambertMaterial>();
  let tussockGeo: BufferGeometry | null = null;
  let tussockMat: MeshLambertMaterial | null = null;
  // Shelters: stationary shade disc on the moss + high-clearance swaying foliage canopy.
  const shelterSwayGroups: {
    canopy: Group;
    phase: number;
    shelter: ShelterInstance;
  }[] = [];
  for (let i = 0; i < layout.shelters.length; i++) {
    const shelter = layout.shelters[i];
    const anchor = new Group();
    anchor.position.set(shelter.x, 0, shelter.z);
    anchor.rotation.y = shelter.rotation;

    // Stationary dappled shade disc (never sways underground).
    const shade = new Mesh(shadeGeo, shadeMat);
    shade.scale.setScalar(shelter.coverRadius * 0.96);
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.004;
    anchor.add(shade);

    const canopy = new Group();
    const modelKey = `shelter.${shelter.kind}`;
    const custom = assets.instantiate(modelKey);
    if (custom) {
      canopy.add(custom);
    } else if (shelter.kind === 'fern') {
      buildFernShelter(
        canopy,
        shelter,
        fernCrownGeo,
        fernFrondGeo,
        fernCrownMat,
        fernMat,
      );
    } else if (shelter.kind === 'tussock') {
      tussockGeo ??= tussock(shelter.coverRadius);
      tussockMat ??= new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
      canopy.add(new Mesh(tussockGeo, tussockMat));
    } else {
      const bark = shelter.kind === 'birch_bark';
      const leaf = new Mesh(oakCanopyGeo, bark ? birchBarkMat : oakLeafMat);
      leaf.name = bark ? 'BirchCurl' : 'OakCurl';
      canopy.add(leaf);
    }
    canopy.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (shelter.kind === 'fern' && pupa === 'cocoon' && spring) {
          // On the open moor last year's bracken is still brown in April.
          let dead = deadFronds.get(obj.material);
          if (!dead) {
            dead = obj.material.clone() as MeshLambertMaterial;
            dead.userData.bracken = true;
            deadFronds.set(obj.material, dead);
          }
          obj.material = dead;
        }
        obj.material.userData.shelter = true;
      }
    });
    anchor.add(canopy);

    container.add(anchor);
    // Only the living fronds sway. Both ends of the dry leaf stay on the ground.
    if (shelter.kind === 'fern') {
      shelterSwayGroups.push({ canopy, shelter, phase: i * 0.9 });
    }
  }

  const stemVisual = buildPupationStem(
    layout.pupationStem,
    woodyStemMat,
    darkLeafMat,
    assets,
    pupa,
    { chrysalis, stem },
  );
  container.add(stemVisual.root);

  // Thin out foliage directly in front of the lens. The player can pass
  // under cover without a frond filling the screen on a tall phone.
  container.traverse((obj) => {
    if (!(obj instanceof Mesh) || obj.material.transparent) return;
    thinNearLens(obj.material, obj.material.userData.shelter ? 2.1 : 1.05);
    followSeasons(obj.material, false, obj.material.userData.bracken ? { uAutumn: { value: 1 } } : {});
    if (seeThrough.has(obj.material)) clearSight(obj.material);
  });

  const tip = new Vector3();
  const rest = new Vector3();
  const along = new Vector3();
  const side = new Vector3();
  const down = new Vector3();
  const frame = new Matrix4();
  const up = new Vector3(0, 1, 0);

  let goneOver: BufferGeometry | null = null;
  function fadeHeads(plant: Group) {
    const flowering = plant.getObjectByName('MilkParsley');
    if (!(flowering instanceof Mesh)) return;
    goneOver ??= inBud(flowering.geometry);
    flowering.geometry = goneOver;
  }

  let lockedPlant: string | null = null;
  function syncBites(entry: PlantVisualEntry, state: PlantInstance) {
    if (state.isHost && entry.lastBites !== state.bitesRemaining) {
      if (lockedPlant === entry.id) lockedPlant = null;
      const lost = entry.lastBites - state.bitesRemaining;
      entry.lastBites = state.bitesRemaining;
      if (entry.edibleParts.length > 0) {
        for (let n = 0; n < lost; n++) {
          const hideIndex =
            entry.activeStem >= 0 && entry.stemVisible[entry.activeStem]
              ? entry.activeStem
              : entry.stemVisible.lastIndexOf(true);
          if (hideIndex >= 0) {
            entry.stemVisible[hideIndex] = false;
            entry.edibleParts[hideIndex].visible = false;
          }
        }
        entry.activeStem = entry.stemVisible.lastIndexOf(true);
      }
      if (state.kind === 'milk_parsley') {
        // Its white heads are what can be seen from above, so they fade once nothing is left.
        if (state.bitesRemaining === 0) fadeHeads(entry.root);
      } else if (entry.edibleParts.length === 0 && state.kind !== 'red_fescue') {
        const ratio =
          state.bitesTotal > 0 ? state.bitesRemaining / state.bitesTotal : 0;
        entry.size = (state.size ?? 1) * (0.45 + ratio * 0.55);
        entry.root.scale.setScalar(entry.size);
      }
    }
  }
  let restless = 0;
  let called = '';
  let calledUntil = 0;
  return {
    beckon(id) {
      called = id;
      calledUntil = 0;
    },
    bloomPosition(id, out) {
      const plant = plantEntries.find(p => p.id === id);
      if (!plant?.bloom) return false;
      plant.root.localToWorld(out.copy(plant.bloom));
      return true;
    },
    setSeason(season) {
      plantEntries.forEach((entry, i) => {
        // Not all on the same day: each has its own head start.
        const early = ((i * 37) % 10) / 10;
        const grown = Math.max(0, Math.min(1, season.growth * 1.4 - 0.4 * early));
        entry.root.visible = grown > 0.02;
        const width = entry.size * (0.35 + 0.65 * grown);
        entry.root.scale.set(width, entry.size * Math.max(0.01, grown), width);
      });
      // Ferns sink as they brown. The fallen oak leaves stay as they are.
      for (const item of shelterSwayGroups) {
        item.canopy.scale.y = 0.6 + 0.4 * season.growth;
      }
      stemVisual.age(season.brown, season.hatched, season.ripe);
      restless = season.stir;
    },
    update(
      time,
      plants,
      pupationReady,
      pupationProgress,
      munchTargetId,
      munchProgress,
      mouth,
      player,
      stirrer,
    ) {
      keepInSight(player);
      if (called && !calledUntil) calledUntil = time + BECKONS;
      for (let i = 0; i < plantEntries.length; i++) {
        const entry = plantEntries[i];
        const state = plants[i];
        if (!state) continue;
        syncBites(entry, state);
        // The draught from the wasp's wings shivers the plant it is searching.
        const stir = stirrer
          ? Math.max(0, 1 - Math.hypot(stirrer.x - state.x, stirrer.z - state.z) / 1.7)
          : 0;
        entry.root.rotation.x = Math.sin(time * 27 + entry.swayPhase) * 0.02 * stir;

        const isBeingMunched = munchTargetId === entry.id;
        const tug = isBeingMunched
          ? Math.sin(munchProgress * Math.PI) * 0.044
          : 0;
        const wave = entry.id === called ? 1 - (calledUntil - time) / BECKONS : 1;
        entry.root.rotation.z =
          (wave < 1 ? BECKON_LEAN * Math.sin(wave * Math.PI) * Math.sin(wave * BECKONS * 5) : 0) +
          Math.sin(time * 1.5 + entry.swayPhase) * 0.026 +
          Math.sin(time * 23 + entry.swayPhase) * 0.024 * stir +
          tug;

        for (let p = 0; p < entry.edibleParts.length; p++) {
          const stem = entry.edibleParts[p];
          if (!stem.visible) continue;
          const local = hostFruitLocalTip(p);
          rest.set(local.x, local.y, local.z);
          tip.copy(rest);
          if (isBeingMunched && p === entry.activeStem && mouth) {
            // Pull the selected fruit towards the rising jaw, then hold
            // contact through closure. Steering never changes the bite rule.
            entry.root.worldToLocal(tip.copy(mouth));
            const t = Math.min(1, munchProgress * 2.4);
            tip.lerp(rest, 1 - t * t * (3 - 2 * t));
          }
          const length = Math.max(tip.length(), 0.001);
          along.copy(tip).normalize();
          if (entry.authoredPods) {
            // Map the arm's +Y to the endpoint, its bowed -Z edge to the sky.
            side.crossVectors(up, along);
            if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
            side.normalize();
            down.crossVectors(side, along);
            stem.quaternion.setFromRotationMatrix(
              frame.makeBasis(side, along, down),
            );
            stem.scale.y = length;
          } else {
            stem.scale.setScalar(length / rest.length());
            stem.quaternion.setFromUnitVectors(rest.normalize(), along);
          }
        }
      }

      for (const item of shelterSwayGroups) {
        const s = item.shelter;
        const distance = player
          ? Math.hypot(player.x - s.x, player.z - s.z)
          : Infinity;
        const brush = Math.max(0, 1 - distance / s.coverRadius);
        item.canopy.rotation.z =
          Math.sin(time * 1.15 + item.phase) * 0.015 +
          Math.sin(time * 2.9 + item.phase) * 0.038 * brush;
      }

      stemVisual.beaconRing.visible = pupationReady && pupationProgress === 0;
      stemVisual.beaconGlow.visible = pupationReady && pupationProgress === 0;
      if (stemVisual.beaconRing.visible) {
        const pulse = 0.88 + Math.sin(time * 3.4) * 0.15;
        stemVisual.beaconRing.scale.setScalar(pulse);
        stemVisual.beaconGlow.position.y = 1.9 + Math.sin(time * 2.6) * 0.14;
      }

      stemVisual.spin(
        (pupationProgress - PUPATION_CLIMB_END) /
          (PUPATION_CHRYSALIS - PUPATION_CLIMB_END),
      );
      if (isChrysalisVisible(pupationProgress)) {
        stemVisual.chrysalis.visible = true;
        const reveal = Math.min(
          1,
          (pupationProgress - PUPATION_CHRYSALIS) / (1 - PUPATION_CHRYSALIS),
        );
        stemVisual.form(reveal);
        stemVisual.chrysalis.rotation.z =
          stemVisual.lean + Math.sin(time * 31) * 0.07 * restless;
      } else {
        stemVisual.chrysalis.visible = false;
      }
    },
    getActiveBiteTarget(plants, munchTargetId, fromX, fromZ) {
      if (!munchTargetId) {
        lockedPlant = null;
        return null;
      }
      for (let i = 0; i < plants.length; i++) {
        const plant = plants[i];
        if (plant.id !== munchTargetId) continue;
        const entry = plantEntries[i];
        if (!entry || entry.edibleParts.length === 0) return null;
        // Commit the consumed arm before looking for the next one. A small
        // steering correction mid-bite must not swap food under the jaws.
        syncBites(entry, plant);
        if (lockedPlant === plant.id && entry.stemVisible[entry.activeStem]) {
          writeHostFruitWorldTip(plant, entry.activeStem, biteScratch);
          return biteScratch;
        }
        const nearest = nearestHostBiteIndexFromMask(
          plant,
          fromX,
          fromZ,
          entry.stemVisible,
        );
        if (nearest < 0) return null;
        lockedPlant = plant.id;
        entry.activeStem = nearest;
        writeHostFruitWorldTip(plant, nearest, biteScratch);
        return biteScratch;
      }
      return null;
    },
    dispose() {
      scene.remove(container);
      stemGeo.dispose();
      fruitStemGeo.dispose();
      petalGeo.dispose();
      leafGeo.dispose();
      podGeo.dispose();
      centreGeo.dispose();
      shadeGeo.dispose();
      fernCrownGeo.dispose();
      fernFrondGeo.dispose();
      oakCanopyGeo.dispose();
      for (const geo of [...moorGeos.values()].flat()) geo.dispose();
      faded?.dispose();
      goneOver?.dispose();
      for (const geo of wholeGeos.values()) geo.dispose();
      for (const material of deadFronds.values()) material.dispose();
      tussockGeo?.dispose();
      tussockMat?.dispose();
      coloured.dispose();
      bellMat.dispose();
      birchBarkMat.map?.dispose();
      birchBarkMat.dispose();
      stemMat.dispose();
      fruitMat.dispose();
      podMat.dispose();
      darkLeafMat.dispose();
      lilacPetalMat.dispose();
      whitePetalMat.dispose();
      yellowPetalMat.dispose();
      stamenMat.dispose();
      fernMat.dispose();
      fernCrownMat.dispose();
      oakLeafMat.dispose();
      woodyStemMat.dispose();
      shadeMat.map?.dispose();
      shadeMat.dispose();
      stemVisual.dispose();
    },
  };
}

function buildCuckooflower(
  root: Group,
  edibleParts: Group[],
  stemGeo: CylinderGeometry,
  leafGeo: SphereGeometry,
  petalGeo: SphereGeometry,
  podGeo: CylinderGeometry,
  centreGeo: SphereGeometry,
  stemMat: MeshLambertMaterial,
  petalMat: MeshLambertMaterial,
  stamenMat: MeshLambertMaterial,
  fruitStemGeo: CylinderGeometry,
  fruitMat: MeshLambertMaterial,
  podMat: MeshLambertMaterial,
) {
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new Mesh(leafGeo, stemMat);
    leaf.scale.set(0.85, 0.22, 1.35);
    leaf.position.set(Math.cos(angle) * 0.24, 0.06, Math.sin(angle) * 0.24);
    leaf.rotation.y = -angle;
    root.add(leaf);
  }

  const stalks = [
    { x: 0, z: 0, h: 1.55, leanX: 0.05, leanZ: -0.04 },
    { x: -0.14, z: 0.1, h: 1.25, leanX: -0.09, leanZ: 0.05 },
    { x: 0.14, z: -0.09, h: 1.35, leanX: 0.07, leanZ: -0.07 },
  ];

  for (const s of stalks) {
    const stalk = new Mesh(stemGeo, stemMat);
    stalk.scale.set(1, s.h, 1);
    stalk.position.set(s.x, s.h * 0.5, s.z);
    stalk.rotation.set(s.leanZ, 0, -s.leanX);
    root.add(stalk);

    const head = new Group();
    head.position.set(
      s.x + s.leanX * s.h * 0.4,
      s.h,
      s.z + s.leanZ * s.h * 0.4,
    );

    for (let p = 0; p < 4; p++) {
      const a = (p / 4) * Math.PI * 2 + Math.PI / 4;
      const petal = new Mesh(petalGeo, petalMat);
      petal.scale.set(1.05, 0.35, 1.65);
      petal.position.set(Math.cos(a) * 0.17, 0.03, Math.sin(a) * 0.17);
      petal.rotation.y = -a;
      head.add(petal);
    }

    const centre = new Mesh(centreGeo, stamenMat);
    centre.position.y = 0.05;
    head.add(centre);

    root.add(head);
  }

  addBowedFruitingStems(
    root,
    edibleParts,
    fruitStemGeo,
    podGeo,
    fruitMat,
    podMat,
  );
}

function buildGarlicMustard(
  root: Group,
  edibleParts: Group[],
  stemGeo: CylinderGeometry,
  leafGeo: SphereGeometry,
  petalGeo: SphereGeometry,
  podGeo: CylinderGeometry,
  centreGeo: SphereGeometry,
  leafMat: MeshLambertMaterial,
  whitePetalMat: MeshLambertMaterial,
  stamenMat: MeshLambertMaterial,
  fruitStemGeo: CylinderGeometry,
  fruitMat: MeshLambertMaterial,
  podMat: MeshLambertMaterial,
) {
  const stalks = [
    { x: 0, z: 0, h: 1.75 },
    { x: -0.15, z: -0.12, h: 1.38 },
    { x: 0.16, z: 0.12, h: 1.48 },
  ];

  for (let idx = 0; idx < stalks.length; idx++) {
    const s = stalks[idx];
    const stalk = new Mesh(stemGeo, leafMat);
    stalk.scale.set(1.25, s.h, 1.25);
    stalk.position.set(s.x, s.h * 0.5, s.z);
    root.add(stalk);

    for (let l = 0; l < 2; l++) {
      const a = idx * 2.1 + l * Math.PI;
      const leaf = new Mesh(leafGeo, leafMat);
      leaf.scale.set(1.3, 0.25, 1.45);
      leaf.position.set(
        s.x + Math.cos(a) * 0.24,
        0.34 + l * 0.36,
        s.z + Math.sin(a) * 0.24,
      );
      leaf.rotation.set(0.25, -a, 0);
      root.add(leaf);
    }

    const cluster = new Group();
    cluster.position.set(s.x, s.h, s.z);

    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * Math.PI * 2;
      const flower = new Group();
      flower.position.set(
        Math.cos(ba) * 0.14,
        (b % 2) * 0.08,
        Math.sin(ba) * 0.14,
      );
      for (let p = 0; p < 4; p++) {
        const pa = (p / 4) * Math.PI * 2;
        const petal = new Mesh(petalGeo, whitePetalMat);
        petal.scale.set(0.7, 0.32, 1.15);
        petal.position.set(Math.cos(pa) * 0.1, 0, Math.sin(pa) * 0.1);
        petal.rotation.y = -pa;
        flower.add(petal);
      }
      const dot = new Mesh(centreGeo, stamenMat);
      dot.scale.setScalar(0.65);
      flower.add(dot);
      cluster.add(flower);
    }

    root.add(cluster);
  }

  addBowedFruitingStems(
    root,
    edibleParts,
    fruitStemGeo,
    podGeo,
    fruitMat,
    podMat,
  );
}

const STEM_UP = new Vector3(0, 1, 0);
const STEM_DIR = new Vector3();
const STEM_QUAT = new Quaternion();

function placeStemBetween(
  mesh: Mesh,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
) {
  STEM_DIR.set(bx - ax, by - ay, bz - az);
  const length = Math.max(0.001, STEM_DIR.length());
  mesh.scale.set(1, length, 1);
  mesh.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  STEM_DIR.multiplyScalar(1 / length);
  STEM_QUAT.setFromUnitVectors(STEM_UP, STEM_DIR);
  mesh.quaternion.copy(STEM_QUAT);
}

function addBowedFruitingStems(
  root: Group,
  edibleParts: Group[],
  fruitStemGeo: CylinderGeometry,
  podGeo: CylinderGeometry,
  stemMat: MeshLambertMaterial,
  podMat: MeshLambertMaterial,
) {
  for (let i = 0; i < HOST_FRUIT_STEMS.length; i++) {
    const spec = HOST_FRUIT_STEMS[i];
    const tip = hostFruitLocalTip(i);
    const tipX = tip.x;
    const tipY = tip.y;
    const tipZ = tip.z;
    const baseX = Math.cos(spec.angle) * 0.1;
    const baseZ = Math.sin(spec.angle) * 0.1;
    const midX = Math.cos(spec.angle) * spec.reach * 0.52;
    const midZ = Math.sin(spec.angle) * spec.reach * 0.52;
    const midY = spec.height + 0.08;

    const fruit = new Group();
    const lower = new Mesh(fruitStemGeo, stemMat);
    placeStemBetween(lower, baseX, 0.05, baseZ, midX, midY, midZ);
    fruit.add(lower);

    const upper = new Mesh(fruitStemGeo, stemMat);
    placeStemBetween(upper, midX, midY, midZ, tipX, tipY, tipZ);
    fruit.add(upper);

    const pod = new Mesh(podGeo, podMat);
    pod.scale.set(2.6, 0.42, 2.6);
    pod.position.set(tipX, tipY, tipZ);
    pod.rotation.z = Math.PI / 2;
    pod.rotation.y = spec.angle;
    fruit.add(pod);

    root.add(fruit);
    edibleParts.push(fruit);
  }
}

function buildButtercup(
  root: Group,
  stemGeo: CylinderGeometry,
  leafGeo: SphereGeometry,
  petalGeo: SphereGeometry,
  centreGeo: SphereGeometry,
  leafMat: MeshLambertMaterial,
  yellowMat: MeshLambertMaterial,
  stamenMat: MeshLambertMaterial,
) {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const leaf = new Mesh(leafGeo, leafMat);
    leaf.scale.set(0.95, 0.22, 1.1);
    leaf.position.set(Math.cos(a) * 0.22, 0.06, Math.sin(a) * 0.22);
    root.add(leaf);
  }

  const blooms = [
    { x: 0, z: 0, h: 1.15 },
    { x: 0.15, z: -0.1, h: 0.96 },
  ];
  for (const b of blooms) {
    const stalk = new Mesh(stemGeo, leafMat);
    stalk.scale.set(0.85, b.h, 0.85);
    stalk.position.set(b.x, b.h * 0.5, b.z);
    root.add(stalk);

    const cup = new Group();
    cup.position.set(b.x, b.h, b.z);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const petal = new Mesh(petalGeo, yellowMat);
      petal.scale.set(1.0, 0.4, 1.25);
      petal.position.set(Math.cos(a) * 0.13, 0.04, Math.sin(a) * 0.13);
      petal.rotation.set(0.32, -a, 0);
      cup.add(petal);
    }
    const centre = new Mesh(centreGeo, stamenMat);
    centre.position.y = 0.05;
    cup.add(centre);
    root.add(cup);
  }
}

function buildFernShelter(
  group: Group,
  shelter: ShelterInstance,
  crownGeo: CylinderGeometry,
  frondGeo: ConeGeometry,
  crownMat: MeshLambertMaterial,
  fernMat: MeshLambertMaterial,
) {
  // Grounded mossy fern crown matching the solid collider (r = 0.16).
  const crown = new Mesh(crownGeo, crownMat);
  crown.position.y = 0.36;
  group.add(crown);

  // Six arching fronds rising from the top of the crown (y >= 0.72) so even a
  // full-size L5 caterpillar (top y = 0.59) crawls cleanly underneath with no clipping.
  const count = 6;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const frondPivot = new Group();
    frondPivot.rotation.y = angle;

    const frond = new Mesh(frondGeo, fernMat);
    frond.scale.set(1, 1, 0.16);
    frond.position.set(0, 1.04, -shelter.coverRadius * 0.52);
    frond.rotation.x = -Math.PI * 0.41;
    frondPivot.add(frond);

    group.add(frondPivot);
  }
}

// Keep the fallback's stalk and tip on the same two colliders as OakCurl.
// Local X follows the midrib. The passage through the arch runs along Z.
function oakBlade() {
  const positions: number[] = [],
    colours: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const c = new Color();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const arch = Math.sin(Math.PI * t);
    const u = -Math.cos(Math.PI * t);
    const x = 1.52 * u - 0.25 * u ** 9;
    const span = (0.21 + 1.19 * arch ** 1.52) * (1 + 0.12 * Math.cos(39 * t));
    for (let j = 0; j <= 8; j++) {
      const s = (j - 4) / 4;
      const fold = 0.07 * Math.sin(31 * t + 3 * s) * s;
      const y = arch * (1.3 - 0.16 * s * s - 0.05 * x + fold) - 0.012;
      positions.push(x, y, s * span);
      uv.push(t, j / 8);
      c.setHex(j === 4 ? 0xb98550 : 0x935836).multiplyScalar(
        0.48 + 0.36 * arch + 0.15 * Math.cos(39 * t + s),
      );
      colours.push(c.r, c.g, c.b);
      const k = i * 9 + j;
      if (i && j) indices.push(k - 10, k - 1, k, k - 10, k, k - 9);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Head up and slightly away from the bark, held by the girdle. */
const CHRYSALIS_LEAN = -0.26;
/** How far its middle stands from the middle of the stem. */
const CHRYSALIS_OUT = 0.23;

/** How a finished model sits on its stem, and how the silk goes round the two of them. */
interface PupaFit {
  /** How far its middle stands from the middle of the stem, and how far it leans away. */
  out: number;
  lean: number;
  /** Its size against the finished one as the old skin comes off, less 1. */
  soft: [number, number, number];
  colour: number;
  glow: number;
  /** Its colour once it has weathered. */
  dry: Color;
  /** How far the lid swings. */
  open: number;
  /** The girdle: half widths where it goes round, across the stem and out from it. */
  silk: { waist: number; deep: number; at: number; height: number; slope: number; thick: number };
}

const THORN_FIT: PupaFit = {
  out: 0.265,
  lean: 0.2,
  soft: [0.03, 0.1, 0.16],
  colour: 0xbde379,
  glow: 0x273913,
  dry: new Color(0xdf955c),
  open: 0.5,
  silk: { waist: 0.102, deep: 0.102, at: 0.283, height: 1.074, slope: 0, thick: 0.0035 },
};
/**
 * The Swallowtail's is wider, and leans back into its girdle. So the silk
 * slants down from the reed to the hollow behind the shoulders.
 */
const SWALLOWTAIL_FIT: PupaFit = {
  out: 0.33,
  lean: 0.3,
  soft: [-0.14, 0.03, -0.22],
  colour: 0xffffff,
  glow: 0x2c3a12,
  dry: new Color(0xc9b284),
  open: 0.8,
  silk: { waist: 0.174, deep: 0.14, at: 0.332, height: 1.215, slope: -0.31, thick: 0.0042 },
};
const RIPE = new Color(0x4b4238);

function buildPupationStem(
  stem: PupationStem,
  woodyMat: MeshLambertMaterial,
  leafMat: MeshLambertMaterial,
  assets: AssetManager,
  pupa: SpeciesConfig['pupa'],
  models: PupaModels,
) {
  const root = new Group();
  root.position.set(stem.x, 0, stem.z);

  const owned: { dispose(): void }[] = [];
  const cane = pupa === 'loose' ? null : assets.instantiate(models.stem);
  if (cane) {
    root.add(cane);
  } else if (pupa === 'loose') {
    // Open grassland has no canes. Here it is a flower stalk left over from last year.
    const stalkGeo = dryStalk();
    const stalkMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const stalk = new Mesh(stalkGeo, stalkMat);
    stalk.castShadow = true;
    root.add(stalk);
    owned.push(stalkGeo, stalkMat);
  } else {
    const mainGeo = new CylinderGeometry(0.07, 0.115, 2.7, 7);
    const mainStem = new Mesh(mainGeo, woodyMat);
    mainStem.position.y = 1.35;
    mainStem.rotation.z = 0.06;
    root.add(mainStem);

    const twigGeo = new CylinderGeometry(0.03, 0.05, 0.85, 5);
    const twig = new Mesh(twigGeo, woodyMat);
    twig.position.set(-0.22, 1.55, 0);
    twig.rotation.z = 0.72;
    root.add(twig);

    const leafGeo = new DodecahedronGeometry(0.24, 0);
    const leaf = new Mesh(leafGeo, leafMat);
    leaf.scale.set(1.3, 0.25, 0.85);
    leaf.position.set(-0.52, 1.85, 0.05);
    root.add(leaf);
    owned.push(mainGeo, twigGeo, leafGeo);
  }

  const ringGeo = new RingGeometry(1.0, 1.3, 28);
  const ringMat = new MeshBasicMaterial({
    color: 0xffdf7a,
    transparent: true,
    opacity: 0.65,
    side: DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const beaconRing = new Mesh(ringGeo, ringMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.007;
  beaconRing.visible = false;
  root.add(beaconRing);

  const glowGeo = new OctahedronGeometry(0.2, 0);
  const glowMat = new MeshBasicMaterial({
    color: 0xfff1a8,
    transparent: true,
    opacity: 0.85,
  });
  const beaconGlow = new Mesh(glowGeo, glowMat);
  beaconGlow.position.set(0, 1.9, 0);
  beaconGlow.visible = false;
  root.add(beaconGlow);

  // Orange-tip chrysalis resting tangentially against the outside of the bark
  // (no wood embedding) with a pale silk girdle.
  // It turns to whichever side of the stem the caterpillar climbed.
  const nest = new Group();
  root.add(nest);
  const chrysalis = new Group();
  chrysalis.position.set(CHRYSALIS_OUT, 1.05, 0);
  chrysalis.rotation.z = CHRYSALIS_LEAN;
  chrysalis.visible = false;

  const cocoon = pupa === 'cocoon' ? buildCocoon(assets.instantiate('cocoon.emperor')) : null;
  const loose = pupa === 'loose' ? buildLooseCase(assets) : null;
  const hanging = pupa === 'hanging';
  const customChrysalis = cocoon || loose ? null : assets.instantiate(models.chrysalis);
  let lid: Mesh | null = null;

  const cap = customChrysalis?.getObjectByName('CaseLid');
  const large = customChrysalis?.getObjectByName('SwallowtailCase');
  const thorn = large ?? customChrysalis?.getObjectByName('ThornCase');
  const fit = large ? SWALLOWTAIL_FIT : THORN_FIT;
  const hung = customChrysalis?.getObjectByName('WallBrownCase');
  if (cap instanceof Mesh) lid = cap;
  if (cocoon) {
    chrysalis.add(cocoon.root);
    owned.push(cocoon);
  } else if (loose) {
    const moss = buildMoss();
    root.add(moss.mesh);
    chrysalis.add(loose.root);
    owned.push(loose, moss);
  } else if (customChrysalis) {
    chrysalis.add(customChrysalis);
  } else if (hanging) {
    // A plain stand-in until it has a model: head down, held only by its tail.
    const green = new MeshLambertMaterial({ color: 0x6fae45, emissive: 0x24421a, emissiveIntensity: 0.25 });
    const turned = (points: [number, number][]) =>
      new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), 14);
    const tail = turned([[0.145, -0.04], [0.135, 0.06], [0.1, 0.18], [0.05, 0.28], [0.018, 0.34], [0, 0.36]]);
    const head = turned([[0, -0.32], [0.05, -0.31], [0.1, -0.24], [0.135, -0.12], [0.145, 0]]);
    lid = new Mesh(head, green);
    lid.position.y = -0.04;
    chrysalis.add(new Mesh(tail, green), lid);
    owned.push(tail, head, green);
  } else {
    const chrysalisMat = new MeshLambertMaterial({
      color: 0x86ab5e,
      emissive: 0x2e4520,
      emissiveIntensity: 0.25,
      flatShading: true,
    });
    const upperGeo = new ConeGeometry(0.13, 0.56, 6);
    // Hinged at its base, so the case can open when she climbs out.
    upperGeo.translate(0, 0.28, 0);
    lid = new Mesh(upperGeo, chrysalisMat);
    lid.position.y = -0.02;
    chrysalis.add(lid);

    const lowerGeo = new ConeGeometry(0.13, 0.34, 6);
    const lowerTail = new Mesh(lowerGeo, chrysalisMat);
    lowerTail.rotation.x = Math.PI;
    lowerTail.position.y = -0.17;
    chrysalis.add(lowerTail);
    owned.push(upperGeo, lowerGeo, chrysalisMat);
  }
  // Its own copies, so ageing one chrysalis never stains the loaded model.
  // A cocoon is built afresh each time and looks after its own.
  const skins: { material: MeshLambertMaterial; base: Color; glow: Color; glowLevel: number }[] = [];
  chrysalis.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.castShadow = true;
    if (cocoon || loose) return;
    const material = obj.material.clone();
    obj.material = material;
    owned.push(material);
    if (thorn) {
      material.color.setHex(fit.colour);
      material.emissive.setHex(fit.glow);
      material.emissiveIntensity = 0.18;
    }
    skins.push({
      material,
      base: material.color.clone(),
      glow: material.emissive.clone(),
      glowLevel: material.emissiveIntensity,
    });
  });
  nest.add(chrysalis);

  // The silk: a few turns round the stem and the body, drawn on as it is spun.
  const silkGeo = new TubeGeometry(
    new SilkLoop(thorn ? fit.silk : null),
    132,
    thorn ? fit.silk.thick : 0.0065,
    4,
  );
  const silkMat = new MeshBasicMaterial({ color: 0xfffaf0 });
  const silk = new Mesh(silkGeo, silkMat);
  silk.visible = false;
  nest.add(silk);
  const silkLength = silkGeo.index!.count;
  owned.push(silkGeo, silkMat);

  return {
    root,
    beaconRing,
    beaconGlow,
    chrysalis,
    lean: hanging ? 0.22 : CHRYSALIS_LEAN,
    /**
     * From the soft shape under the shed skin (0) to the finished thorn (1). It
     * starts out as big as the caterpillar, and where it was, so nothing jumps.
     */
    form(progress: number) {
      const soft = (1 - progress) ** 2;
      if (loose) {
        // Flat in the moss, with its head where the caterpillar's was.
        this.lean = 0;
        loose.form(progress);
        chrysalis.position.set(MOSS_OUT, CASE_HEIGHT, 0);
        chrysalis.rotation.y = stem.turn === -1 ? 0 : Math.PI;
        return;
      }
      if (cocoon) {
        // Spun round the caterpillar where it clings, from a thin veil to a tough case.
        this.lean = -0.06;
        cocoon.thicken(progress);
        chrysalis.position.set(CHRYSALIS_OUT + 0.06, 1.05, 0);
        return;
      }
      if (thorn) {
        // Stride ends upright, centred 0.265 from the axis, between 0.56 and 1.59.
        // Lean out only after the switch. The tail pad then meets the bark.
        const [x, y, z] = fit.soft;
        this.lean = -fit.lean * (1 - soft);
        chrysalis.position.set(fit.out + (0.265 - fit.out) * soft, 1.05, 0);
        chrysalis.scale.set(1 + x * soft, 1 + y * soft, 1 + z * soft);
      } else {
        chrysalis.scale.set(1 + 0.25 * soft, 1 + 0.05 * soft, 1 + 0.25 * soft);
        chrysalis.position.x = CHRYSALIS_OUT + 0.06 * soft;
      }
      if (!thorn) silk.scale.x = 1 + 0.35 * soft;
      // Fresh out of the old skin it is pale and damp.
      if (soft > 0) for (const skin of skins) skin.material.emissiveIntensity = skin.glowLevel + 1.6 * soft;
    },
    spin(progress: number) {
      nest.rotation.y = -stem.side;
      silk.visible = progress > 0 && !cocoon && !loose && !hanging;
      // Spun wide round the caterpillar. Drawn snug as the chrysalis forms.
      silk.scale.x = thorn ? 1 + 0.35 * (1 - Math.min(1, progress)) : 1.35;
      // Whole rings of the tube, so the end of the thread is never ragged.
      silkGeo.setDrawRange(0, Math.floor((silkLength / 24) * Math.min(1, progress)) * 24);
    },
    age(brown: number, hatched: number, ripe = 0) {
      if (cocoon) return cocoon.open(hatched);
      if (loose) return loose.open(hatched);
      for (const { material, base, glow, glowLevel } of skins) {
        material.color.copy(base);
        if (thorn) material.color.lerp(fit.dry, brown);
        else material.color.multiply(ageTint.copy(FRESH).lerp(BROWNED, brown));
        if (large || hung) material.color.lerp(RIPE, 0.85 * ripe * (1 - hatched));
        // An empty case is dry and pale, and lets the light through.
        material.color.lerp(EMPTY, hatched * 0.75);
        material.emissive.copy(glow).lerp(EMPTY, hatched);
        material.emissiveIntensity = glowLevel * (1 - 0.6 * brown) * (1 - hatched) + 0.22 * hatched;
      }
      // One that hangs head down opens at the bottom, away from the stem.
      if (lid) lid.rotation.z = (hung ? 0.92 : thorn ? -fit.open : -0.5) * hatched;
    },
    dispose() {
      ringGeo.dispose();
      ringMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      for (const item of owned) item.dispose();
    },
  };
}

const FRESH = new Color(0xffffff);
const BROWNED = new Color(1.12, 0.66, 0.6);
const EMPTY = new Color(0xd6c6a0);
const ageTint = new Color();

/** Three turns round the stem and the body beside it, just below the middle. */
class SilkLoop extends Curve<Vector3> {
  constructor(private readonly fitted: PupaFit['silk'] | null) {
    super();
  }

  getPoint(t: number, target = new Vector3()): Vector3 {
    const angle = t * Math.PI * 6 + 2.4;
    if (this.fitted) {
      // Tangents between two circular sections, round the cane and wing cases.
      const { waist, deep, at, height, slope } = this.fitted;
      const a = angle % (2 * Math.PI);
      const turn = Math.acos((0.166 - waist) / at);
      const side = a < Math.PI ? 1 : -1;
      const u = side > 0 ? a : 2 * Math.PI - a;
      const across = Math.min(1, Math.max(0, (u - 0.9) / 1.2));
      const arc = u < 0.9 ? u * turn / 0.9
        : turn + Math.max(0, u - 2.1) * (Math.PI - turn) / (Math.PI - 2.1);
      const x = at * (1 - across) + (deep + (0.166 - deep) * across) * Math.cos(arc);
      return target.set(
        x,
        height + slope * x + 0.04 * t + 0.012 * Math.cos(angle),
        side * (waist + (0.166 - waist) * across) * Math.sin(arc),
      );
    }
    return target.set(
      0.11 + Math.cos(angle) * 0.285,
      1.09 + 0.05 * Math.sin(t * 9) + Math.cos(angle) * 0.05,
      Math.sin(angle) * 0.215,
    );
  }
}

/** White bark with dark cracks across it. */
function paintBirchBark(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the bark');
  ctx.fillStyle = '#d9d2c4';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) {
    // A fixed scatter: every curl of bark may look the same.
    const x = (i * 53) % 128;
    const y = (i * 89 + (i % 7) * 11) % 128;
    ctx.fillStyle = i % 4 ? 'rgba(92,80,68,0.5)' : 'rgba(255,252,244,0.75)';
    ctx.fillRect(x, y, 8 + ((i * 31) % 34), i % 5 ? 1.4 : 3.2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createDappledShadeMaterial(): MeshBasicMaterial {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint shelter shade');

  const grad = ctx.createRadialGradient(32, 32, 6, 32, 32, 31);
  grad.addColorStop(0, 'rgba(22, 46, 20, 0.42)');
  grad.addColorStop(0.68, 'rgba(28, 54, 22, 0.24)');
  grad.addColorStop(1, 'rgba(28, 54, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}
