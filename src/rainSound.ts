// The sound of rain on leaves and still water, made in code: a soft hiss with
// single drops standing out of it.

/** Drops a second that can be told apart, on leaves and on water. */
const TAPS = 85;
const PLIPS = 9;

/** Fills a loop of sound with rain. The end runs into the start without a click. */
export function fillWithRain(
  data: Float32Array,
  sampleRate: number,
  random: () => number = Math.random,
) {
  const { length } = data;
  let soft = 0;
  for (let i = 0; i < length; i++) {
    const white = random() * 2 - 1;
    soft += (white - soft) * 0.45;
    data[i] = soft * 0.16;
  }
  const seconds = length / sampleRate;

  /** Drops near the end carry on at the start. */
  const add = (at: number, count: number, value: (t: number) => number) => {
    for (let i = 0; i < count; i++) data[(at + i) % length] += value(i / sampleRate);
  };
  for (let n = 0; n < TAPS * seconds; n++) {
    // Most are far off and faint. A few land close by.
    const loud = 0.04 + 0.4 * random() ** 5;
    const fades = 500 + 900 * random();
    const count = Math.floor(sampleRate * 0.008);
    add(Math.floor(random() * length), count, (t) => (random() * 2 - 1) * loud * Math.exp(-t * fades));
  }
  for (let n = 0; n < PLIPS * seconds; n++) {
    // A drop on water rings, and the note rises as the bubble closes.
    const loud = 0.03 + 0.14 * random() ** 3;
    const pitch = 900 + 1500 * random();
    const count = Math.floor(sampleRate * 0.05);
    add(Math.floor(random() * length), count, (t) =>
      Math.sin(2 * Math.PI * (pitch * t + pitch * 4 * t * t)) * loud * Math.min(1, t * 900) * Math.exp(-t * 75),
    );
  }
}
