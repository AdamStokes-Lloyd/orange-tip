// Lightweight procedural nature soundscape built with the Web Audio API.
// Zero external audio files are needed, and everything unlocks cleanly on the
// player's first tap or keypress (as required by mobile browsers).

export interface NatureAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  setPaused(paused: boolean): void;
  isMuted(): boolean;
  playMunch(): void;
  playWrongPlant(): void;
  playInstarUp(): void;
  playBirdWarning(): void;
  playBirdDodged(): void;
  playHit(): void;
  playPupationComplete(): void;
}

export function createNatureAudio(): NatureAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let muted = false;
  let ambienceStarted = false;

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
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!ambienceStarted && ctx && masterGain) {
      ambienceStarted = true;
      startWoodlandBreeze(ctx, masterGain);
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

  function noiseBurst(duration: number, filterFreq: number, volume: number) {
    const audio = ensureContext();
    if (!audio || !masterGain) return;
    const now = audio.currentTime;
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
    setPaused(paused) {
      if (!ctx) return;
      if (paused) {
        if (ctx.state === 'running') void ctx.suspend();
      } else if (!muted && ctx.state === 'suspended') {
        void ctx.resume();
      }
    },
    isMuted: () => muted,
    playMunch() {
      noiseBurst(0.09, 1850, 0.2);
      tone(320, 440, 0.09, 'triangle', 0.07, 0.02);
    },
    playWrongPlant() {
      tone(280, 210, 0.14, 'sine', 0.11);
    },
    playInstarUp() {
      tone(440, 440, 0.18, 'sine', 0.12, 0);
      tone(554.37, 554.37, 0.2, 'sine', 0.12, 0.09);
      tone(659.25, 659.25, 0.28, 'sine', 0.13, 0.18);
    },
    playBirdWarning() {
      // Crisp robin-like descending alert call ("tic-tic-chirp").
      tone(2900, 1950, 0.09, 'sine', 0.16, 0);
      tone(2750, 1750, 0.11, 'sine', 0.16, 0.13);
    },
    playBirdDodged() {
      tone(520, 660, 0.15, 'triangle', 0.09, 0);
    },
    playHit() {
      tone(220, 95, 0.24, 'sawtooth', 0.13);
      noiseBurst(0.14, 900, 0.18);
    },
    playPupationComplete() {
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        tone(n, n, 0.55, 'sine', 0.13, idx * 0.11);
      });
    },
  };
}
