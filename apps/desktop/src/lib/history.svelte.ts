/* Undo and redo for project edits: tracks, clips, notes,
   markers, tempo and mixer settings.

   Each entry holds the project before and after the edit. Snapshots are
   cheap: note arrays are never changed in place, so they share the ones that
   did not change. Playback, the loop and selection are deliberately not included.

   A pointer gesture calls begin() once and commit() on release, so it makes
   one entry however far it travelled. One-off edits use run(). */

import { master, selection, timeline, tracks, transport } from "./state.svelte";
import type { Channel, Clip, Marker, Note, Track } from "./state.svelte";

const LIMIT = 100;
const MERGE_MS = 600;

interface ClipState {
  clip: Clip;
  start: number;
  duration: number;
  offset: number;
  notes: Note[] | undefined;
}
interface TrackState {
  track: Track;
  name: string;
  height: number;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  armed: boolean;
  clips: ClipState[];
}
interface Snapshot {
  tracks: TrackState[];
  master: { volume: number; pan: number; muted: boolean };
  tempo: number;
  markers: readonly Marker[];
}

const takeSnapshot = (): Snapshot => ({
  tracks: tracks.map((track) => ({
    track,
    name: track.name,
    height: track.height,
    volume: track.volume,
    pan: track.pan,
    muted: track.muted,
    solo: track.solo,
    armed: track.armed,
    clips: track.clips.map((clip) => ({
      clip,
      start: clip.start,
      duration: clip.duration,
      offset: clip.offset,
      notes: clip.notes,
    })),
  })),
  master: { volume: master.volume, pan: master.pan, muted: master.muted },
  tempo: transport.tempo,
  markers: timeline.markers,
});

function restore(s: Snapshot) {
  const index = tracks.findIndex((t) => t.id === selection.trackId);
  const returning = s.tracks.find(({ track }) => !tracks.includes(track));
  tracks.splice(0, tracks.length, ...s.tracks.map(({ track }) => track));
  for (const { track, clips, ...fields } of s.tracks) {
    Object.assign(track, fields);
    track.clips = clips.map((c) => c.clip);
    for (const { clip, ...fields } of clips) Object.assign(clip, fields);
  }
  Object.assign(master, s.master);
  transport.tempo = s.tempo;
  timeline.markers = s.markers;
  if (returning) selection.selectTrack(returning.track.id);
  selection.reconcile(index);
}

const sameNotes = (a: Note[] = [], b: Note[] = []) =>
  a === b || (a.length === b.length && a.every((n, i) => n === b[i]));

const sameClip = (a: ClipState, b: ClipState | undefined) =>
  b !== undefined &&
  a.start === b.start &&
  a.duration === b.duration &&
  a.offset === b.offset &&
  sameNotes(a.notes, b.notes);

const sameTrack = (a: TrackState, b: TrackState) =>
  a.track === b.track &&
  a.name === b.name &&
  a.height === b.height &&
  a.volume === b.volume &&
  a.pan === b.pan &&
  a.muted === b.muted &&
  a.solo === b.solo &&
  a.armed === b.armed &&
  a.clips.length === b.clips.length &&
  // The order in the array means nothing, so changing it is not an edit.
  a.clips.every((c) => sameClip(c, b.clips.find((other) => other.clip === c.clip)));

const same = (a: Snapshot, b: Snapshot) =>
  a.markers === b.markers &&
  a.master.volume === b.master.volume &&
  a.master.pan === b.master.pan &&
  a.master.muted === b.master.muted &&
  a.tempo === b.tempo &&
  a.tracks.length === b.tracks.length &&
  a.tracks.every((t, i) => sameTrack(t, b.tracks[i]));

/** What an edit is called, and optionally which control made it. */
export interface Edit {
  label: string;
  /** Key steps and resets on the same control merge when in quick succession. */
  control?: string;
}
interface Entry extends Edit {
  at: number;
  before: Snapshot;
  after: Snapshot;
}

class History {
  #undo = $state.raw<Entry[]>([]);
  #redo = $state.raw<Entry[]>([]);
  #open = $state.raw<(Edit & { before: Snapshot }) | null>(null);

  /** True while a gesture is in progress; undo waits until it is over. */
  get busy() {
    return this.#open !== null;
  }
  get undoLabel() {
    return this.#undo.at(-1)?.label;
  }
  get redoLabel() {
    return this.#redo.at(-1)?.label;
  }

  begin(edit: Edit) {
    this.commit();
    this.#open = { ...edit, before: takeSnapshot() };
  }
  /** Ends the gesture. Records nothing if the project is back where it was. */
  commit(merge = false) {
    const open = this.#open;
    if (!open) return;
    this.#open = null;
    const after = takeSnapshot();
    if (same(open.before, after)) return;
    const at = performance.now();
    const last = this.#undo.at(-1);
    const joins =
      merge &&
      last !== undefined &&
      open.control !== undefined &&
      last.control === open.control &&
      at - last.at < MERGE_MS &&
      this.#redo.length === 0;
    const before = joins ? last.before : open.before;
    const kept = joins ? this.#undo.slice(0, -1) : this.#undo;
    this.#undo = same(before, after)
      ? kept
      : [...kept, { label: open.label, control: open.control, at, before, after }].slice(-LIMIT);
    this.#redo = [];
  }
  /** Abandons the gesture and puts the project back. */
  cancel() {
    if (this.#open) restore(this.#open.before);
    this.#open = null;
  }
  run(edit: Edit, change: () => void) {
    if (this.busy) return change(); // already part of a gesture
    this.begin(edit);
    change();
    this.commit(true);
  }

  /** Forgets everything, for when another project takes over. */
  clear() {
    this.#undo = [];
    this.#redo = [];
    this.#open = null;
  }

  undo() {
    const entry = this.#undo.at(-1);
    if (!entry || this.busy) return;
    restore(entry.before);
    this.#undo = this.#undo.slice(0, -1);
    this.#redo = [...this.#redo, entry];
  }
  redo() {
    const entry = this.#redo.at(-1);
    if (!entry || this.busy) return;
    restore(entry.after);
    this.#redo = this.#redo.slice(0, -1);
    this.#undo = [...this.#undo, entry];
  }
}

export const history = new History();

export const volumeEdit = (c: Channel): Edit => ({
  label: "Change volume",
  control: `volume ${c.id}`,
});
export const panEdit = (c: Channel): Edit => ({ label: "Change pan", control: `pan ${c.id}` });
export const tempoEdit: Edit = { label: "Change tempo", control: "tempo" };

export const toggleMute = (c: Channel) =>
  history.run({ label: `${c.muted ? "Unmute" : "Mute"} ${c.name}` }, () => (c.muted = !c.muted));
export const toggleSolo = (t: Track) =>
  history.run({ label: `${t.solo ? "Unsolo" : "Solo"} ${t.name}` }, () => (t.solo = !t.solo));
export const toggleArm = (t: Track) =>
  history.run({ label: `${t.armed ? "Disarm" : "Arm"} ${t.name}` }, () => (t.armed = !t.armed));
