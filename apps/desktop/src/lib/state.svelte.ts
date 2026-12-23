/* Shared UI state for the A2G desktop preview.
   The playhead and meters live here; a SoundEngine makes what is heard. */

import * as demo from "./demo";

export { TICKS_PER_BEAT } from "./format";

/** Notes are never changed in place: an edit replaces the note and its array.
    `id` identifies a note within the session and is not part of `.a2g`. */
export interface Note extends demo.Note {
  readonly id: number;
}
let lastNoteId = 0;
export const newNoteId = () => ++lastNoteId;

export type TrackKind = "midi" | "instrument" | "audio";

export const KIND_LABELS: Record<TrackKind, string> = {
  midi: "MIDI",
  instrument: "Instrument",
  audio: "Audio",
};

let lastClipId = 0;
export const newClipId = () => `clip-${++lastClipId}`;

/** Has notes on a MIDI or instrument track; without them it is an audio clip. */
export interface ClipInit {
  start: number;
  duration: number;
  name: string;
  offset?: number;
  notes?: demo.Note[];
  source?: string;
}

export class Clip {
  readonly id: string;
  readonly name: string;
  /** Audio clips: the recording's path, relative to the project. */
  readonly source?: string;
  /** Audio clips: the source's waveform, 0..1, PEAKS_PER_BEAT per beat. Empty if
      it is not known. Derived from the source, so never saved. */
  readonly peaks?: number[];
  notes = $state.raw<Note[] | undefined>(); // MIDI and instrument clips
  start = $state(0); // beats
  duration = $state(0); // beats
  offset = $state(0); // audio clips: beats skipped at the start of `peaks`

  constructor(id: string, init: ClipInit) {
    this.id = id;
    this.name = init.name;
    this.notes = init.notes?.map((n) => ({ ...n, id: newNoteId() }));
    this.source = init.source;
    if (!init.notes) this.peaks = demo.peaksOf(init.source);
    this.start = init.start;
    this.duration = init.duration;
    this.offset = init.offset ?? 0;
  }
  /** Notes inside the clip; trimming hides the rest without losing them. */
  get audibleNotes(): Note[] {
    return (this.notes ?? [])
      .filter((n) => n.start < this.duration)
      .map((n) => ({ ...n, duration: Math.min(n.duration, this.duration - n.start) }));
  }
}

export const TOTAL_BEATS = 64; // 16 bars of 4/4
export const BEATS_PER_BAR = 4;
export const MAX_GAIN = 2; // +6 dB, the top of the .a2g volume range
export const DEFAULT_TEMPO = 120;

/** Anything with a mixer strip. Meter values are linear gain, 0..MAX_GAIN. */
export class Channel {
  readonly id: string;
  name = $state("");
  readonly color: string;
  volume = $state(1); // linear gain, 0..MAX_GAIN; 1 is 0 dB
  pan = $state(0); // -1..1
  muted = $state(false);
  left = $state(0);
  right = $state(0);
  peakLeft = $state(0);
  peakRight = $state(0);

  constructor(id: string, name: string, color: string, volume: number, pan = 0) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.volume = volume;
    this.pan = pan;
  }
}

let lastTrackId = 0;
export const newTrackId = () => `track-${++lastTrackId}`;

/** Keeps new ids clear of the ones that came with a file. */
export function reserveIds(ids: string[]) {
  for (const id of ids) {
    const [, kind, digits] = /^(clip|track)-(\d{1,9})$/.exec(id) ?? [];
    if (kind === "clip") lastClipId = Math.max(lastClipId, Number(digits));
    if (kind === "track") lastTrackId = Math.max(lastTrackId, Number(digits));
  }
}

/** Lane heights in pixels. */
export const DEFAULT_HEIGHT = 72;
export const MIN_HEIGHT = 40; // the header's two lines still fit
export const MAX_HEIGHT = 240;

export class Track extends Channel {
  readonly kind: TrackKind;
  clips = $state<Clip[]>([]);
  height = $state(DEFAULT_HEIGHT);
  solo = $state(false);
  armed = $state(false);

  constructor(
    init: { id: string; name: string; kind: TrackKind; color: string; volume: number; pan: number },
    clips: Clip[] = [],
  ) {
    super(init.id, init.name, init.color, init.volume, init.pan);
    this.kind = init.kind;
    this.clips = clips;
  }
}

const demoTrack = (init: ConstructorParameters<typeof Track>[0], clips: ClipInit[]) =>
  new Track(init, clips.map((c, i) => new Clip(`${init.id}-${i + 1}`, c)));

