// Naturalist "Field Guide" HUD, title card, mobile Hide button, quick plant
// reference drawer, and Pupation Field Journal summary.

import type { Quality } from './quality';
import type { FullscreenControl } from './fullscreen';
import { captionParts, createToasts, type ToastTone } from './toasts';
import type { Vibration, VibrationLevel } from './vibration';
import type { GuideNote, Level } from './data/levels';
import type { SpeciesConfig } from './data/species';
import type { StemMarker } from './stemMarker';
import { WELL_COVERED } from './game/cover';
import { flightStatus, FULL_PATCH, isTired } from './flightWords';
import type { FlightSimulation } from './game/flight';
import type { WingSide } from './game/gusts';
import type { GameSimulation, RunStats } from './game/simulation';
import { winterStatus } from './coastWords';
import { fenStatus } from './fenWords';
import { nightStatus } from './nightWords';

export interface HudCallbacks {
  quality: Quality;
  fullscreen: FullscreenControl;
  vibration: Vibration;
  level: Level;
  onQualityChange(level: Quality): void;
  onStart(): void;
  onRestart(): void;
  onStartFlight(): void;
  onSkipSeasons(): void;
  onWing(side: WingSide): void;
  onEgg(): void;
  onToggleMute(): boolean;
  onHideHoldChange(held: boolean): void;
  onToggleView(): void;
  onCamera(): void;
  onJournal(): void;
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
  setView(overhead: boolean, marker: StemMarker | null, toDrink?: boolean): void;
  showToast(message: string, tone?: ToastTone): void;
  /** How to begin, in a few words over the view. The first sentence stands out. */
  showOpening(words: string): void;
  /** Why it will not eat this, in the same place. */
  showRefusal(words: string): void;
  /**
   * They are doing what the words over the view asked for, so the view can have its
   * place back. With `now`, they go however new they are.
   */
  clearCaption(now?: boolean): void;
  /** Nothing said in one life belongs in the next. */
  clearMessages(): void;
  /** Suggests the view from above to a hatchling that seems lost. */
  nudgeView(): void;
  /** Points out the journal, once there is a new photo in it. */
  nudgeJournal(): void;
  /** Points out the camera, once there is a photo worth taking. */
  nudgePhoto(message: string): void;
  /** Puts every button and message out of sight while the camera is up. */
  setAside(aside: boolean): void;
  /** Shows the player's own photos on the card at the end of a life. */
  setEndPrints(html: string): void;
  /** The butterflies are still on their way, and the flight starts when they land. */
  setFlightWaiting(waiting: boolean): void;
  /** Call when full screen has been entered or left. */
  syncFullscreen(): void;
  dispose(): void;
}

