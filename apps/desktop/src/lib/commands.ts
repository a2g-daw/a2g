/* The commands of the toolbar, which the keyboard shares. The editing ones act on
   what the user is working on: notes in the piano roll, or else the clip. */

import {
  copyBlocked,
  copyClip,
  deleteBlocked,
  deleteClip,
  duplicateBlocked,
  duplicateClip,
  pasteBlocked,
  pasteClip,
  splitBlocked,
  splitClip,
} from "./clip-edit";
import { shortcut } from "./format";
import { history } from "./history.svelte";
import { deleteNotes } from "./note-drag.svelte";
import {
  copyNotes,
  duplicateNotes,
  notesBlocked,
  pasteNotes,
  pasteNotesBlocked,
  quantizeBlocked,
  quantizeNotes,
  selectAllBlocked,
  selectAllNotes,
} from "./note-edit";
import { project } from "./project.svelte";
import { GRIDS, selection, view } from "./state.svelte";

export interface Command {
  /** What it would do now, such as "Duplicate notes". */
  name: () => string;
  /** Its shortcut, if it has one. */
  keys?: string;
  /** Why it cannot run now, or undefined if it can. */
  blocked?: () => string | undefined;
  run: () => void;
}

/** True while the piano roll shows a track that can hold notes. */
export const editingNotes = () => view.bottomTab === "pianoroll" && selection.track.kind !== "audio";
/** Working in the piano roll, commands never fall through to the clip. */
const onNotes = () => editingNotes() && selection.scope === "notes";
const inRoll = (blocked: () => string | undefined) => () =>
  editingNotes() ? blocked() : "Open a MIDI or instrument track in the Piano Roll first";
const gridName = () => GRIDS.find((g) => g.beats === view.grid)?.label ?? "the grid";

/** Runs a command, unless a drag is still going on. */
export function run(command: Command) {
  if (!history.busy) command.run();
}

export const commands = {
  new: { name: () => "New project", run: () => project.new() },
  open: { name: () => "Open a project", keys: shortcut("O"), run: () => project.open() },
  save: { name: () => "Save the project", keys: shortcut("S"), run: () => project.save() },
  undo: {
    name: () => (history.undoLabel ? `Undo ${history.undoLabel}` : "Undo"),
    keys: shortcut("Z"),
    blocked: () => (history.undoLabel ? undefined : "Nothing to undo"),
    run: () => history.undo(),
  },
  redo: {
    name: () => (history.redoLabel ? `Redo ${history.redoLabel}` : "Redo"),
    keys: shortcut("Z", true),
    blocked: () => (history.redoLabel ? undefined : "Nothing to redo"),
    run: () => history.redo(),
  },
  copy: {
    name: () => (onNotes() ? "Copy notes" : "Copy clip"),
    keys: shortcut("C"),
    blocked: () => (onNotes() ? notesBlocked("copy") : copyBlocked()),
    run: () => (onNotes() ? copyNotes() : copyClip()),
  },
  paste: {
    name: () => (onNotes() ? "Paste notes at the playhead" : "Paste clip at the playhead"),
    keys: shortcut("V"),
    blocked: () => (onNotes() ? pasteNotesBlocked() : pasteBlocked()),
    run: () => (onNotes() ? pasteNotes() : pasteClip()),
  },
  delete: {
    name: () => (onNotes() ? "Delete notes" : "Delete clip"),
    keys: "Del",
    blocked: () => (onNotes() ? notesBlocked("delete") : deleteBlocked()),
    run: () => (onNotes() ? deleteNotes() : deleteClip()),
  },
  split: {
    name: () => "Split clip at the playhead",
    keys: shortcut("E"),
    blocked: splitBlocked,
    run: splitClip,
  },
  duplicate: {
    name: () => (onNotes() ? "Duplicate notes" : "Duplicate clip"),
    keys: shortcut("D"),
    blocked: () => (onNotes() ? notesBlocked("duplicate") : duplicateBlocked()),
    run: () => (onNotes() ? duplicateNotes() : duplicateClip()),
  },
  selectAll: {
    name: () => "Select all notes in the clip",
    keys: shortcut("A"),
    blocked: inRoll(selectAllBlocked),
    run: selectAllNotes,
  },
  quantize: {
    name: () => `Quantize ${notesBlocked("quantize") ? "the whole clip" : "selected notes"} to ${gridName()}`,
    keys: "Q",
    blocked: inRoll(quantizeBlocked),
    run: quantizeNotes,
  },
} satisfies Record<string, Command>;
