// Naturalist "Field Guide" HUD, title card, mobile Hide button, quick plant
// reference drawer, and Pupation Field Journal summary.

import type { Quality } from './quality';
import type { PredatorSpecies } from './data/species';
import type { StemMarker } from './stemMarker';
import type { GameSimulation } from './game/simulation';

export interface HudCallbacks {
  quality: Quality;
  predator: PredatorSpecies;
  onQualityChange(level: Quality): void;
  onStart(): void;
  onRestart(): void;
  onToggleMute(): boolean;
  onHideHoldChange(held: boolean): void;
  onToggleView(): void;
  onGuideToggle(open: boolean): void;
}

export interface HudController {
  sync(sim: GameSimulation): void;
  /** Shows which view is active, and marks the pupation stem. */
  setView(overhead: boolean, marker: StemMarker | null): void;
  showToast(message: string, tone?: 'info' | 'warn' | 'good'): void;
  dispose(): void;
}

export function createHud(callbacks: HudCallbacks): HudController {
  const { predator } = callbacks;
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
      <span class="hide-btn-title">Hide</span>
      <span id="hide-btn-sub" class="hide-btn-sub">Hold to freeze</span>
    </button>

    <section id="title-overlay" class="overlay">
      <div class="journal-card" data-scrollable="true">
        <p class="eyebrow">UK Butterfly Life Cycle · Woodland Edge</p>
        <h1>Orange-tip</h1>
        <p class="latin">Anthocharis cardamines</p>
        <p class="card-body">
          Crawl through a sunlit spring clearing. Eat <strong>Cuckooflower</strong> (pale lilac)
          and <strong>Garlic Mustard</strong> (white clusters) to grow through five instars,
          duck under ferns or fallen oak leaves when a hunting <strong>${predator.shortName}</strong> hums
          close, and climb the sturdy stem to pupate.
        </p>
        <div class="controls-hint">
          <span><strong>Phone:</strong> Left thumb to crawl · Right button to hide</span>
          <span><strong>Desktop:</strong> WASD / Arrows · Space to hide</span>
          <span><strong>Camera:</strong> View button (C) · Drag the right side to swing</span>
        </div>
        <button id="start-btn" class="primary-btn" type="button">Begin as Caterpillar</button>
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
        <label class="quality-setting">
          Graphics
          <select id="graphics">
            <option value="performance">Performance</option>
            <option value="high">High</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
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
        </ul>
      </div>
    </section>

    <section id="end-overlay" class="overlay hidden">
      <div class="journal-card" data-scrollable="true">
        <p id="end-eyebrow" class="eyebrow">Field Journal</p>
        <h2 id="end-title">Chrysalis Formed</h2>
        <p id="end-fact" class="card-body"></p>
        <dl id="end-stats" class="stats-grid"></dl>
        <button id="restart-btn" class="primary-btn" type="button">Crawl Again</button>
      </div>
    </section>
  `;
  document.body.append(root);

  const graphics = root.querySelector<HTMLSelectElement>('#graphics')!;
  graphics.value = callbacks.quality;
  graphics.addEventListener('change', () => callbacks.onQualityChange(graphics.value as Quality));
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
  const viewBtn = root.querySelector<HTMLButtonElement>('#view-btn')!;
  const stemMarker = root.querySelector<HTMLElement>('#stem-marker')!;
  const guideBtn = root.querySelector<HTMLButtonElement>('#guide-btn')!;
  const closeGuideBtn = root.querySelector<HTMLButtonElement>('#close-guide-btn')!;
  const muteBtn = root.querySelector<HTMLButtonElement>('#mute-btn')!;
  const startBtn = root.querySelector<HTMLButtonElement>('#start-btn')!;
  const restartBtn = root.querySelector<HTMLButtonElement>('#restart-btn')!;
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
  let lastVitality = -1;
  let lastMaxVitality = -1;

  const onStartClick = () => callbacks.onStart();
  const onRestartClick = () => {
    releaseHide();
    setGuideOpen(false);
    endOverlay.classList.add('hidden');
    callbacks.onRestart();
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
    if (event.code === 'Escape' && guideOpen) {
      setGuideOpen(false);
    }
  };
  const onMuteClick = () => {
    const muted = callbacks.onToggleMute();
    muteBtn.textContent = muted ? '×♪' : '♪';
    muteBtn.classList.toggle('muted', muted);
  };

  const onViewClick = () => callbacks.onToggleView();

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
  restartBtn.addEventListener('click', onRestartClick);
  guideBtn.addEventListener('click', onGuideOpen);
  closeGuideBtn.addEventListener('click', onGuideClose);
  muteBtn.addEventListener('click', onMuteClick);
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
    }, 3400);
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

  function showEndCard(sim: GameSimulation, won: boolean) {
    endEyebrow.textContent = won
      ? 'Field Journal · Pupation Complete'
      : 'Field Journal · Close Call';
    endTitle.textContent = won ? 'Chrysalis Formed' : `Caught by a ${predator.shortName}`;
    endFact.textContent = won
      ? sim.species.pupationFact
      : predator.caughtNote;
    restartBtn.textContent = won ? 'Play Again' : 'Try Again';

    const mins = Math.floor(sim.stats.elapsedSeconds / 60);
    const secs = Math.floor(sim.stats.elapsedSeconds % 60);
    const timeLabel = `${mins}:${secs.toString().padStart(2, '0')}`;

    endStats.innerHTML = `
      <div><dt>Instar reached</dt><dd>L${sim.caterpillar.instar} / 5</dd></div>
      <div><dt>Host bites eaten</dt><dd>${sim.stats.hostBitesTaken}</dd></div>
      <div><dt>Strikes dodged</dt><dd>${sim.stats.strikesDodged}</dd></div>
      <div><dt>Time in clearing</dt><dd>${timeLabel}</dd></div>
    `;
    endOverlay.classList.remove('hidden');
  }

  return {
    showToast,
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
    sync(sim) {
      const { phase, caterpillar, predator: hunter } = sim;
      const inPlay = phase === 'playing' || phase === 'ready_to_pupate';

      titleOverlay.classList.toggle('hidden', phase !== 'title');
      topBar.classList.toggle('hidden', !inPlay);
      hideBtn.classList.toggle('hidden', !inPlay);
      viewBtn.classList.toggle('hidden', !inPlay);
      viewBtn.classList.toggle('golden', phase === 'ready_to_pupate' && !overhead);

      if (phase !== lastPhase) {
        lastPhase = phase;
        if (phase === 'complete') showEndCard(sim, true);
        else if (phase === 'caught') showEndCard(sim, false);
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
              : 'Eat Cuckooflower & Garlic Mustard';

      renderVitality(caterpillar.vitality, caterpillar.maxVitality);

      // Update Hide button visual feedback so shelter status is unmistakable.
      hideBtn.classList.toggle('in-shelter', caterpillar.inShelter);
      hideBtn.classList.toggle('is-hidden', caterpillar.isHidden);
      hideBtn.classList.toggle(
        'danger',
        hunter.state === 'warning' && !caterpillar.isHidden,
      );

      if (caterpillar.isHidden) {
        hideBtnSub.textContent = 'Hidden in cover';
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
          statusPill.textContent = `Hidden — stay still until the ${predator.shortName} leaves`;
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
          ? 'Hidden under foliage'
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
    dispose() {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      startBtn.removeEventListener('click', onStartClick);
      restartBtn.removeEventListener('click', onRestartClick);
      guideBtn.removeEventListener('click', onGuideOpen);
      closeGuideBtn.removeEventListener('click', onGuideClose);
      muteBtn.removeEventListener('click', onMuteClick);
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