/** From top to bottom. Always changed in place, and never empty. */
export const tracks = $state<Track[]>([
  demoTrack(
    { id: "drums", name: "Drums", kind: "midi", color: "#b397f5", volume: 0.8, pan: 0 },
    [
      { start: 0, duration: 16, name: "Main Beat", notes: demo.beat(16) },
      { start: 16, duration: 16, name: "Main Beat", notes: demo.beat(16) },
      { start: 32, duration: 8, name: "Fill A", notes: demo.fill(8) },
      { start: 40, duration: 24, name: "Main Beat", notes: demo.beat(24) },
    ],
  ),
  demoTrack(
    { id: "bass", name: "Bass", kind: "midi", color: "#74c787", volume: 0.75, pan: 0 },
    [
      { start: 0, duration: 32, name: "Bassline", notes: demo.bass(32, false) },
      { start: 32, duration: 32, name: "Bassline B", notes: demo.bass(32, true) },
    ],
  ),
  demoTrack(
    { id: "piano", name: "Piano", kind: "instrument", color: "#6fabff", volume: 0.7, pan: -0.1 },
    [
      { start: 0, duration: 16, name: "Chords", notes: demo.chords(16) },
      { start: 16, duration: 16, name: "Chords", notes: demo.chords(16) },
      { start: 48, duration: 16, name: "Arp", notes: demo.arp(16) },
    ],
  ),
  demoTrack(
    { id: "pad", name: "Pad", kind: "instrument", color: "#e2b252", volume: 0.55, pan: 0.15 },
    [{ start: 0, duration: 64, name: "Strings Pad", notes: demo.pad(64) }],
  ),
  demoTrack(
    { id: "vocal", name: "Lead Vocal", kind: "audio", color: "#f2877f", volume: 0.85, pan: 0 },
    [
      { start: 16, duration: 16, name: "Verse 1", source: demo.SOURCES.verse },
      { start: 32, duration: 16, name: "Chorus", source: demo.SOURCES.chorus },
      { start: 48, duration: 16, name: "Chorus", source: demo.SOURCES.chorus },
    ],
  ),
  demoTrack(
    { id: "guitar", name: "Guitar", kind: "audio", color: "#58c6d0", volume: 0.65, pan: 0.3 },
    [
      { start: 0, duration: 32, name: "Rhythm", source: demo.SOURCES.rhythm },
      { start: 40, duration: 24, name: "Rhythm", source: demo.SOURCES.rhythm },
    ],
  ),
]);

export const master = new Channel("master", "Stereo Out", "#d4d6da", 0.7);

/** False when the track is muted, or silenced by another track's solo. */
export function isAudible(track: Track): boolean {
  return !track.muted && (track.solo || !tracks.some((t) => t.solo));
}

class Selection {
  trackId = $state("piano");
  /** The main selected clip, which the inspector and the piano roll show. */
  clipId = $state<string | null>("piano-1");
  /** Clips selected along with it, on any track. */
  #others = $state.raw<ReadonlySet<string>>(new Set());
  noteIds = $state.raw<ReadonlySet<number>>(new Set());
  /** Where the user last worked, which decides what Delete removes. */
  scope = $state<"clip" | "notes">("clip");
  /** What the up and down keys go through: the tracks, after a click on a header or a
      mixer strip, or the selected items, after they were picked. */
  lead = $state<"tracks" | "items">("tracks");

