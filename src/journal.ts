// The Field Journal: a page for every species, with the player's own two photos
// of it. It is also where a level is chosen.

import { LEVELS, UPCOMING_LEVELS, type Level, type Stage } from './data/levels';
import type { Photo, PhotoAlbum } from './photos';
import { longDate, type Progress } from './progress';

export interface Journal {
  isOpen(): boolean;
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
  { stage: 'adult', name: 'Adult', done: 'Eggs laid' },
];

export function stageName(stage: Stage): string {
  return STAGES.find((entry) => entry.stage === stage)!.name;
}

/** Both photos of a species side by side, with a gap for any still to be taken. */
export function printsOf(level: Level, album: PhotoAlbum, progress: Progress): string {
  return STAGES.map(({ stage, name, done }) => {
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
      <p class="journal-kept">Your journal is kept in this browser, on this device. Open a photo to save a copy.</p>
    </div>
    <div id="journal-photo" class="overlay hidden">
      <div class="journal-card print-card" data-scrollable="true">
        <figure class="print big">
          <img id="journal-image" alt="" />
          <figcaption><strong id="journal-title"></strong><span id="journal-caption"></span></figcaption>
        </figure>
        <div class="title-btns">
          <div class="btn-row">
            <button id="journal-save" class="primary-btn" type="button">Save a Copy</button>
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
            <span class="upcoming-mark">Still to come</span>
          </div>
        </li>`,
      ).join('');
  }

  function close() {
    if (!open) return;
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
    copy.catch(() => {});
  }

  async function save() {
    try {
      if (copy) await handOver(await copy);
    } catch (error) {
      console.warn('[Journal] Could not save a copy.', error);
      find('#journal-caption').textContent = 'That did not work. Hold a finger on the photo to save it.';
    }
  }

  pages.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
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
  find('#journal-save').addEventListener('click', () => void save());
  window.addEventListener('keydown', (event) => {
    if (!open || event.code !== 'Escape') return;
    if (large.classList.contains('hidden')) close();
    else large.classList.add('hidden');
  });

  return {
    isOpen: () => open,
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

/** A phone's own share sheet can save to its photos. Elsewhere it downloads. */
async function handOver(file: File) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // Closing the sheet is a choice, not a fault.
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
