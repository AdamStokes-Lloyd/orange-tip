// Builds the woodland-edge plants, broadleaf shelters, and the pupation stem.
// Shelter arches sit comfortably above L5 caterpillar height so nothing clips,
// dappled shade discs stay stationary on the moss, and every species supports
// drop-in Blender .glb swaps via AssetManager.

import {
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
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
import { isChrysalisVisible, PUPATION_CLIMB_END } from './game/simulation';
import type {
  PlantInstance,
  PupationStem,
  ShelterInstance,
  WorldLayout,
} from './game/worldLayout';

export interface FloraVisuals {
  update(
    time: number,
    plants: readonly PlantInstance[],
    pupationReady: boolean,
    pupationProgress: number,
    munchTargetId: string | null,
    munchProgress: number,
  ): void;
  getActiveBiteTarget(
    plants: readonly PlantInstance[],
    munchTargetId: string | null,
    fromX: number,
    fromZ: number,
  ): BitePoint | null;
  dispose(): void;
}

interface PlantVisualEntry {
  id: string;
  root: Group;
  edibleParts: Group[];
  stemVisible: boolean[];
  activeStem: number;
  swayPhase: number;
  lastBites: number;
}

export function createFloraVisuals(
  scene: Scene,
  layout: WorldLayout,
  assets: AssetManager,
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
  const oakCanopyGeo = new SphereGeometry(
    1,
    10,
    6,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.34,
  );
  const oakTwigGeo = new CylinderGeometry(0.07, 0.12, 1.18, 6);

  const stemMat = new MeshLambertMaterial({ color: 0x4c8a36, flatShading: true });
  const fruitMat = new MeshLambertMaterial({ color: 0x7eae4a, flatShading: true });
  const podMat = new MeshLambertMaterial({ color: 0xc5d978, flatShading: true });
  const darkLeafMat = new MeshLambertMaterial({ color: 0x3b742c, flatShading: true });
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
  const stamenMat = new MeshLambertMaterial({ color: 0xebd36a, flatShading: true });
  const fernMat = new MeshLambertMaterial({ color: 0x3e7d34, flatShading: true });
  const fernCrownMat = new MeshLambertMaterial({ color: 0x4e462d, flatShading: true });
  const oakLeafMat = new MeshLambertMaterial({
    color: 0x9e6938,
    flatShading: true,
    side: DoubleSide,
  });
  const woodyStemMat = new MeshLambertMaterial({ color: 0x6f5737, flatShading: true });

  const shadeMat = createDappledShadeMaterial();
  const plantEntries: PlantVisualEntry[] = [];
  const biteScratch: BitePoint = { x: 0, y: 0, z: 0 };

  for (let i = 0; i < layout.plants.length; i++) {
    const plant = layout.plants[i];
    const root = new Group();
    root.position.set(plant.x, 0, plant.z);
    root.rotation.y = plant.rotation;

    const modelKey = `plant.${plant.kind}`;
    const custom = assets.instantiate(modelKey);
    const edibleParts: Group[] = [];

    if (custom) {
      root.add(custom);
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

    container.add(root);
    plantEntries.push({
      id: plant.id,
      root,
      edibleParts,
      stemVisible: edibleParts.map(() => true),
      activeStem: Math.max(0, edibleParts.length - 1),
      swayPhase: i * 1.17,
      lastBites: plant.bitesRemaining,
    });
  }

  // Shelters: stationary shade disc on the moss + high-clearance swaying foliage canopy.
  const shelterSwayGroups: { canopy: Group; phase: number }[] = [];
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
      buildFernShelter(canopy, shelter, fernCrownGeo, fernFrondGeo, fernCrownMat, fernMat);
    } else {
      buildOakLeafShelter(canopy, shelter, oakCanopyGeo, oakTwigGeo, oakLeafMat, woodyStemMat);
    }
    anchor.add(canopy);

    container.add(anchor);
    shelterSwayGroups.push({ canopy, phase: i * 0.9 });
  }

  const stemVisual = buildPupationStem(
    layout.pupationStem,
    woodyStemMat,
    darkLeafMat,
    assets,
  );
  container.add(stemVisual.root);

  return {
    update(
      time,
      plants,
      pupationReady,
      pupationProgress,
      munchTargetId,
      munchProgress,
    ) {
      for (let i = 0; i < plantEntries.length; i++) {
        const entry = plantEntries[i];
        const state = plants[i];
        if (!state) continue;

        const isBeingMunched = munchTargetId === entry.id;
        const swayAmp = isBeingMunched ? 0.08 : 0.026;
        const swayFreq = isBeingMunched ? 11 : 1.5;
        entry.root.rotation.z =
          Math.sin(time * swayFreq + entry.swayPhase) * swayAmp;

        if (state.isHost && entry.edibleParts.length > 0) {
          const recoil = isBeingMunched
            ? Math.sin(Math.min(1, munchProgress) * Math.PI) * 0.18
            : 0;
          for (let p = 0; p < entry.edibleParts.length; p++) {
            const stem = entry.edibleParts[p];
            stem.rotation.x = p === entry.activeStem ? recoil : 0;
            stem.rotation.z = p === entry.activeStem ? -recoil * 0.45 : 0;
          }
        }

        if (state.isHost && entry.lastBites !== state.bitesRemaining) {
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
          } else {
            const ratio =
              state.bitesTotal > 0 ? state.bitesRemaining / state.bitesTotal : 0;
            entry.root.scale.setScalar(0.45 + ratio * 0.55);
          }
        }
      }

      for (const item of shelterSwayGroups) {
        item.canopy.rotation.z =
          Math.sin(time * 1.15 + item.phase) * 0.015;
      }

      stemVisual.beaconRing.visible = pupationReady && pupationProgress === 0;
      stemVisual.beaconGlow.visible = pupationReady && pupationProgress === 0;
      if (stemVisual.beaconRing.visible) {
        const pulse = 0.88 + Math.sin(time * 3.4) * 0.15;
        stemVisual.beaconRing.scale.setScalar(pulse);
        stemVisual.beaconGlow.position.y = 1.9 + Math.sin(time * 2.6) * 0.14;
      }

      if (isChrysalisVisible(pupationProgress)) {
        stemVisual.chrysalis.visible = true;
        const span = Math.max(0.001, 1 - PUPATION_CLIMB_END);
        const reveal = Math.min(1, (pupationProgress - PUPATION_CLIMB_END) / span);
        stemVisual.chrysalis.scale.setScalar(0.2 + reveal * 0.8);
      } else {
        stemVisual.chrysalis.visible = false;
      }
    },
    getActiveBiteTarget(plants, munchTargetId, fromX, fromZ) {
      if (!munchTargetId) return null;
      for (let i = 0; i < plants.length; i++) {
        const plant = plants[i];
        if (plant.id !== munchTargetId) continue;
        const entry = plantEntries[i];
        // Custom .glb hosts keep their authored mesh; bite points follow the
        // procedural bowed tips only when those fruiting stems are present.
        if (!entry || entry.edibleParts.length === 0) return null;
        const nearest = nearestHostBiteIndexFromMask(
          plant,
          fromX,
          fromZ,
          entry.stemVisible,
        );
        if (nearest < 0) return null;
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
      oakTwigGeo.dispose();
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
    head.position.set(s.x + s.leanX * s.h * 0.4, s.h, s.z + s.leanZ * s.h * 0.4);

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

  addBowedFruitingStems(root, edibleParts, fruitStemGeo, podGeo, fruitMat, podMat);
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
      flower.position.set(Math.cos(ba) * 0.14, (b % 2) * 0.08, Math.sin(ba) * 0.14);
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

  addBowedFruitingStems(root, edibleParts, fruitStemGeo, podGeo, fruitMat, podMat);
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

function buildOakLeafShelter(
  group: Group,
  shelter: ShelterInstance,
  canopyGeo: SphereGeometry,
  twigGeo: CylinderGeometry,
  oakLeafMat: MeshLambertMaterial,
  woodyMat: MeshLambertMaterial,
) {
  // Propped woody twig anchor at the rear edge (matches shelter.solidX/Z and meets canopy underside).
  const propOffset = shelter.coverRadius * 0.72;
  const twig = new Mesh(twigGeo, woodyMat);
  twig.position.set(0, 0.56, propOffset);
  twig.rotation.x = -0.15;
  group.add(twig);

  // High-arched curled fallen oak leaf canopy: all rims (including rear) sit at
  // y >= 0.78, giving generous clearance for L1..L5 caterpillars and clear sightlines.
  const radius = shelter.coverRadius * 0.95;
  const canopy = new Mesh(canopyGeo, oakLeafMat);
  canopy.scale.set(radius * 1.15, radius * 0.75, radius * 1.24);
  canopy.position.set(0, 0.34, 0);
  canopy.rotation.x = 0.05;
  group.add(canopy);
}

function buildPupationStem(
  stem: PupationStem,
  woodyMat: MeshLambertMaterial,
  leafMat: MeshLambertMaterial,
  assets: AssetManager,
) {
  const root = new Group();
  root.position.set(stem.x, 0, stem.z);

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
  const chrysalis = new Group();
  chrysalis.position.set(0.23, 1.05, 0.04);
  chrysalis.rotation.z = -0.26;
  chrysalis.visible = false;

  const customChrysalis = assets.instantiate('chrysalis.orange_tip');
  let chrysalisGeoA: ConeGeometry | null = null;
  let chrysalisGeoB: ConeGeometry | null = null;
  let chrysalisMat: MeshLambertMaterial | null = null;
  let silkGeo: RingGeometry | null = null;
  let silkMat: MeshBasicMaterial | null = null;

  if (customChrysalis) {
    chrysalis.add(customChrysalis);
  } else {
    chrysalisMat = new MeshLambertMaterial({
      color: 0x86ab5e,
      emissive: 0x2e4520,
      emissiveIntensity: 0.25,
      flatShading: true,
    });
    chrysalisGeoA = new ConeGeometry(0.13, 0.56, 6);
    const upperSpire = new Mesh(chrysalisGeoA, chrysalisMat);
    upperSpire.position.y = 0.26;
    chrysalis.add(upperSpire);

    chrysalisGeoB = new ConeGeometry(0.13, 0.34, 6);
    const lowerTail = new Mesh(chrysalisGeoB, chrysalisMat);
    lowerTail.rotation.x = Math.PI;
    lowerTail.position.y = -0.17;
    chrysalis.add(lowerTail);

    silkGeo = new RingGeometry(0.125, 0.15, 12);
    silkMat = new MeshBasicMaterial({
      color: 0xfff8e6,
      side: DoubleSide,
    });
    const girdle = new Mesh(silkGeo, silkMat);
    girdle.rotation.x = Math.PI / 2;
    girdle.position.y = 0.04;
    chrysalis.add(girdle);
  }
  root.add(chrysalis);

  return {
    root,
    beaconRing,
    beaconGlow,
    chrysalis,
    dispose() {
      mainGeo.dispose();
      twigGeo.dispose();
      leafGeo.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      chrysalisGeoA?.dispose();
      chrysalisGeoB?.dispose();
      chrysalisMat?.dispose();
      silkGeo?.dispose();
      silkMat?.dispose();
    },
  };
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
