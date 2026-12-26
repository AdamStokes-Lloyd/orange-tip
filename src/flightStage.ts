// Puts the flight on screen: owns its rules, butterflies, wind, eggs and camera,
// so main.ts only has to start it, step it and take it down.

import {
  CanvasTexture,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type PerspectiveCamera,
  RingGeometry,
  type Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import type { AssetManager } from './assets/assetManager';
import { createButterflyVisual, type ButterflyPose } from './butterfly';
import { createChaseCamera } from './chaseCamera';
import type { HabitatConfig, SpeciesConfig } from './data/species';
import {
  BESIDE,
  createFlightSimulation,
  type FlightEvent,
  type FlightInput,
  type FlightSimulation,
} from './game/flight';
import { CASE_HALF, MOSS_OUT } from './game/burrow';
import { ramp } from './game/seasons';
import type { TerritoryState } from './game/territory';
import type { PupationStem } from './game/worldLayout';
import { heathClump, paintHeath } from './moorPlants';
import { createScatterVisual } from './scatterStage';
import { createScentVisual } from './scentStage';
import type { ScentTrail } from './game/scent';
import type { PhotoSubject } from './viewfinder';
import { createWindVisual } from './wind';

const SEE_HER = 34;
const HEATHER_TOP = 1.66;

export interface FlightStage {
  readonly sim: FlightSimulation;
  /** What a photo taken now would be of. */
  subject(): PhotoSubject;
  update(dt: number, time: number, input: FlightInput): FlightEvent[];
  /**
   * Before play: draws her climbing out of the chrysalis, from still inside (0)
   * to ready to fly (1). Returns the view that play will begin with, and how high she is now.
   */
  emerge(dt: number, time: number, progress: number): { eye: Vector3; look: Vector3; height: number };
  dispose(): void;
}

export function createFlightStage(
  scene: Scene,
  camera: PerspectiveCamera,
  assets: AssetManager,
  species: SpeciesConfig,
  habitat: HabitatConfig,
  seed: number,
  /** Which side of the stem her chrysalis hangs on. */
  /** The stem the caterpillar pupated on, or beside. */
  { side, turn: caseTurn }: Readonly<PupationStem>,
  /** She is still in the chrysalis, so leave the camera where it is. */
  emerging = false,
  bloomPosition?: (id: string, out: Vector3) => boolean,
): FlightStage {
  const sim = createFlightSimulation(species, habitat, seed);
  sim.layout.pupationStem.side = side;
  sim.layout.pupationStem.turn = caseTurn;
  // The heading of something on that side with its feet to the bark.
  const stemFacing = Math.atan2(-Math.cos(side), Math.sin(side));
  const wind = createWindVisual(scene);
  const { adult } = species;
  const kind = adult.scent
    ? 'emperor'
    : adult.scatter
      ? 'marbled'
      : adult.sips
        ? 'swallowtail'
        : adult.territory
          ? 'wall'
          : 'butterfly';
  /** The Swallowtail is larger than the others, so she takes up more room on the stem and in a photo. */
  const size = kind === 'swallowtail' ? 1.28 : 1;
  const chase = createChaseCamera(camera, 1 + (size - 1) * 0.6);
  const player = adult.scent || adult.territory
    ? createButterflyVisual(scene, assets, adult.maleModelKey, 'male', 0, kind)
    : createButterflyVisual(scene, assets, adult.femaleModelKey, 'female', 0, kind);
  const scent = adult.scent ? createScentVisual(scene) : null;
  const waiting = adult.scent ? createWaitingFemales(scene, assets, adult, camera) : null;
  const males = sim.males.map((_, i) =>
    createButterflyVisual(scene, assets, adult.maleModelKey, 'male', 1.7 * (i + 1), kind),
  );
  const ground = sim.territory ? createGroundVisual(scene, assets, adult, sim.territory) : null;
  const scatter = sim.scatter ? createScatterVisual(scene, sim.scatter, adult.eggsToLay) : null;
  const eggs = scatter || ground ? null : createEggs(scene, sim, adult.egg);
  const perchRing = createPerchRing(scene);
  const shade = createShade(scene, 1 + males.length);

  const pose: ButterflyPose = {
    x: 0, y: 0, z: 0, yaw: 0, turnRate: 0, bank: 0, soar: 0, rest: 0,
    climb: 0, spread: 1,
  };
  const malePose: ButterflyPose = { ...pose };
  const bloom = new Vector3();
  function flowerCentre(id: string | null) {
    return id && bloomPosition?.(id, bloom) ? bloom : undefined;
  }

  function draw(dt: number, time: number, events: readonly FlightEvent[] = []) {
    const { butterfly } = sim;
    const resting =
      sim.phase === 'waiting' ||
      // One who scatters her eggs may be in the air when the last one lands.
      (sim.phase === 'laid' && butterfly.mode !== 'flying') ||
      butterfly.mode === 'perched' ||
      butterfly.mode === 'laying';
    Object.assign(pose, {
      x: butterfly.x,
      y: butterfly.y,
      z: butterfly.z,
      yaw: butterfly.yaw,
      turnRate: butterfly.turnRate,
      bank: butterfly.glideBank * Math.min(1, butterfly.glide) + butterfly.wobble * 0.6,
      soar: butterfly.glide > 0 ? 1 : 0,
      rest: resting ? 1 : 0,
      drinking: butterfly.drinking,
      beat: butterfly.beat,
      shut: sim.weather?.rain,
      smelling: sim.scent?.strength ?? 0,
      bloom: resting ? flowerCentre(butterfly.plantId) : undefined,
    });
    player.update(dt, time, pose);
    shade.place(0, butterfly.x, butterfly.y, butterfly.z);
    sim.males.forEach((male, i) => {
      const feeding = male.feedingAt !== null;
      Object.assign(malePose, male, {
        rest: male.landing, drinking: feeding, bloom: flowerCentre(male.targetId),
      });
      males[i].update(dt, time, malePose);
      // Never let one fill the screen by passing just in front of the lens.
      males[i].root.visible = camera.position.distanceTo(males[i].root.position) > (male.landing ? 0.65 : 2);
      shade.place(i + 1, male.x, male.y, male.z);
    });
    if (sim.scent) {
      scent?.update(dt, time, sim.scent, butterfly);
      waiting?.update(dt, time, sim.scent.trail);
    }
    ground?.update(dt, time);
    scatter?.update(dt, time, sim, events);
    eggs?.update(time);
    // Every tuft would light up as she passes, just when the ground matters. Only flowers do.
    const perch = scatter && sim.inReach?.isHost ? null : sim.inReach;
    perchRing.update(time, perch);
    wind.update(
      dt,
      // The view of a pair stays clear.
      sim.scent && butterfly.mode !== 'flying' ? { ...sim.gust, active: false } : sim.gust,
      butterfly.y,
      butterfly,
      Math.min(1, butterfly.glide),
      butterfly.mode === 'flying',
    );
  }

  function drawEmerging(dt: number, time: number, progress: number) {
    const { butterfly } = sim;
    draw(dt, time);
    const out = ramp(progress, 0.12, 0.34);
    const up = ramp(progress, 0.36, 0.68);
    const over = ramp(progress, 0.54, 0.7);
    const turn = wrap(butterfly.yaw - stemFacing);
    // Far enough from the middle of the stem for her feet to meet it.
    const clear = 0.18 + 0.16 * size;
    Object.assign(pose, {
      x: butterfly.x + Math.cos(side) * clear * (1 - up),
      y: 1.02 + 0.5 * out + (butterfly.y - 1.52) * up,
      z: butterfly.z + Math.sin(side) * clear * (1 - up),
      yaw: stemFacing + turn * over,
      turnRate: 0,
      bank: 0,
      rest: 1,
      climb: (Math.PI / 2) * (1 - over),
      // Hers swell a little as they come free of the case, where there was no room for them.
      spread:
        kind === 'swallowtail'
          ? 0.16 * out + 0.84 * ramp(progress, 0.6, 0.94)
          : ramp(progress, 0.6, 0.94),
    });
    if (caseTurn !== undefined) crawlToStem(progress);
    player.update(dt, time, pose);
    player.root.visible = progress > 0.12;
    player.root.scale.setScalar(0.55 + 0.45 * out);
    shade.show(progress > 0.68);
    eggs?.show(progress > 0.62);
    scatter?.show(ramp(progress, 0.3, 0.8));
    scent?.show(progress > 0.7);
    for (const male of males) if (progress < 0.75) male.root.visible = false;
  }

  /** Out of a case that lay loose in the moss, and over the ground to the foot of the stem. */
  function crawlToStem(progress: number) {
    const { x, z } = sim.layout.pupationStem;
    const walk = ramp(progress, 0.22, 0.42);
    const up = ramp(progress, 0.4, 0.7);
    const over = ramp(progress, 0.58, 0.72);
    const out = MOSS_OUT + (0.34 - MOSS_OUT) * walk;
    const along = caseTurn! * CASE_HALF * (1 - walk);
    const caseYaw = Math.atan2(-Math.sin(side) * caseTurn!, -Math.cos(side) * caseTurn!);
    const { butterfly } = sim;
    pose.x = x + Math.cos(side) * out - Math.sin(side) * along;
    pose.z = z + Math.sin(side) * out + Math.cos(side) * along;
    pose.x += (butterfly.x - pose.x) * up;
    pose.z += (butterfly.z - pose.z) * up;
    pose.y = 0.12 + (butterfly.y - 0.12) * up;
    pose.climb = (Math.PI / 2) * ramp(progress, 0.36, 0.48) * (1 - over);
    pose.yaw =
      caseYaw +
      wrap(stemFacing - caseYaw) * ramp(progress, 0.2, 0.36) +
      wrap(butterfly.yaw - stemFacing) * over;
  }

  if (emerging) drawEmerging(0, 0, 0);
  else {
    draw(0, 0);
    chase.snap(sim.butterfly);
  }

  return {
    sim,
    subject() {
      const folded = pose.rest > 0.5;
      const centre = player.root.position.clone();
      // Folded wings stand tall. Open ones reach wide.
      const upright = folded && kind !== 'emperor' && kind !== 'swallowtail';
      centre.y += upright ? 0.42 : 0.05;
      return { centre, yaw: pose.yaw, size: upright ? 1.6 : 2.35 * size };
    },
    emerge(dt, time, progress) {
      drawEmerging(dt, time, progress);
      if (progress >= 1) {
        pose.climb = 0;
        pose.spread = 1;
      }
      return { ...chase.ready(sim.butterfly), height: pose.y };
    },
    update(dt, time, input) {
      const events = sim.step(dt, input);
      for (const event of events) {
        if (event.type === 'caught') player.beat(event.side === 'left' ? -1 : 1);
        if (event.type === 'flutter' && input.press) {
          player.beat(input.press === 'left' ? -1 : 1);
        }
      }
      draw(dt, time, events);
      const { mode, plantId } = sim.butterfly;
      const pair =
        sim.scent && mode !== 'flying' ? sim.flowers.find(({ id }) => id === plantId) : null;
      chase.update(dt, sim.phase, sim.butterfly, pair);
      return events;
    },
    dispose() {
      player.dispose();
      for (const male of males) male.dispose();
      wind.dispose();
      eggs?.dispose();
      ground?.dispose();
      scatter?.dispose();
      scent?.dispose();
      waiting?.dispose();
      perchRing.dispose();
      shade.dispose();
    },
  };
}

/** The other male who has come onto his ground, and the female who waits in the grass. */
function createGroundVisual(
  scene: Scene,
  assets: AssetManager,
  adult: SpeciesConfig['adult'],
  state: TerritoryState,
) {
  const rival = createButterflyVisual(scene, assets, adult.maleModelKey, 'male', 2.3, 'wall');
  const female = createButterflyVisual(scene, assets, adult.femaleModelKey, 'female', 0.9, 'wall');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  glow.addColorStop(0, 'rgba(255,226,150,1)');
  glow.addColorStop(0.25, 'rgba(255,160,50,0.75)');
  glow.addColorStop(1, 'rgba(255,140,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const map = new CanvasTexture(canvas);
  const shine = new SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false });
  // Seen from much farther off than she is.
  const flash = new Sprite(shine);
  flash.userData.playOnly = true;
  scene.add(flash);
  const pose: ButterflyPose = {
    x: 0, y: 0, z: 0, yaw: 0, turnRate: 0, bank: 0, soar: 0, rest: 0, climb: 0, spread: 1,
  };
  function update(dt: number, time: number) {
    const { rival: him, her, glint } = state;
    rival.root.visible = him !== null;
    if (him) {
      const { x, y, z, yaw, turnRate } = him;
      Object.assign(pose, { x, y, z, yaw, turnRate, rest: 0, shut: 0 });
      rival.update(dt, time, pose);
    }
    female.root.visible = flash.visible = her !== null;
    if (!her) return;
    Object.assign(pose, {
      x: her.x, y: 0.62, z: her.z, yaw: her.yaw, turnRate: 0, rest: 1, shut: 1 - glint,
    });
    female.update(dt, time, pose);
    flash.position.set(her.x, 1.05, her.z);
    flash.scale.setScalar(0.01 + 2.6 * glint);
    shine.opacity = 0.85 * glint;
  }
  update(0, 0);
  return {
    update,
    dispose() {
      rival.dispose();
      female.dispose();
      scene.remove(flash);
      map.dispose();
      shine.dispose();
    },
  };
}

