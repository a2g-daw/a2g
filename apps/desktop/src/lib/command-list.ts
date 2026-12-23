/* Every command and shortcut, as data: the only place where they are written down.
   The app's menus, toolbar, tooltips and list of shortcuts are made from it, and so are the
   tables of the manual (scripts/manual.mjs, which is why nothing is imported here).
   commands.ts says what each one does, and App.svelte acts on the keys. tests/ui/parts/shortcuts.mjs holds the two together.

   In `press`, "Mod" is Cmd on a Mac and Ctrl on Windows. */

export interface Shortcut {
  press?: string[];
  does: string;
  /** Only the desktop app has it. A browser keeps such keys for itself. */
  desktop?: true;
}
/** A command as the menus have it. */
export interface Listed extends Shortcut {
  label: string;
  /** Its label in the toolbar, if that is another one. */
  short?: string;
  /** Not built yet, and why. The menus show it dimmed, with the reason. */
  waits?: string;
}

export const COMMANDS = {
  new: { label: "New", press: ["Mod+N"], does: "Start a new project", desktop: true },
  open: { label: "Open…", short: "Open", press: ["Mod+O"], does: "Open a project" },
  save: { label: "Save", press: ["Mod+S"], does: "Save the project" },
  saveAs: { label: "Save As…", press: ["Mod+Shift+S"], does: "Save the project to another file", desktop: true },
  exportMix: { label: "Audio Mixdown (WAV)", does: "Render the song to one audio file", waits: "needs the audio engine" },
  exportStems: { label: "Stems (One WAV per Track)", does: "Render each track to an audio file of its own", waits: "needs the audio engine" },
  exportMidi: { label: "MIDI File", does: "Write the notes to a standard MIDI file", waits: "not built yet" },
  close: { label: "Close Window", press: ["Cmd+W"], does: "Close the window", desktop: true },
  quit: { label: "Quit A2G", press: ["Cmd+Q", "Alt+F4"], does: "Quit", desktop: true },
  undo: { label: "Undo", press: ["Mod+Z"], does: "Undo" },
  redo: { label: "Redo", press: ["Mod+Shift+Z", "Ctrl+Y"], does: "Redo" },
  cut: { label: "Cut", press: ["Mod+X"], does: "Cut the selected clips or notes" },
  copy: { label: "Copy", press: ["Mod+C"], does: "Copy the selected clips or notes" },
  paste: { label: "Paste", press: ["Mod+V"], does: "Paste at the playhead" },
  delete: { label: "Delete", press: ["Delete", "Backspace"], does: "Delete the selected clips or notes" },
  duplicate: { label: "Duplicate", press: ["Mod+D"], does: "Duplicate the selected clips or notes" },
  selectAll: { label: "Select All", short: "Select all", press: ["Mod+A"], does: "Select all clips, or in the piano roll all notes in the clip" },
  split: { label: "Split at Playhead", short: "Split", press: ["Mod+E"], does: "Split the selected clips at the playhead" },
  quantize: { label: "Quantize", press: ["Q"], does: "Quantize the selected notes, or the whole clip" },
  addMidi: { label: "Add MIDI Track", does: "Add a MIDI track below the selected one" },
  addInstrument: { label: "Add Instrument Track", does: "Add an instrument track below the selected one" },
  addAudio: { label: "Add Audio Track", does: "Add an audio track below the selected one" },
  duplicateTrack: { label: "Duplicate Track", does: "Duplicate the selected track with its clips" },
  deleteTrack: { label: "Delete Track", does: "Delete the selected track" },
  mute: { label: "Mute", press: ["M"], does: "Mute or unmute the selected track" },
  solo: { label: "Solo", press: ["S"], does: "Solo or unsolo the selected track" },
  arm: { label: "Arm for Recording", press: ["R"], does: "Arm or disarm the selected track for recording" },
  play: { label: "Play or Pause", press: ["Space"], does: "Play or pause" },
  stop: { label: "Stop", does: "Stop, or return to the start if it has stopped" },
  toStart: { label: "Return to Start", does: "Move the playhead to bar 1" },
  loop: { label: "Loop", press: ["L"], does: "Turn the loop on or off" },
  metronome: { label: "Metronome", press: ["C"], does: "Turn the metronome on or off" },
  marker: { label: "Add Marker", press: ["Shift+M"], does: "Add a marker at the playhead" },
  mixer: { label: "Mixer", does: "Show the mixer in the lower panel" },
  pianoRoll: { label: "Piano Roll", does: "Show the piano roll in the lower panel" },
  zoomIn: { label: "Zoom In", press: ["H"], does: "Zoom in in time" },
  zoomOut: { label: "Zoom Out", press: ["G"], does: "Zoom out in time" },
  fit: { label: "Zoom to Fit", press: ["F"], does: "Fit the project, or in the piano roll the clip" },
  shortcuts: { label: "Keyboard Shortcuts", does: "Show the list of shortcuts", desktop: true },
} satisfies Record<string, Listed>;
export type CommandId = keyof typeof COMMANDS;

