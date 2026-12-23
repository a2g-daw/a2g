/* Demo material for the UI preview: deterministic notes and waveform peaks,
   so clips, piano roll and meters all show the same content. */

export interface Note {
  pitch: number; // MIDI note number
  start: number; // beats from the clip start
  duration: number; // beats
  velocity: number; // 1..127
}

export const PEAKS_PER_BEAT = 32;

function rng(seed: string): () => number {
  let a = 0;
  for (const ch of seed) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (pitch: number, start: number, duration: number, velocity: number): Note => ({
  pitch,
  start,
  duration,
  velocity,
});

/** Runs `bar` once per 4/4 bar, handing it the bar index and its first beat. */
const perBar = (beats: number, bar: (index: number, at: number) => Note[]): Note[] =>
  Array.from({ length: beats / 4 }, (_, i) => bar(i, i * 4)).flat();

export const beat = (beats: number) =>
  perBar(beats, (i, at) => [
    n(36, at, 0.25, 118),
    n(36, at + 2, 0.25, 112),
    n(36, at + (i % 2 ? 2.75 : 2.5), 0.25, 88),
    n(38, at + 1, 0.25, 114),
    n(38, at + 3, 0.25, 116),
    ...Array.from({ length: 7 }, (_, k) => n(42, at + k / 2, 0.2, k % 2 ? 62 : 88)),
    n(46, at + 3.5, 0.45, 84),
  ]);

export const fill = (beats: number) =>
  perBar(beats, (i, at) =>
    i % 2
      ? Array.from({ length: 16 }, (_, k) =>
          n([38, 45, 43, 41][k >> 2], at + k / 4, 0.2, 74 + (k % 4 === 0 ? 34 : k * 2)),
        )
      : beat(4).map((x) => ({ ...x, start: x.start + at })),
  );

const ROOTS = [33, 29, 36, 31]; // A F C G
const CHORDS = [
  [57, 60, 64],
  [57, 60, 65],
  [55, 60, 64],
  [55, 59, 62],
];

export const bass = (beats: number, busy: boolean) =>
  perBar(beats, (i, at) => {
    const r = ROOTS[i % 4];
    const line = [
      n(r, at, 0.9, 112),
      n(r, at + 1.5, 0.45, 90),
      n(r + 12, at + 2, 0.45, 100),
      n(r + 7, at + 3, 0.45, 92),
      n(r + 10, at + 3.5, 0.45, 86),
    ];
    return busy ? [...line, n(r + 12, at + 1, 0.4, 82), n(r + 5, at + 2.5, 0.4, 80)] : line;
  });

export const chords = (beats: number) =>
  perBar(beats, (i, at) =>
    CHORDS[i % 4].flatMap((p, v) => [
      n(p, at, 1.4, 96 - v * 6),
      n(p, at + 1.5, 0.9, 78 - v * 4),
      n(p, at + 3, 0.9, 86 - v * 5),
    ]),
  );

export const arp = (beats: number) =>
  perBar(beats, (i, at) => {
    const [a, b, c] = CHORDS[i % 4];
    const steps = [a, b, c, a + 12, b + 12, a + 12, c, b];
    return Array.from({ length: 16 }, (_, k) =>
      n(steps[k % 8], at + k / 4, 0.22, k % 4 === 0 ? 104 : 72 + (k % 3) * 8),
    );
  });

export const pad = (beats: number) =>
  perBar(beats, (i, at) => [
    ...CHORDS[i % 4].map((p, v) => n(p, at, 3.95, 70 - v * 4)),
    n(CHORDS[i % 4][i % 2 ? 2 : 0] + 12, at, 3.95, 58),
  ]);

/** Phrased, syllable-like envelope with breaths between phrases. */
export function vocalPeaks(beats: number, seed: string): number[] {
  const r = rng(seed);
  const out = new Array<number>(beats * PEAKS_PER_BEAT).fill(0.012);
  let at = 0.25;
  while (at < beats - 0.3) {
    const len = 0.22 + r() * 0.7;
    const amp = 0.45 + r() * 0.5;
    const from = Math.floor(at * PEAKS_PER_BEAT);
    const count = Math.floor(len * PEAKS_PER_BEAT);
    for (let k = 0; k < count && from + k < out.length; k++) {
      const x = k / count;
      const env = Math.min(1, x * 7) * Math.pow(1 - x, 0.55);
      out[from + k] = amp * env * (0.62 + 0.38 * r());
    }
    at += len + (r() < 0.2 ? 0.5 + r() * 0.8 : 0.03);
  }
  return out;
}

/** Eighth-note strumming with decaying hits. */
export function strumPeaks(beats: number, seed: string): number[] {
  const r = rng(seed);
  let amp = 0;
  return Array.from({ length: beats * PEAKS_PER_BEAT }, (_, i) => {
    const inHit = i % (PEAKS_PER_BEAT / 2);
    if (inHit === 0) amp = i % (PEAKS_PER_BEAT * 2) === 0 ? 0.95 : 0.4 + r() * 0.4;
    return amp * Math.exp(-inHit / 11) * (0.6 + 0.4 * r());
  });
}

/* The demo has no recordings. Its clips name these files, which do not exist,
   and the waveforms are generated here. A clip of any other source gets none. */
export const SOURCES = {
  verse: "audio/vocal-verse.wav",
  chorus: "audio/vocal-chorus.wav",
  rhythm: "audio/guitar-rhythm.wav",
};
const peaks = new Map([
  [SOURCES.verse, vocalPeaks(16, "verse")],
  [SOURCES.chorus, vocalPeaks(16, "chorus")],
  [SOURCES.rhythm, strumPeaks(32, "rhythm")],
]);
export const peaksOf = (source = ""): number[] => peaks.get(source) ?? [];
