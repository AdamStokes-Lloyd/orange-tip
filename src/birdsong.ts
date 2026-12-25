// Plays the birds: real recordings, softened and echoed so they sound as if they
// are off in the wood, or out over open ground. Where they came from is in public/sounds/birds/README.md.

import { readFile } from './assets/files';
import { birdsOf, createBirdRules, PHRASES, type Bird, type BirdMoment, type Haunt } from './game/birds';

const FOLDER = './sounds/birds/';
/** Loudness of a bird close by, and of one far off. */
const NEAR = 0.34;
const FAR = 0.17;
/** Open country gives back much less of a song than a wood does. */
const OPEN_ECHO = 0.3;

export interface Birdsong {
  /** Call every frame. `right` is the direction to the right of the screen. */
  update(moment: BirdMoment, right: { x: number; z: number }): void;
  /** 0 when the wasp is away, 1 when it is right here. The birds fall silent for it. */
  hush(level: number): void;
}

export function createBirdsong(audio: AudioContext, destination: AudioNode, haunt: Haunt): Birdsong {
  const rules = createBirdRules(haunt);
  const echoes = haunt === 'woodland' ? 1 : OPEN_ECHO;
  const clips = new Map<string, AudioBuffer>();
  const name = (bird: Bird, phrase: number) => `${bird}-${phrase}`;
  void load();

  const birds = audio.createGain();
  birds.connect(destination);
  const echo = audio.createConvolver();
  echo.buffer = woodlandEcho(audio);
  echo.connect(birds);
  let hushed = 0;

  // One at a time, so the birds never hold up the game on a slow connection.
  async function load() {
    for (const bird of birdsOf(haunt)) {
      for (let phrase = 1; phrase <= PHRASES[bird]; phrase++) {
        try {
          const bytes = await readFile(`${FOLDER}${name(bird, phrase)}.mp3`);
          clips.set(name(bird, phrase), await audio.decodeAudioData(bytes));
        } catch {
          // The place is one song quieter. Nothing else depends on it.
        }
      }
    }
  }

  return {
    update(moment, right) {
      // Nobody starts a song with a wasp about.
      if (hushed > 0.1) return;
      const call = rules.next(
        audio.currentTime,
        moment,
        (bird, phrase) => clips.get(name(bird, phrase))?.duration ?? 0,
      );
      if (!call) return;

      const song = audio.createBufferSource();
      song.buffer = clips.get(name(call.bird, call.phrase))!;
      // Leaves and air take the edge off a song from further away.
      const air = audio.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = 9000 - 4500 * call.distance;
      air.Q.value = 0.3;
      const level = audio.createGain();
      level.gain.value = NEAR + (FAR - NEAR) * call.distance;
      const wet = audio.createGain();
      wet.gain.value = (0.25 + 0.55 * call.distance) * echoes;
      song.connect(air);
      air.connect(level);
      level.connect(wet);
      wet.connect(echo);
      const pan = audio.createStereoPanner?.() ?? null;
      if (pan) {
        pan.pan.value =
          0.7 * (Math.cos(call.bearing) * right.x + Math.sin(call.bearing) * right.z);
        level.connect(pan);
        pan.connect(birds);
      } else {
        level.connect(birds);
      }
      song.start();
    },
    hush(level) {
      const next = Math.min(1, level * 3);
      if (next === hushed || (next !== 0 && Math.abs(next - hushed) < 0.02)) return;
      hushed = next;
      birds.gain.setTargetAtTime(1 - next, audio.currentTime, 0.35);
    },
  };
}

/** A second of soft, fading noise: the sound of a wood giving a song back. */
function woodlandEcho(audio: AudioContext): AudioBuffer {
  const length = Math.floor(audio.sampleRate * 1.1);
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.5;
    }
  }
  return buffer;
}
