// Entry point: boots the optional Blender glTF asset manifest, starts the
// woodland-edge simulation, and drives the Three.js macro camera, HUD, and audio.

import {
  ACESFilmicToneMapping,
  Mesh,
  type Object3D,
  PCFShadowMap,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createAssetManager } from './assets/assetManager';
import { createBeetleVisual } from './beetle';
import { createNatureAudio } from './audio';
import { createBootScreen } from './boot';
import { createCaterpillarVisual } from './caterpillar';
import { keepInSight } from './clearSight';
import { createCrawlHints } from './crawlHints';
import { createHeldWords } from './heldWords';
import { findLevel, type Level, LEVELS, modelKeys, type Stage } from './data/levels';
import { findPlantSpecies } from './data/species';
import { createWinterNotes, territoryNote, wayToWarmth } from './coastWords';
import { createFenNotes } from './fenWords';
import { createFloraVisuals, type FloraVisuals } from './flora';
import { createFlightStage, type FlightStage } from './flightStage';
import { eggMessage } from './flightWords';
import { createFollowCamera } from './followCamera';
import {
  PLAY_HOUR,
  ramp,
  type SeasonLook,
  type SeasonName,
  WEEKS,
  weeks,
  YEAR,
} from './game/seasons';
import { createFullscreen } from './fullscreen';
import type { FlightEvent } from './game/flight';
import { GLADE_MARGIN } from './game/larva';
import { createGameSimulation, type GameEvent } from './game/simulation';
import type { PlantInstance, WorldLayout } from './game/worldLayout';
import { coverOf, WELL_COVERED } from './game/cover';
import { createHud } from './hud';
import { createInput } from './input';
import { createJournal, printsOf, stageName } from './journal';
import { createNightStage, type NightStage } from './nightStage';
import { createNightNotes } from './nightWords';
import { createPhotoMode } from './photoMode';
import { createPhotoAlbum } from './photos';
import { createProgress, localDay, longDate } from './progress';
import { quality, readQuality } from './quality';
import { seaHeard } from './seaSound';
import { createSeasonsStage, type SeasonsStage } from './seasonsStage';
import { placeStemMarker } from './stemMarker';
import { createVibration } from './vibration';
import type { Obstacle } from './viewfinder';
import { createSpidersVisual } from './spiderVisual';
import { createSwoopBird } from './swoopBird';
import { createWaspVisual, humLevel } from './wasp';
import { createWorld, loadWorldTextures, type WorldTextures } from './world';

/** Longest wait for the butterfly models before flying with the plain ones. */
const WINGS_WAIT_MS = 15000;

/** Seconds without food before a small caterpillar counts as lost. */
const LOST_AFTER = 14;
/** Seconds of calm before the camera is pointed out. */
const PHOTO_NUDGE_AFTER = 5;

function readLayoutSeed(): number {
  const raw = new URLSearchParams(window.location.search).get('seed');
  if (!raw) return Date.now();
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed >>> 0 : Date.now();
}

const progress = createProgress();

/** The level in the address, or else the one played last. */
function readLevel(): Level {
  const asked = new URLSearchParams(window.location.search).get('level');
  return findLevel(asked) ?? findLevel(progress.lastPlayed()) ?? LEVELS[0];
}

const bootScreen = createBootScreen();

