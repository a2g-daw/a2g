/* What the commands do, for the menus, the toolbar and the keyboard. Their labels and keys
   are in command-list.ts. The editing ones act on
   what the user is working on: notes in the piano roll, or else the selected clips. */

import {
  clipsBlocked,
  copyClips,
  cutClips,
  deleteClips,
  duplicateBlocked,
  duplicateClips,
  nudgeClips,
  nudgeLanes,
  pasteBlocked,
  pasteClips,
  selectAllClips,
  selectAllClipsBlocked,
  splitBlocked,
  splitClips,
  splittable,
} from "./clip-edit";
import { COMMANDS, type CommandId } from "./command-list";
import { desktop } from "./desktop";
import { shortcut } from "./format";
import { history, toggleArm, toggleMute, toggleSolo } from "./history.svelte";
import { addMarker } from "./markers";
import { count, deleteNotes, nudgeNotes, targets } from "./note-drag.svelte";
import {
  copyNotes,
  cutNotes,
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
import { revealTrack } from "./reveal";
import { clipboard, GRIDS, selection, transport, view } from "./state.svelte";
import { addTrack, deleteTrack, deleteTrackBlocked, duplicateTrack } from "./track-edit";

export interface Command {
  /** What it would do now, such as "Duplicate notes". */
  name: () => string;
  /** Its shortcut, if it has one. */
  keys?: string;
  /** Why it cannot run now, or undefined if it can. */
  blocked?: () => string | undefined;
  /** For one that switches something: whether it is on. */
  on?: () => boolean;
  run: () => void;
}

/** True while the piano roll shows a track that can hold notes. */
export const editingNotes = () => view.bottomTab === "pianoroll" && selection.track.kind !== "audio";
/** True if the piano roll is also where the user clicked last. */
export const inPianoRoll = () => editingNotes() && view.editor === "pianoroll";
/** Working in the piano roll, commands never fall through to the clips. */
const onNotes = () => editingNotes() && selection.scope === "notes";
/** The arrow keys also mean notes when none are selected but the piano roll was clicked. */
const arrowsOnNotes = () => onNotes() || inPianoRoll();
/** Whether up and down move the selected clips or notes. If not, they go through the tracks. */
export const arrowsMove = () =>
  selection.lead === "items" && (arrowsOnNotes() ? targets().length > 0 : selection.clip !== undefined);
/** One press of an arrow key: `dx` to the right, `dy` down. With the same `control`,
    presses in quick succession are one step to undo. */
export function nudge(dx: number, dy: number, control: string) {
  if (arrowsOnNotes()) return nudgeNotes(dx, -dy, control);
  if (dx) return nudgeClips(dx, control);
  nudgeLanes(dy, control);
  revealTrack();
}
/** "Copy notes", "Copy clip" or "Copy 3 clips". */
const named = (verb: string) => () =>
  onNotes() ? `${verb} notes` : count(verb, Math.max(1, selection.clips.length), "clip");
const gridName = () => GRIDS.find((g) => g.beats === view.grid)?.label ?? "the grid";

/** Runs a command, unless a drag is still going on. */
export function run(command: Command) {
  if (!history.busy) command.run();
}

export const commands = {
  new: { name: () => "New project", keys: desktop ? shortcut(COMMANDS.new) : undefined, run: () => project.new() },
  open: { name: () => "Open a project", keys: shortcut(COMMANDS.open), run: () => project.open() },
  save: { name: () => "Save the project", keys: shortcut(COMMANDS.save), run: () => project.save() },
  saveAs: { name: () => "Save the project to another file", keys: shortcut(COMMANDS.saveAs), run: () => project.save(true) },
  undo: {
    name: () => (history.undoLabel ? `Undo ${history.undoLabel}` : "Undo"),
    keys: shortcut(COMMANDS.undo),
    blocked: () => (history.undoLabel ? undefined : "Nothing to undo"),
    run: () => history.undo(),
  },
  redo: {
    name: () => (history.redoLabel ? `Redo ${history.redoLabel}` : "Redo"),
    keys: shortcut(COMMANDS.redo),
    blocked: () => (history.redoLabel ? undefined : "Nothing to redo"),
    run: () => history.redo(),
  },
  cut: {
    name: named("Cut"),
    keys: shortcut(COMMANDS.cut),
    blocked: () => (onNotes() ? notesBlocked("cut") : clipsBlocked("cut")),
    run: () => (onNotes() ? cutNotes() : cutClips()),
  },
  copy: {
    name: named("Copy"),
    keys: shortcut(COMMANDS.copy),
    blocked: () => (onNotes() ? notesBlocked("copy") : clipsBlocked("copy")),
    run: () => (onNotes() ? copyNotes() : copyClips()),
  },
  paste: {
    name: () => (onNotes() ? "Paste notes" : count("Paste", Math.max(1, clipboard.clips.length), "clip")) + " at the playhead",
    keys: shortcut(COMMANDS.paste),
    blocked: () => (onNotes() ? pasteNotesBlocked() : pasteBlocked()),
    run: () => (onNotes() ? pasteNotes() : pasteClips()),
  },
  delete: {
    name: named("Delete"),
    keys: "Del",
    blocked: () => (onNotes() ? notesBlocked("delete") : clipsBlocked("delete")),
    run: () => (onNotes() ? deleteNotes() : deleteClips()),
  },
  split: {
    name: () => `${count("Split", Math.max(1, splittable().length), "clip")} at the playhead`,
    keys: shortcut(COMMANDS.split),
    blocked: splitBlocked,
    run: splitClips,
  },
  duplicate: {
    name: named("Duplicate"),
    keys: shortcut(COMMANDS.duplicate),
    blocked: () => (onNotes() ? notesBlocked("duplicate") : duplicateBlocked()),
    run: () => (onNotes() ? duplicateNotes() : duplicateClips()),
  },
  selectAll: {
    name: () => (inPianoRoll() ? "Select all notes in the clip" : "Select all clips"),
    keys: shortcut(COMMANDS.selectAll),
    blocked: () => (inPianoRoll() ? selectAllBlocked() : selectAllClipsBlocked()),
    run: () => (inPianoRoll() ? selectAllNotes() : selectAllClips()),
  },
  quantize: {
    name: () => `Quantize ${notesBlocked("quantize") ? "the whole clip" : "selected notes"} to ${gridName()}`,
    keys: shortcut(COMMANDS.quantize),
    blocked: () =>
      editingNotes() ? quantizeBlocked() : "Open a MIDI or instrument track in the Piano Roll first",
    run: quantizeNotes,
  },
  addMidi: { name: () => "Add a MIDI track", run: () => addTrack("midi") },
  addInstrument: { name: () => "Add an instrument track", run: () => addTrack("instrument") },
  addAudio: { name: () => "Add an audio track", run: () => addTrack("audio") },
  duplicateTrack: { name: () => "Duplicate the track", run: () => duplicateTrack(selection.track) },
  deleteTrack: { name: () => "Delete the track", blocked: deleteTrackBlocked, run: () => deleteTrack(selection.track) },
  mute: { name: () => "Mute", on: () => selection.track.muted, run: () => toggleMute(selection.track) },
  solo: { name: () => "Solo", on: () => selection.track.solo, run: () => toggleSolo(selection.track) },
  arm: { name: () => "Arm for recording", on: () => selection.track.armed, run: () => toggleArm(selection.track) },
  play: { name: () => (transport.playing ? "Pause" : "Play"), run: () => transport.togglePlay() },
  stop: { name: () => "Stop", run: () => transport.stop() },
  toStart: { name: () => "Return to start", run: () => transport.toStart() },
  loop: {
    name: () => "Loop",
    blocked: () => (transport.region ? undefined : "Drag along the ruler to set a loop first"),
    on: () => transport.looping,
    run: () => transport.toggleLoop(),
  },
  metronome: { name: () => "Metronome", on: () => transport.metronome, run: () => (transport.metronome = !transport.metronome) },
  marker: { name: () => "Add a marker at the playhead", run: addMarker },
  mixer: { name: () => "Show the mixer", on: () => view.bottomTab === "mixer", run: () => (view.bottomTab = "mixer") },
  pianoRoll: {
    name: () => "Show the piano roll",
    on: () => view.bottomTab === "pianoroll",
    run: () => (view.bottomTab = view.editor = "pianoroll"),
  },
} satisfies Partial<Record<CommandId, Command>>;
