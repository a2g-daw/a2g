/* Undo and redo for project edits: clips, notes, volume and pan.

   Each entry holds the project before and after the edit. Snapshots are
   cheap: note arrays are never changed in place, so they share the ones that
   did not change. Playback and selection are deliberately not included.

   A pointer gesture calls begin() once and commit() on release, so it makes
   one entry however far it travelled. One-off edits use run(). */

import { master, selection, tracks, type Channel, type Clip, type Note, type Track } from "./state.svelte";

const LIMIT = 100;
const MERGE_MS = 600;

interface ClipState {
  clip: Clip;
  start: number;
  duration: number;
  offset: number;
  notes: Note[] | undefined;
}
interface Snapshot {
  channels: { channel: Channel; volume: number; pan: number }[];
  lanes: { track: Track; clips: ClipState[] }[];
}

const takeSnapshot = (): Snapshot => ({
  channels: [...tracks, master].map((channel) => ({
    channel,
    volume: channel.volume,
    pan: channel.pan,
  })),
  lanes: tracks.map((track) => ({
    track,
    clips: track.clips.map((clip) => ({
      clip,
      start: clip.start,
      duration: clip.duration,
      offset: clip.offset,
      notes: clip.notes,
    })),
  })),
});

function restore(s: Snapshot) {
  for (const { channel, volume, pan } of s.channels) {
    channel.volume = volume;
    channel.pan = pan;
  }
  for (const { track, clips } of s.lanes) {
    track.clips = clips.map((c) => c.clip);
    for (const { clip, ...fields } of clips) Object.assign(clip, fields);
  }
  selection.reconcile();
}

const sameNotes = (a: Note[] = [], b: Note[] = []) =>
  a === b || (a.length === b.length && a.every((n, i) => n === b[i]));

const sameClip = (a: ClipState, b: ClipState | undefined) =>
  b !== undefined &&
  a.start === b.start &&
  a.duration === b.duration &&
  a.offset === b.offset &&
  sameNotes(a.notes, b.notes);

const same = (a: Snapshot, b: Snapshot) =>
  a.channels.every((c, i) => c.volume === b.channels[i].volume && c.pan === b.channels[i].pan) &&
  a.lanes.every(
    ({ clips }, i) =>
      clips.length === b.lanes[i].clips.length &&
      // The order in the array means nothing, so changing it is not an edit.
      clips.every((c) => sameClip(c, b.lanes[i].clips.find((other) => other.clip === c.clip))),
  );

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
  control: `volume ${c.name}`,
});
export const panEdit = (c: Channel): Edit => ({ label: "Change pan", control: `pan ${c.name}` });