async function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  if (!canvas) throw new Error('Missing the #game canvas');

  // Ask for WebGL first. A phone that cannot run the game should say so
  // before it downloads anything.
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });

  // Ask for the floor textures straight after the models. They share the wait,
  // but never hold up a model that play cannot start without.
  const level = readLevel();
  const { words } = level;
  let textures: WorldTextures | null = null;
  const assets = createAssetManager('./models/manifest.json');
  await assets.loadManifest(modelKeys(level), bootScreen.setProgress, () => {
    textures = loadWorldTextures(level.habitat.scenery);
  });

  const sim = createGameSimulation(
    level.species,
    level.habitat,
    readLayoutSeed(),
  );
  const world = createWorld(
    sim.layout,
    textures ?? loadWorldTextures(level.habitat.scenery),
    assets,
    level.habitat.scenery,
  );
  const { pupa } = level.species;
  const { waitMonths } = level.species;
  const wait =
    level.species.wait !== 'weeks' ? YEAR : waitMonths ? weeks(waitMonths, 'spring') : WEEKS;
  const pupaModels = {
    chrysalis: level.species.chrysalisModelKey,
    stem: level.habitat.stemModelKey ?? 'habitat.pupation_stem',
  };
  const growFlora = (layout: WorldLayout, spring = false) =>
    createFloraVisuals(world.scene, layout, assets, pupa, spring, pupaModels);
  let flora: FloraVisuals = growFlora(sim.layout);
  const caterpillar = createCaterpillarVisual(world.scene, assets, level.species);
  let nightStage: NightStage | null = sim.night && createNightStage(world.scene, sim.night);
  const nightNotes = createNightNotes();
  let fenNotes = createFenNotes();
  let winterNotes = createWinterNotes();
  const winterBird = sim.winter && createSwoopBird(world.scene, assets.instantiate(level.species.predator.modelKey));
  const drawHunter = sim.night ? createBeetleVisual : createWaspVisual;
  const hunter = sim.fen
    ? createSpidersVisual(world.scene, assets, sim.species.predator, sim.fen, sim.caterpillar)
    : drawHunter(world.scene, assets, sim.species.predator.modelKey);
  const follow = createFollowCamera();
  /** The winged half of the game, while it is being played. */
  let flight: FlightStage | null = null;
  /** The months in the chrysalis, while they go by. */
  let seasons: SeasonsStage | null = null;
  /** Next spring's butterfly, waiting in the chrysalis until the seasons are over. */
  let nextFlight: FlightStage | null = null;
  let seasonHeard: SeasonName | null = null;
  const input = createInput(canvas, () => {
    if (!flight && !seasons) follow.toggleOverhead();
  });
  const audio = createNatureAudio(level.habitat.scenery);

  let detail = readQuality();
  function applyQuality() {
    const settings = quality[detail];
    renderer.shadowMap.enabled = settings.shadowSize > 0;
    world.setQuality(detail);
  }
  applyQuality();
  renderer.shadowMap.type = PCFShadowMap;
  renderer.outputColorSpace = SRGBColorSpace;
  // Softens bright sunlit highlights so the warm spring palette stays photographic.
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  let tabHidden = document.hidden;
  let guideOpen = false;
  /** The moment is held while the player reads, or looks through the camera. */
  const isPaused = () => guideOpen || journal.isOpen() || photoMode.isOpen();
  function onPauseChange() {
    syncHum();
    if (isPaused()) audio.setScent(0);
    syncInputOverlayState();
    if (!isPaused()) last = performance.now();
  }

  function syncInputOverlayState() {
    const inPlay = flight
      ? flight.sim.phase === 'waiting' || flight.sim.phase === 'flying'
      : sim.phase === 'playing' || sim.phase === 'ready_to_pupate';
    input.setOverlayActive(!inPlay || isPaused());
  }

  function endFlight() {
    world.setSunlight(null);
    world.setSky(null);
    endSeasons();
    audio.setScent(0);
    flight?.dispose();
    flight = null;
    hunter.setVisible(!sim.winter);
  }

  function endSeasons() {
    toWarm.length = 0;
    seasons?.dispose();
    seasons = null;
    nextFlight?.dispose();
    nextFlight = null;
    seasonHeard = null;
    world.setSeason(null);
    hud.showSeason(null);
  }

  /** Next year's clearing, with every plant regrown and the butterfly to fly in it. */
  function growNextYear(emerging: boolean): FlightStage {
    const before = new Set(world.scene.children);
    const stage = createFlightStage(
      world.scene,
      follow.camera,
      assets,
      sim.species,
      sim.habitat,
      // The same clearing she grew up in, a year on.
      sim.layout.seed,
      sim.pupationStem,
      emerging,
      (id, out) => flora.bloomPosition(id, out),
    );
    toWarm.push(...world.scene.children.filter((child) => !before.has(child)));
    const lastYear = flora;
    flora = growFlora(stage.sim.layout, true);
    world.setPlants(stage.sim.layout, true);
    // While last year's plants still hold the shaders that both of them use.
    renderer.compile(world.scene.children.at(-1)!, follow.camera, world.scene);
    lastYear.dispose();
    return stage;
  }

  /**
   * Readies things that are in the scene but not on show yet, so their first
   * appearance does not hold up a frame. One a frame, as several together would.
   */
  const toWarm: Object3D[] = [];
  function warmNext() {
    const next = toWarm.shift();
    if (!next) return;
    renderer.compile(next, follow.camera, world.scene);
    next.traverse((object) => {
      const map = object instanceof Mesh ? object.material.map : null;
      if (map) renderer.initTexture(map);
    });
  }

  function startSeasons() {
    // From here the sun keeps the time of the year.
    world.setSunlight(null);
    world.setSky(null);
    world.setWeather(null);
    audio.setRain(0);
    const before = new Set(world.scene.children);
    seasons = createSeasonsStage(
      world.scene,
      follow.camera,
      sim.pupationStem,
      wait,
    );
    toWarm.push(...world.scene.children.filter((child) => !before.has(child)));
    audio.setHum(0, 0);
    input.clearActiveInputs();
    syncInputOverlayState();
  }

  /** Goes to the air: straight there, or from wherever the seasons have got to. */
  function startFlight() {
    const waiting = nextFlight ?? (seasons ? growNextYear(true) : null);
    nextFlight = null;
    endSeasons();
    world.setSky(null);
    flight?.dispose();
    flight = waiting ?? growNextYear(false);
    if (waiting) {
      const view = waiting.emerge(0, elapsed, 1);
      follow.camera.position.copy(view.eye);
      follow.camera.lookAt(view.look);
    }
    flora.setSeason({ growth: 1, brown: 1, hatched: 1, stir: 0 });
    caterpillar.update(0, elapsed, sim.caterpillar, 1);
    hunter.setVisible(false);
    audio.setHum(0, 0);
    input.clearActiveInputs();
    syncInputOverlayState();
    hud.clearMessages();
    heldWords.forget();
    hud.showOpening(words.takeOff);
  }

  function restart() {
    audio.unlock();
    guideOpen = false;
    endFlight();
    input.clearActiveInputs();
    sim.reset(readLayoutSeed());
    world.rebuildEnvironment(sim.layout);
    flora.dispose();
    flora = growFlora(sim.layout);
    nightStage?.dispose();
    nightStage = sim.night && createNightStage(world.scene, sim.night);
    fenNotes = createFenNotes();
    winterNotes = createWinterNotes();
    crawlHints = createCrawlHints();
    refusals = 0;
    refused = '';
    balks = 0;
    wasInDanger = false;
    heldWords.forget();
    caterpillar.resetTrail(
      sim.caterpillar.x,
      sim.caterpillar.z,
      sim.caterpillar.bodyScale,
    );
    caterpillar.update(0, 0, sim.caterpillar, 0);
    follow.snap(caterpillar, sim.layout.gladeRadius);
    syncInputOverlayState();
    hud.clearMessages();
    hud.showOpening(sim.species.instarNotes[0]);
  }

  const vibration = createVibration();
  const fullscreen = createFullscreen(() => hud.syncFullscreen());
  const hud = createHud({
    level,
    quality: detail,
    fullscreen,
    vibration,
    onQualityChange(next) {
      detail = next;
      applyQuality();
      resize();
      try {
        window.localStorage.setItem('orange-tip.quality', detail);
      } catch {
        // The current session still uses the chosen settings.
      }
    },
    onStart() {
      fullscreen.enterOnce();
      audio.unlock();
      sim.start();
      syncInputOverlayState();
      hud.showOpening(sim.species.instarNotes[0]);
    },
    onRestart: restart,
    onStartFlight() {
      fullscreen.enterOnce();
      audio.unlock();
      guideOpen = false;
      // Flying again waits for nothing: she goes with the wings she has.
      if (wingsReady || flight) return startFlight();
      hud.setFlightWaiting(true);
      const enough = new Promise((resolve) => setTimeout(resolve, WINGS_WAIT_MS));
      void Promise.race([wings, enough]).then(() => {
        hud.setFlightWaiting(false);
        // They may have started as a caterpillar in the meantime.
        if (!flight && sim.phase === 'title') startFlight();
      });
    },
    onSkipSeasons() {
      if (seasons) startFlight();
    },
    onWing(side) {
      input.pressWing(side);
    },
    onEgg() {
      input.pressEgg();
    },
    onToggleMute() {
      const nextMuted = !audio.isMuted();
      audio.setMuted(nextMuted);
      return nextMuted;
    },
    onHideHoldChange(held) {
      input.setExternalHide(held);
    },
    onToggleView() {
      follow.toggleOverhead();
    },
    onGuideToggle(open) {
      guideOpen = open;
      onPauseChange();
    },
    onCamera: openCamera,
    onJournal() {
      const inPlay = flight
        ? flight.sim.phase === 'waiting' || flight.sim.phase === 'flying'
        : sim.phase === 'playing' || sim.phase === 'ready_to_pupate';
      journal.open(inPlay);
      onPauseChange();
    },
  });

  const album = createPhotoAlbum();
  const journal = createJournal({
    level,
    progress,
    album,
    onPlay(next) {
      if (next === level) {
        onPauseChange();
        if (flight || sim.phase !== 'title') restart();
        return;
      }
      progress.setLastPlayed(next.id);
      // A fresh page gives back all the memory this level was using.
      const address = new URL(window.location.href);
      address.searchParams.set('level', next.id);
      address.searchParams.delete('seed');
      window.location.assign(address);
    },
    onClose: onPauseChange,
  });

  const photoMode = createPhotoMode({
    renderer,
    scene: world.scene,
    onShutter: () => audio.playShutter(),
    async onKeep(image) {
      const lasting = await album.keep({ levelId: level.id, stage: stage(), takenOn: localDay(), image });
      hud.showToast(
        lasting
          ? 'In your journal! Tap the book to see it.'
          : 'In your journal, but this browser cannot keep it after you leave.',
        lasting ? 'good' : 'warn',
      );
      hud.nudgeJournal();
    },
    onClose() {
      hud.setAside(false);
      onPauseChange();
    },
  });

  const stage = (): Stage => (flight ? 'adult' : 'caterpillar');

  function openCamera() {
    if (isPaused()) return;
    const now = stage();
    photoMode.open({
      subject: flight ? flight.subject() : caterpillar.subject(),
      eye: follow.camera.position,
      obstacles: obstacles(),
      gladeRadius: (flight?.sim.layout ?? sim.layout).gladeRadius,
      title: level.species.commonName,
      caption: `${stageName(now)}, ${longDate(localDay())}`,
      replaces: !!album.get(level.id, now),
    });
    hud.setAside(true);
    onPauseChange();
  }

  /** What could stand in front of the camera, by its rough outline. */
  function obstacles(): Obstacle[] {
    const { plants, shelters, bushes, pupationStem } = flight?.sim.layout ?? sim.layout;
    return [
      ...plants.map(({ x, z }) => ({ x, z, radius: 0.4, height: 2 })),
      ...shelters.map(({ x, z }) => ({ x, z, radius: 1.1, height: 1.4 })),
      ...bushes.map(({ x, z, scaleXZ }) => ({ x, z, radius: scaleXZ, height: 1.6 })),
      { x: pupationStem.x, z: pupationStem.z, radius: 0.25, height: 2.6 },
    ];
  }

  // Once a visit for each stage, in a quiet moment, and only while the journal
  // still has a gap. Missing it costs nothing.
  const photoAsked = new Set<Stage>();
  let calmFor = 0;
  function nudgePhoto(dt: number, goodMoment: boolean, message: string) {
    const now = stage();
    if (photoAsked.has(now) || album.get(level.id, now)) return;
    calmFor = goodMoment ? calmFor + dt : 0;
    if (calmFor < PHOTO_NUDGE_AFTER) return;
    calmFor = 0;
    photoAsked.add(now);
    hud.nudgePhoto(message);
  }

  function resize() {
    const width = Math.max(
      1,
      Math.round(window.visualViewport?.width ?? window.innerWidth),
    );
    const height = Math.max(
      1,
      Math.round(window.visualViewport?.height ?? window.innerHeight),
    );
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality[detail].pixelRatio));
    renderer.setSize(width, height);
    follow.resize(width, height);
    photoMode.resize();
  }

  resize();
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);

  caterpillar.update(0, 0, sim.caterpillar, 0);
  follow.snap(caterpillar, sim.layout.gladeRadius);
  syncInputOverlayState();
  hud.sync(sim, 0);

  // The silk and the chrysalis are hidden until the end of the crawl. Get them
  // ready now, while the loading screen is still up.
  renderer.compile(world.scene, follow.camera);

  // Nothing flies until the flight, so the title does not wait for butterflies.
  let wingsReady = false;
  const wings = assets.loadLater().then(() => {
    wingsReady = true;
  });

  let last = performance.now();
  let elapsed = 0;
  const worldWish = { wishX: 0, wishZ: 0 };
  const swing = { turn: 0, tilt: 0 };

  document.addEventListener('visibilitychange', () => {
    tabHidden = document.hidden;
    audio.setPaused(tabHidden);
    if (!tabHidden) {
      last = performance.now();
    }
  });

  // The wrong plant: it shakes its head, and the nearest right one sways. The first
  // few times in a life, some words say why. After that the head says enough.
  let crawlHints = createCrawlHints();
  const EXPLAINED = 3;
  let refusals = 0;
  let refused = '';
  let wasInDanger = false;
  /** How much longer it stands still to shake its head (s). */
  let balks = 0;
  const place = new Vector3();

  function refuse({ plantId, plantKind, note }: Extract<GameEvent, { type: 'wrong_plant' }>) {
    // With something after it, there are better things to look at. And if it only
    // rests beside a plant that it has turned down, there is nothing new to say.
    const resting = Math.hypot(worldWish.wishX, worldWish.wishZ) < 0.1;
    if (inDanger() || (resting && plantId === refused)) return;
    refused = plantId;
    audio.playWrongPlant();
    vibration.play('refused');
    caterpillar.shakeHead();
    balks = 0.6;
    refusals += 1;
    const { refusal } = findPlantSpecies(sim.species, plantKind);
    if (refusals <= EXPLAINED) {
      if (refusal) hud.showRefusal(refusal);
      else hud.showToast(note, 'warn');
    }
    const food = nearestFood(plantId);
    if (!food) return;
    flora.beckon(food.id);
    nightStage?.beckon(food.id);
  }

  /** The nearest plant with something left on it. One in the picture may be a little further off. */
  function nearestFood(besides: string) {
    const { x, z } = sim.caterpillar;
    const leafy = sim.night?.stems.filter((stem) => stem.leaves.some((leaf) => leaf.bitesLeft > 0));
    const far = (plant: PlantInstance) => {
      place.set(plant.x, 0.6, plant.z).project(follow.camera);
      const inView = Math.abs(place.x) < 0.9 && Math.abs(place.y) < 0.9 && place.z < 1;
      return Math.hypot(plant.x - x, plant.z - z) + (inView ? 0 : 6);
    };
    return sim.plants
      .filter((plant) => plant.id !== besides && plant.isHost)
      .filter((plant) => (leafy ? leafy.some(({ plantId }) => plantId === plant.id) : plant.bitesRemaining > 0))
      .sort((a, b) => far(a) - far(b))[0];
  }

  const predator = level.species.predator.shortName;
  const heldWords = createHeldWords((text, tone) => hud.showToast(text, tone));

  /** Where to go next has to wait until nothing is after it, and View may be known by then. */
  function tellGrown(text: string) {
    heldWords.keep(text, 'good', () =>
      sim.phase !== 'ready_to_pupate' || follow.isOverhead() ? null : !inDanger(),
    );
  }

  function handleEvents(events: GameEvent[]) {
    for (const event of events) {
      if (sim.night) {
        handleNightEvent(event);
        continue;
      }
      if (sim.fen) {
        handleFenEvent(event);
        continue;
      }
      if (sim.winter) {
        handleWinterEvent(event);
        continue;
      }
      switch (event.type) {
        case 'munch':
          audio.playMunch();
          vibration.play('bite');
          break;
        case 'wrong_plant':
          refuse(event);
          break;
        case 'instar_up':
          audio.playInstarUp();
          vibration.play('grown');
          hud.showToast(event.note, 'good');
          break;
        case 'predator_warning':
          audio.playPredatorWarning();
          vibration.play('wasp');
          break;
        case 'predator_dodged':
          audio.playPredatorDodged();
          if (!sim.caterpillar.isHidden) hud.showToast(`The ${predator} missed — keep moving!`, 'good');
          else {
            // It is still right overhead. Say so once it has lifted clear.
            heldWords.keep(
              cover() < WELL_COVERED
                ? `The ${predator} moved on — just! Next time, crawl right under.`
                : `The ${predator} moved on — well hidden!`,
              'good',
              (waited) =>
                isHunted() || sim.phase === 'caught'
                  ? null
                  : waited > 2.5 || Math.hypot(sim.predator.x - sim.caterpillar.x, sim.predator.z - sim.caterpillar.z) > 2.4,
            );
          }
          break;
        case 'player_hit':
          audio.playHit();
          vibration.play('hit');
          if (event.vitalityRemaining > 0) {
            hud.showToast(
              `Nipped! That cost you a leaf. Duck under ${words.shelter} and hold Hide.`,
              'warn',
            );
          }
          break;
        case 'pupation_ready':
          audio.playInstarUp();
          tellGrown('Full size! Tap View to look from above and find the golden stem.');
          break;
        case 'pupating_started':
          hud.showToast(words.climbing, 'good');
          break;
        case 'pupation_complete':
          audio.playPupationComplete();
          progress.finish(level.id, 'caterpillar');
          startSeasons();
          break;
        case 'open_hide_hint':
          hud.showToast(
            `No cover here! Crawl beneath ${words.shelter}, then hold Hide.`,
            'warn',
          );
          break;
        default:
          break;
      }
    }
  }

  /** The same moments by night, when most of them mean something else. */
  function handleNightEvent(event: GameEvent) {
    switch (event.type) {
      case 'munch':
        audio.playMunch();
        vibration.play('bite');
        break;
      case 'wrong_plant':
        refuse(event);
        break;
      case 'instar_up':
        audio.playInstarUp();
        vibration.play('grown');
        hud.showToast(event.note, 'good');
        break;
      case 'climbing':
        audio.playGrass();
        break;
      case 'let_go':
        audio.playDrop();
        break;
      case 'landed':
        audio.playLanding();
        vibration.play('bite');
        break;
      case 'predator_warning':
      case 'bird_seen':
        audio.playPredatorWarning();
        vibration.play('wasp');
        break;
      case 'bird_missed':
      case 'predator_dodged':
        audio.playPredatorDodged();
        break;
      case 'player_hit':
        audio.playHit();
        vibration.play('hit');
        break;
      case 'pupation_ready':
        audio.playInstarUp();
        break;
      case 'pupating_started':
        hud.showToast(words.climbing, 'good');
        break;
      case 'pupation_complete':
        audio.playPupationComplete();
        progress.finish(level.id, 'caterpillar');
        startSeasons();
        break;
      default:
        break;
    }
    const note = nightNotes.about(event, sim);
    if (note && event.type === 'pupation_ready') tellGrown(note.text);
    else if (note) hud.showToast(note.text, note.tone);
  }

  /** And in the fen, where nothing hides it but keeping still. */
  function handleFenEvent(event: GameEvent) {
    switch (event.type) {
      case 'munch':
        audio.playMunch();
        vibration.play('bite');
        break;
      case 'wrong_plant':
        refuse(event);
        break;
      case 'instar_up':
        audio.playInstarUp();
        vibration.play('grown');
        hud.showToast(event.note, 'good');
        break;
      case 'spider_stirs':
        audio.playStir();
        break;
      case 'predator_warning':
        audio.playPredatorWarning();
        vibration.play('wasp');
        break;
      case 'horn_raised':
        audio.playHorn();
        break;
      case 'horn_worked':
      case 'predator_dodged':
        audio.playPredatorDodged();
        break;
      case 'player_hit':
        audio.playHit();
        vibration.play('hit');
        break;
      case 'pupation_ready':
        audio.playInstarUp();
        break;
      case 'pupating_started':
        hud.showToast(words.climbing, 'good');
        break;
      case 'pupation_complete':
        audio.playPupationComplete();
        progress.finish(level.id, 'caterpillar');
        startSeasons();
        break;
      default:
        break;
    }
    const note = fenNotes.about(event, sim);
    if (note && event.type === 'pupation_ready') tellGrown(note.text);
    else if (note) hud.showToast(note.text, note.tone);
  }

  /** And on the cliff-top, where the cold is the danger first, and then a bird. */
  function handleWinterEvent(event: GameEvent) {
    switch (event.type) {
      case 'munch':
        audio.playMunch();
        vibration.play('bite');
        break;
      case 'wrong_plant':
        refuse(event);
        break;
      case 'instar_up':
        audio.playInstarUp();
        vibration.play('grown');
        hud.showToast(event.note, 'good');
        break;
      case 'season':
        audio.playSeason(event.act);
        break;
      case 'chilled':
        audio.playWeary();
        break;
      case 'frost_coming':
        audio.playPredatorWarning();
        vibration.play('wasp');
        break;
      case 'thaw':
        audio.playPredatorDodged();
        break;
      case 'bird_seen':
        audio.playPredatorWarning();
        vibration.play('wasp');
        break;
      case 'bird_missed':
        audio.playPredatorDodged();
        break;
      case 'player_hit':
        audio.playHit();
        vibration.play('hit');
        break;
      case 'pupation_ready':
        audio.playInstarUp();
        break;
      case 'pupating_started':
        hud.showToast(words.climbing, 'good');
        break;
      case 'pupation_complete':
        audio.playPupationComplete();
        progress.finish(level.id, 'caterpillar');
        startSeasons();
        break;
      default:
        break;
    }
    const note = winterNotes.about(event, sim);
    if (note && event.type === 'pupation_ready') tellGrown(note.text);
    else if (note) hud.showToast(note.text, note.tone);
  }

  /** The season it feels like on the cliff-top now, for the light and the grass. */
  function winterLook(): SeasonLook {
    const { act, autumn, cold, frost } = sim.winter!;
    return {
      season: act, hour: PLAY_HOUR, light: 1, autumn, cold: cold * (0.5 + 0.5 * frost),
      snowfall: 0, snow: 0, flood: 0, growth: 1, brown: 0, emerging: 0,
    };
  }

  function handleFlightEvents(events: FlightEvent[]) {
    for (const event of events) {
      switch (event.type) {
        case 'gust_near':
          audio.playGustNear(event.side === 'left' ? -1 : 1);
          break;
        case 'caught':
          audio.playCatch(event.chain, event.clean);
          vibration.play('wind');
          break;
        case 'flutter':
          audio.playFlutter();
          break;
        case 'landed':
          // It has done what the opening words asked for.
          hud.clearCaption(true);
          audio.playSip();
          break;
        case 'taken':
          audio.playWrongPlant();
          if (flight!.sim.scent) vibration.play('egg');
          hud.showToast(event.note, 'info');
          break;
        case 'wrong_plant':
          audio.playWrongPlant();
          hud.showToast(event.note, 'warn');
          break;
        case 'laying':
          hud.showToast(
            flight!.sim.scent
              ? 'You found her first!'
              : flight!.sim.territory
              ? 'There she is! You found her.'
              : flight!.sim.adult.choosy
                ? 'Tall, and out in the open. Just right!'
                : 'No egg here. This one is yours!',
            'good',
          );
          break;
        case 'laid': {
          audio.playEggLaid();
          vibration.play('egg');
          const { adult, stats } = flight!.sim;
          const left = adult.eggsToLay - stats.eggsLaid;
          if (left > 0) {
            hud.showToast(
              `Egg laid! ${left} more, ${left === 1 ? '' : 'each '}on ${words.eggSite}.`,
              'good',
            );
          } else {
            progress.finish(level.id, 'adult');
            hud.setEndPrints(printsOf(level, album, progress));
          }
          break;
        }
        case 'egg_landed': {
          if (event.where === 'counted') {
            audio.playEggLaid();
            vibration.play('egg');
          } else audio.playWrongPlant();
          const message = eggMessage(event, flight!.sim);
          if (message) hud.showToast(message.text, message.tone);
          break;
        }
        case 'male_near':
          hud.showToast(event.note, 'info');
          break;
        case 'egg_dropped':
        case 'scent_found':
          audio.playSip();
          break;
        case 'weary':
          audio.playWeary();
          break;
        case 'sipped':
          audio.playSip(event.side);
          vibration.play('bite');
          break;
        case 'rain_starts':
          // Not to one that is already down and busy with an egg.
          heldWords.keep('Rain! Flying is hard work now. Land and drink until it stops.', 'info', () => {
            const { weather, butterfly, phase } = flight!.sim;
            return !weather || weather.rain < 0.1 || phase !== 'flying' ? null : butterfly.mode === 'flying';
          });
          break;
        case 'rival_near':
        case 'sparring':
        case 'seen_off':
        case 'heat':
        case 'outflown':
        case 'chilled':
        case 'bumped': {
          if (event.type === 'rival_near') audio.playPredatorWarning();
          else if (event.type === 'sparring') audio.playFlutter();
          else if (event.type === 'seen_off') audio.playEggLaid();
          else if (event.type === 'heat') audio.playInstarUp();
          else if (event.type === 'chilled' || event.type === 'outflown') audio.playWeary();
          else audio.playHit();
          if (event.type === 'sparring' || event.type === 'seen_off') vibration.play('wind');
          if (event.type === 'bumped') vibration.play('hit');
          const note = territoryNote(event, flight!.sim.stats.eggsLaid === 0);
          if (note) hud.showToast(note.text, note.tone);
          break;
        }
        case 'rain_stops':
        case 'scent_lost':
        case 'exhausted':
        case 'missed':
        case 'took_off':
          break;
      }
    }
  }

  /** How much of the caterpillar is under one fern or leaf. */
  function cover() {
    return coverOf(sim.shelters, caterpillar.groundTrail);
  }

  const isHunted = () =>
    sim.predator.state === 'warning' || sim.predator.state === 'strike';

  /** The edge of the place has nothing to show for it. */
  function isPushingOut() {
    const { x, z, bodyRadius } = sim.caterpillar;
    const out = Math.hypot(x, z);
    const outwards = (worldWish.wishX * x + worldWish.wishZ * z) / Math.max(1, out);
    return outwards > 0.3 && out > sim.layout.gladeRadius - GLADE_MARGIN - bodyRadius - 0.1;
  }

  /** By anything at all, and not only by the main hunter. */
  const inDanger = () => {
    const above = (sim.night ?? sim.winter)?.bird.state;
    // It has to be under cover before the frost, or the sunrise.
    const racing = (sim.winter && sim.winter.spell !== 'mild') || sim.night?.clock.dawning;
    return isHunted() || !!racing || above === 'circling' || above === 'diving';
  };

  // A hatchling is tiny among the leaves. Once a visit, if it has gone hungry
  // for a while, point out the view from above.
  let hungryFor = 0;
  let viewKnown = false;
  function nudgeView(dt: number) {
    if (follow.isOverhead()) viewKnown = true;
    if (viewKnown || sim.phase !== 'playing' || sim.caterpillar.instar > 2) return;
    hungryFor = sim.caterpillar.isMunching ? 0 : hungryFor + dt;
    if (hungryFor < LOST_AFTER || isHunted()) return;
    viewKnown = true;
    hud.nudgeView();
  }

  function syncHum() {
    if (flight) return;
    const inPlay = sim.phase === 'playing' || sim.phase === 'ready_to_pupate';
    // It goes quiet once the sun is up, and the birds take over.
    const about = inPlay && !isPaused() && sim.night?.clock.part !== 'day';
    const loudness = about ? humLevel(sim.predator, sim.caterpillar) : 0;
    // Which side of the screen it is on, so the ear and the eye agree.
    const right = follow.camera.matrixWorld.elements;
    const dx = sim.predator.x - sim.caterpillar.x;
    const dz = sim.predator.z - sim.caterpillar.z;
    const side = (dx * right[0] + dz * right[2]) / Math.max(1.5, Math.hypot(dx, dz));
    // A spider makes no sound at all.
    if (sim.fen || sim.winter) return;
    if (sim.night) audio.setRustle(loudness, side * 0.8);
    else audio.setHum(loudness, side * 0.8);
  }

  /** One owl at nightfall, silence, and then every bird at once as it gets light. */
  function nightBirds() {
    if (!sim.night || flight) return null;
    const { sky, dawning, sunUpFor } = sim.night.clock;
    const chorus = dawning ? Math.max(0.25, 1 - sunUpFor / 20) : 0;
    return { season: 'summer' as const, light: sky.light, chorus };
  }

  /** What is on the screen: the game, or the player's own camera. */
  const eyes = () => (photoMode.isOpen() ? photoMode.camera : follow.camera);

  function syncBirds() {
    const right = eyes().matrixWorld.elements;
    audio.setBirds(
      seasons
        ? { season: seasons.look.season, light: seasons.look.light, yearPassing: true }
        : {
            season:
              (flight ? null : sim.winter?.act) ?? level.songs?.[flight ? 'flight' : 'crawl'] ?? 'spring',
            light: 1,
            yearPassing: false,
            ...nightBirds(),
          },
      { x: right[0], z: right[2] },
    );
  }

  /** The sea lies on one side of the cliff-top, and the wind gets up before a frost. */
  function syncCoast() {
    if (level.habitat.scenery !== 'coast') return;
    const { elements } = eyes().matrixWorld;
    const { x, z } = eyes().position;
    const sea = seaHeard(x, z, { x: elements[0], z: elements[2] });
    const high = flight ? Math.min(1, flight.sim.butterfly.y / 7) : 0;
    const cold = !flight && !seasons ? (sim.winter?.frost ?? 0) : 0;
    audio.setCoast(sea.level, sea.side, 0.25 + 0.35 * high + 0.6 * cold);
  }

  function tickCrawl(dt: number) {
    const reading = input.read();
    input.toWorldWish(follow.camera, worldWish);

    balks = inDanger() ? 0 : Math.max(0, balks - dt);
    const pace = balks > 0 ? 0.15 : 1;
    const events = sim.step(dt, {
      wishX: worldWish.wishX * pace,
      wishZ: worldWish.wishZ * pace,
      hideHeld: reading.hideHeld,
      climb: reading.y,
    });
    // The words about plants make way for whatever is said about the danger.
    const danger = inDanger();
    if (danger && !wasInDanger) hud.clearCaption(true);
    wasInDanger = danger;
    handleEvents(events);
    syncInputOverlayState();
    if (sim.caterpillar.isMunching) hud.clearCaption();
    heldWords.step(dt);
    const hint = crawlHints.step(dt, {
      atEdge: isPushingOut(),
      munching: sim.caterpillar.isMunching,
      bites: sim.stats.hostBitesTaken,
      busy: sim.phase !== 'playing' || sim.caterpillar.isHiding || danger,
    });
    if (hint) hud.showRefusal(hint);

    const biteTarget = nightStage
      ? nightStage.biteTarget()
      : flora.getActiveBiteTarget(
          sim.plants,
          sim.caterpillar.munchTargetId,
          sim.caterpillar.x,
          sim.caterpillar.z,
        );
    caterpillar.update(
      dt,
      elapsed,
      sim.caterpillar,
      sim.pupationProgress,
      biteTarget,
      sim.night?.stems,
    );
    nightStage?.update(dt, elapsed, sim.caterpillar, caterpillar.mouth);
    if (sim.night) world.setSky(sim.night.clock.sky);
    if (sim.fen) {
      world.setWeather(sim.fen.weather);
      audio.setRain(sim.fen.weather.rain);
    }
    if (sim.winter) {
      world.setSunlight(sim.winter.light, sim.winter.sun);
      world.setSeason(winterLook());
      winterBird?.update(dt, elapsed, sim.winter.bird, sim.caterpillar);
    }
    flora.update(
      elapsed,
      sim.plants,
      sim.phase === 'ready_to_pupate',
      sim.pupationProgress,
      sim.caterpillar.isMunching ? sim.caterpillar.munchTargetId : null,
      sim.caterpillar.munchProgress,
      caterpillar.mouth,
      caterpillar.position,
      sim.predator,
    );
    // The beetle goes to ground for the day.
    if (sim.night) hunter.setVisible(sim.night.clock.part === 'night');
    if (sim.winter) hunter.setVisible(false);
    hunter.update(sim.predator, elapsed);
    syncHum();
    input.takeSwing(swing);
    follow.swing(swing.turn, swing.tilt);
    follow.update(
      dt,
      elapsed,
      sim.phase,
      caterpillar,
      // Round a stem it turns with every leaf. The view does not.
      sim.night && sim.night.footing !== 'ground' ? 0 : sim.caterpillar.speed,
      sim.caterpillar.isHiding,
      sim.pupationStem,
      sim.layout.gladeRadius,
    );
    const tilt = follow.getTilt();
    const warmer = sim.phase === 'playing' ? wayToWarmth(sim) : null;
    caterpillar.setShowThrough(
      Math.min(1, Math.max(0, tilt - 0.15) / 0.35),
      sim.caterpillar.isHidden,
    );
    hud.setView(
      follow.isOverhead(),
      sim.phase === 'ready_to_pupate' && tilt > 0.5
        ? placeStemMarker(
            follow.camera,
            sim.pupationStem,
            canvas!.clientWidth,
            canvas!.clientHeight,
          )
        : warmer
          ? placeStemMarker(follow.camera, warmer, canvas!.clientWidth, canvas!.clientHeight)
          : null,
      warmer !== null,
    );
    nudgeView(dt);
    nudgePhoto(
      dt,
      sim.phase === 'playing' && sim.caterpillar.instar >= 4 && !isHunted(),
      // In the fen that moult comes half-way, and the new coat is the thing to see.
      sim.fen
        ? 'What fine new colours! Tap the camera for a photo to keep in your journal.'
        : 'Nearly full grown! Tap the camera for a photo to keep in your journal.',
    );
    hud.sync(sim, cover());
  }

  function tickSeasons(stage: SeasonsStage, dt: number) {
    warmNext();
    stage.advance(dt);
    const { look } = stage;
    // Swap the eaten plants for next year's while the ground is bare.
    if (!nextFlight && stage.time >= wait.regrowAt) nextFlight = growNextYear(true);

    // The wasp of last summer flies on until the first night falls.
    sim.step(dt, { wishX: 0, wishZ: 0, hideHeld: false });
    hunter.update(sim.predator, elapsed);
    nightStage?.update(dt, elapsed, sim.caterpillar);
    if (sim.night || sim.winter || look.light < 0.1) hunter.setVisible(false);

    world.setSeason(look);
    flora.setSeason({
      growth: look.growth,
      brown: look.brown,
      hatched: ramp(look.emerging, 0.1, 0.24),
      stir: ramp(look.emerging, 0, 0.05) * (1 - ramp(look.emerging, 0.12, 0.3)),
      ripe: ramp(stage.time, wait.emergeAt - 2.6, wait.emergeAt - 0.4),
    });
    flora.update(
      elapsed,
      nextFlight ? nextFlight.sim.layout.plants : sim.plants,
      false,
      1,
      null,
      0,
    );
    stage.moveCamera(nextFlight?.emerge(dt, elapsed, look.emerging) ?? null);

    if (seasonHeard !== look.season) {
      seasonHeard = look.season;
      audio.playSeason(look.season);
    }
    hud.showSeason({
      title: wait.title(stage.time),
      note: look.emerging > 0.12 ? sim.species.emergenceNote : sim.species.seasonNotes[look.season],
    });
    if (stage.finished) startFlight();
  }

  function tickFlight(stage: FlightStage, dt: number) {
    const reading = input.read();
    // Swinging the view has no use in the air yet. Drop it, or it all arrives at once later.
    input.takeSwing(swing);
    const events = stage.update(dt, elapsed, {
      steerX: reading.x,
      steerY: reading.y,
      press: input.takeWing(),
      drop: input.takeEgg(),
    });
    handleFlightEvents(events);
    heldWords.step(dt);
    syncInputOverlayState();
    nightStage?.sway(dt, elapsed);
    const { sim: rules } = stage;
    // In the air at last, so the words about taking off have done their work.
    const { elapsedSeconds } = rules.stats;
    if (rules.phase === 'flying' && elapsedSeconds > 1.5 && elapsedSeconds < 8) hud.clearCaption();
    flora.update(
      elapsed,
      rules.layout.plants,
      false,
      // Her empty chrysalis is still on the stem.
      1,
      null,
      0,
      undefined,
      undefined,
      rules.gust.active ? rules.gust : undefined,
    );
    const { x, y, z } = rules.butterfly;
    keepInSight(place.set(x, y - 0.25, z));
    hud.setView(
      false,
      rules.hint
        ? placeStemMarker(
            follow.camera,
            rules.hint,
            canvas!.clientWidth,
            canvas!.clientHeight,
          )
        : null,
      rules.drink !== null,
    );
    nudgePhoto(
      dt,
      rules.phase === 'flying' &&
        rules.stats.eggsLaid > 0 &&
        (rules.scatter
          ? rules.adult.eggsToLay - rules.stats.eggsLaid <= rules.scatter.perPatch
          : rules.adult.eggsToLay - rules.stats.eggsLaid === 1),
      words.photo,
    );
    if (rules.weather) {
      world.setWeather(rules.weather);
      audio.setRain(rules.weather.rain);
    }
    if (rules.territory) {
      world.setSunlight(rules.territory.light, rules.territory.sun);
      world.setSeason(null);
    }
    const airborne = rules.phase === 'flying' && !isPaused();
    audio.setScent(airborne ? (rules.scent?.strength ?? 0) : 0);
    hud.syncFlight(rules, sim.phase === 'complete' ? sim.stats : null);
  }

  let drawn = false;
  function frame(now: number) {
    try {
      tick(now);
    } catch (error) {
      // Before the first picture, stop and explain. Afterwards, log and play on.
      if (!drawn) return stopBoot(error);
      console.error(error);
    }
    requestAnimationFrame(frame);
  }

  function tick(now: number) {
    if (tabHidden) return;

    // Cap the step so switching phone apps never flings the caterpillar.
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;

    const paused = isPaused();
    if (!paused) {
      elapsed += dt;
      if (flight) tickFlight(flight, dt);
      else if (seasons) tickSeasons(seasons, dt);
      else tickCrawl(dt);
    }
    syncBirds();
    syncCoast();

    // The journal's model viewer is drawing its own scene. Leave the paused
    // landscape behind it on its last frame instead of rendering both.
    if (journal.isStudying()) return;
    const view = eyes();
    world.update(
      paused ? 0 : dt,
      elapsed,
      flight ? flight.sim.butterfly : sim.caterpillar,
      caterpillar.groundTrail,
      view,
    );
    renderer.render(world.scene, view);
    drawn = true;
    bootScreen.finish();
  }

  requestAnimationFrame(frame);
}

function stopBoot(error: unknown) {
  console.error('[Boot] Orange-tip could not start.', error);
  bootScreen.fail();
}

boot().catch(stopBoot);