  get track(): Track {
    return tracks.find((t) => t.id === this.trackId) ?? tracks[0];
  }
  get clip(): Clip | undefined {
    return this.track.clips.find((c) => c.id === this.clipId);
  }
  hasClip = (clip: Clip) => clip.id === this.clipId || this.#others.has(clip.id);
  /** Every selected clip and its track, the main one first. */
  get clips(): { track: Track; clip: Clip }[] {
    const all = tracks.flatMap((track) => track.clips.filter(this.hasClip).map((clip) => ({ track, clip })));
    return all.sort((a, b) => Number(b.clip.id === this.clipId) - Number(a.clip.id === this.clipId));
  }
  selectTrack(id: string) {
    if (id === this.trackId) return;
    this.trackId = id;
    this.deselectClip();
  }
  selectClip(track: Track, clip: Clip) {
    this.deselectClip();
    this.trackId = track.id;
    this.clipId = clip.id;
    this.lead = "items";
  }
  /** Selects one more clip, or one that is selected already, as the main one. */
  addClip(track: Track, clip: Clip) {
    const others = new Set(this.#others);
    if (this.clipId) others.add(this.clipId);
    others.delete(clip.id);
    this.selectClip(track, clip);
    this.#others = others;
  }
  /** Selects exactly these clips, the first as the main one. */
  selectClips([main, ...others]: { track: Track; clip: Clip }[]) {
    if (!main) return this.deselectClip();
    this.selectClip(main.track, main.clip);
    this.#others = new Set(others.map((c) => c.clip.id));
  }
  /** Lets go of one clip. Another selected one takes over as the main one. */
  dropClip(clip: Clip) {
    this.selectClips(this.clips.filter((c) => c.clip !== clip));
  }
  /** Remembers all of this. Call what it returns to put it back. */
  keep(): () => void {
    const { trackId, clipId, noteIds, scope, lead } = this;
    const others = this.#others;
    return () => {
      Object.assign(this, { trackId, clipId, noteIds, scope, lead });
      this.#others = others;
    };
  }
  /** Selects notes, and optionally the clip they belong to. */
  selectNotes(ids: Iterable<number>, clip?: Clip) {
    this.#others = new Set(); // the piano roll works on one clip
    this.scope = "notes";
    this.lead = "items";
    this.noteIds = new Set(ids);
    if (clip) this.clipId = clip.id;
  }
  deselectClip() {
    this.clipId = null;
    this.#others = new Set();
    this.scope = "clip";
    this.noteIds = new Set();
  }
  /** Takes the selected clips out of the project. */
  removeClips() {
    for (const { track, clip } of this.clips) track.clips = track.clips.filter((c) => c !== clip);
    this.deselectClip();
  }
  /** After tracks or clips came or went: follows the main clip to the track it is
      on now, or lets go of it. If the selected track is gone, takes the
      one now at `index`, where it was. */
  reconcile(index: number) {
    if (!tracks.some((t) => t.id === this.trackId)) {
      this.selectTrack(tracks[Math.min(Math.max(0, index), tracks.length - 1)].id);
    }
    if (this.clip || !this.clipId) return;
    const home = tracks.find((t) => t.clips.some((c) => c.id === this.clipId));
    if (home) this.trackId = home.id;
    else this.deselectClip();
  }
  /** Moves the track selection up (-1) or down (+1). */
  step(by: number) {
    const i = tracks.indexOf(this.track) + by;
    if (tracks[i]) this.selectTrack(tracks[i].id);
  }
}

export const selection = new Selection();

/** What was last copied. Clips and notes are kept apart. */
class Clipboard {
  /** The main clip first. Starts are counted from the earliest clip, and `lane` is
      how many tracks below the main clip's track each one was. */
  clips = $state.raw<readonly (ClipInit & { lane: number })[]>([]);
  /** Starts are counted from the first note. */
  notes = $state.raw<readonly Omit<Note, "id">[]>([]);
}
export const clipboard = new Clipboard();

/** A short message in the status bar, mostly for why a command did nothing. */
class Notice {
  text = $state("");
  #timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, ms = 4000) {
    this.text = text;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => (this.text = ""), ms);
  }
}

export const notice = new Notice();

/** A numbered place on the timeline. */
export interface Marker {
  readonly number: number;
  /** Shown in place of the number. Never empty. */
  readonly name?: string;
  readonly beat: number;
}
class Timeline {
  markers = $state.raw<readonly Marker[]>([]);
}
export const timeline = new Timeline();

/** Grid steps on offer, in beats. */
export const GRIDS = [
  { label: "1/4", beats: 1 },
  { label: "1/8", beats: 0.5 },
  { label: "1/16", beats: 0.25 },
  { label: "1/32", beats: 0.125 },
];

/** `snap` and `snapGrid` (in beats) are the arrangement's; `grid` is the piano
    roll's step in beats; `ppb` (pixels per beat) and `rowH`
    (pixels per semitone) are its zoom, kept here so they outlive the tab.
    `zoom` (1 fits the project), `left` (beats) and `top` (pixels) are the
    arrangement's zoom and scroll; `rollLeft` (beats) and `rollTop` (the pitch at
    the top edge) are the piano roll's scroll, once it has been open. `mixerLeft` is the
    mixer's first visible strip. `bottomH` is
    the lower panel's height, before it is limited to the window. `editor` is where the user last worked, which
    decides what the zoom keys act on. `over` is what the pointer is over, for
    the hints. */
