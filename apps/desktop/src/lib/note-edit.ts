/* One-off edits to the selected notes: select all, duplicate, cut, copy, paste and
   quantize. Notes always stay inside their clip. "...Blocked" is as in
   clip-edit.ts. */

import { toTick } from "./clip-edit";
import { history } from "./history.svelte";
import { clipAt, count, deleteNotes, targets, tidy, write } from "./note-drag.svelte";
import { clipboard, newNoteId, notice, selection, transport, view, type Clip, type Note } from "./state.svelte";

/** The clip being edited: the selected one, or else the one at the playhead. */
const openClip = (): Clip | undefined => selection.clip ?? clipAt(transport.position);

export const selectAllBlocked = () => (openClip() ? undefined : "Select a clip first");
/** For the commands that need notes to be selected. */
export const notesBlocked = (verb: string) => (targets().length ? undefined : `Select notes to ${verb}`);

export function selectAllNotes() {
  const clip = openClip();
  if (!clip) return notice.show(selectAllBlocked() ?? "");
  selection.selectNotes(clip.audibleNotes.map((n) => n.id), clip);
}

/** Adds notes to their clips as one edit and selects them. What falls past the
    end of a clip is cut short or left out, and the user is told. */
function insert(verb: string, wanted: { clip: Clip; note: Omit<Note, "id"> }[]) {
  const added = wanted
    .filter(({ clip, note }) => note.start < clip.duration - 1e-6)
    .map(({ clip, note }) => {
      const duration = tidy(Math.min(note.duration, clip.duration - note.start));
      return { clip, note: { ...note, id: newNoteId(), start: tidy(note.start), duration } };
    });
  const lost = wanted.length - added.length;
  if (!added.length) return notice.show("No room before the end of the clip");
  history.run({ label: count(verb, added.length) }, () => {
    for (const clip of new Set(added.map((a) => a.clip))) {
      const own = added.filter((a) => a.clip === clip).map((a) => a.note);
      clip.notes = [...(clip.notes ?? []), ...own];
    }
  });
  selection.selectNotes(added.map((a) => a.note.id), added[0].clip);
  if (lost) notice.show(`${count("Left out", lost)} past the end of the clip`);
}

/** Repeats the selection straight after itself. The distance is rounded up to
    the grid, so a phrase whose last note stops early still repeats in time. */
export function duplicateNotes() {
  const list = targets();
  if (!list.length) return notice.show(notesBlocked("duplicate") ?? "");
  const starts = list.map((t) => t.clip.start + t.shown.start);
  const ends = list.map((t, i) => starts[i] + t.shown.duration);
  const length = Math.max(...ends) - Math.min(...starts);
  const by = Math.ceil(length / view.grid - 1e-6) * view.grid;
  insert(
    "Duplicate",
    list.map(({ clip, shown }) => ({ clip, note: { ...shown, start: shown.start + by } })),
  );
}

export function copyNotes(verb = "Copied") {
  const list = targets();
  if (!list.length) return notice.show(notesBlocked("copy") ?? "");
  const from = Math.min(...list.map((t) => t.clip.start + t.shown.start));
  clipboard.notes = list.map(({ clip, shown: { pitch, start, duration, velocity } }) => ({
    pitch,
    start: clip.start + start - from,
    duration,
    velocity,
  }));
  notice.show(count(verb, list.length));
}
export function cutNotes() {
  const blocked = notesBlocked("cut");
  if (blocked) return notice.show(blocked);
  copyNotes("Cut");
  deleteNotes("Cut");
}

export function pasteNotesBlocked(): string | undefined {
  if (!clipboard.notes.length) return "No notes copied yet";
  const clip = openClip();
  if (!clip) return "Select a clip first";
  const at = toTick(transport.position) - clip.start;
  if (at < 0 || at >= clip.duration) return "Move the playhead inside the clip to paste notes";
}
export function pasteNotes() {
  const blocked = pasteNotesBlocked();
  const clip = openClip();
  if (blocked || !clip) return notice.show(blocked ?? "");
  const at = toTick(transport.position) - clip.start;
  insert(
    "Paste",
    clipboard.notes.map((n) => ({ clip, note: { ...n, start: n.start + at } })),
  );
}

/** The selected notes, or every note of the open clip when none are selected. */
function quantizable() {
  const list = targets();
  const clip = openClip();
  return list.length || !clip ? list : targets(clip);
}
export function quantizeBlocked(): string | undefined {
  if (!quantizable().length) return openClip() ? "This clip has no notes to quantize" : "Select a clip first";
}
/** Moves note starts to the nearest grid line. */
export function quantizeNotes() {
  const blocked = quantizeBlocked();
  if (blocked) return notice.show(blocked);
  const list = quantizable();
  const snapped = (clip: Clip, start: number) => {
    // Grid lines belong to the project, and clips need not start on one.
    let at = Math.round((clip.start + start) / view.grid) * view.grid - clip.start;
    if (at < 0) at += view.grid;
    if (at >= clip.duration - 1e-6) at -= view.grid;
    return at < 0 ? start : tidy(at);
  };
  const late = list.filter(({ clip, shown }) => Math.abs(snapped(clip, shown.start) - shown.start) > 1e-6);
  if (!late.length) return notice.show("Already on the grid");
  history.run({ label: count("Quantize", late.length) }, () =>
    write(late, ({ clip, shown }) => {
      const start = snapped(clip, shown.start);
      return { start, duration: tidy(Math.min(shown.duration, clip.duration - start)) };
    }),
  );
}