export function createHud(callbacks: HudCallbacks): HudController {
  const { level, fullscreen, vibration } = callbacks;
  const { species, words } = level;
  const { predator } = species;
  const root = document.createElement('div');
  root.id = 'hud-root';
  root.innerHTML = `
    <div class="macro-vignette" aria-hidden="true"></div>
    <div id="frost" class="frost" aria-hidden="true"></div>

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
        <div id="night-dial" class="night-dial hidden" aria-hidden="true"><span></span></div>
        <div id="warmth" class="warmth hidden" role="img" aria-label="Warmth"><i></i><b><span></span></b></div>
      </div>

      <div class="right-status">
        <div id="vitality-pips" class="panel vitality-panel" aria-label="Vitality"></div>
        <button id="guide-btn" class="icon-btn" type="button" aria-label="Field guide" title="Field guide">?</button>
        <button id="mute-btn" class="icon-btn" type="button" aria-label="Toggle sound" title="Toggle sound">♪</button>
        <button id="book-btn" class="icon-btn book-btn journal-btn" type="button" aria-label="Field Journal" title="Field Journal">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 6.6C10 5 7 4.4 3.6 4.6v13.2c3.4-.2 6.4.4 8.4 2 2-1.6 5-2.2 8.4-2V4.6C17 4.4 14 5 12 6.6Zm0 0v13.2" />
          </svg>
        </button>
      </div>
    </div>

    <div id="toast" class="toast hidden" role="status" aria-live="polite"></div>

    <div id="caption" class="caption hidden" role="status" aria-live="polite"></div>

    <div id="status-pill" class="status-pill hidden"></div>

    <div id="stem-marker" class="stem-marker hidden" aria-hidden="true"></div>

    <button id="view-btn" class="view-btn hidden" type="button" aria-pressed="false" aria-label="View from above" title="View from above (C)">View</button>

    <button id="camera-btn" class="camera-btn hidden" type="button" aria-label="Take a photo" title="Take a photo">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.4 6 10 3.8h4L15.6 6H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
        <circle cx="12" cy="12.6" r="3.7" />
      </svg>
    </button>

    <button id="hide-btn" class="hide-btn hidden" type="button" aria-label="Hide under foliage">
      <svg id="cover-leaf" class="cover-leaf" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 20 C3 10 9 4 20 4 C21 15 14 21 4 20Z" />
        <path class="cover-leaf-fill" d="M4 20 C3 10 9 4 20 4 C21 15 14 21 4 20Z" />
      </svg>
      <svg id="horn-mark" class="horn-mark hidden" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21 C12 15 11 13 8 10 C5.6 7.6 4.6 5.4 5.4 3.4 M12 15 C12 13 13 11.6 16 9.4 C18.4 7.6 19.4 5.4 18.6 3.4" />
      </svg>
      <span id="hide-btn-title" class="hide-btn-title">Hide</span>
      <span id="hide-btn-sub" class="hide-btn-sub">Hold to freeze</span>
    </button>

    <div id="wing-btns" class="wing-btns hidden">
      ${wingButton('left')}
      ${wingButton('right')}
    </div>

    <button id="egg-btn" class="egg-btn hidden" type="button" aria-label="Let an egg fall" title="Let an egg fall (Space)">Egg</button>

    <div id="season" class="season hidden">
      <div id="season-text" class="season-text" aria-live="polite">
        <h2 id="season-title"></h2>
        <p id="season-note"></p>
      </div>
      <button id="skip-seasons-btn" class="skip-seasons-btn" type="button">Skip</button>
    </div>

    <section id="title-overlay" class="overlay">
      <div class="journal-card" data-scrollable="true">
        <p class="eyebrow">UK ${level.wings} Life Cycle · ${level.place}</p>
        <h1>${species.commonName}</h1>
        <p class="latin">${species.scientificName}</p>
        <p class="card-body">${level.intro}</p>
        <div class="controls-hint">${controls(species, level.wings)}</div>
        <div class="title-btns">
          <button id="start-btn" class="primary-btn" type="button">Begin as Caterpillar</button>
          <div class="btn-row">
            <button id="skip-btn" class="secondary-btn" type="button">${level.wings} Flight</button>
            <button class="secondary-btn journal-btn" type="button">Field Journal</button>
          </div>
        </div>
      </div>
    </section>

    <section id="guide-overlay" class="overlay hidden">
      <div class="journal-card guide-card" data-scrollable="true">
        <div class="guide-header">
          <div>
            <p class="eyebrow">Field Guide</p>
            <h2>${level.habitat.name}</h2>
          </div>
          <button id="close-guide-btn" class="icon-btn" type="button" aria-label="Close field guide">×</button>
        </div>
        <div class="controls-hint">
          ${controls(species, level.wings)}
          ${
            species.adult.scent
              ? '<span><strong>Scent:</strong> Fly into the wind, along the glowing strands</span>'
              : `<span><strong>Energy:</strong> Land on ${level.flight.flowers} to drink</span>`
          }
          ${
            species.adult.scatter
              ? '<span><strong>Eggs:</strong> Tap Egg<span class="for-keyboard"> (Space)</span> to let one fall. It flies on a little way with you, so let go early</span>'
              : ''
          }
        </div>
        <div class="quality-setting">
          <span>Photos and levels</span>
          <button class="journal-btn" type="button">Open Journal</button>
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
        <label id="vibration-setting" class="quality-setting hidden">
          Vibration
          <select id="vibration">
            <option value="off">Off</option>
            <option value="on">On</option>
            <option value="strong">Strong</option>
          </select>
        </label>
        <p id="vibration-note" class="setting-note hidden">Felt nothing? Try Strong. Check too that your phone is not on silent, and that touch vibration is on in its settings.</p>
        <p id="home-screen-note" class="home-screen-note hidden">
          <strong>Playing on an iPhone?</strong> To hide the address bar, open the Share menu, tap
          <strong>Add to Home Screen</strong>, then start the game from its new icon.
        </p>
        <ul class="guide-list">${level.guide.map(guideLine).join('')}</ul>
      </div>
    </section>

    <section id="end-overlay" class="overlay hidden">
      <div class="journal-card end-card" data-scrollable="true">
        <p id="end-eyebrow" class="eyebrow">Field Journal</p>
        <h2 id="end-title"></h2>
        <p id="end-fact" class="card-body"></p>
        <dl id="end-stats" class="stats-grid"></dl>
        <div id="end-prints" class="prints small"></div>
        <div class="title-btns">
          <button id="next-btn" class="primary-btn" type="button">Fly as a ${level.wings}</button>
          <div class="btn-row">
            <button id="restart-btn" class="secondary-btn" type="button">Crawl Again</button>
            <button class="secondary-btn journal-btn" type="button">Field Journal</button>
          </div>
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
  const vibrationSelect = root.querySelector<HTMLSelectElement>('#vibration')!;
  const vibrationNote = root.querySelector<HTMLElement>('#vibration-note')!;
  vibrationSelect.value = vibration.level();
  vibrationSelect.addEventListener('change', () => {
    vibration.setLevel(vibrationSelect.value as VibrationLevel);
    vibrationNote.classList.toggle('hidden', vibration.level() === 'off');
  });
  root
    .querySelector('#vibration-setting')!
    .classList.toggle('hidden', !vibration.available);
  const topBar = root.querySelector<HTMLElement>('#top-bar')!;
  const instarBadge = root.querySelector<HTMLElement>('#instar-badge')!;
  const goalLabel = root.querySelector<HTMLElement>('#goal-label')!;
  const growthPct = root.querySelector<HTMLElement>('#growth-pct')!;
  const growthFill = root.querySelector<HTMLElement>('#growth-fill')!;
  const vitalityPips = root.querySelector<HTMLElement>('#vitality-pips')!;
  const toastEl = root.querySelector<HTMLElement>('#toast')!;
  const captionEl = root.querySelector<HTMLElement>('#caption')!;
  const statusPill = root.querySelector<HTMLElement>('#status-pill')!;
  const hideBtn = root.querySelector<HTMLButtonElement>('#hide-btn')!;
  const hornMark = root.querySelector<SVGElement>('#horn-mark')!;
  const hideBtnTitle = root.querySelector<HTMLElement>('#hide-btn-title')!;
  const hideBtnSub = root.querySelector<HTMLElement>('#hide-btn-sub')!;
  const nightDial = root.querySelector<HTMLElement>('#night-dial')!;
  const coverLeaf = root.querySelector<SVGElement>('#cover-leaf')!;
  const warmthBar = root.querySelector<HTMLElement>('#warmth')!;
  const frost = root.querySelector<HTMLElement>('#frost')!;
  const viewBtn = root.querySelector<HTMLButtonElement>('#view-btn')!;
  const cameraBtn = root.querySelector<HTMLButtonElement>('#camera-btn')!;
  const bookBtn = root.querySelector<HTMLButtonElement>('#book-btn')!;
  const endPrints = root.querySelector<HTMLElement>('#end-prints')!;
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
  const eggBtn = root.querySelector<HTMLButtonElement>('#egg-btn')!;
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

  let hidePointerId: number | null = null;
  let guideOpen = false;
  let lastPhase = '';
  let overhead = false;
  let pointing = false;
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
  function onEggPress() {
    callbacks.onEgg();
    eggBtn.classList.remove('pressed');
    void eggBtn.offsetWidth;
    eggBtn.classList.add('pressed');
  }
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
  // and that is just when these are wanted. So they answer to the touch itself.
  function onPress(button: HTMLButtonElement, action: () => void) {
    let pressed = false;
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      pressed = true;
      action();
    });
    button.addEventListener('click', (event) => {
      // A keyboard or screen reader clicks without pressing.
      if (event.detail === 0 || !pressed) action();
      pressed = false;
      // Space hides the caterpillar. It must not press this button again.
      if (event.detail !== 0) button.blur();
    });
  }
  function onCameraPress() {
    cameraBtn.classList.remove('golden');
    callbacks.onCamera();
  }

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
  onPress(viewBtn, callbacks.onToggleView);
  onPress(cameraBtn, onCameraPress);
  onPress(eggBtn, onEggPress);
  for (const button of root.querySelectorAll('.journal-btn')) {
    button.addEventListener('click', () => {
      setGuideOpen(false);
      bookBtn.classList.remove('golden');
      callbacks.onJournal();
    });
  }
  hideBtn.addEventListener('pointerdown', onHidePointerDown);
  hideBtn.addEventListener('pointerup', releaseHide);
  hideBtn.addEventListener('pointercancel', releaseHide);
  hideBtn.addEventListener('lostpointercapture', releaseHide);
  window.addEventListener('blur', onBlur);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const toasts = createToasts((toast) => {
    toastEl.classList.toggle('hidden', !toast || !!toast.near);
    captionEl.classList.toggle('hidden', !toast?.near);
    if (!toast) return;
    if (toast.near) return writeCaption(toast.message);
    toastEl.textContent = toast.message;
    toastEl.className = `toast tone-${toast.tone}`;
  });
  const showToast = (message: string, tone?: ToastTone) => toasts.show(message, tone);

  function writeCaption(words: string) {
    const { title, text } = captionParts(words);
    const first = document.createElement('strong');
    first.textContent = title;
    const rest = document.createElement('span');
    for (const { part, picked } of text) {
      const piece = picked ? document.createElement('em') : document.createTextNode(part);
      piece.textContent = part;
      rest.append(piece);
    }
    captionEl.replaceChildren(...(title ? [first, ' ', rest] : [rest]));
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
    const byBird = sim.night?.caughtBy === 'bird';
    const byCold = sim.winter?.caughtBy === 'cold';
    endTitle.textContent = byCold
      ? 'Caught by the Cold'
      : `Caught by a ${byBird ? 'bird' : predator.shortName}`;
    endFact.textContent = byCold
      ? species.winter!.coldNote
      : byBird
        ? species.night!.birdNote
        : predator.caughtNote;
    showEndButtons(null, 'Try Again');
    showEndStats([
      ['Instar reached', `L${sim.caterpillar.instar} / ${species.instarNotes.length}`],
      ['Host bites eaten', sim.stats.hostBitesTaken],
      ['Strikes dodged', sim.stats.strikesDodged],
      sim.night
        ? ['Nights', sim.night.clock.nights]
        : ['Time in clearing', clockLabel(sim.stats.elapsedSeconds)],
    ]);
    // Time to see what happened first.
    endOverlay.classList.add('in-a-moment');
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
    endOverlay.classList.remove('hidden', 'in-a-moment');
  }

  function showFlightEnd(flight: FlightSimulation, crawl: Readonly<RunStats> | null) {
    const { stats, adult } = flight;
    const won = flight.phase === 'laid';
    endEyebrow.textContent = won
      ? 'Field Journal · Life Cycle Complete'
      : 'Field Journal · Worn Out';
    endTitle.textContent = won ? level.flight.wonTitle : 'Too Tired to Fly On';
    endFact.textContent = won ? adult.layingFact : adult.exhaustedNote;
    nextGoesToCrawl = won;
    showEndButtons(
      won ? 'Begin Again as a Caterpillar' : 'Fly Again',
      won ? 'Fly Again' : 'Start from the Caterpillar',
    );
    showEndStats([
      flight.territory
        ? [level.flight.counted, `${flight.territory.seenOff} / ${adult.territory!.rivals}`]
        : [level.flight.counted, `${stats.eggsLaid} / ${adult.eggsToLay}`],
      ['Currents caught', stats.currentsCaught],
      ['Most in a row', stats.bestChain],
      ['Time in the air', clockLabel(stats.elapsedSeconds)],
      // Only when the same life began as a caterpillar.
      ...(crawl
        ? ([
            ['Time as a caterpillar', clockLabel(crawl.elapsedSeconds)],
            ['Strikes dodged', crawl.strikesDodged],
          ] satisfies [string, string | number][])
        : []),
    ]);
  }

  function setPill(text: string | null, tone: 'safe' | 'danger' | 'golden' = 'safe') {
    statusPill.className = text === null ? 'status-pill hidden' : `status-pill ${tone}`;
    // What is out of sight has an arrow pointing to it, and not a circle round it.
    if (text !== null) statusPill.textContent = pointing ? text.replace('the circle', 'the arrow') : text;
  }

  function syncNight(sim: GameSimulation) {
    const { clock } = sim.night!;
    const status = nightStatus(sim);
    goalLabel.textContent = status.goal;
    hideBtnTitle.textContent = status.hide.title;
    hideBtnSub.textContent = status.hide.note;
    hideBtn.classList.toggle('lets-go', status.hide.title !== 'Hide');
    setPill(status.pill?.text ?? null, status.pill?.tone);
    // The moon crosses to where the sun will come up, and goes back while it sleeps.
    nightDial.classList.toggle('day', clock.part === 'day');
    nightDial.classList.toggle('dawning', clock.dawning);
    nightDial.style.setProperty('--passed', `${clock.part === 'asleep' ? clock.sky.moon : clock.passed}`);
  }

  /** How warm it is, and whether the sun is on it now. Null where that does not matter. */
  function setWarmth(state: Readonly<{ warmth: number; sun: number }> | null) {
    warmthBar.classList.toggle('hidden', !state);
    root.classList.toggle('with-warmth', !!state);
    const warmth = state?.warmth ?? 100;
    warmthBar.style.setProperty('--warmth', `${warmth}%`);
    warmthBar.classList.toggle('low', warmth < 30);
    warmthBar.classList.toggle('sunny', !!state && state.sun > 0.5);
    frost.style.opacity = `${Math.max(0, Math.min(1, (36 - warmth) / 36))}`;
  }

  function syncWinter(sim: GameSimulation) {
    const status = winterStatus(sim);
    goalLabel.textContent = status.goal;
    hideBtnSub.textContent = status.hide;
    hideBtn.classList.toggle('is-hidden', sim.caterpillar.isHidden || sim.caterpillar.isBlending);
    hideBtn.classList.toggle('danger', status.pill?.tone === 'danger' && sim.winter!.bird.state !== 'away');
    setPill(status.pill?.text ?? null, status.pill?.tone);
  }

  function syncFen(sim: GameSimulation) {
    const { goal, button, pill } = fenStatus(sim);
    const { grown } = sim.fen!.horn;
    goalLabel.textContent = goal;
    hideBtnTitle.textContent = button.title;
    hideBtnSub.textContent = button.note;
    hornMark.classList.toggle('hidden', !grown);
    coverLeaf.classList.toggle('hidden', grown);
    hideBtn.classList.toggle('has-horn', grown);
    hideBtn.classList.toggle('danger', button.look === 'now');
    hideBtn.classList.toggle('is-hidden', button.look === 'out' || sim.caterpillar.isBlending);
    hideBtn.classList.toggle('resting', button.look === 'resting');
    hideBtn.style.setProperty('--rested', `${button.rested}`);
    setPill(pill?.text ?? null, pill?.tone);
  }

  function setFlying(next: boolean) {
    if (flying === next) return;
    flying = next;
    root.classList.toggle('in-flight', flying);
    wingBtns.classList.toggle('hidden', !flying);
    if (!flying) eggBtn.classList.add('hidden');
    growthFill.classList.remove('low');
  }

  return {
    showToast,
    showOpening: (words) => toasts.show(words, 'info', { near: true, stay: 6500, hold: 3500 }),
    clearCaption: (now = false) => toasts.drop(({ near, tone }, age) => !!near && (now || tone === 'warn' || age > 2500)),
    clearMessages: () => toasts.drop(() => true),
    showRefusal: (words) => toasts.show(words, 'warn', { near: true, stay: 3000 }),
    syncFullscreen,
    setFlightWaiting(waiting) {
      skipBtn.disabled = waiting;
      skipBtn.textContent = waiting ? 'Fetching…' : `${level.wings} Flight`;
    },
    nudgeView() {
      nudging = true;
      showToast('Lost among the leaves? Tap View to look from above.');
    },
    nudgeJournal() {
      bookBtn.classList.add('golden');
    },
    nudgePhoto(message) {
      cameraBtn.classList.add('golden');
      showToast(message);
    },
    setAside(aside) {
      root.classList.toggle('aside', aside);
    },
    setEndPrints(html) {
      endPrints.innerHTML = html;
    },
    setView(nextOverhead, marker, toDrink = false) {
      if (nextOverhead !== overhead) {
        overhead = nextOverhead;
        // Now they know where View is.
        if (overhead) toasts.drop(({ message }) => message.includes('ap View'));
        root.classList.toggle('from-above', overhead);
        viewBtn.classList.toggle('active', overhead);
        viewBtn.setAttribute('aria-pressed', String(overhead));
      }
      stemMarker.classList.toggle('hidden', !marker);
      pointing = !!marker && !marker.inView;
      if (marker) {
        stemMarker.classList.toggle('in-view', marker.inView);
        stemMarker.classList.toggle('to-drink', toDrink);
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
      cameraBtn.classList.toggle('hidden', !inPlay);
      if (overhead || caterpillar.isMunching || !inPlay) nudging = false;
      // Finding the stem can wait until nothing is after it.
      const chased = hunter.state === 'warning' || hunter.state === 'strike';
      viewBtn.classList.toggle('golden', !overhead && (nudging || (phase === 'ready_to_pupate' && !chased)));

      if (phase !== lastPhase) {
        lastPhase = phase;
        if (phase === 'caught') {
          toasts.drop(() => true);
          showCaught(sim);
        }
        else endOverlay.classList.add('hidden');
      }

      setWarmth(inPlay ? sim.winter : null);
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
                : `Eat ${words.food}`;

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

      nightDial.classList.toggle('hidden', !sim.night);
      root.classList.toggle('by-night', !!sim.night);
      if (sim.night) {
        syncNight(sim);
        return;
      }
      if (sim.fen) {
        syncFen(sim);
        return;
      }
      if (sim.winter) {
        syncWinter(sim);
        return;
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
        statusPill.textContent = `Still beside ${words.blend}: harder to notice`;
        statusPill.className = 'status-pill safe';
      } else {
        statusPill.classList.add('hidden');
      }
    },
    showSeason(caption) {
      season.classList.toggle('hidden', !caption);
      if (!caption) return;
      setWarmth(null);
      seasonTitle.textContent = caption.title;
      if (seasonNote.textContent === caption.note) return;
      topBar.classList.add('hidden');
      cameraBtn.classList.add('hidden');
      seasonNote.textContent = caption.note;
      // Fade each caption in afresh.
      seasonText.classList.remove('arriving');
      void seasonText.offsetWidth;
      seasonText.classList.add('arriving');
    },
    syncFlight(flight, crawl) {
      const { phase, butterfly, gust, scatter, territory } = flight;
      const inPlay = phase === 'waiting' || phase === 'flying';
      setWarmth(inPlay && territory?.act === 'cool' ? territory : null);
      setFlying(true);
      nightDial.classList.add('hidden');
      root.classList.remove('by-night');
      releaseHide();
      titleOverlay.classList.add('hidden');
      hideBtn.classList.add('hidden');
      viewBtn.classList.add('hidden');
      topBar.classList.toggle('hidden', !inPlay);
      wingBtns.classList.toggle('hidden', !inPlay);
      eggBtn.classList.toggle('hidden', !inPlay || !scatter);
      root.classList.toggle('with-eggs', scatter !== null);
      cameraBtn.classList.toggle('hidden', !inPlay);
      if (lastPhase !== `flight-${phase}`) {
        lastPhase = `flight-${phase}`;
        if (inPlay) endOverlay.classList.add('hidden');
        else {
          if (guideOpen) setGuideOpen(false);
          toasts.drop(() => true);
          showFlightEnd(flight, crawl);
        }
      }
      if (!inPlay) {
        setPill(null);
        return;
      }

      const status = flightStatus(flight, level.flight);
      instarBadge.textContent = status.badge;
      growthPct.textContent = status.meter;
      growthFill.style.width = `${Math.round(butterfly.energy)}%`;
      growthFill.classList.toggle('low', isTired(flight));
      goalLabel.textContent = status.goal;

      for (const side of ['left', 'right'] as const) {
        const coming = gust.active && gust.side === side && butterfly.mode === 'flying';
        wings[side].classList.toggle('coming', coming);
        wings[side].classList.toggle('ripe', coming && gust.ripe);
        wings[side].style.setProperty('--gap', coming ? `${1 - gust.approach}` : '1');
      }

      eggBtn.classList.toggle('ripe', scatter?.over != null);
      if (scatter?.over && scatter.over.eggs < scatter.perPatch) {
        toasts.drop(({ message }) => message.startsWith(FULL_PATCH));
      }

      setPill(status.pill?.text ?? null, status.pill?.tone);
    },
    dispose() {
      toasts.dispose();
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
const controls = ({ night, horn, winter }: SpeciesConfig, wings: string) => `
          <span><strong>Phone:</strong> Left thumb moves you · Hold Hide to ${horn ? 'lie still' : 'hide'}</span>
          <span class="for-keyboard"><strong>Desktop:</strong> WASD / Arrows · Space to hide</span>${
            night
              ? `
          <span><strong>Climbing:</strong> Stick up to climb · Hide lets go</span>`
              : horn
                ? `
          <span><strong>Later:</strong> Hide becomes Horn · Tap it as a spider pounces</span>`
                : winter
                  ? `
          <span><strong>Warmth:</strong> Stay in the sun · Curl up in a tussock without it</span>`
                  : ''
          }
          <span><strong>Looking:</strong> View button<span class="for-keyboard"> (C)</span> · Drag the right side to swing</span>
          <span><strong>Flying:</strong> Tap a wing<span class="for-keyboard"> (Q / E)</span> as the wind arrives · Let go to land</span>
          <span><strong>Photos:</strong> Camera button · Caterpillar and ${wings.toLowerCase()}</span>`;

function guideLine({ swatch, name, scientificName, text }: GuideNote): string {
  return `
          <li>
            <span class="swatch swatch-${swatch}"></span>
            <div>
              <strong>${name}</strong>${scientificName ? ` <em>(${scientificName})</em>` : ''}<br />
              ${text}
            </div>
          </li>`;
}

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
