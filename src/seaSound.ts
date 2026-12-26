// The sea below the cliff and the wind over the top of it, made in code: slow
// waves that gather, break and draw back, and air that is never quite still.

import { CLIFF, SEAWARD } from './coast';

/** Seconds from one wave to the next, more or less. */
const WAVE_EVERY = 5.6;
/** Seconds a wave takes to gather before it breaks. */
const GATHERS = 2.2;

/** Fills a loop of sound with waves. The end runs into the start without a click. */
export function fillWithSurf(
  data: Float32Array,
  sampleRate: number,
  random: () => number = Math.random,
) {
  const seconds = data.length / sampleRate;
  const count = Math.max(1, Math.round(seconds / WAVE_EVERY));
  // No two the same size, and never quite in time.
  const waves = Array.from({ length: count }, (_, i) => ({
    at: ((i + 0.5 + 0.36 * (random() - 0.5)) / count) * seconds,
    size: 0.55 + 0.45 * random(),
  }));
  let deep = 0;
  let mid = 0;
  let roar = 0;
  let hiss = 0;
  /** Works out how loud it is at a time. Once every few samples is plenty, and much quicker. */
  const listen = (t: number) => {
    roar = 0.16;
    hiss = 0.07;
    for (const { at, size } of waves) {
      const since = ((((t - at + GATHERS) % seconds) + seconds) % seconds) - GATHERS;
      if (since < 0) {
        const near = 1 + since / GATHERS;
        roar += size * near ** 3;
        hiss += size * 0.2 * near ** 4;
      } else {
        roar += size * Math.exp(-since * 1.5);
        // White water first, and then the long pull back down the beach.
        hiss += size * Math.min(1, 0.2 + since * 2.4) * Math.exp(-since * 0.72);
      }
    }
  };
  for (let i = 0; i < data.length; i++) {
    if (i % 48 === 0) listen(i / sampleRate);
    const white = random() * 2 - 1;
    deep += (white - deep) * 0.12;
    mid += (white - mid) * 0.6;
    data[i] = deep * roar * 0.95 + (mid - deep) * hiss * 0.24;
  }
}

/** Fills a loop with plain air, for the wind to be shaped from. Its ends are blended into each other. */
export function fillWithAir(
  data: Float32Array,
  sampleRate: number,
  random: () => number = Math.random,
) {
  const blend = Math.min(data.length >> 1, Math.floor(sampleRate * 0.25));
  const air = new Float32Array(data.length + blend);
  let last = 0;
  for (let i = 0; i < air.length; i++) {
    last += (random() * 2 - 1 - last) * 0.32;
    air[i] = last * 0.6;
  }
  data.set(air.subarray(0, data.length));
  for (let i = 0; i < blend; i++) {
    const part = (i / blend) * (Math.PI / 2);
    data[i] = air[i] * Math.sin(part) + air[data.length + i] * Math.cos(part);
  }
}

/** How loud the sea is here (0 to 1), and from which side it comes, left (-1) to right (1). */
export function seaHeard(x: number, z: number, right: Readonly<{ x: number; z: number }>) {
  const out = x * SEAWARD.x + z * SEAWARD.z;
  const near = Math.max(0, Math.min(1, (out + 40) / (CLIFF + 40)));
  return {
    level: 0.4 + 0.6 * near * near,
    side: Math.max(-1, Math.min(1, SEAWARD.x * right.x + SEAWARD.z * right.z)) * 0.65,
  };
}

export interface CoastSound {
  /** Call every frame. `wind` runs from a light air (0) to half a gale (1). */
  set(sea: number, side: number, wind: number): void;
}

export function startCoast(audio: AudioContext, destination: AudioNode): CoastSound {
  // Half the usual detail is plenty for noise this soft, and takes half the memory.
  const rate = 24000;
  const loop = (seconds: number, fill: typeof fillWithSurf) => {
    const buffer = audio.createBuffer(1, rate * seconds, rate);
    fill(buffer.getChannelData(0), rate);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.start();
    return source;
  };

  const surf = loop(23, fillWithSurf);
  const sea = audio.createGain();
  sea.gain.value = 0;
  surf.connect(sea);
  const pan = audio.createStereoPanner?.() ?? null;
  if (pan) {
    sea.connect(pan);
    pan.connect(destination);
  } else sea.connect(destination);

  const air = loop(7, fillWithAir);
  const whistle = audio.createBiquadFilter();
  whistle.type = 'bandpass';
  whistle.frequency.value = 480;
  whistle.Q.value = 1.1;
  const breath = audio.createGain();
  breath.gain.value = 0.7;
  const wind = audio.createGain();
  wind.gain.value = 0;
  air.connect(whistle);
  whistle.connect(breath);
  breath.connect(wind);
  wind.connect(destination);
  // Two slow swells that never line up, so that it rises and drops without a pattern.
  for (const [every, pitch, loud] of [[7.3, 110, 0.17], [11.9, 90, 0.13]]) {
    const swell = audio.createOscillator();
    swell.frequency.value = 1 / every;
    const higher = audio.createGain();
    higher.gain.value = pitch;
    const louder = audio.createGain();
    louder.gain.value = loud;
    swell.connect(higher);
    higher.connect(whistle.frequency);
    swell.connect(louder);
    louder.connect(breath.gain);
    swell.start();
  }

  const last = { sea: -1, side: 0, wind: -1 };
  return {
    set(level, side, blow) {
      const now = audio.currentTime;
      if (Math.abs(level - last.sea) > 0.01) {
        last.sea = level;
        sea.gain.setTargetAtTime(0.55 * level, now, 0.6);
      }
      if (Math.abs(side - last.side) > 0.03) {
        last.side = side;
        pan?.pan.setTargetAtTime(side, now, 0.25);
      }
      if (Math.abs(blow - last.wind) > 0.02) {
        last.wind = blow;
        wind.gain.setTargetAtTime(0.1 + 0.5 * blow ** 1.4, now, 0.8);
        whistle.frequency.setTargetAtTime(430 + 330 * blow, now, 1.1);
      }
    },
  };
}