export const view = $state<{
  bottomTab: "mixer" | "pianoroll";
  bottomH: number;
  snap: boolean;
  snapGrid: number;
  grid: number;
  ppb: number;
  rowH: number;
  zoom: number;
  left: number;
  top: number;
  rollLeft: number | undefined;
  rollTop: number | undefined;
  mixerLeft: number;
  editor: "arrangement" | "pianoroll";
  over: "ruler" | "marker" | null;
}>({
  bottomTab: "mixer",
  bottomH: 324,
  snap: true,
  snapGrid: 1,
  grid: 0.25,
  ppb: 40,
  rowH: 14,
  zoom: 1,
  left: 0,
  top: 0,
  rollLeft: undefined,
  rollTop: undefined,
  mixerLeft: 0,
  editor: "arrangement",
  over: null,
});

/** Where an opened file wants the piano roll scrolled to. Used once. */
class RollPlace {
  next = $state.raw<{ readonly left: number; readonly topPitch: number; used: boolean } | null>(null);
}
export const rollPlace = new RollPlace();

const CLICK_S = 0.1; // how long a metronome click shows

/** What makes the sound. For now that is preview-sound.svelte.ts; the real engine
    takes its place behind the same two calls. */
export interface SoundEngine {
  /** Playback starts at the playhead. Called within the user's gesture. */
  start(): void;
  /** Playback halts: silence, now. */
  stop(): void;
}

const wallClock = () => performance.now() / 1000;

class Transport {
  engine: SoundEngine | null = null;
  #playing = $state(false);
  #clock = wallClock;
  /** The clock's time when the playhead was last brought up to date. */
  syncedAt = wallClock();
  /** Beats played since the app started, whatever the playhead jumped to. */
  travel = 0;
  /** Where playback last set off from: the exact place of Play, or of a jump.
      The playhead has already moved on a little by the time anyone looks. */
  origin = { travel: 0, position: 0 };
  recording = $state(false);
  /** True while the user drags the playhead; playback holds until release. */
  scrubbing = $state(false);
  /** Playhead position in beats. */
  position = $state(0);
  tempo = $state(DEFAULT_TEMPO);
  /** The loop region in beats, if one has been set. */
  region = $state.raw<{ readonly start: number; readonly end: number } | null>(null);
  looping = $state(false);
  metronome = $state(false);
  /** The metronome's click, as it would sound now: "bar" on a bar's first beat,
      "beat" on the others, and null in between. */
  get click(): "bar" | "beat" | null {
    if (!this.metronome || !this.playing || this.scrubbing) return null;
    const beat = Math.floor(this.position);
    if (this.position - beat > CLICK_S * (this.tempo / 60)) return null;
    return beat % BEATS_PER_BAR ? "beat" : "bar";
  }

