// The spring woodland-edge clearing: mottled grass, warm dappled light,
// layout-aware instanced grass blades (never poking through oak leaves or
// flower rosettes), perimeter bushes aligned with solid colliders, woodland
// trees safely outside the flight corridor, and sunlit pollen motes.

import {
  AmbientLight,
  BackSide,
  MeshBasicMaterial,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  HemisphereLight,
  TextureLoader,
  Mesh,
  MeshPhongMaterial,
  Vector3,
  type PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { addHedgerow } from './hedgerow';
import type { AssetManager } from './assets/assetManager';
import { forgetFile, readFile } from './assets/files';
import type { SkyLook } from './game/night';
import { PLAY_HOUR, ramp, type SeasonLook } from './game/seasons';
import { quality, type Quality } from './quality';
import { followSeasons, seasonUniforms } from './seasonShade';
import { addUnderstory, canopyLight } from './understory';
import { mulberry32, type WorldLayout } from './game/worldLayout';
import type { HabitatConfig } from './data/species';
import { addHeath, buildMoorSkyline, moorTone } from './moor';
import { paintMoorFloor } from './moorPlants';
import { addCoast, buildSeaSkyline, cliffDrop, coastTone, readyCoast, shineOn } from './coast';
import { addDowns, downTone } from './downland';
import { paintDownFloor } from './downlandPlants';
import { buildDownSkyline, type DayLight, emptyLight, lightAt } from './downlandSky';
import { addFen, fenTone } from './fen';
import { asFenFloor, readyFen } from './fenFoliage';
import { paintFenFloor } from './fenPlants';
import { fenAir } from './fenShade';
import { afterRain, buildFenSkyline, fenSunAt } from './fenSky';
import type { ShowerState } from './game/showers';
import type { Sunlight } from './game/sunlight';
import { createRain } from './rain';

/** How big one copy of the leaf mould tile is, in world units. Short turf is finer. */
const TILE_SIZE = 8.2;
const TURF_TILE = 6;
const PEAT_TILE = 5;

const BARE_GROUND = 0x5d6b3c;

/** The air of each kind of place, how near it starts to hide things, and how big the floor is. */
const AIR = {
  woodland: { haze: new Color(0xabc192), near: 6.8, far: 26, floor: 54, cells: 96 },
  moor: { haze: new Color(0xb0a898), near: 18, far: 92, floor: 264, cells: 120 },
  downland: { haze: new Color(0xb1c08d), near: 20, far: 89, floor: 264, cells: 120 },
  fen: { haze: new Color(0xd3d8bd), near: 20, far: 88, floor: 264, cells: 120 },
  coast: { haze: new Color(0xc9d8d8), near: 24, far: 104, floor: 264, cells: 120 },
};
/** Past this the camera would not draw the hills at all. */
const SKYLINE = 82;
/** How far off heather or meadow is drawn, for each unit of drawing distance. */
const HEATH_REACH = 4.9;
/** A moth in the air sees over the grass, so it is drawn this much further off. */
const FLIGHT_REACH = 1.7;
/** The fen under a shower, and in the sun that comes after it. */
const CLOUD = new Color(0x9aa5a6);
const GOLD = new Color(0xffc06a);
const HAZE_GOLD = new Color(0xecd9a8);
const HAZE_AUTUMN = new Color(0xdcb06a);
const HAZE_WINTER = new Color(0xc3cfda);
const HAZE_NIGHT = new Color(0x27344b);
/** The air of the coast on a cloudy day. */
const OVERCAST = new Color(0x9fabb4);

const SUN = new Color(0xffefd5);
const SUN_LOW = new Color(0xffa862);
const SUN_WINTER = new Color(0xe6eeff);
const SUN_LEVEL = 2.24;
const AMBIENT_LEVEL = 0.39;
const SKY_LEVEL = 1.03;
/** Where the sun stands in play: off to one side by the first number, and up by the second. */
const SUN_ACROSS = Math.hypot(6, 4);
const SUN_UP = 9;
const SUN_DISTANCE = Math.hypot(SUN_ACROSS, SUN_UP);
/** How far the sun leans from overhead at dawn and dusk, set so that play is at PLAY_HOUR. */
const SUN_LEAN = Math.atan2(SUN_ACROSS, SUN_UP) / (1 - 2 * PLAY_HOUR);

/** Resolves to null when a texture cannot be loaded, so play carries on without it. */
export interface WorldTextures {
  ground: Promise<Texture | null>;
  floorDetail: Promise<Texture | null>;
}

/** Starts the floor downloads. Play can begin before they finish. */
export function loadWorldTextures(scenery: HabitatConfig['scenery'] = 'woodland'): WorldTextures {
  const loader = new TextureLoader();
  async function load(url: string): Promise<Texture | null> {
    let address = '';
    try {
      address = URL.createObjectURL(new Blob([await readFile(url)]));
      return await loader.loadAsync(address);
    } catch (error) {
      console.warn(`[World] Could not load "${url}".`, error);
      void forgetFile(url);
      return null;
    } finally {
      URL.revokeObjectURL(address);
    }
  }
  return {
    // The open country's is painted on the spot, which saves a download.
    ground:
      scenery === 'moor'
        ? Promise.resolve(paintMoorFloor())
        : scenery === 'downland' || scenery === 'coast'
          ? Promise.resolve(paintDownFloor())
          : scenery === 'fen'
            ? Promise.resolve(paintFenFloor())
            : load('./models/woodland-floor.jpg'),
    floorDetail: load('./models/floor-detail.png'),
  };
}

export interface World {
  scene: Scene;
  setQuality(level: Quality): void;
  /** Rebuilds layout-dependent grass exclusion & perimeter bushes on restart. */
  rebuildEnvironment(layout: WorldLayout): void;
  /** Lights and colours the clearing for a moment of the year, or for play with null. */
  setSeason(look: Readonly<SeasonLook> | null): void;
  /**
   * The light for a level that is played by night, for any moment and on every
   * frame. Null goes back to the light of setSeason. Only the downs have one.
   */
  setSky(look: Readonly<SkyLook> | null): void;
  /** The shower that is passing over, on every frame of play. Null for dry weather. Only the fen has any. */
  setWeather(weather: Readonly<ShowerState> | null): void;
  /**
   * Where the sun falls through the clouds, on every frame of play. `here` is how much of it
   * reaches the player. Null for a clear sky. Only the coast has pools of it.
   */
  setSunlight(light: Sunlight | null, here?: number): void;
  /**
   * Clears the ground cover from round next year's plants, and takes the flowers
   * off the heather. On the downs it is July by then, and the flowers come out.
   */
  setPlants(layout: WorldLayout, spring: boolean): void;
  /** Gently drifts pollen motes each frame. */
  update(
    dt: number,
    time: number,
    focus?: { x: number; z: number },
    trail?: readonly Vector3[],
    camera?: PerspectiveCamera,
  ): void;
  dispose(): void;
}

export function createWorld(
  initialLayout: WorldLayout,
  textures: WorldTextures,
  assets?: AssetManager,
  scenery: HabitatConfig['scenery'] = 'woodland',
): World {
  const scene = new Scene();
  // The falling leaves of autumn belong to the trees that grow here.
  scene.userData.scenery = scenery;
  const { haze: HAZE, near: HAZE_NEAR, far: HAZE_FAR, floor: FLOOR, cells: CELLS } = AIR[scenery];
  const open = scenery !== 'woodland';
  const air = HAZE.clone();
  scene.background = air;
  const haze = new Fog(HAZE, HAZE_NEAR, HAZE_FAR);
  scene.fog = haze;

  const day: DayLight = {
    key: SUN,
    keyLevel: SUN_LEVEL,
    from: new Vector3(),
    ambient: new Color(0xfffaed),
    ambientLevel: AMBIENT_LEVEL,
    above: new Color(0xd9eeff),
    below: new Color(0x9ea982),
    skyLevel: SKY_LEVEL,
    groundCast: new Color(1, 1, 1),
    grassCast: new Color(1, 1, 1),
    haze: HAZE,
    near: HAZE_NEAR,
    far: HAZE_FAR,
    sunUp: Math.atan2(SUN_UP, SUN_ACROSS),
  };
  const ambient = new AmbientLight(day.ambient, AMBIENT_LEVEL);
  const skylight = new HemisphereLight(day.above, day.below, SKY_LEVEL);
  scene.add(ambient, skylight);

  const sun = new DirectionalLight(SUN, SUN_LEVEL);
  const sunOffset = new Vector3(-6, SUN_UP, -4);
  sun.position.copy(sunOffset);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -6,
    right: 6,
    top: 6,
    bottom: -6,
    near: 0.5,
    far: 24,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.00038;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);

  // Large patches of canopy shade break up the repeat of the fine moss tile.
  const groundGeo = new PlaneGeometry(FLOOR, FLOOR, CELLS, CELLS);
  const groundPositions = groundGeo.getAttribute('position');
  const tones = new Float32Array(groundPositions.count * 3);
  const tone: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < groundPositions.count; i++) {
    const x = groundPositions.getX(i),
      y = groundPositions.getY(i);
    if (open) {
      if (scenery === 'moor') moorTone(x, -y, tone);
      else if (scenery === 'fen') fenTone(x, -y, tone);
      else if (scenery === 'coast') {
        coastTone(x, -y, tone);
        groundPositions.setZ(i, -cliffDrop(x, -y));
      }
      else downTone(x, -y, tone, false);
      tones.set(tone, 3 * i);
      continue;
    }
    const f = canopyLight(x, -y);
    const depth = Math.max(0, Math.hypot(x, y) - initialLayout.gladeRadius - 1.5);
    const light = 1 - Math.min(0.87, depth * 0.16);
    tones.set([(0.27 + 1.01 * f) * light, (0.41 + 0.82 * f) * light, (0.56 + 0.52 * f) * light], 3 * i);
  }
  // A soft contact shadow under each crown, including with shadow maps off.
  const groundColour = new Float32BufferAttribute(tones, 3);
  groundGeo.setAttribute('color', groundColour);
  function shadeBushes(layout: WorldLayout) {
    groundColour.array.set(tones);
    for (const bush of layout.bushes) {
      const r = bush.scaleXZ * 1.36;
      for (let i = 0; i < groundPositions.count; i++) {
        const dx = groundPositions.getX(i) - bush.x;
        if (Math.abs(dx) >= r) continue;
        const dz = -groundPositions.getY(i) - bush.z;
        const shade = 1 - (dx * dx + dz * dz) / (r * r);
        if (shade <= 0) continue;
        const light = 1 - (scenery === 'downland' || scenery === 'fen' ? 0.4 : 0.76) * shade * shade;
        for (let j = 0; j < 3; j++) groundColour.array[3 * i + j] *= light;
      }
    }
    groundColour.needsUpdate = true;
  }
  if (scenery !== 'coast') shadeBushes(initialLayout);
  else groundGeo.computeVertexNormals();
  // Plain moss green until the texture arrives. An unfinished map draws black.
  const groundMat = new MeshPhongMaterial({
    color: BARE_GROUND,
    specular: 0x171c15,
    shininess: 21,
    vertexColors: true,
  });
  if (scenery === 'fen') {
    readyFen();
    asFenFloor(groundMat);
  }
  if (scenery === 'coast') readyCoast();
  followSeasons(groundMat);
  const ground = new Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const heath = scenery === 'moor' ? addHeath(scene, initialLayout, assets) : null;
  const downs = scenery === 'downland' ? addDowns(scene, initialLayout) : null;
  const fen = scenery === 'fen' ? addFen(scene, initialLayout, assets) : null;
  const coast = scenery === 'coast' ? addCoast(scene, initialLayout, assets) : null;
  const rain = fen && createRain(scene);
  let shower: Readonly<ShowerState> | null = null;
  const moorline = scenery === 'moor' ? buildMoorSkyline(scene, SKYLINE) : null;
  const fenline = fen && buildFenSkyline(scene);
  const seaLine = coast && buildSeaSkyline(scene, SKYLINE - 4);
  // A little nearer, so that its sky can close overhead within the camera's range.
  const downline = scenery === 'downland' ? buildDownSkyline(scene, SKYLINE - 5) : null;
  const treesVisual = moorline ?? fenline ?? seaLine ?? (downline ? null : buildWoodlandTrees(scene, initialLayout.gladeRadius));
  /** Next spring has come, so last summer's flowers are over. On the downs, only a few weeks have passed. */
  let spring = false;
  function flower() {
    heath?.setSeason(null, spring);
    fen?.setSeason(null, spring);
    coast?.setFlowering(spring);
    if (!downs) return;
    downs.setFlowering(spring);
    // The drifts colour the ground too, for as far as the eye can see.
    for (let i = 0; i < groundPositions.count; i++) {
      downTone(groundPositions.getX(i), -groundPositions.getY(i), tone, spring);
      tones.set(tone, 3 * i);
    }
  }
  const pollenVisual = buildPollenMotes(scene, initialLayout.gladeRadius);

  let radius = quality.high.detailRadius;
  let disposed = false;
  let groundTexture: Texture | null = null;
  let atlas: Texture | null = null;
  const grass = downs || coast ? 'turf' : fen ? 'sedge' : 'wood';
  let grassVisual = addUnderstory(scene, initialLayout, atlas, assets, open, grass);
  // The downs have a bank of long grass in place of a hedge, and the fen a wall of reeds.
  const hedge = (layout: WorldLayout) => (downs || fen || coast ? null : addHedgerow(scene, layout, assets, open));
  let bushesVisual = hedge(initialLayout);

  // A level that is played by night has its own light, which lasts until play hands it back.
  const sky = emptyLight();
  let season: Readonly<SeasonLook> | null = null;
  const seasonSky: SkyLook = { light: 1, glow: 0, hour: PLAY_HOUR, moon: 1 };
  let hazeNear = HAZE_NEAR;
  let hazeFar = HAZE_FAR;
  function lightDowns(look: Readonly<SkyLook>) {
    if (!downline || !downs) return;
    lightAt(look, day, sky);
    sun.color.copy(sky.key);
    sun.intensity = sky.keyLevel;
    sunOffset.copy(sky.from).multiplyScalar(SUN_DISTANCE);
    ambient.color.copy(sky.ambient);
    ambient.intensity = sky.ambientLevel;
    skylight.color.copy(sky.above);
    skylight.groundColor.copy(sky.below);
    skylight.intensity = sky.skyLevel;
    if (groundTexture) groundMat.color.copy(sky.groundCast);
    grassVisual.setCast(sky.grassCast);
    downs.setCast(sky.grassCast);
    air.copy(sky.haze);
    haze.color.copy(sky.haze);
    hazeNear = sky.near;
    hazeFar = sky.far;
    downline.setSky(look, sky, day.sunUp);
    downs.setGlow(1 - ramp(look.light, 0.08, 0.32));
    pollenVisual.setAmount(ramp(look.light, 0.5, 1));
  }

  /**
   * The fen's own light, on top of the season's. A shower takes the sun and brings
   * the distance nearer, and the sun that comes back through the last drops is gold.
   */
  function lightFen(weather: Readonly<ShowerState> | null) {
    fen?.setWeather(weather);
    const cloud = weather?.cloud ?? 0;
    const bow = weather?.rainbow ?? 0;
    const wet = weather?.wet ?? 0;
    fenAir.uSun.value.copy(sunOffset).normalize();
    // Level ground hardly catches a low sun, so give it a little more.
    sun.intensity *= 1.3 * (1 - 0.8 * cloud) * (1 + 0.16 * bow);
    afterRain(sun.color, GOLD, bow, wet * (1 - cloud));
    ambient.intensity *= 1 + 0.35 * cloud;
    skylight.intensity *= 1.12 * (1 - 0.12 * cloud);
    air.lerp(CLOUD, 0.8 * cloud).lerp(HAZE_GOLD, 0.6 * bow * (1 - cloud));
    haze.color.copy(air);
    fenAir.uHaze.value.copy(air);
    fenAir.uSunLight.value.copy(sun.color).multiplyScalar(sun.intensity / (1.3 * SUN_LEVEL));
  }

  void textures.ground.then((texture) => {
    if (!texture) return;
    if (disposed) return texture.dispose();
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.setScalar(FLOOR / (downs || coast ? TURF_TILE : fen ? PEAT_TILE : TILE_SIZE));
    texture.anisotropy = 4;
    groundTexture = texture;
    fen?.setFloor(texture);
    groundMat.map = texture;
    groundMat.color.set(0xffffff);
    groundMat.needsUpdate = true;
  });
  void textures.floorDetail.then((texture) => {
    if (!texture) return;
    if (disposed) return texture.dispose();
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 2;
    atlas = texture;
    grassVisual.setAtlas(texture);
  });

  let clear = 1;
  let sunHere = 1;
  function setSeason(look: Readonly<SeasonLook> | null) {
    season = look;
    heath?.setSeason(look, spring);
    fen?.setSeason(look, spring);
    bushesVisual?.setSeason(look);
    const light = look?.light ?? 1;
    const autumn = look?.autumn ?? 0;
    const cold = look?.cold ?? 0;
    seasonUniforms.uAutumn.value = autumn;
    seasonUniforms.uCold.value = cold;
    seasonUniforms.uSnow.value = look?.snow ?? 0;
    // Dawn to dusk: the same path across the sky each day, so the shadows sweep.
    const lean = SUN_LEAN * (1 - 2 * (look?.hour ?? PLAY_HOUR));
    const across = (-Math.sin(lean) * SUN_DISTANCE) / SUN_ACROSS;
    sunOffset.set(6 * across, Math.cos(lean) * SUN_DISTANCE, 4 * across);
    if (fen) fenSunAt(look?.hour ?? PLAY_HOUR, sunOffset).multiplyScalar(SUN_DISTANCE);
    sun.color.copy(SUN).lerp(SUN_WINTER, cold).lerp(SUN_LOW, (1 - light) * 0.8);
    sun.intensity = SUN_LEVEL * light * (1 - 0.35 * cold);
    ambient.intensity = AMBIENT_LEVEL * (0.5 + 0.5 * light);
    skylight.intensity = SKY_LEVEL * (0.36 + 0.64 * light);
    air.copy(HAZE).lerp(HAZE_AUTUMN, autumn * 0.8).lerp(HAZE_WINTER, cold);
    // The sky warms as the sun goes down, before it darkens.
    const glow = light * (1 - light) * 4;
    air.lerp(SUN_LOW, glow * 0.35).lerp(HAZE_NIGHT, (1 - light) * 0.85);
    haze.color.copy(air);
    if (seaLine) {
      // Under broken cloud the light is grey, and it lifts a little wherever the sun reaches the player.
      const dim = 1 - clear;
      sun.intensity *= 1 - dim * (0.5 - 0.42 * sunHere);
      air.lerp(OVERCAST, 0.55 * dim);
      haze.color.copy(air);
      seaLine.setOvercast(0.85 * dim);
    }
    treesVisual?.setLight(light, glow);
    pollenVisual.setAmount(1 - cold);
    if (fen) lightFen(null);
    if (!downs) return;
    // Night on the downs looks the same whichever half of the level it falls in.
    seasonSky.light = light;
    seasonSky.glow = glow;
    seasonSky.hour = look?.hour ?? PLAY_HOUR;
    seasonSky.moon = seasonSky.hour > 0.5 ? (seasonSky.hour - 1) / 0.3 : 1 + seasonSky.hour / 0.3;
    seasonSky.moon = Math.max(0, Math.min(1, seasonSky.moon));
    lightDowns(seasonSky);
  }
  if (downs || fen || coast) setSeason(null);

  return {
    scene,
    setQuality(level) {
      const { shadowSize, detailRadius } = quality[level];
      radius = detailRadius;
      sun.castShadow = shadowSize > 0;
      if (sun.shadow.mapSize.x !== shadowSize) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(shadowSize, shadowSize);
      }
    },
    rebuildEnvironment(layout) {
      grassVisual.dispose();
      bushesVisual?.dispose();
      grassVisual = addUnderstory(scene, layout, atlas, assets, open, grass);
      bushesVisual = hedge(layout);
      spring = false;
      heath?.setPlants(layout);
      fen?.setPlants(layout);
      downs?.setPlants(layout);
      coast?.setPlants(layout);
      flower();
      if (!coast) shadeBushes(layout);
    },
    setPlants(layout, nextSpring) {
      spring = nextSpring;
      heath?.setPlants(layout);
      fen?.setPlants(layout);
      downs?.setPlants(layout);
      coast?.setPlants(layout);
      flower();
      if (downs) shadeBushes(layout);
    },
    setSky(look) {
      if (look) lightDowns(look);
      else setSeason(season);
    },
    setSeason,
    setWeather(weather) {
      shower = weather;
      hazeFar = HAZE_FAR;
      setSeason(season);
      if (!fen || !weather) return;
      lightFen(weather);
      // Rain washes the air clean of motes.
      pollenVisual.setAmount((1 - (season?.cold ?? 0)) * (1 - ramp(weather.rain, 0, 0.4)));
      hazeFar = HAZE_FAR * (1 - 0.42 * weather.rain);
    },
    setSunlight(light, here = 1) {
      if (!coast) return;
      shineOn(light);
      clear = light?.clear ?? 1;
      sunHere += (here - sunHere) * 0.08;
    },
    update(dt, time, focus, trail, camera) {
      if (focus) {
        // Follow the player in small steps instead of allocating a glade-sized shadow.
        const x = Math.round(focus.x * 4) / 4;
        const z = Math.round(focus.z * 4) / 4;
        sun.target.position.set(x, 0, z);
        sun.position.set(x + sunOffset.x, sunOffset.y, z + sunOffset.z);
      }
      // Push the haze back as the camera rises, so the view from above is clear.
      const rise = Math.max(0, (camera?.position.y ?? 0) - 3);
      haze.near = hazeNear + rise * 1.25;
      haze.far = hazeFar + rise * 1.6;
      bushesVisual?.focus(camera);
      downs?.setTime(time);
      fen?.setTime(time);
      rain?.update(shower?.rain ?? 0);
      if (camera) {
        heath?.focus(camera, radius * HEATH_REACH);
        downs?.focus(camera, radius * HEATH_REACH);
        fen?.focus(camera, radius * HEATH_REACH, focus);
        moorline?.follow(camera);
        downline?.follow(camera);
        fenline?.follow(camera);
        seaLine?.follow(camera);
      }
      const reach = open && spring ? radius * FLIGHT_REACH : radius;
      grassVisual.focus(focus?.x ?? 0, focus?.z ?? 0, reach, trail, camera, time);
      pollenVisual.update(dt, time);
    },
    dispose() {
      disposed = true;
      scene.remove(ground, sun, sun.target);
      sun.shadow.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      groundTexture?.dispose();
      atlas?.dispose();
      grassVisual.dispose();
      bushesVisual?.dispose();
      treesVisual?.dispose();
      heath?.dispose();
      downs?.dispose();
      fen?.dispose();
      rain?.dispose();
      coast?.dispose();
      downline?.dispose();
      pollenVisual.dispose();
    },
  };
}

