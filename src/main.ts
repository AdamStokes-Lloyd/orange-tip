// Entry point: boots the optional Blender glTF asset manifest, starts the
// woodland-edge simulation, and drives the Three.js macro camera, HUD, and audio.

import {
  ACESFilmicToneMapping,
  Mesh,
  type Object3D,
  PCFShadowMap,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { createAssetManager } from './assets/assetManager';
import { createNatureAudio } from './audio';
import { createBootScreen } from './boot';
import { createCaterpillarVisual } from './caterpillar';
import { ORANGE_TIP_SPECIES, WOODLAND_EDGE_HABITAT } from './data/species';
import { createFloraVisuals, type FloraVisuals } from './flora';
import { createFlightStage, type FlightStage } from './flightStage';
import { createFollowCamera } from './followCamera';
import { REGROW_AT, ramp, type SeasonName } from './game/seasons';
import { createFullscreen } from './fullscreen';
import type { FlightEvent } from './game/flight';
import { createGameSimulation, type GameEvent } from './game/simulation';
import { coverOf, WELL_COVERED } from './game/cover';
import { createHud } from './hud';
import { createInput } from './input';
import { quality, readQuality } from './quality';
import { createSeasonsStage, type SeasonsStage } from './seasonsStage';
import { placeStemMarker } from './stemMarker';
import { createVibration } from './vibration';
import { createWaspVisual, humLevel } from './wasp';
import { createWorld, loadWorldTextures, type WorldTextures } from './world';

/** Longest wait for the butterfly models before flying with the plain ones. */
const WINGS_WAIT_MS = 15000;

/** Seconds without food before a small caterpillar counts as lost. */
const LOST_AFTER = 14;

function readLayoutSeed(): number {
  const raw = new URLSearchParams(window.location.search).get('seed');
  if (!raw) return Date.now();
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed >>> 0 : Date.now();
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
  let textures: WorldTextures | null = null;
  const assets = createAssetManager('./models/manifest.json');
  await assets.loadManifest(bootScreen.setProgress, () => {
    textures = loadWorldTextures();
  });

  const sim = createGameSimulation(
    ORANGE_TIP_SPECIES,
    WOODLAND_EDGE_HABITAT,
    readLayoutSeed(),
  );
  const world = createWorld(sim.layout, textures ?? loadWorldTextures(), assets);
  let flora: FloraVisuals = createFloraVisuals(world.scene, sim.layout, assets);
  const caterpillar = createCaterpillarVisual(world.scene, assets);
  const wasp = createWaspVisual(
    world.scene,
    assets,
    sim.species.predator.modelKey,
  );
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
  const audio = createNatureAudio();

  let level = readQuality();
  function applyQuality() {
    const settings = quality[level];
    renderer.shadowMap.enabled = settings.shadowSize > 0;
    world.setQuality(level);
  }
  applyQuality();
  renderer.shadowMap.type = PCFShadowMap;
  renderer.outputColorSpace = SRGBColorSpace;
  // Softens bright sunlit highlights so the warm spring palette stays photographic.
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  let tabHidden = document.hidden;
  let guideOpen = false;

  function syncInputOverlayState() {
    const inPlay = flight
      ? flight.sim.phase === 'waiting' || flight.sim.phase === 'flying'
      : sim.phase === 'playing' || sim.phase === 'ready_to_pupate';
    input.setOverlayActive(!inPlay || guideOpen);
  }

  function endFlight() {
    endSeasons();
    flight?.dispose();
    flight = null;
    wasp.setVisible(true);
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
      sim.pupationStem.side,
      emerging,
      (id, out) => flora.bloomPosition(id, out),
    );
    toWarm.push(...world.scene.children.filter((child) => !before.has(child)));
    const lastYear = flora;
    flora = createFloraVisuals(world.scene, stage.sim.layout, assets);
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
    const before = new Set(world.scene.children);
    seasons = createSeasonsStage(
      world.scene,
      follow.camera,
      sim.pupationStem,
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
    flight?.dispose();
    flight = waiting ?? growNextYear(false);
    if (waiting) {
      const view = waiting.emerge(0, elapsed, 1);
      follow.camera.position.copy(view.eye);
      follow.camera.lookAt(view.look);
    }
    flora.setSeason({ growth: 1, brown: 1, hatched: 1, stir: 0 });
    caterpillar.update(0, elapsed, sim.caterpillar, 1);
    wasp.setVisible(false);
    audio.setHum(0, 0);
    input.clearActiveInputs();
    syncInputOverlayState();
    hud.showToast('Spring again. Your wings are dry, so take to the air!', 'info');
  }

  const vibration = createVibration();
  const fullscreen = createFullscreen(() => hud.syncFullscreen());
  const hud = createHud({
    quality: level,
    fullscreen,
    vibration,
    predator: sim.species.predator,
    onQualityChange(next) {
      level = next;
      applyQuality();
      resize();
      try {
        window.localStorage.setItem('orange-tip.quality', level);
      } catch {
        // The current session still uses the chosen settings.
      }
    },
    onStart() {
      fullscreen.enterOnce();
      audio.unlock();
      sim.start();
      syncInputOverlayState();
      hud.showToast(sim.species.instarNotes[0], 'info');
    },
    onRestart() {
      audio.unlock();
      guideOpen = false;
      endFlight();
      input.clearActiveInputs();
      sim.reset(readLayoutSeed());
      world.rebuildEnvironment(sim.layout);
      flora.dispose();
      flora = createFloraVisuals(world.scene, sim.layout, assets);
      caterpillar.resetTrail(
        sim.caterpillar.x,
        sim.caterpillar.z,
        sim.caterpillar.bodyScale,
      );
      caterpillar.update(0, 0, sim.caterpillar, 0);
      follow.snap(caterpillar, sim.layout.gladeRadius);
      syncInputOverlayState();
      hud.showToast(sim.species.instarNotes[0], 'info');
    },
    onStartFlight() {
      fullscreen.enterOnce();
      audio.unlock();
      guideOpen = false;
      if (wingsReady) return startFlight();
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
      syncHum();
      syncInputOverlayState();
      if (!open) {
        last = performance.now();
      }
    },
  });

  function resize() {
    const width = Math.max(
      1,
      Math.round(window.visualViewport?.width ?? window.innerWidth),
    );
    const height = Math.max(
      1,
      Math.round(window.visualViewport?.height ?? window.innerHeight),
    );
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality[level].pixelRatio));
    renderer.setSize(width, height);
    follow.resize(width, height);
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

  function handleEvents(events: GameEvent[]) {
    for (const event of events) {
      switch (event.type) {
        case 'munch':
          audio.playMunch();
          vibration.play('bite');
          break;
        case 'wrong_plant':
          audio.playWrongPlant();
          hud.showToast(event.note, 'warn');
          break;
        case 'instar_up':
          audio.playInstarUp();
          hud.showToast(event.note, 'good');
          break;
        case 'predator_warning':
          audio.playPredatorWarning();
          vibration.play('wasp');
          break;
        case 'predator_dodged':
          audio.playPredatorDodged();
          hud.showToast(
            sim.caterpillar.isHidden
              ? cover() < WELL_COVERED
                ? 'The wasp moved on — just! Next time, crawl right under.'
                : 'The wasp moved on — well hidden!'
              : 'The wasp missed — keep moving!',
            'good',
          );
          break;
        case 'player_hit':
          audio.playHit();
          if (event.vitalityRemaining > 0) {
            hud.showToast(
              'Close call! Duck under a fern or fallen oak leaf and hold Hide.',
              'warn',
            );
          }
          break;
        case 'pupation_ready':
          audio.playInstarUp();
          hud.showToast(
            'Full size! Tap View to look from above and find the golden stem.',
            'good',
          );
          break;
        case 'pupating_started':
          hud.showToast('Up the stem, to spin a girdle of silk…', 'good');
          break;
        case 'pupation_complete':
          audio.playPupationComplete();
          startSeasons();
          break;
        case 'open_hide_hint':
          hud.showToast(
            'No cover here! Crawl beneath a fern or fallen oak leaf, then hold Hide.',
            'warn',
          );
          break;
        case 'collision':
        case 'game_over':
        case 'plant_finished':
        case 'predator_strike':
          break;
      }
    }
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
          audio.playSip();
          break;
        case 'taken':
          audio.playWrongPlant();
          hud.showToast(event.note, 'info');
          break;
        case 'wrong_plant':
          audio.playWrongPlant();
          hud.showToast(event.note, 'warn');
          break;
        case 'laying':
          hud.showToast('No egg here. This one is yours!', 'good');
          break;
        case 'laid': {
          audio.playEggLaid();
          vibration.play('egg');
          const left = flight!.sim.goals.length;
          if (left > 0) {
            hud.showToast(
              `Egg laid! ${left} more, each on a flower head of its own.`,
              'good',
            );
          }
          break;
        }
        case 'male_near':
          hud.showToast(event.note, 'info');
          break;
        case 'weary':
          audio.playWeary();
          break;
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

  // A hatchling is tiny among the leaves. Once a visit, if it has gone hungry
  // for a while, point out the view from above.
  let hungryFor = 0;
  let viewKnown = false;
  function nudgeView(dt: number) {
    if (follow.isOverhead()) viewKnown = true;
    if (viewKnown || sim.phase !== 'playing' || sim.caterpillar.instar > 2) return;
    hungryFor = sim.caterpillar.isMunching ? 0 : hungryFor + dt;
    if (hungryFor < LOST_AFTER || sim.predator.state === 'warning') return;
    if (sim.predator.state === 'strike') return;
    viewKnown = true;
    hud.nudgeView();
  }

  function syncHum() {
    if (flight) return;
    const inPlay = sim.phase === 'playing' || sim.phase === 'ready_to_pupate';
    const level = inPlay && !guideOpen ? humLevel(sim.predator, sim.caterpillar) : 0;
    // Which side of the screen it is on, so the ear and the eye agree.
    const right = follow.camera.matrixWorld.elements;
    const dx = sim.predator.x - sim.caterpillar.x;
    const dz = sim.predator.z - sim.caterpillar.z;
    const side = (dx * right[0] + dz * right[2]) / Math.max(1.5, Math.hypot(dx, dz));
    audio.setHum(level, side * 0.8);
  }

  function syncBirds() {
    const right = follow.camera.matrixWorld.elements;
    audio.setBirds(
      seasons
        ? { season: seasons.look.season, light: seasons.look.light, yearPassing: true }
        : { season: 'spring', light: 1, yearPassing: false },
      { x: right[0], z: right[2] },
    );
  }

  function tickCrawl(dt: number) {
    const reading = input.read();
    input.toWorldWish(follow.camera, worldWish);

    const events = sim.step(dt, {
      wishX: worldWish.wishX,
      wishZ: worldWish.wishZ,
      hideHeld: reading.hideHeld,
    });
    handleEvents(events);
    syncInputOverlayState();

    const biteTarget = flora.getActiveBiteTarget(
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
    );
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
    wasp.update(sim.predator, elapsed);
    syncHum();
    input.takeSwing(swing);
    follow.swing(swing.turn, swing.tilt);
    follow.update(
      dt,
      elapsed,
      sim.phase,
      caterpillar,
      sim.caterpillar.speed,
      sim.caterpillar.isHiding,
      sim.pupationStem,
      sim.layout.gladeRadius,
    );
    const tilt = follow.getTilt();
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
        : null,
    );
    nudgeView(dt);
    hud.sync(sim, cover());
  }

  function tickSeasons(stage: SeasonsStage, dt: number) {
    warmNext();
    stage.advance(dt);
    const { look } = stage;
    // Swap the eaten plants for next year's while the ground is bare.
    if (!nextFlight && stage.time >= REGROW_AT) nextFlight = growNextYear(true);

    // The wasp of last summer flies on until the first night falls.
    sim.step(dt, { wishX: 0, wishZ: 0, hideHeld: false });
    wasp.update(sim.predator, elapsed);
    if (look.light < 0.1) wasp.setVisible(false);

    world.setSeason(look);
    flora.setSeason({
      growth: look.growth,
      brown: look.brown,
      hatched: ramp(look.emerging, 0.1, 0.24),
      stir: ramp(look.emerging, 0, 0.05) * (1 - ramp(look.emerging, 0.12, 0.3)),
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
      title: look.season[0].toUpperCase() + look.season.slice(1),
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
    });
    handleFlightEvents(events);
    syncInputOverlayState();
    const { sim: rules } = stage;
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
    );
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

    if (!guideOpen) {
      elapsed += dt;
      if (flight) tickFlight(flight, dt);
      else if (seasons) tickSeasons(seasons, dt);
      else tickCrawl(dt);
    }
    syncBirds();

    world.update(
      guideOpen ? 0 : dt,
      elapsed,
      flight ? flight.sim.butterfly : sim.caterpillar,
      caterpillar.groundTrail,
      follow.camera,
    );
    renderer.render(world.scene, follow.camera);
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