  get playing() {
    return this.#playing;
  }
  set playing(on: boolean) {
    if (on === this.#playing) return;
    this.sync();
    this.#setOff();
    this.#playing = on;
    if (on) this.engine?.start();
    else this.engine?.stop();
  }
  #setOff() {
    this.origin = { travel: this.travel, position: this.position };
  }
  /** Takes the time from `clock`, in seconds, or from the computer's own. */
  useClock(clock: (() => number) | null) {
    this.sync();
    this.#clock = clock ?? wallClock;
    this.syncedAt = this.#clock();
  }
  /** Brings the playhead up to this moment. */
  sync() {
    const now = this.#clock();
    const passed = Math.max(0, now - this.syncedAt);
    this.syncedAt = now;
    if (this.#playing && !this.scrubbing) this.advance(passed * (this.tempo / 60));
  }

  togglePlay() {
    this.playing = !this.playing;
    if (!this.playing) this.recording = false;
  }
  /** First press halts in place; pressing again returns to the start. */
  stop() {
    if (!this.playing) this.position = 0;
    this.playing = false;
    this.recording = false;
  }
  toggleRecord() {
    this.recording = !this.recording;
    if (this.recording) this.playing = true;
  }
  toggleLoop() {
    if (this.region) this.looping = !this.looping;
    else notice.show("Drag along the ruler to set a loop first");
  }
  clearLoop() {
    this.region = null;
    this.looping = false;
  }
  /** Moves the playhead on. It wraps on reaching the loop's end; started
      beyond the loop, it plays on. */
  advance(beats: number) {
    const loop = this.looping ? this.region : null;
    const to = this.position + beats;
    this.travel += beats;
    // Rounding error must not leave the playhead on the end for a frame.
    if (loop && this.position < loop.end && to > loop.end - 1e-6) {
      this.position = loop.start + (Math.max(0, to - loop.end) % (loop.end - loop.start));
    } else this.position = to % TOTAL_BEATS;
  }
  /** The stretches of timeline that playing `beats` on from `from` would cover,
      turning back where advance() does, and where it would end up. */
  route(from: number, beats: number): { parts: { from: number; to: number }[]; end: number } {
    const parts: { from: number; to: number }[] = [];
    const loop = this.looping ? this.region : null;
    let at = from;
    // The limit is for loops shorter than any note, which a file may contain.
    for (let left = beats; left > 1e-9 && parts.length < 200; ) {
      const inLoop = loop !== null && at < loop.end - 1e-6;
      const wall = inLoop ? loop.end : TOTAL_BEATS;
      const to = Math.min(at + left, wall);
      parts.push({ from: at, to });
      left -= to - at;
      at = to < wall - 1e-9 ? to : inLoop ? loop.start : 0;
    }
    return { parts, end: at };
  }
  toStart() {
    this.seek(0);
  }
  seek(beats: number) {
    this.sync();
    this.position = Math.min(TOTAL_BEATS - 0.001, Math.max(0, beats));
    this.#setOff();
  }
}

export const transport = new Transport();

/* ---- Visual meters: derived from the clip content under the playhead ---- */

function contentLevel(track: Track, at: number): number {
  const clip = track.clips.find((c) => at >= c.start && at < c.start + c.duration);
  if (!clip) return 0;
  const t = at - clip.start;
  if (clip.peaks) return clip.peaks[Math.floor((t + clip.offset) * demo.PEAKS_PER_BEAT)] ?? 0;
  let power = 0;
  for (const note of clip.notes ?? []) {
    const age = t - note.start;
    if (age < 0 || age >= note.duration) continue;
    power += ((note.velocity / 127) * Math.exp(-age / (note.duration * 2))) ** 2;
  }
  return Math.min(1, Math.sqrt(power) * 0.55);
}

const FALL_DB_PER_S = 30;
const PEAK_HOLD_S = 1.2;
const holdAge = new WeakMap<Channel, number>();

function driveMeter(ch: Channel, inLeft: number, inRight: number, dt: number) {
  if (!inLeft && !inRight && !ch.left && !ch.right && !ch.peakLeft && !ch.peakRight) return;
  const fall = 10 ** ((-FALL_DB_PER_S * dt) / 20);
  const settle = (v: number) => (v < 0.001 ? 0 : v);
  ch.left = Math.max(inLeft, settle(ch.left * fall));
  ch.right = Math.max(inRight, settle(ch.right * fall));
  const rising = ch.left >= ch.peakLeft || ch.right >= ch.peakRight;
  const age = rising ? 0 : (holdAge.get(ch) ?? 0) + dt;
  holdAge.set(ch, age);
  const peakFall = age > PEAK_HOLD_S ? fall : 1;
  ch.peakLeft = Math.max(ch.left, settle(ch.peakLeft * peakFall));
  ch.peakRight = Math.max(ch.right, settle(ch.peakRight * peakFall));
}

function driveMeters(dt: number) {
  const running = transport.playing && !transport.scrubbing;
  let sumLeft = 0;
  let sumRight = 0;
  for (const t of tracks) {
    const level = running && isAudible(t) ? contentLevel(t, transport.position) * t.volume : 0;
    const l = level * Math.min(1, 1 - t.pan);
    const r = level * Math.min(1, 1 + t.pan);
    sumLeft += l * l;
    sumRight += r * r;
    driveMeter(t, l, r, dt);
  }
  const out = master.muted ? 0 : master.volume;
  driveMeter(
    master,
    Math.min(MAX_GAIN, Math.sqrt(sumLeft) * out * Math.min(1, 1 - master.pan)),
    Math.min(MAX_GAIN, Math.sqrt(sumRight) * out * Math.min(1, 1 + master.pan)),
    dt,
  );
}

let raf = 0;
let last = 0;
function loop(ts: number) {
  const dt = last ? (ts - last) / 1000 : 0;
  last = ts;
  transport.sync();
  driveMeters(dt);
  raf = requestAnimationFrame(loop);
}
if (typeof window !== "undefined") {
  raf = requestAnimationFrame(loop);
}
// Without this, every hot reload would leave another loop running.
import.meta.hot?.dispose(() => cancelAnimationFrame(raf));