/** Blurs by shrinking and growing again, because Safari on iPhones has no canvas blur. */
function soften(source: HTMLCanvasElement, target: CanvasRenderingContext2D) {
  const { width: w, height: h } = source;
  // The two ends meet behind the player, so each borrows a strip of the other.
  const pad = 64;
  const across = w + 2 * pad;
  let from: HTMLCanvasElement | null = null;
  for (const scale of [1, 1 / 2, 1 / 4, 1 / 8, 1 / 4, 1 / 2, 1]) {
    const step = document.createElement('canvas');
    step.width = across * scale;
    step.height = h * scale;
    const paint = step.getContext('2d')!;
    paint.imageSmoothingQuality = 'high';
    if (from) paint.drawImage(from, 0, 0, step.width, step.height);
    else for (const dx of [-w, 0, w]) paint.drawImage(source, pad + dx, 0);
    from = step;
  }
  target.drawImage(from!, -pad, 0);
}

// Hand-painted layers of distant trunks and soft spring foliage. A single
// cylinder beyond the level keeps the canopy away from the plants.
function buildWoodlandTrees(scene: Scene, gladeRadius: number) {
  const rand = mulberry32(303);
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 3072),
    h = (canvas.height = 512);
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#a5c9b6');
  sky.addColorStop(0.56, '#fbf4c4');
  sky.addColorStop(1, '#91ad73');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  function dab(x: number, y: number, r: number, paint: string) {
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let layer = 0; layer < 3; layer++) {
    const ink = ['#9ea891', '#64796a', '#344e39'][layer];
    for (let k = 0; k < 84 - layer * 25; k++) {
      const x = rand() * w,
        bend = (rand() - 0.5) * 150,
        width = (2 + rand() * 14) * (layer + 1);
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.66;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + bend * 0.23, 320);
      ctx.lineTo(x + bend, 0);
      ctx.lineTo(x + bend + width * 0.51, 0);
      ctx.lineTo(x + bend * 0.23 + width * 0.82, 320);
      ctx.lineTo(x + width, h);
      ctx.fill();
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        const y = 130 + rand() * 221;
        ctx.moveTo(x + bend * (1 - y / h) + width * 0.4, y);
        ctx.quadraticCurveTo(
          x + bend * 0.6,
          y - 49,
          x + bend + rand() * 245 - 119,
          y - 145,
        );
        ctx.lineWidth = width * 0.23;
        ctx.strokeStyle = ink;
        ctx.stroke();
      }
    }
    const palette = [
      '#2b4736',
      '#4e7739',
      '#6d9635',
      '#90ae42',
      '#b2c350',
      '#f4f2af',
    ];
    for (let j = 0; j < 255; j++) {
      const x = rand() * w,
        y = rand() ** 1.65 * 345;
      const tone = Math.floor(rand() * 5);
      for (let k = 0; k < 22; k++) {
        ctx.globalAlpha = 0.28 + rand() * 0.42;
        const px = (x + rand() * 140 - 70 + w) % w;
        dab(
          px,
          y + rand() * 95 - 47,
          rand() * 18 + 3,
          palette[tone + (rand() < 0.15 ? 1 : 0)],
        );
      }
    }
    for (let k = 0; k < 1600; k++) {
      ctx.globalAlpha = rand() * 0.42;
      dab(
        rand() * w,
        h - rand() ** 1.8 * 113,
        4 + rand() * 22,
        palette[Math.floor(rand() * 4)],
      );
    }
  }
  ctx.globalAlpha = 1;
  const haze = ctx.createLinearGradient(0, 215, 0, h);
  haze.addColorStop(0, 'rgba(223,237,190,0)');
  haze.addColorStop(0.74, 'rgba(208,226,164,0.26)');
  haze.addColorStop(1, '#899e6c');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);
  // The lowest strip is at eye level when flying up to the hedge. Carry
  // its irregular outline back into the woods beyond the playable boundary.
  for (let row = 0; row < 2; row++) {
    const colours = row
      ? ['#314523', '#40582c', '#59712f', '#73873a']
      : ['#536948', '#657e46', '#869a56', '#afbc6c'];
    for (let x = 0; x < w; x += 8 + rand() * 16) {
      const height = (row ? 22 : 55) + rand() * 38 + 14 * Math.sin(x * 0.038);
      for (let j = 0; j < 36; j++) {
        const t = rand();
        const px = (x + (rand() - 0.5) * (60 - 37 * t) + w) % w;
        const y = h - height * t;
        dab(px, y, 4 + rand() * 10, colours[Math.floor(t * 2.5 + rand() * 1.5)]);
      }
    }
  }
  const soft = document.createElement('canvas');
  soft.width = w;
  soft.height = h;
  soften(canvas, soft.getContext('2d')!);
  const texture = new CanvasTexture(soft);
  texture.colorSpace = SRGBColorSpace;
  const geo = new CylinderGeometry(
    gladeRadius + 9,
    gladeRadius + 9,
    25,
    64,
    1,
    true,
  );
  const mat = new MeshBasicMaterial({
    map: texture,
    side: BackSide,
    fog: false,
    toneMapped: false,
  });
  followSeasons(mat, true);
  const woods = new Mesh(geo, mat);
  woods.position.y = 12.2;
  scene.add(woods);
  return {
    setLight(light: number, glow: number) {
      mat.color.setRGB(
        0.13 + 0.87 * light + 0.16 * glow,
        0.17 + 0.83 * light,
        0.3 + 0.7 * light - 0.12 * glow,
      );
    },
    dispose() {
      scene.remove(woods);
      texture.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

function buildPollenMotes(scene: Scene, gladeRadius: number) {
  const count = 110;
  const rand = mulberry32(777);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * gladeRadius;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = 0.4 + rand() * 3.8;
    positions[i * 3 + 2] = Math.sin(angle) * r;
    phases[i] = rand() * Math.PI * 2;
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));

  const sprite = createMoteTexture();
  const mat = new PointsMaterial({
    map: sprite,
    color: 0xfff4c8,
    size: 0.16,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const points = new Points(geo, mat);
  scene.add(points);

  return {
    setAmount(amount: number) {
      mat.opacity = 0.65 * amount;
      points.visible = amount > 0;
    },
    update(dt: number, time: number) {
      const attr = geo.getAttribute('position') as BufferAttribute;
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const p = phases[i];
        positions[idx] += Math.sin(time * 0.35 + p) * 0.08 * dt;
        positions[idx + 1] += Math.cos(time * 0.55 + p) * 0.05 * dt;
        if (positions[idx + 1] > 4.2) positions[idx + 1] = 0.45;
        if (positions[idx + 1] < 0.35) positions[idx + 1] = 3.8;
      }
      attr.needsUpdate = true;
    },
    dispose() {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
      sprite.dispose();
    },
  };
}

function createMoteTexture(): Texture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not paint pollen mote');

  const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255, 252, 232, 1)');
  grad.addColorStop(0.5, 'rgba(255, 244, 198, 0.5)');
  grad.addColorStop(1, 'rgba(255, 244, 198, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