/** The females at the end of each trail, and the males who beat him to all but the last. */
function createWaitingFemales(
  scene: Scene,
  assets: AssetManager,
  adult: SpeciesConfig['adult'],
  camera: PerspectiveCamera,
) {
  const pairs = Array.from({ length: adult.eggsToLay }, (_, i) => ({
    her: createButterflyVisual(scene, assets, adult.femaleModelKey, 'female', 1.3 * i, 'emperor'),
    rival:
      i + 1 < adult.eggsToLay
        ? createButterflyVisual(scene, assets, adult.maleModelKey, 'male', 2.1 * i, 'emperor')
        : null,
    trail: null as ScentTrail | null,
  }));
  const pose: ButterflyPose = {
    x: 0, y: 0, z: 0, yaw: 0, turnRate: 0, bank: 0, soar: 0, rest: 1, climb: 0, spread: 1,
  };
  // More heather to either side of her, for the males to sit on.
  const leaves = heathClump();
  const sprays = paintHeath(false);
  const heather = new MeshLambertMaterial({ map: sprays, alphaTest: 0.42, side: DoubleSide });
  const seats = new Group();
  for (const side of [-1, 1]) {
    const seat = new Mesh(leaves, heather);
    seat.position.x = side;
    seat.rotation.y = side * 1.3;
    seat.scale.set(1.15, HEATHER_TOP / 0.74, 1.15);
    seat.castShadow = seat.receiveShadow = true;
    seats.add(seat);
  }
  scene.add(seats);
  function hide() {
    seats.visible = false;
    for (const { her, rival } of pairs) {
      her.root.visible = false;
      if (rival) rival.root.visible = false;
    }
  }
  hide();
  return {
    update(dt: number, time: number, now: ScentTrail) {
      pairs[now.index].trail = now;
      hide();
      let closest = SEE_HER;
      for (const { her, rival, trail } of pairs) {
        if (!trail) continue;
        const { source, windX, windZ } = trail;
        const away = Math.hypot(camera.position.x - source.x, camera.position.z - source.z);
        if (away >= SEE_HER) continue;
        her.root.visible = true;
        if (away < closest) {
          closest = away;
          seats.visible = true;
          seats.position.set(source.x + windX * BESIDE.down, 0, source.z + windZ * BESIDE.down);
          seats.rotation.y = Math.atan2(windX, windZ);
          for (const seat of seats.children) seat.position.x = Math.sign(seat.position.x) * BESIDE.across;
        }
        // She sits facing down the wind, towards whoever follows it to her.
        Object.assign(pose, {
          x: source.x, y: HEATHER_TOP, z: source.z, yaw: Math.atan2(windX, -windZ),
        });
        her.update(dt, time, pose);
        if (!rival) continue;
        // The other male has the side that is left free by the player.
        rival.root.visible = true;
        pose.x = source.x + windX * BESIDE.down - windZ * BESIDE.across;
        pose.z = source.z + windZ * BESIDE.down + windX * BESIDE.across;
        pose.yaw += Math.PI;
        rival.update(dt, time, pose);
      }
    },
    dispose() {
      for (const { her, rival } of pairs) {
        her.dispose();
        rival?.dispose();
      }
      scene.remove(seats);
      leaves.dispose();
      sprays.dispose();
      heather.dispose();
    },
  };
}

