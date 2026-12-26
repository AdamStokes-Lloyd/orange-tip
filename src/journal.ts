// The Field Journal: a page for every species, with the player's own two photos
// of it. It is also where a level is chosen.

import { LEVELS, UPCOMING_LEVELS, type Level, type Stage } from './data/levels';
import type { Photo, PhotoAlbum } from './photos';
import { longDate, type Progress } from './progress';
import { openWallStudy } from './wallStudy';

export interface Journal {
  isOpen(): boolean;
  isStudying(): boolean;
  /** `carryOn` is true when there is a game to go back to. */
  open(carryOn: boolean): void;
  close(): void;
}

export interface JournalOptions {
  level: Level;
  progress: Progress;
  album: PhotoAlbum;
  onPlay(level: Level): void;
  onClose(): void;
}

const STAGES: readonly { stage: Stage; name: string; done: string }[] = [
  { stage: 'caterpillar', name: 'Caterpillar', done: 'Grown' },
  { stage: 'adult', name: 'Adult', done: '' },
];

export function stageName(stage: Stage): string {
  return STAGES.find((entry) => entry.stage === stage)!.name;
}

/** Both photos of a species side by side, with a gap for any still to be taken. */
export function printsOf(level: Level, album: PhotoAlbum, progress: Progress): string {
  return STAGES.map(({ stage, name, done: grown }) => {
    const done = grown || level.flight.done;
    const photo = album.get(level.id, stage);
    const picture = photo
      ? `<button class="print-open" type="button" data-photo="${stage}" aria-label="Look at this photo">
           <img src="${album.address(photo)}" alt="${level.species.commonName}, ${name.toLowerCase()}" />
         </button>`
      : '<span class="print-empty">No photo yet</span>';
    const finished = progress.of(level.id)[stage];
    const mark = finished
      ? `<span class="print-done" title="${done} on ${longDate(finished)}">✓ ${done}</span>`
      : '';
    return `<figure class="print">${picture}<figcaption><strong>${name}</strong>${mark}</figcaption></figure>`;
  }).join('');
}

