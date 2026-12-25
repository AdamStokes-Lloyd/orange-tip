// Naturalist "Field Guide" HUD, title card, mobile Hide button, quick plant
// reference drawer, and Pupation Field Journal summary.

import type { Quality } from './quality';
import type { FullscreenControl } from './fullscreen';
import type { Vibration } from './vibration';
import type { PredatorSpecies } from './data/species';
import type { StemMarker } from './stemMarker';
import { WELL_COVERED } from './game/cover';
import type { FlightSimulation } from './game/flight';
import type { WingSide } from './game/gusts';
import type { GameSimulation, RunStats } from './game/simulation';

export interface HudCallbacks {
  quality: Quality;
  fullscreen: FullscreenControl;
  vibration: Vibration;
  predator: PredatorSpecies;
  onQualityChange(level: Quality): void;
  onStart(): void;
  onRestart(): void;
  onStartFlight(): void;
  onSkipSeasons(): void;
  onWing(side: WingSide): void;
  onToggleMute(): boolean;
  onHideHoldChange(held: boolean): void;
  onToggleView(): void;
  onGuideToggle(open: boolean): void;
}

export interface HudController {
  /** `cover` is the share of the body under a fern or leaf, from 0 to 1. */
  sync(sim: GameSimulation, cover: number): void;
  /** Takes the place of sync while the butterfly is flying. */
  syncFlight(flight: FlightSimulation, crawl: Readonly<RunStats> | null): void;
  /** The year going by, with nothing to steer. Null puts the captions away. */
  showSeason(caption: { title: string; note: string } | null): void;
  /** Shows which view is active, and marks the pupation stem. */
  setView(overhead: boolean, marker: StemMarker | null): void;
  showToast(message: string, tone?: 'info' | 'warn' | 'good'): void;
  /** Suggests the view from above to a hatchling that seems lost. */
  nudgeView(): void;
  /** The butterflies are still on their way, and the flight starts when they land. */
  setFlightWaiting(waiting: boolean): void;
  /** Call when full screen has been entered or left. */
  syncFullscreen(): void;
  dispose(): void;
}