/** Eggs are far larger than life, so they can be spotted from the air on a phone. */
function createEggs(scene: Scene, sim: FlightSimulation, look = { colour: 0xf3f0cf, tall: 1.53 }) {
  const root = new Group();
  const geo = new SphereGeometry(1, 10, 8);
  const ripe = new MeshLambertMaterial({
    color: 0xff7a12,
    emissive: 0xff5a00,
    emissiveIntensity: 0.55,
  });
  // Newly laid eggs are pale. The Orange-tip's only turn orange after a day or two.
  const fresh = new MeshLambertMaterial({
    color: look.colour,
    emissive: look.colour,
    emissiveIntensity: 0.4,
  });
  const eggs = sim.flowers.map((flower) => {
    const egg = new Mesh(geo, ripe);
    egg.position.set(flower.x + 0.2, flower.top, flower.z + 0.2);
    root.add(egg);
    return egg;
  });
  scene.add(root);
  return {
    show(visible: boolean) {
      root.visible = visible;
    },
    update(time: number) {
      sim.flowers.forEach((flower, i) => {
        eggs[i].visible = flower.egg !== null;
        eggs[i].material = flower.egg === 'own' ? fresh : ripe;
        const swell = flower.egg === 'own' ? 1.15 + 0.12 * Math.sin(time * 3) : 1;
        eggs[i].scale.set(0.085, 0.085 * look.tall, 0.085).multiplyScalar(swell);
      });
    },
    dispose() {
      scene.remove(root);
      geo.dispose();
      ripe.dispose();
      fresh.dispose();
    },
  };
}

