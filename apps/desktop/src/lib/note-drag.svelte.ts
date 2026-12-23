/* Selecting and editing notes in the piano roll. Notes are read and written on
   their clips, so the arrangement previews and meters follow every change.

   A point is { beat, row }: project time, and rows down from the top key. */

import { history } from "./history.svelte";
import { newNoteId, notice, selection, TICKS_PER_BEAT, TOTAL_BEATS, view, type Clip, type Note } from "./state.svelte";

export const HIGH = 96; // C7
export const LOW = 24; // C1

export type NoteGrip = "move" | "start" | "end";
export interface Point {
  beat: number;
  row: number;
}
interface Pixels {
  x: number;
  y: number;
}
interface Target {
  clip: Clip;
  note: Note;
  /** The note as displayed: cut short where its clip ends. */
  shown: Note;
}

const THRESHOLD_PX = 3; // below this a press is still a click
const MIN_LENGTH = 1 / 16; // beats, for fine resizing
const NEW_VELOCITY = 100; // the .a2g default

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
export const tidy = (v: number) => Math.round(v * 1e6) / 1e6;
const pitchAt = (p: Point) => HIGH - Math.floor(p.row);
export const clipAt = (beat: number) =>
  selection.track.clips.find((c) => c.notes && beat >= c.start && beat < c.start + c.duration);
export const count = (verb: string, n: number, what = "note") => `${verb} ${n === 1 ? what : `${n} ${what}s`}`;

/** Every selected note that is visible in the piano roll, or with `all`, every
    note of that clip. */
export function targets(all?: Clip): Target[] {
  return (all ? [all] : selection.track.clips).flatMap((clip) =>
    clip.audibleNotes
      .filter((n) => all || selection.noteIds.has(n.id))
      .map((shown) => ({ clip, shown, note: clip.notes!.find((n) => n.id === shown.id)! })),
  );
}

/** Writes changed notes back. Unchanged ones keep their identity. */
export function write(list: Target[], change: (t: Target) => Partial<Note>) {
  const next = new Map<number, Note>();
  for (const t of list) {
    const fields = change(t);
    const changed = (Object.keys(fields) as (keyof Note)[]).some((k) => fields[k] !== t.shown[k]);
    next.set(t.note.id, changed ? { ...t.shown, ...fields } : t.note);
  }
  for (const clip of new Set(list.map((t) => t.clip))) {
    clip.notes = clip.notes!.map((n) => next.get(n.id) ?? n);
  }
}

/** Beats to shift an edge by, so that it lands on the grid (or tick). */
function snapShift(edge: number, by: number, fine: boolean): number {
  if (fine) return Math.round(by * TICKS_PER_BEAT) / TICKS_PER_BEAT;
  // Off-grid notes keep their timing until really moved sideways.
  if (Math.abs(by) < view.grid / 2) return 0;
  return Math.round((edge + by) / view.grid) * view.grid - edge;
}

function moveBy(list: Target[], beats: number, semitones: number) {
  // The group moves as one, so it stops when its first note hits a limit.
  const early = Math.max(...list.map((t) => -t.shown.start));
  const late = Math.min(...list.map((t) => t.clip.duration - t.shown.start - t.shown.duration));
  const down = Math.max(...list.map((t) => LOW - t.shown.pitch));
  const up = Math.min(...list.map((t) => HIGH - t.shown.pitch));
  const dt = clamp(beats, early, late);
  const dp = clamp(semitones, down, up);
  write(list, ({ shown }) => ({ start: tidy(shown.start + dt), pitch: shown.pitch + dp }));
  return Math.abs(dt) > 1e-6 || dp !== 0;
}
/** Moves the selected notes by grid steps and semitones, as far as a drag could. */
export function nudgeNotes(steps: number, semitones: number, control: string) {
  const list = targets();
  if (!list.length) return notice.show("Select notes to move");
  let moved = false;
  history.run({ label: count("Move", list.length), control }, () => {
    moved = moveBy(list, steps * view.grid, semitones);
  });
  if (!moved) notice.show(steps ? `At the ${steps < 0 ? "start" : "end"} of the clip` : `At the ${semitones < 0 ? "lowest" : "highest"} note`);
}

function resizeBy(list: Target[], grip: "start" | "end", beats: number, fine: boolean) {
  write(list, ({ clip, shown }) => {
    const shortest = Math.min(shown.duration, fine ? MIN_LENGTH : view.grid);
    const end = shown.start + shown.duration;
    if (grip === "end") {
      const longest = clip.duration - shown.start;
      return { duration: tidy(clamp(shown.duration + beats, shortest, longest)) };
    }
    const start = tidy(clamp(shown.start + beats, 0, end - shortest));
    return { start, duration: tidy(end - start) };
  });
}

type Press =
  | { kind: "notes"; grip: NoteGrip; at: Point; px: Pixels; held: Target; list: Target[]; click: () => void }
  | { kind: "marquee"; at: Point; px: Pixels; base: ReadonlySet<number>; before: ReadonlySet<number> }
  | { kind: "velocity"; held: Target; list: Target[] };

class NoteDrag {
  #press: Press | null = null;
  #moving = false;
  /** Selection rectangle while one is being dragged. */
  marquee = $state.raw<{ from: Point; to: Point } | null>(null);

