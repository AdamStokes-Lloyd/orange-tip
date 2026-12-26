// Nature soundscape built with the Web Audio API. Everything but the birds is
// made here in code, and it all unlocks cleanly on the player's first tap or
// keypress (as required by mobile browsers).

import { createBirdsong, type Birdsong } from './birdsong';
import type { BirdMoment, Haunt } from './game/birds';
import type { WingSide } from './game/gusts';
import type { SeasonName } from './game/seasons';
import { fillWithRain } from './rainSound';
import { startCoast, type CoastSound } from './seaSound';

export interface NatureAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  setPaused(paused: boolean): void;
  isMuted(): boolean;
  playMunch(): void;
  playWrongPlant(): void;
  playInstarUp(): void;
  playPredatorWarning(): void;
  playPredatorDodged(): void;
  /** Wing hum, from silent (0) to right beside the ear (1), heard from the left (-1) or right (1). */
  setHum(level: number, side: number): void;
  /** Dry feet over dead grass, in the same way: the beetle. */
  setRustle(level: number, side: number): void;
  /** Rain on leaves and water, from none (0) to its heaviest (1). */
  setRain(level: number): void;
  /** The sea, by how near its cliff is and on which side, and the wind over the top. */
  setCoast(sea: number, side: number, wind: number): void;
  /** The birds of the place. Call every frame, with the direction to the right of the screen. */
  setBirds(moment: BirdMoment, right: { x: number; z: number }): void;
  playHit(): void;
  /** Taking hold of a grass stem. */
  playGrass(): void;
  /** Letting go of it, and the soft landing. */
  playDrop(): void;
  playLanding(): void;
  playPupationComplete(): void;
  /** A few notes and a breath of weather as each season arrives. */
  playSeason(season: SeasonName): void;
  /** A breath of wind on its way from the left (-1) or right (1). */
  playGustNear(side: number): void;
  /** A current caught, rising with each one in a row. */
  playCatch(chain: number, clean: boolean): void;
  playFlutter(): void;
  /** The two sides of a wingbeat sound a little different. */
  playSip(side?: WingSide): void;
  /** Eight light feet shifting on a stem. */
  playStir(): void;
  /** The Swallowtail's horn pops out. */
  playHorn(): void;
  playEggLaid(): void;
  playWeary(): void;
  /** A soft chord that swells as a moth nears the middle of a scent, from none (0) to full (1). */
  setScent(level: number): void;
  playShutter(): void;
}