export function createHud(callbacks: HudCallbacks): HudController {
  const { predator, fullscreen, vibration } = callbacks;
  const root = document.createElement('div');
  root.id = 'hud-root';
  root.innerHTML = `
    <div class="macro-vignette" aria-hidden="true"></div>

    <div id="top-bar" class="top-bar hidden">
      <div class="panel growth-panel">
        <div class="growth-header">
          <span id="instar-badge" class="instar-badge">L1</span>
          <span id="goal-label" class="goal-label">Eat host plants</span>
          <span id="growth-pct" class="growth-pct">0%</span>
        </div>
        <div class="growth-track">
          <div id="growth-fill" class="growth-fill"></div>
        </div>
      </div>

      <div class="right-status">
        <div id="vitality-pips" class="panel vitality-panel" aria-label="Vitality"></div>
        <button id="guide-btn" class="icon-btn" type="button" aria-label="Field guide" title="Field guide">?</button>
        <button id="mute-btn" class="icon-btn" type="button" aria-label="Toggle sound" title="Toggle sound">♪</button>
      </div>
    </div>

    <div id="toast" class="toast hidden" role="status" aria-live="polite"></div>

    <div id="status-pill" class="status-pill hidden"></div>

    <div id="stem-marker" class="stem-marker hidden" aria-hidden="true"></div>

    <button id="view-btn" class="view-btn hidden" type="button" aria-pressed="false" aria-label="View from above" title="View from above (C)">View</button>

    <button id="hide-btn" class="hide-btn hidden" type="button" aria-label="Hide under foliage">
      <svg id="cover-leaf" class="cover-leaf" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 20 C3 10 9 4 20 4 C21 15 14 21 4 20Z" />
        <path class="cover-leaf-fill" d="M4 20 C3 10 9 4 20 4 C21 15 14 21 4 20Z" />
      </svg>
      <span class="hide-btn-title">Hide</span>
      <span id="hide-btn-sub" class="hide-btn-sub">Hold to freeze</span>
    </button>

    <div id="wing-btns" class="wing-btns hidden">
      ${wingButton('left')}
      ${wingButton('right')}
    </div>

    <div id="season" class="season hidden">
      <div id="season-text" class="season-text" aria-live="polite">
        <h2 id="season-title"></h2>
        <p id="season-note"></p>
      </div>
      <button id="skip-seasons-btn" class="skip-seasons-btn" type="button">Skip</button>
    </div>

    <section id="title-overlay" class="overlay">
      <div class="journal-card" data-scrollable="true">
        <p class="eyebrow">UK Butterfly Life Cycle · Woodland Edge</p>
        <h1>Orange-tip</h1>
        <p class="latin">Anthocharis cardamines</p>
        <p class="card-body">
          Crawl through a sunlit spring clearing. Eat <strong>Cuckooflower</strong> (pale lilac)
          and <strong>Garlic Mustard</strong> (white clusters) to grow through five instars,
          duck under ferns or fallen oak leaves when a hunting <strong>${predator.shortName}</strong> hums
          close, and climb the sturdy stem to pupate. Then take wing as a butterfly and lay your eggs.
        </p>
        <div class="controls-hint">${CONTROLS}</div>
        <div class="title-btns">
          <button id="start-btn" class="primary-btn" type="button">Begin as Caterpillar</button>
          <button id="skip-btn" class="secondary-btn" type="button">Try the Butterfly Flight</button>
        </div>
      </div>
    </section>

    <section id="guide-overlay" class="overlay hidden">
      <div class="journal-card guide-card" data-scrollable="true">
        <div class="guide-header">
          <div>
            <p class="eyebrow">Field Guide</p>
            <h2>Spring Woodland Edge</h2>
          </div>
          <button id="close-guide-btn" class="icon-btn" type="button" aria-label="Close field guide">×</button>
        </div>
        <div class="controls-hint">
          ${CONTROLS}
          <span><strong>Energy:</strong> Land on a lilac or white flower to drink</span>
        </div>
        <label class="quality-setting">
          Graphics
          <select id="graphics">
            <option value="performance">Performance</option>
            <option value="high">High</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
        <div id="fullscreen-setting" class="quality-setting hidden">
          <span>Full screen</span>
          <button id="fullscreen-btn" type="button"></button>
        </div>
        <div id="vibration-setting" class="quality-setting hidden">
          <span>Vibration</span>
          <button id="vibration-btn" type="button"></button>
        </div>
        <p id="home-screen-note" class="home-screen-note hidden">
          <strong>Playing on an iPhone?</strong> To hide the address bar, open the Share menu, tap
          <strong>Add to Home Screen</strong>, then start the game from its new icon.
        </p>
        <ul class="guide-list">
          <li>
            <span class="swatch swatch-lilac"></span>
            <div>
              <strong>Cuckooflower</strong> <em>(Cardamine pratensis)</em><br />
              Host plant — pale lilac 4-petalled blooms &amp; seedpods. Crawl close to munch.
            </div>
          </li>
          <li>
            <span class="swatch swatch-white"></span>
            <div>
              <strong>Garlic Mustard</strong> <em>(Alliaria petiolata)</em><br />
              Host plant — white 4-petalled clusters &amp; heart-shaped leaves.
            </div>
          </li>
          <li>
            <span class="swatch swatch-yellow"></span>
            <div>
              <strong>Meadow Buttercup</strong> <em>(Ranunculus acris)</em><br />
              Not a host plant — bright yellow cups. Look elsewhere!
            </div>
          </li>
          <li>
            <span class="swatch swatch-fern"></span>
            <div>
              <strong>Ferns &amp; Fallen Oak Leaves</strong><br />
              Shelter cover — crawl into the dappled shade and hold <strong>Hide</strong> (or <strong>Space</strong>) when the ${predator.shortName} closes in.
            </div>
          </li>
          <li>
            <span class="swatch swatch-wasp"></span>
            <div>
              <strong>${predator.commonName}</strong> <em>(${predator.scientificName})</em><br />
              ${predator.fieldNote} Holding <strong>Hide</strong> beside a host plant’s pods makes you harder to notice, but only cover will shake it off.
            </div>
          </li>
          <li>
            <span class="swatch swatch-chrysalis"></span>
            <div>
              <strong>Chrysalis</strong><br />
              Shaped like a slender thorn and tied to a stem by a silk girdle. It turns from green to brown and waits through winter, about ten months in all.
            </div>
          </li>
          <li>
            <span class="swatch swatch-male"></span>
            <div>
              <strong>Orange-tip, male</strong> <em>(Anthocharis cardamines)</em><br />
              White wings with bright orange tips. Males flutter along the woodland edge looking for females.
            </div>
          </li>
          <li>
            <span class="swatch swatch-female"></span>
            <div>
              <strong>Orange-tip, female</strong><br />
              No orange at all: her wing tips are grey-black. Both sexes are mottled mossy green underneath, which hides them at rest.
            </div>
          </li>
          <li>
            <span class="swatch swatch-egg"></span>
            <div>
              <strong>Eggs</strong><br />
              One to a flower head. They are laid pale and turn orange within days, so an orange egg means the plant is taken.
            </div>
          </li>
        </ul>
      </div>
    </section>

    <section id="end-overlay" class="overlay hidden">
      <div class="journal-card" data-scrollable="true">
        <p id="end-eyebrow" class="eyebrow">Field Journal</p>
        <h2 id="end-title"></h2>
        <p id="end-fact" class="card-body"></p>
        <dl id="end-stats" class="stats-grid"></dl>
        <div class="title-btns">
          <button id="next-btn" class="primary-btn" type="button">Fly as a Butterfly</button>
          <button id="restart-btn" class="secondary-btn" type="button">Crawl Again</button>
        </div>
      </div>
    </section>
  `;
  document.body.append(root);

  const graphics = root.querySelector<HTMLSelectElement>('#graphics')!;
  graphics.value = callbacks.quality;
  graphics.addEventListener('change', () => callbacks.onQualityChange(graphics.value as Quality));
  const fullscreenBtn = root.querySelector<HTMLButtonElement>('#fullscreen-btn')!;
  fullscreenBtn.addEventListener('click', () => fullscreen.toggle());
  root
    .querySelector('#fullscreen-setting')!
    .classList.toggle('hidden', fullscreen.kind !== 'button');
  root
    .querySelector('#home-screen-note')!
    .classList.toggle('hidden', fullscreen.kind !== 'home-screen');
  const syncFullscreen = () => {
    fullscreenBtn.textContent = fullscreen.isOn() ? 'Turn off' : 'Turn on';
  };
  syncFullscreen();
  const vibrationBtn = root.querySelector<HTMLButtonElement>('#vibration-btn')!;
  const syncVibration = () => {
    vibrationBtn.textContent = vibration.isOn() ? 'Turn off' : 'Turn on';
  };
  vibrationBtn.addEventListener('click', () => {
    vibration.toggle();
    syncVibration();
  });
  root
    .querySelector('#vibration-setting')!
    .classList.toggle('hidden', !vibration.available);
  syncVibration();
  const topBar = root.querySelector<HTMLElement>('#top-bar')!;
  const instarBadge = root.querySelector<HTMLElement>('#instar-badge')!;
  const goalLabel = root.querySelector<HTMLElement>('#goal-label')!;
  const growthPct = root.querySelector<HTMLElement>('#growth-pct')!;
  const growthFill = root.querySelector<HTMLElement>('#growth-fill')!;
  const vitalityPips = root.querySelector<HTMLElement>('#vitality-pips')!;
  const toastEl = root.querySelector<HTMLElement>('#toast')!;
  const statusPill = root.querySelector<HTMLElement>('#status-pill')!;
  const hideBtn = root.querySelector<HTMLButtonElement>('#hide-btn')!;
  const hideBtnSub = root.querySelector<HTMLElement>('#hide-btn-sub')!;
  const coverLeaf = root.querySelector<SVGElement>('#cover-leaf')!;
  const viewBtn = root.querySelector<HTMLButtonElement>('#view-btn')!;
  const stemMarker = root.querySelector<HTMLElement>('#stem-marker')!;
  const guideBtn = root.querySelector<HTMLButtonElement>('#guide-btn')!;
  const closeGuideBtn = root.querySelector<HTMLButtonElement>('#close-guide-btn')!;
  const muteBtn = root.querySelector<HTMLButtonElement>('#mute-btn')!;
  const startBtn = root.querySelector<HTMLButtonElement>('#start-btn')!;
  const restartBtn = root.querySelector<HTMLButtonElement>('#restart-btn')!;
  const nextBtn = root.querySelector<HTMLButtonElement>('#next-btn')!;
  const skipBtn = root.querySelector<HTMLButtonElement>('#skip-btn')!;
  const wingBtns = root.querySelector<HTMLElement>('#wing-btns')!;
  const wings = {
    left: root.querySelector<HTMLButtonElement>('#wing-left')!,
    right: root.querySelector<HTMLButtonElement>('#wing-right')!,
  };
  const season = root.querySelector<HTMLElement>('#season')!;
  const seasonText = root.querySelector<HTMLElement>('#season-text')!;
  const seasonTitle = root.querySelector<HTMLElement>('#season-title')!;
  const seasonNote = root.querySelector<HTMLElement>('#season-note')!;
  const skipSeasonsBtn = root.querySelector<HTMLButtonElement>('#skip-seasons-btn')!;
  const titleOverlay = root.querySelector<HTMLElement>('#title-overlay')!;
  const guideOverlay = root.querySelector<HTMLElement>('#guide-overlay')!;
  const endOverlay = root.querySelector<HTMLElement>('#end-overlay')!;
  const endEyebrow = root.querySelector<HTMLElement>('#end-eyebrow')!;
  const endTitle = root.querySelector<HTMLElement>('#end-title')!;
  const endFact = root.querySelector<HTMLElement>('#end-fact')!;
  const endStats = root.querySelector<HTMLElement>('#end-stats')!;

  let toastTimer: number | null = null;
  let hidePointerId: number | null = null;
  let guideOpen = false;
  let lastPhase = '';
  let overhead = false;
  let nudging = false;
  let flying = false;
  /** After a finished flight the first button starts the caterpillar again. */
  let nextGoesToCrawl = false;
  let lastVitality = -1;
  let lastMaxVitality = -1;

  const onStartClick = () => callbacks.onStart();
  const onRestartClick = () => {
    releaseHide();
    setGuideOpen(false);
    endOverlay.classList.add('hidden');
    callbacks.onRestart();
  };
  const onFlightClick = () => {
    setGuideOpen(false);
    endOverlay.classList.add('hidden');
    callbacks.onStartFlight();
  };
  const onNextClick = () => {
    if (nextGoesToCrawl) onRestartClick();
    else onFlightClick();
  };
  const onOtherClick = () => {
    if (nextGoesToCrawl) onFlightClick();
    else onRestartClick();
  };
  const onWingDown = (event: PointerEvent) => {
    const side = event.currentTarget === wings.left ? 'left' : 'right';
    callbacks.onWing(side);
    // Restart the press animation even when it is tapped twice quickly.
    wings[side].classList.remove('pressed');
    void wings[side].offsetWidth;
    wings[side].classList.add('pressed');
    event.preventDefault();
  };
  const setGuideOpen = (open: boolean) => {
    if (guideOpen === open) return;
    guideOpen = open;
    guideOverlay.classList.toggle('hidden', !open);
    if (open) releaseHide();
    callbacks.onGuideToggle(open);
  };
  const onGuideOpen = () => setGuideOpen(true);
  const onGuideClose = () => setGuideOpen(false);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Escape') return;
    if (guideOpen) setGuideOpen(false);
    else if (!season.classList.contains('hidden')) onSkipSeasons();
  };
  const onSkipSeasons = () => callbacks.onSkipSeasons();
  const onMuteClick = () => {
    const muted = callbacks.onToggleMute();
    muteBtn.textContent = muted ? '×♪' : '♪';
    muteBtn.classList.toggle('muted', muted);
  };

  // Browsers send no click for a second finger while the first is on the stick,
  // and that is just when View is wanted. So it answers to the touch itself.
  let viewPressed = false;
  const onViewDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    viewPressed = true;
    callbacks.onToggleView();
  };
  const onViewClick = (event: MouseEvent) => {
    // A keyboard or screen reader clicks without pressing.
    if (event.detail === 0 || !viewPressed) callbacks.onToggleView();
    viewPressed = false;
  };

  const onHidePointerDown = (event: PointerEvent) => {
    if (hidePointerId !== null) return;
    hidePointerId = event.pointerId;
    hideBtn.setPointerCapture(event.pointerId);
    hideBtn.classList.add('pressed');
    callbacks.onHideHoldChange(true);
    event.preventDefault();
  };

  const releaseHide = (event?: PointerEvent) => {
    if (event && event.pointerId !== hidePointerId) return;
    if (hidePointerId === null) return;
    hidePointerId = null;
    hideBtn.classList.remove('pressed');
    callbacks.onHideHoldChange(false);
  };

  const onBlur = () => releaseHide();
  const onVisibilityChange = () => {
    if (document.hidden) releaseHide();
  };

  startBtn.addEventListener('click', onStartClick);
  restartBtn.addEventListener('click', onOtherClick);
  nextBtn.addEventListener('click', onNextClick);
  skipBtn.addEventListener('click', onFlightClick);
  skipSeasonsBtn.addEventListener('click', onSkipSeasons);
  wings.left.addEventListener('pointerdown', onWingDown);
  wings.right.addEventListener('pointerdown', onWingDown);
  guideBtn.addEventListener('click', onGuideOpen);
  closeGuideBtn.addEventListener('click', onGuideClose);
  muteBtn.addEventListener('click', onMuteClick);
  viewBtn.addEventListener('pointerdown', onViewDown);
  viewBtn.addEventListener('click', onViewClick);
  hideBtn.addEventListener('pointerdown', onHidePointerDown);
  hideBtn.addEventListener('pointerup', releaseHide);
  hideBtn.addEventListener('pointercancel', releaseHide);
  hideBtn.addEventListener('lostpointercapture', releaseHide);
  window.addEventListener('blur', onBlur);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function showToast(message: string, tone: 'info' | 'warn' | 'good' = 'info') {
    toastEl.textContent = message;
    toastEl.className = `toast tone-${tone}`;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.add('hidden');
      toastTimer = null;
      // Long notes need longer to read.
    }, Math.max(3400, message.length * 55));
  }

  function renderVitality(current: number, max: number) {
    if (current === lastVitality && max === lastMaxVitality) return;
    lastVitality = current;
    lastMaxVitality = max;
    vitalityPips.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const pip = document.createElement('span');
      pip.className = i < current ? 'pip alive' : 'pip spent';
      pip.setAttribute('aria-hidden', 'true');
      vitalityPips.append(pip);
    }
  }

  function showCaught(sim: GameSimulation) {
    nextGoesToCrawl = false;
    endEyebrow.textContent = 'Field Journal · Close Call';
    endTitle.textContent = `Caught by a ${predator.shortName}`;
    endFact.textContent = predator.caughtNote;
    showEndButtons(null, 'Try Again');
    showEndStats([
      ['Instar reached', `L${sim.caterpillar.instar} / 5`],
      ['Host bites eaten', sim.stats.hostBitesTaken],
      ['Strikes dodged', sim.stats.strikesDodged],
      ['Time in clearing', clockLabel(sim.stats.elapsedSeconds)],
    ]);
  }

  /** The button that carries on goes first, and stands out. */
  function showEndButtons(next: string | null, restart: string) {
    nextBtn.classList.toggle('hidden', next === null);
    if (next) nextBtn.textContent = next;
    restartBtn.textContent = restart;
    restartBtn.className = next === null ? 'primary-btn' : 'secondary-btn';
  }

  function showEndStats(stats: [string, string | number][]) {
    endStats.innerHTML = stats
      .map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)
      .join('');
    endOverlay.classList.remove('hidden');
  }

  function showFlightEnd(flight: FlightSimulation, crawl: Readonly<RunStats> | null) {
    const { stats, adult } = flight;
    const won = flight.phase === 'laid';
    endEyebrow.textContent = won
      ? 'Field Journal · Life Cycle Complete'
      : 'Field Journal · Worn Out';
    endTitle.textContent = won ? 'The Cycle Begins Again' : 'Too Tired to Fly On';
    endFact.textContent = won ? adult.layingFact : adult.exhaustedNote;
    nextGoesToCrawl = won;
    showEndButtons(
      won ? 'Begin Again as a Caterpillar' : 'Fly Again',
      won ? 'Fly Again' : 'Start from the Caterpillar',
    );
    showEndStats([
      ['Eggs laid', `${stats.eggsLaid} / ${adult.eggsToLay}`],
      ['Currents caught', stats.currentsCaught],
      ['Most in a row', stats.bestChain],
      ['Time in the air', clockLabel(stats.elapsedSeconds)],
      // Only when the same life began as a caterpillar.
      ...(crawl
        ? ([
            ['Time as a caterpillar', clockLabel(crawl.elapsedSeconds)],
            ['Wasp strikes dodged', crawl.strikesDodged],
          ] satisfies [string, string | number][])
        : []),
    ]);
  }

  function setPill(text: string | null, tone: 'safe' | 'danger' | 'golden' = 'safe') {
    statusPill.className = text === null ? 'status-pill hidden' : `status-pill ${tone}`;
    if (text !== null) statusPill.textContent = text;
  }

  function setFlying(next: boolean) {
    if (flying === next) return;
    flying = next;
    root.classList.toggle('in-flight', flying);
    wingBtns.classList.toggle('hidden', !flying);
    growthFill.classList.remove('low');
  }

  return {
    showToast,
    syncFullscreen,
    setFlightWaiting(waiting) {
      skipBtn.disabled = waiting;
      skipBtn.textContent = waiting ? 'Fetching the butterflies…' : 'Try the Butterfly Flight';
    },
    nudgeView() {
      nudging = true;
      showToast('Lost among the leaves? Tap View to look from above.');
    },
    setView(nextOverhead, marker) {
      if (nextOverhead !== overhead) {
        overhead = nextOverhead;
        root.classList.toggle('from-above', overhead);
        viewBtn.classList.toggle('active', overhead);
        viewBtn.setAttribute('aria-pressed', String(overhead));
      }
      stemMarker.classList.toggle('hidden', !marker);
      if (marker) {
        stemMarker.classList.toggle('in-view', marker.inView);
        stemMarker.style.transform =
          `translate(${marker.x}px, ${marker.y}px) rotate(${marker.angle}rad)`;
      }
    },
    sync(sim, cover) {
      const { phase, caterpillar, predator: hunter } = sim;
      setFlying(false);
      const inPlay = phase === 'playing' || phase === 'ready_to_pupate';

      titleOverlay.classList.toggle('hidden', phase !== 'title');
      topBar.classList.toggle('hidden', !inPlay);
      hideBtn.classList.toggle('hidden', !inPlay);
      viewBtn.classList.toggle('hidden', !inPlay);
      if (overhead || caterpillar.isMunching || !inPlay) nudging = false;
      viewBtn.classList.toggle('golden', !overhead && (nudging || phase === 'ready_to_pupate'));

      if (phase !== lastPhase) {
        lastPhase = phase;
        if (phase === 'caught') showCaught(sim);
        else endOverlay.classList.add('hidden');
      }

      if (!inPlay) {
        // Release any active Hide touch before hiding the button so pointer state never sticks.
        releaseHide();
        if (guideOpen) setGuideOpen(false);
        statusPill.classList.add('hidden');
        return;
      }

      instarBadge.textContent = `L${caterpillar.instar}`;
      const pct = Math.round(caterpillar.growth);
      growthPct.textContent = `${pct}%`;
      growthFill.style.width = `${pct}%`;
      goalLabel.textContent =
        phase === 'ready_to_pupate'
          ? 'Find the glowing stem to pupate!'
          : caterpillar.isHiding && caterpillar.munchProgress > 0
            ? 'Bite paused…'
            : caterpillar.isMunching
              ? 'Munching host plant…'
              : caterpillar.onEatenPlant
                ? 'All eaten here! Find a fresh plant'
                : 'Eat Cuckooflower & Garlic Mustard';

      renderVitality(caterpillar.vitality, caterpillar.maxVitality);

      // Update Hide button visual feedback so shelter status is unmistakable.
      hideBtn.classList.toggle('in-shelter', caterpillar.inShelter);
      hideBtn.classList.toggle('is-hidden', caterpillar.isHidden);
      hideBtn.classList.toggle(
        'danger',
        hunter.state === 'warning' && !caterpillar.isHidden,
      );

      // The leaf fills from its stem as more of the body goes under.
      const exposed = cover < WELL_COVERED;
      coverLeaf.classList.toggle('some', caterpillar.inShelter || cover > 0);
      coverLeaf.style.setProperty('--cover', `${cover}`);

      if (caterpillar.isHidden) {
        hideBtnSub.textContent = exposed ? 'Partly covered' : 'Hidden in cover';
      } else if (caterpillar.inShelter) {
        hideBtnSub.textContent = 'Under cover · hold!';
      } else if (caterpillar.isBlending) {
        hideBtnSub.textContent = 'Blending in';
      } else {
        hideBtnSub.textContent = 'Hold to freeze';
      }

      // Context-sensitive status pill above bottom edge.
      if (hunter.state === 'warning' || hunter.state === 'strike') {
        statusPill.classList.remove('hidden');
        if (caterpillar.isHidden) {
          statusPill.textContent = exposed
            ? 'Only partly covered. Stay very still!'
            : `Hidden — stay still until the ${predator.shortName} leaves`;
          statusPill.className = 'status-pill safe';
        } else {
          statusPill.textContent = caterpillar.inShelter
            ? 'Under cover — hold Hide now!'
            : `A ${predator.shortName} is closing in! Get under cover!`;
          statusPill.className = 'status-pill danger';
        }
      } else if (phase === 'ready_to_pupate') {
        statusPill.classList.remove('hidden');
        statusPill.textContent = 'Fully grown! Find the golden stem';
        statusPill.className = 'status-pill golden';
      } else if (caterpillar.inShelter) {
        statusPill.classList.remove('hidden');
        statusPill.textContent = caterpillar.isHidden
          ? exposed
            ? 'Partly hidden under foliage'
            : 'Hidden under foliage'
          : 'Under shelter foliage';
        statusPill.className = 'status-pill safe';
      } else if (caterpillar.isBlending) {
        statusPill.classList.remove('hidden');
        statusPill.textContent = 'Still beside the pods: harder to notice';
        statusPill.className = 'status-pill safe';
      } else {
        statusPill.classList.add('hidden');
      }
    },
    showSeason(caption) {
      season.classList.toggle('hidden', !caption);
      if (!caption || seasonNote.textContent === caption.note) return;
      topBar.classList.add('hidden');
      seasonTitle.textContent = caption.title;
      seasonNote.textContent = caption.note;
      // Fade each caption in afresh.
      seasonText.classList.remove('arriving');
      void seasonText.offsetWidth;
      seasonText.classList.add('arriving');
    },
    syncFlight(flight, crawl) {
      const { phase, butterfly, gust, stats, adult } = flight;
      const inPlay = phase === 'waiting' || phase === 'flying';
      setFlying(true);
      releaseHide();
      titleOverlay.classList.add('hidden');
      hideBtn.classList.add('hidden');
      viewBtn.classList.add('hidden');
      topBar.classList.toggle('hidden', !inPlay);
      wingBtns.classList.toggle('hidden', !inPlay);
      if (lastPhase !== `flight-${phase}`) {
        lastPhase = `flight-${phase}`;
        if (inPlay) endOverlay.classList.add('hidden');
        else {
          if (guideOpen) setGuideOpen(false);
          toastEl.classList.add('hidden');
          showFlightEnd(flight, crawl);
        }
      }
      if (!inPlay) {
        setPill(null);
        return;
      }

      const energy = Math.round(butterfly.energy);
      instarBadge.textContent = `Eggs ${stats.eggsLaid}/${adult.eggsToLay}`;
      growthPct.textContent = `Energy ${energy}%`;
      growthFill.style.width = `${energy}%`;
      growthFill.classList.toggle('low', energy < 30);
      goalLabel.textContent =
        butterfly.mode === 'laying'
          ? 'Laying an egg…'
          : butterfly.drinking
            ? 'Drinking nectar…'
            : 'Find plants with no egg';

      for (const side of ['left', 'right'] as const) {
        const coming = gust.active && gust.side === side && butterfly.mode === 'flying';
        wings[side].classList.toggle('coming', coming);
        wings[side].classList.toggle('ripe', coming && gust.ripe);
        wings[side].style.setProperty('--gap', coming ? `${1 - gust.approach}` : '1');
      }

      if (phase === 'waiting') {
        setPill('Push the stick to fly', 'golden');
      } else if (butterfly.weary !== null && butterfly.mode === 'flying') {
        setPill(`Worn out! Land on a flower: ${Math.ceil(butterfly.weary)}`, 'danger');
      } else if (butterfly.mode === 'laying') {
        setPill('Laying a single egg…', 'golden');
      } else if (butterfly.mode !== 'flying') {
        setPill(butterfly.drinking ? 'Drinking nectar' : 'Push the stick to fly on');
      } else if (energy < 30) {
        setPill('Tired: let go above a host plant to drink', 'danger');
      } else if (gust.active && stats.currentsCaught < 3) {
        // Only until the idea is clear. After that the wing itself is enough.
        setPill(
          gust.ripe
            ? `Now! Tap ${gust.side === 'left' ? 'Left' : 'Right'}`
            : `Wind from the ${gust.side}: get ready`,
          gust.ripe ? 'golden' : 'safe',
        );
      } else if (butterfly.glide > 0) {
        setPill(
          butterfly.chain > 1 ? `Riding the wind ×${butterfly.chain}` : 'Riding the wind',
          'golden',
        );
      } else if (flight.inReach && stats.flowersVisited < 4) {
        setPill('Let go of the stick to land', 'golden');
      } else if (stats.flowersVisited < 1) {
        setPill('Fly over a lilac or white flower');
      } else {
        setPill(null);
      }
    },
    dispose() {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      startBtn.removeEventListener('click', onStartClick);
      restartBtn.removeEventListener('click', onOtherClick);
      nextBtn.removeEventListener('click', onNextClick);
      skipBtn.removeEventListener('click', onFlightClick);
      skipSeasonsBtn.removeEventListener('click', onSkipSeasons);
      wings.left.removeEventListener('pointerdown', onWingDown);
      wings.right.removeEventListener('pointerdown', onWingDown);
      guideBtn.removeEventListener('click', onGuideOpen);
      closeGuideBtn.removeEventListener('click', onGuideClose);
      muteBtn.removeEventListener('click', onMuteClick);
      viewBtn.removeEventListener('pointerdown', onViewDown);
      viewBtn.removeEventListener('click', onViewClick);
      hideBtn.removeEventListener('pointerdown', onHidePointerDown);
      hideBtn.removeEventListener('pointerup', releaseHide);
      hideBtn.removeEventListener('pointercancel', releaseHide);
      hideBtn.removeEventListener('lostpointercapture', releaseHide);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      root.remove();
    },
  };
}

/** On the title card, and again in the Field Guide for anyone who missed it. */
const CONTROLS = `
          <span><strong>Phone:</strong> Left thumb moves you · Hold Hide to hide</span>
          <span class="for-keyboard"><strong>Desktop:</strong> WASD / Arrows · Space to hide</span>
          <span><strong>Camera:</strong> View button<span class="for-keyboard"> (C)</span> · Drag the right side to swing</span>
          <span><strong>Flying:</strong> Tap a wing<span class="for-keyboard"> (Q / E)</span> as the wind arrives · Let go to land</span>`;

function clockLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
}

function wingButton(side: WingSide): string {
  const name = side === 'left' ? 'Left' : 'Right';
  const key = side === 'left' ? 'Q' : 'E';
  return `
      <button id="wing-${side}" class="wing-btn ${side}" type="button" aria-label="${name} wing" title="${name} wing (${key})">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d="M8 58 C22 30 52 8 86 8 C100 10 94 40 82 56 C92 66 88 88 66 92 C40 96 16 84 8 58Z" />
        </svg>
        <span>${name}</span>
      </button>`;
}