export function createJournal(options: JournalOptions): Journal {
  const { progress, album } = options;
  const root = document.createElement('section');
  root.id = 'journal';
  root.className = 'overlay journal hidden';
  root.innerHTML = `
    <div class="journal-card guide-card" data-scrollable="true">
      <div class="guide-header">
        <div>
          <p class="eyebrow">Field Journal</p>
          <h2>Your Species</h2>
        </div>
        <button id="journal-close" class="icon-btn" type="button" aria-label="Close the journal">×</button>
      </div>
      <p id="journal-count" class="journal-count"></p>
      <ul id="journal-pages" class="journal-pages"></ul>
      <p class="journal-kept">Your journal is kept in this browser, on this device. Open a photo to save or share it.</p>
    </div>
    <div id="journal-photo" class="overlay hidden">
      <div class="journal-card print-card" data-scrollable="true">
        <figure class="print big">
          <img id="journal-image" alt="" />
          <figcaption><strong id="journal-title"></strong><span id="journal-caption"></span></figcaption>
        </figure>
        <div class="title-btns">
          <button id="journal-save" class="primary-btn" type="button">Save to Device</button>
          <div class="btn-row">
            <button id="journal-share" class="secondary-btn" type="button">Share</button>
            <button id="journal-back" class="secondary-btn" type="button">Back</button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.append(root);

  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const pages = find<HTMLElement>('#journal-pages');
  const large = find<HTMLElement>('#journal-photo');
  let open = false;
  let carryOn = false;
  let copy: Promise<File> | null = null;
  let study: (() => void) | undefined;

  function closeStudy() {
    study?.();
    study = undefined;
    pages.closest<HTMLElement>('.journal-card')!.inert = false;
    pages.querySelector<HTMLButtonElement>('[data-study]')?.focus();
  }

  function draw() {
    const stages = LEVELS.flatMap((level) => STAGES.map(({ stage }) => ({ level, stage })));
    const lives = LEVELS.filter((level) => progress.of(level.id).adult).length;
    const photos = stages.filter(({ level, stage }) => album.get(level.id, stage)).length;
    find('#journal-count').textContent =
      `${lives} of ${LEVELS.length} life cycles complete · ${photos} of ${stages.length} photos`;
    pages.innerHTML =
      LEVELS.map((level) => {
        const { species } = level;
        const here = level === options.level && carryOn;
        const note = progress.of(level.id).adult
          ? `<p class="journal-note">${level.journalNote}</p>`
          : '';
        return `
        <li data-level="${level.id}">
          <div class="species-head">
            <span class="species-number">${level.number}</span>
            <div>
              <h3>${species.commonName}</h3>
              <p><em>${species.scientificName}</em> · ${level.place}</p>
            </div>
            <button class="play-btn" type="button" data-play="${level.id}">${here ? 'Carry On' : 'Play'}</button>
          </div>
          <div class="prints">${printsOf(level, album, progress)}</div>
          ${note}
          ${level.study
            ? `<button type="button" class="secondary-btn study-btn" data-study="${level.number}">Look at the models</button>`
            : ''}
        </li>`;
      }).join('') +
      UPCOMING_LEVELS.map(
        (level) => `
        <li class="upcoming">
          <div class="species-head">
            <span class="species-number">${level.number}</span>
            <div>
              <h3>${level.commonName}</h3>
              <p><em>${level.scientificName}</em> · ${level.place}</p>
            </div>
            ${level.preview
              ? `<button type="button" class="play-btn" data-study="${level.number}">Preview</button>`
              : '<span class="upcoming-mark">Still to come</span>'}
          </div>
        </li>`,
      ).join('');
  }

  function close() {
    if (!open) return;
    if (study) closeStudy();
    open = false;
    root.classList.add('hidden');
    large.classList.add('hidden');
    options.onClose();
  }

  function enlarge(level: Level, photo: Photo) {
    const image = find<HTMLImageElement>('#journal-image');
    const caption = `${stageName(photo.stage)}, ${longDate(photo.takenOn)}`;
    image.src = album.address(photo);
    image.alt = `${level.species.commonName}, ${caption}`;
    find('#journal-title').textContent = level.species.commonName;
    find('#journal-caption').textContent = caption;
    large.classList.remove('hidden');
    // Made now, because phones only open their share sheet straight after a tap.
    copy = makePostcard(level, photo);
    const share = find('#journal-share');
    share.classList.add('hidden');
    copy.then((file) => share.classList.toggle('hidden', !canShare(file)), () => {});
  }

  /** `give` may return a line to put under the photo. */
  async function handOver(give: (file: File) => Promise<void> | string) {
    try {
      const said = copy && (await give(await copy));
      if (said) find('#journal-caption').textContent = said;
    } catch (error) {
      // Closing the share sheet is a choice, not a fault.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.warn('[Journal] Could not hand over a copy.', error);
      find('#journal-caption').textContent = 'That did not work. Hold a finger on the photo to save it.';
    }
  }

  pages.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (button?.dataset.study) {
      const number = Number(button.dataset.study);
      const models =
        LEVELS.find((l) => l.number === number)?.study ??
        UPCOMING_LEVELS.find((l) => l.number === number)?.preview;
      if (models && !study) {
        pages.closest<HTMLElement>('.journal-card')!.inert = true;
        study = openWallStudy(root, models, closeStudy);
      }
      return;
    }
    const level = LEVELS.find(({ id }) => id === button?.closest('li')?.dataset.level);
    if (!button || !level) return;
    if (button.dataset.play) {
      if (level === options.level && carryOn) return close();
      open = false;
      root.classList.add('hidden');
      return options.onPlay(level);
    }
    const photo = album.get(level.id, button.dataset.photo as Stage);
    if (photo) enlarge(level, photo);
  });
  find('#journal-close').addEventListener('click', close);
  find('#journal-back').addEventListener('click', () => large.classList.add('hidden'));
  find('#journal-save').addEventListener('click', () => void handOver(download));
  find('#journal-share').addEventListener(
    'click',
    () => void handOver((file) => navigator.share({ files: [file] })),
  );
  window.addEventListener('keydown', (event) => {
    if (!open || event.code !== 'Escape') return;
    if (study) return closeStudy();
    if (large.classList.contains('hidden')) close();
    else large.classList.add('hidden');
  });

  return {
    isOpen: () => open,
    isStudying: () => !!study,
    close,
    open(canCarryOn) {
      open = true;
      carryOn = canCarryOn;
      draw();
      root.classList.remove('hidden');
      root.querySelector('.journal-card')!.scrollTop = 0;
      void album.ready.then(() => {
        if (open) draw();
      });
    },
  };
}

/** The photo on a card, with its name and date written underneath. */
async function makePostcard(level: Level, photo: Photo): Promise<File> {
  const picture = await loadPicture(photo.image);
  const edge = 44;
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size + 126;
  const paint = canvas.getContext('2d');
  if (!paint) throw new Error('Could not draw the card');
  paint.fillStyle = '#faf5e8';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, edge, edge, size - 2 * edge, size - 2 * edge);
  paint.textBaseline = 'alphabetic';
  paint.fillStyle = '#233022';
  paint.font = '700 44px Georgia, "Times New Roman", serif';
  paint.fillText(level.species.commonName, edge, size + 30);
  paint.fillStyle = '#4b5d47';
  paint.font = 'italic 30px Georgia, "Times New Roman", serif';
  paint.fillText(level.species.scientificName, edge, size + 78);
  paint.font = '30px Georgia, "Times New Roman", serif';
  paint.textAlign = 'right';
  paint.fillText(stageName(photo.stage), size - edge, size + 30);
  paint.fillText(longDate(photo.takenOn), size - edge, size + 78);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Could not draw the card');
  return new File([blob], `${level.id}-${photo.stage}.jpg`.replaceAll('_', '-'), { type: blob.type });
}

function loadPicture(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const address = URL.createObjectURL(blob);
    image.onload = () => {
      URL.revokeObjectURL(address);
      resolve(image);
    };
    image.onerror = () => reject(new Error('Could not open the photo'));
    image.src = address;
  });
}

function canShare(file: File): boolean {
  return !!navigator.canShare?.({ files: [file] });
}

/** Saves it as a file. Returns where to look for it. */
function download(file: File): string {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  // An iPhone keeps downloads apart from its photos, and only Share reaches those.
  return /iPhone|iPod|iPad/.test(navigator.userAgent)
    ? 'Look in Files, under Downloads. For Photos, tap Share, then Save Image.'
    : 'Look in your Downloads.';
}