/** Circles the flower she will land on when the stick is let go. */
function createPerchRing(scene: Scene) {
  const geo = new RingGeometry(0.62, 0.7, 36);
  const mat = new MeshBasicMaterial({
    color: 0xfff0b0,
    transparent: true,
    opacity: 0.9,
    side: DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const ring = new Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.userData.playOnly = true;
  ring.visible = false;
  scene.add(ring);
  return {
    update(time: number, flower: Readonly<{ x: number; z: number; top: number }> | null) {
      ring.visible = flower !== null;
      if (!flower) return;
      ring.position.set(flower.x, flower.top + 0.04, flower.z);
      ring.scale.setScalar(1 + 0.06 * Math.sin(time * 7));
    },
    dispose() {
      scene.remove(ring);
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Soft spots on the ground, which are what show how high each one is flying. */
function createShade(scene: Scene, count: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint the shade');
  const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
  grad.addColorStop(0, 'rgba(20,26,14,0.6)');
  grad.addColorStop(1, 'rgba(20,26,14,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const map = new CanvasTexture(canvas);
  const geo = new CircleGeometry(0.75, 16);
  const mat = new MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const spots = Array.from({ length: count }, () => {
    const spot = new Mesh(geo, mat);
    spot.rotation.x = -Math.PI / 2;
    scene.add(spot);
    return spot;
  });
  return {
    show(visible: boolean) {
      for (const spot of spots) spot.visible = visible;
    },
    place(i: number, x: number, y: number, z: number) {
      spots[i].position.set(x, 0.007, z);
      spots[i].scale.setScalar(0.75 + y * 0.12);
    },
    dispose() {
      scene.remove(...spots);
      geo.dispose();
      mat.dispose();
      map.dispose();
    },
  };
}

function wrap(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