/** The commands of the toolbar, by group. They are also the names of its icons. */
export const TOOLBAR = [
  { label: "File", items: ["new", "open", "save"] },
  { label: "History", items: ["undo", "redo"] },
  { label: "Clipboard", items: ["cut", "copy", "paste", "delete"] },
  { label: "Edit", items: ["split", "duplicate", "selectAll", "quantize"] },
] as const;

export interface MenuList {
  title: string;
  items: (CommandId | "-" | MenuList)[];
}
/** The menus of the desktop app. "-" is a line. Close, Quit and About are not here: they go
    where each system has them (menu.ts). */
export const MENUS: MenuList[] = [
  {
    title: "File",
    items: ["new", "open", "-", "save", "saveAs", "-", { title: "Export", items: ["exportMix", "exportStems", "exportMidi"] }],
  },
  {
    title: "Edit",
    items: ["undo", "redo", "-", "cut", "copy", "paste", "duplicate", "delete", "-", "selectAll", "-", "split", "quantize"],
  },
  {
    title: "Track",
    items: ["addMidi", "addInstrument", "addAudio", "-", "duplicateTrack", "deleteTrack", "-", "mute", "solo", "arm"],
  },
  { title: "Transport", items: ["play", "stop", "toStart", "-", "loop", "metronome", "-", "marker"] },
  { title: "View", items: ["mixer", "pianoRoll", "-", "zoomIn", "zoomOut", "fit"] },
  { title: "Help", items: ["shortcuts"] },
];

export const SHORTCUTS: { title: string; note?: string; keys: Shortcut[] }[] = [
  {
    title: "Playback and timeline",
    keys: [
      COMMANDS.play,
      COMMANDS.loop,
      COMMANDS.marker,
      COMMANDS.metronome,
    ],
  },
  {
    title: "Tracks",
    keys: [
      { press: ["Up"], does: "Select the track above, unless you are working on clips or notes" },
      { press: ["Down"], does: "Select the track below, unless you are working on clips or notes" },
      COMMANDS.mute,
      COMMANDS.solo,
      COMMANDS.arm,
    ],
  },
  {
    title: "Editing",
    keys: [
      COMMANDS.undo,
      COMMANDS.redo,
      COMMANDS.cut,
      COMMANDS.copy,
      COMMANDS.paste,
      COMMANDS.duplicate,
      COMMANDS.delete,
      COMMANDS.selectAll,
      COMMANDS.split,
      { press: ["Left", "Right"], does: "Move the selected clips or notes by one grid step" },
      { press: ["Up", "Down"], does: "Move the selected clips to the next track, or notes by a semitone" },
      { press: ["Escape"], does: "Cancel a drag, or deselect all notes" },
    ],
  },
  {
    title: "Piano roll",
    keys: [
      COMMANDS.quantize,
      { press: ["Shift+G"], does: "Zoom out in pitch" },
      { press: ["Shift+H"], does: "Zoom in in pitch" },
    ],
  },
  {
    title: "Zoom",
    note: "These act on the editor you clicked last.",
    keys: [COMMANDS.zoomOut, COMMANDS.zoomIn, COMMANDS.fit],
  },
  { title: "Files", keys: [COMMANDS.new, COMMANDS.open, COMMANDS.save, COMMANDS.saveAs, COMMANDS.close, COMMANDS.quit] },
];

/** The keys to show on a system, such as "Cmd+Z". A Mac takes the Ctrl ones too, unsaid. */
export const keysOn = (system: "mac" | "windows", { press = [] }: Shortcut): string[] =>
  press
    .filter((p) => !(system === "mac" ? /^(Ctrl|Alt)\+/ : /^Cmd\+/).test(p))
    .map((p) => p.replace("Mod", system === "mac" ? "Cmd" : "Ctrl"));
