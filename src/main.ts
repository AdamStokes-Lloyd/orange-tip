// Entry point: boots the optional Blender glTF asset manifest, starts the
// woodland-edge simulation, and drives the Three.js macro camera, HUD, and audio.

import {
  ACESFilmicToneMapping,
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
import type { FlightEvent } from './game/flight';
import { createGameSimulation, type GameEvent } from './game/simulation';
import { createHud } from './hud';
import { createInput } from './input';
import { quality, readQuality } from './quality';
import { placeStemMarker } from './stemMarker';
import { createWaspVisual, humLevel } from './wasp';
import { createWorld, loadWorldTextures, type WorldTextures } from './world';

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
  const world = createWorld(sim.layout, textures ?? loadWorldTextures());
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
  const input = createInput(canvas, () => {
    if (!flight) follow.toggleOverhead();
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
    flight?.dispose();
    flight = null;
    wasp.setVisible(true);
  }

  function startFlight() {
    flight?.dispose();
    flight = createFlightStage(
      world.scene,
      follow.camera,
      assets,
      sim.species,
      sim.habitat,
      // The same clearing she grew up in, a year on.
      sim.layout.seed,
    );
    flora.dispose();
    flora = createFloraVisuals(world.scene, flight.sim.layout, assets);
    caterpillar.update(0, elapsed, sim.caterpillar, 1);
    wasp.setVisible(false);
    audio.setHum(0, 0);
    input.clearActiveInputs();
    syncInputOverlayState();
  }

  const hud = createHud({
    quality: level,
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
      audio.unlock();
      guideOpen = false;
      startFlight();
      hud.showToast('Spring again. Your wings are dry, so take to the air!', 'info');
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
  hud.sync(sim);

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
          break;
        case 'predator_dodged':
          audio.playPredatorDodged();
          hud.showToast(
            sim.caterpillar.isHidden
              ? 'The wasp moved on — well hidden!'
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
          hud.showToast('Spinning a silk girdle on the stem…', 'good');
          break;
        case 'pupation_complete':
          audio.playPupationComplete();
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
    hud.sync(sim);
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
    hud.syncFlight(rules);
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
      else tickCrawl(dt);
    }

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