  /** `hit` is the note under the pointer, or null on empty grid. */
  press(at: Point, px: Pixels, hit: { id: number; grip: NoteGrip } | null, shift: boolean) {
    this.#moving = false;
    const before = selection.noteIds;
    if (!hit) {
      const base = shift ? before : new Set<number>();
      this.#press = { kind: "marquee", at, px, base, before };
      selection.selectNotes(base, clipAt(at.beat));
      return;
    }
    const { id, grip } = hit;
    const had = before.has(id);
    if (!had) selection.selectNotes(shift ? [...before, id] : [id]);
    const list = targets();
    const held = list.find((t) => t.note.id === id);
    if (!held) return;
    selection.selectNotes(selection.noteIds, held.clip);
    // What a plain click means is only known once the pointer lifts unmoved.
    const click = () => {
      if (!shift) selection.selectNotes([id]);
      else if (had) selection.selectNotes([...before].filter((other) => other !== id));
    };
    this.#press = { kind: "notes", grip, at, px, held, list, click };
  }

  move(to: Point, px: Pixels, shift: boolean) {
    const p = this.#press;
    if (!p || p.kind === "velocity") return;
    if (!this.#moving) {
      if (Math.hypot(px.x - p.px.x, px.y - p.px.y) < THRESHOLD_PX) return;
      this.#moving = true;
      if (p.kind === "notes") {
        history.begin({ label: count(p.grip === "move" ? "Move" : "Resize", p.list.length) });
      }
    }
    if (p.kind === "marquee") {
      this.marquee = { from: p.at, to };
      selection.selectNotes([...p.base, ...this.#inside(p.at, to)]);
      return;
    }
    const { clip, shown } = p.held;
    const edge = clip.start + shown.start + (p.grip === "end" ? shown.duration : 0);
    const by = snapShift(edge, to.beat - p.at.beat, shift);
    if (p.grip === "move") moveBy(p.list, by, pitchAt(to) - pitchAt(p.at));
    else resizeBy(p.list, p.grip, by, shift);
  }

  /** Starts a velocity drag on a note, along with the rest of the selection. */
  pressVelocity(id: number, value: number) {
    if (!selection.noteIds.has(id)) selection.selectNotes([id]);
    const list = targets();
    const held = list.find((t) => t.note.id === id);
    if (!held) return;
    selection.selectNotes(selection.noteIds, held.clip);
    this.#press = { kind: "velocity", held, list };
    history.begin({ label: "Change velocity" });
    this.moveVelocity(value);
  }
  moveVelocity(value: number) {
    const p = this.#press;
    if (p?.kind !== "velocity") return;
    const by = clamp(Math.round(value), 1, 127) - p.held.shown.velocity;
    write(p.list, ({ shown }) => ({ velocity: clamp(shown.velocity + by, 1, 127) }));
  }

  /** How the view may scroll to follow the drag, or null if it should not:
      whether pitch counts too, and the stretch of beats worth showing. */
  get reach(): { pitch: boolean; from: number; to: number } | null {
    const p = this.#press;
    if (!p || !this.#moving || p.kind === "velocity") return null;
    if (p.kind === "marquee") return { pitch: true, from: 0, to: TOTAL_BEATS };
    const { start, duration } = p.held.clip;
    return { pitch: p.grip === "move", from: start, to: start + duration };
  }

  release() {
    const p = this.#press;
    if (!p) return;
    this.#press = null;
    this.marquee = null;
    if (p.kind === "velocity" || (p.kind === "notes" && this.#moving)) history.commit();
    else if (p.kind === "notes") p.click();
  }
  /** Undoes the drag in progress. Returns false if there was none. */
  cancel(): boolean {
    const p = this.#press;
    if (!p) return false;
    this.#press = null;
    this.marquee = null;
    if (p.kind === "marquee") selection.selectNotes(p.before);
    else if (p.kind === "velocity" || this.#moving) history.cancel();
    return true;
  }

  #inside(a: Point, b: Point): number[] {
    const [left, right] = [Math.min(a.beat, b.beat), Math.max(a.beat, b.beat)];
    const [top, bottom] = [Math.min(a.row, b.row), Math.max(a.row, b.row)];
    return selection.track.clips.flatMap((c) =>
      c.audibleNotes
        .filter((n) => {
          const start = c.start + n.start;
          const row = HIGH - n.pitch;
          return start < right && start + n.duration > left && row < bottom && row + 1 > top;
        })
        .map((n) => n.id),
    );
  }
}

export const noteDrag = new NoteDrag();

/** Adds a note one grid step long in the grid cell at `at`, if a clip is there. */
export function addNote(at: Point) {
  const clip = clipAt(at.beat);
  const pitch = pitchAt(at);
  if (!clip || pitch < LOW || pitch > HIGH) return;
  const cell = Math.floor(at.beat / view.grid) * view.grid;
  const start = tidy(Math.max(0, cell - clip.start));
  const duration = tidy(Math.min(view.grid, clip.duration - start));
  const note = { id: newNoteId(), pitch, start, duration, velocity: NEW_VELOCITY };
  history.run({ label: "Add note" }, () => (clip.notes = [...clip.notes!, note]));
  selection.selectNotes([note.id], clip);
}

export function deleteNotes(verb = "Delete") {
  const list = targets();
  if (!list.length) return;
  const gone = new Set(list.map((t) => t.note.id));
  history.run({ label: count(verb, list.length) }, () => {
    for (const clip of new Set(list.map((t) => t.clip))) {
      clip.notes = clip.notes!.filter((n) => !gone.has(n.id));
    }
  });
  selection.selectNotes([]);
}