export function createNatureAudio(haunt: Haunt): NatureAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let muted = false;
  let paused = false;
  let ambienceStarted = false;
  let birdsong: Birdsong | null = null;
  let chord: GainNode | null = null;
  let scentLevel = 0;
  let hum: { set(level: number, side: number): void } | null = null;
  let rustle: { set(level: number, side: number): void } | null = null;
  let rain: { set(level: number): void } | null = null;
  let coast: CoastSound | null = null;

  function ensureContext(): AudioContext | null {
    if (muted) return null;
    if (!ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return null;
      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.55;
      masterGain.connect(ctx.destination);
    }
    wake(ctx);
    if (!ambienceStarted && ctx && masterGain) {
      ambienceStarted = true;
      startWoodlandBreeze(ctx, masterGain);
      birdsong = createBirdsong(ctx, masterGain, haunt);
    }
    return ctx;
  }

  function startWoodlandBreeze(audio: AudioContext, destination: AudioNode) {
    // Soft filtered noise resembling a warm spring breeze in woodland leaves.
    const length = audio.sampleRate * 3;
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 1.4;
    }

    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.9;

    const gain = audio.createGain();
    gain.gain.value = 0.055;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    noise.start();
  }

  // A wasp's wings beat about 150 to 180 times a second. Phone speakers barely
  // carry that, so two rough waves add the overtones that make it a buzz.
  function startHum(audio: AudioContext, destination: AudioNode) {
    const waves = [1, 1.027].map((detune) => {
      const wave = audio.createOscillator();
      wave.type = 'sawtooth';
      wave.frequency.value = 152 * detune;
      wave.start();
      return { wave, detune };
    });
    const body = audio.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = 720;
    body.Q.value = 0.6;
    const gain = audio.createGain();
    gain.gain.value = 0;
    const pan = audio.createStereoPanner?.() ?? null;
    for (const { wave } of waves) wave.connect(body);
    body.connect(gain);
    if (pan) {
      gain.connect(pan);
      pan.connect(destination);
    } else {
      gain.connect(destination);
    }
    let lastLevel = 0;
    let lastSide = 0;
    return {
      set(level: number, side: number) {
        if (level === lastLevel && Math.abs(side - lastSide) < 0.02) return;
        if (level !== 0 && Math.abs(level - lastLevel) < 0.01 && Math.abs(side - lastSide) < 0.02) return;
        lastLevel = level;
        lastSide = side;
        const now = audio.currentTime;
        // Rounder and a little quieter right beside the ear, where it used to grate.
        gain.gain.setTargetAtTime(level * level * (0.2 - 0.07 * level), now, 0.09);
        body.frequency.setTargetAtTime(720 - 260 * level * level, now, 0.12);
        pan?.pan.setTargetAtTime(side, now, 0.09);
        for (const { wave, detune } of waves) {
          wave.frequency.setTargetAtTime((152 + 28 * level) * detune, now, 0.12);
        }
      },
    };
  }

  // Six feet over dry grass: short ticks in uneven bursts, with a rest between.
  function startRustle(audio: AudioContext, destination: AudioNode) {
    const length = Math.floor(audio.sampleRate * 2.6);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let at = 0; at < length; ) {
      const tick = Math.floor(audio.sampleRate * (0.012 + 0.02 * Math.random()));
      const loud = 0.35 + 0.65 * Math.random();
      for (let i = 0; i < tick && at + i < length; i++) {
        data[at + i] = (Math.random() * 2 - 1) * loud * (1 - i / tick) ** 2;
      }
      const rest = Math.random() < 0.12 ? 0.16 : 0.03 + 0.045 * Math.random();
      at += tick + Math.floor(audio.sampleRate * rest);
    }
    const feet = audio.createBufferSource();
    feet.buffer = buffer;
    feet.loop = true;
    const grass = audio.createBiquadFilter();
    grass.type = 'bandpass';
    grass.frequency.value = 2600;
    grass.Q.value = 0.7;
    const gain = audio.createGain();
    gain.gain.value = 0;
    feet.connect(grass);
    grass.connect(gain);
    const pan = audio.createStereoPanner?.() ?? null;
    if (pan) {
      gain.connect(pan);
      pan.connect(destination);
    } else gain.connect(destination);
    feet.start();
    let lastLevel = 0;
    return {
      set(level: number, side: number) {
        if (level === 0 && lastLevel === 0) return;
        lastLevel = level;
        const now = audio.currentTime;
        gain.gain.setTargetAtTime(0.75 * level ** 1.4, now, 0.09);
        // Quicker as it closes in.
        feet.playbackRate.setTargetAtTime(0.85 + 0.5 * level, now, 0.15);
        pan?.pan.setTargetAtTime(side, now, 0.09);
      },
    };
  }

  function startRain(audio: AudioContext, destination: AudioNode) {
    const buffer = audio.createBuffer(2, Math.floor(audio.sampleRate * 5), audio.sampleRate);
    for (const side of [0, 1]) fillWithRain(buffer.getChannelData(side), audio.sampleRate);
    const drops = audio.createBufferSource();
    drops.buffer = buffer;
    drops.loop = true;
    // A light shower is all high patter. A heavy one fills in below it.
    const air = audio.createBiquadFilter();
    air.type = 'highpass';
    air.frequency.value = 900;
    const gain = audio.createGain();
    gain.gain.value = 0;
    drops.connect(air);
    air.connect(gain);
    gain.connect(destination);
    drops.start();
    let last = 0;
    return {
      set(level: number) {
        if (level === last || (level !== 0 && level !== 1 && Math.abs(level - last) < 0.02)) return;
        last = level;
        gain.gain.setTargetAtTime(0.42 * level ** 1.3, audio.currentTime, 0.25);
        air.frequency.setTargetAtTime(900 - 650 * level, audio.currentTime, 0.4);
      },
    };
  }

  function tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ) {
    const audio = ensureContext();
    if (!audio || !masterGain) return;
    const now = audio.currentTime + delay;

    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(duration: number, filterFreq: number, volume: number, delay = 0) {
    const audio = ensureContext();
    if (!audio || !masterGain) return;
    const now = audio.currentTime + delay;
    const length = Math.max(1, Math.floor(audio.sampleRate * duration));
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = audio.createBufferSource();
    src.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.6;

    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
  }

  function breath(from: number, to: number, duration: number, volume: number, side = 0) {
    const audio = ensureContext();
    if (!audio || !masterGain) return;
    const now = audio.currentTime;
    const length = Math.floor(audio.sampleRate * duration);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + duration * 0.7);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + duration * 0.4);
    gain.gain.linearRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    const pan = audio.createStereoPanner?.() ?? null;
    if (pan) {
      pan.pan.value = side;
      gain.connect(pan);
      pan.connect(masterGain);
    } else {
      gain.connect(masterGain);
    }
    src.start(now);
  }

  return {
    unlock() {
      ensureContext();
    },
    setMuted(nextMuted) {
      muted = nextMuted;
      if (!muted) {
        ensureContext();
      }
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.04);
      }
    },
    setPaused(next) {
      paused = next;
      const audio = ctx;
      if (!audio) return;
      const rouse = () => {
        if (!paused && !muted) wake(audio);
      };
      // Going quiet takes a moment. They may be back before it is done.
      if (paused && audio.state === 'running') audio.suspend().then(rouse, () => {});
      else rouse();
    },
    isMuted: () => muted,
    playMunch() {
      noiseBurst(0.09, 1850, 0.2);
      tone(320, 440, 0.09, 'triangle', 0.07, 0.02);
    },
    playWrongPlant() {
      // "Uh-uh": two notes, high enough for the speaker of a phone.
      tone(560, 520, 0.1, 'triangle', 0.13);
      tone(420, 370, 0.17, 'triangle', 0.14, 0.15);
    },
    playInstarUp() {
      tone(440, 440, 0.18, 'sine', 0.12, 0);
      tone(554.37, 554.37, 0.2, 'sine', 0.12, 0.09);
      tone(659.25, 659.25, 0.28, 'sine', 0.13, 0.18);
    },
    playPredatorWarning() {
      // Two rising notes above the hum, so the moment it notices you stands out.
      tone(420, 560, 0.12, 'triangle', 0.15, 0);
      tone(560, 760, 0.16, 'triangle', 0.15, 0.13);
    },
    setHum(level, side) {
      if (!ctx || !masterGain) return;
      birdsong?.hush(level);
      if (!hum) {
        if (level === 0) return;
        hum = startHum(ctx, masterGain);
      }
      hum.set(level, side);
    },
    setRustle(level, side) {
      if (!ctx || !masterGain) return;
      if (!rustle) {
        if (level === 0) return;
        rustle = startRustle(ctx, masterGain);
      }
      rustle.set(level, side);
    },
    setRain(level) {
      if (!ctx || !masterGain) return;
      if (!rain) {
        if (level === 0) return;
        rain = startRain(ctx, masterGain);
      }
      rain.set(level);
    },
    setCoast(sea, side, wind) {
      if (!ctx || !masterGain) return;
      coast ??= startCoast(ctx, masterGain);
      coast.set(sea, side, wind);
    },
    setBirds(moment, right) {
      if (!muted && ctx?.state === 'running') birdsong?.update(moment, right);
    },
    playPredatorDodged() {
      tone(520, 660, 0.15, 'triangle', 0.09, 0);
    },
    playHit() {
      tone(220, 95, 0.24, 'sawtooth', 0.13);
      noiseBurst(0.14, 900, 0.18);
    },
    playGrass() {
      breath(1500, 2600, 0.24, 0.1);
    },
    playDrop() {
      breath(1500, 480, 0.42, 0.14);
    },
    playLanding() {
      noiseBurst(0.1, 420, 0.3);
      noiseBurst(0.16, 1700, 0.08);
    },
    playPupationComplete() {
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        tone(n, n, 0.55, 'sine', 0.13, idx * 0.11);
      });
    },
    playSeason(season) {
      const slow = (notes: number[], gap: number, volume: number) =>
        notes.forEach((n, i) => tone(n, n, 1.6, 'sine', volume, 0.15 + i * gap));
      if (season === 'summer') slow([392, 493.88, 587.33], 0.5, 0.07);
      if (season === 'autumn') {
        // Dry leaves, and a phrase that falls with them.
        breath(900, 1700, 2.6, 0.07, -0.4);
        slow([587.33, 493.88, 440, 392], 0.55, 0.07);
      }
      if (season === 'winter') {
        breath(240, 520, 4.6, 0.12, 0.4);
        slow([1174.66, 987.77, 1318.51], 1.1, 0.03);
      }
      if (season === 'spring') {
        slow([392, 440, 493.88, 587.33, 783.99], 0.4, 0.07);
      }
    },
    playGustNear(side) {
      breath(300, 620, 1.7, 0.09, side * 0.7);
    },
    playCatch(chain, clean) {
      breath(420, 1300, 0.7, 0.16);
      // Climbs a five-note scale, so a run of catches makes its own small tune.
      const scale = [392, 440, 493.88, 587.33, 659.25, 783.99, 880];
      const note = scale[Math.min(chain - 1, scale.length - 1)];
      tone(note, note, 0.34, 'sine', 0.12, 0);
      if (clean) tone(note * 1.5, note * 1.5, 0.42, 'sine', 0.08, 0.08);
    },
    playFlutter() {
      noiseBurst(0.07, 700, 0.1);
      noiseBurst(0.05, 520, 0.07);
    },
    playSip(side) {
      const lift = side === 'right' ? 1.19 : 1;
      tone(520 * lift, 700 * lift, 0.12, 'sine', 0.06);
    },
    playStir() {
      [0, 0.06, 0.15, 0.2, 0.3].forEach((at, i) => noiseBurst(0.02, 3000 + 350 * (i % 3), 0.16, at));
    },
    playHorn() {
      // A wet pop, and a puff of scent after it.
      tone(170, 520, 0.09, 'triangle', 0.16);
      noiseBurst(0.05, 1300, 0.12, 0.03);
      breath(2600, 900, 0.5, 0.07);
    },
    playEggLaid() {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((n, idx) => tone(n, n, 0.45, 'sine', 0.11, idx * 0.1));
    },
    setScent(level) {
      if (!ctx || !masterGain || (level === 0 && !chord)) return;
      if (Math.abs(level - scentLevel) < 0.03 && (level !== 0 || scentLevel === 0)) return;
      scentLevel = level;
      if (!chord) {
        chord = ctx.createGain();
        chord.gain.value = 0;
        chord.connect(masterGain);
        // An open fifth and its octave, each a hair out of tune, so that it shimmers.
        for (const pitch of [293.66, 294.6, 440, 441.3, 587.33, 589.1]) {
          const wave = ctx.createOscillator();
          wave.type = 'sine';
          wave.frequency.value = pitch;
          const quiet = ctx.createGain();
          quiet.gain.value = pitch > 500 ? 0.35 : 1;
          wave.connect(quiet);
          quiet.connect(chord);
          wave.start();
        }
      }
      chord.gain.setTargetAtTime(0.02 * level * level, ctx.currentTime, 0.35);
    },
    playWeary() {
      tone(392, 294, 0.5, 'triangle', 0.1);
    },
    playShutter() {
      noiseBurst(0.03, 3200, 0.16);
      setTimeout(() => noiseBurst(0.045, 2100, 0.12), 85);
    },
  };
}

/** An iPhone reports 'interrupted' after a call or a locked screen, where others say 'suspended'. */
function wake(audio: AudioContext) {
  if (audio.state === 'running' || audio.state === 'closed') return;
  audio.resume().catch(() => {
    // Not allowed yet. The next sound tries again.
  });
}
