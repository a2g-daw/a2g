/* Every command and shortcut, as data: the only place where they are written down.
   The app's menus, tooltips and list of shortcuts are made from it, and so are the
   tables of the manual (scripts/manual.mjs, which is why nothing is imported here).
   App.svelte acts on the keys. tests/ui/parts/shortcuts.mjs holds the two together.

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
}

export const COMMANDS = {
  new: { label: "New", press: ["Mod+N"], does: "Start a new project", desktop: true },
  open: { label: "Open…", press: ["Mod+O"], does: "Open a project" },
  save: { label: "Save", press: ["Mod+S"], does: "Save the project" },
  saveAs: { label: "Save As…", press: ["Mod+Shift+S"], does: "Save the project to another file", desktop: true },
  quit: { label: "Quit A2G", press: ["Cmd+Q", "Alt+F4"], does: "Quit", desktop: true },
  undo: { label: "Undo", press: ["Mod+Z"], does: "Undo" },
  redo: { label: "Redo", press: ["Mod+Shift+Z", "Ctrl+Y"], does: "Redo" },
  cut: { label: "Cut", press: ["Mod+X"], does: "Cut the selected clips or notes" },
  copy: { label: "Copy", press: ["Mod+C"], does: "Copy the selected clips or notes" },
  paste: { label: "Paste", press: ["Mod+V"], does: "Paste at the playhead" },
  delete: { label: "Delete", press: ["Delete", "Backspace"], does: "Delete the selected clips or notes" },
  duplicate: { label: "Duplicate", press: ["Mod+D"], does: "Duplicate the selected clips or notes" },
  selectAll: { label: "Select All", press: ["Mod+A"], does: "Select all clips, or in the piano roll all notes in the clip" },
  split: { label: "Split at Playhead", press: ["Mod+E"], does: "Split the selected clips at the playhead" },
  quantize: { label: "Quantize", press: ["Q"], does: "Quantize the selected notes, or the whole clip" },
  zoomIn: { label: "Zoom In", press: ["H"], does: "Zoom in in time" },
  zoomOut: { label: "Zoom Out", press: ["G"], does: "Zoom out in time" },
  fit: { label: "Zoom to Fit", press: ["F"], does: "Fit the project, or in the piano roll the clip" },
  shortcuts: { label: "Keyboard Shortcuts", does: "Show the list of shortcuts", desktop: true },
} satisfies Record<string, Listed>;
export type CommandId = keyof typeof COMMANDS;

/** The menus of the desktop app. "-" is a line. Quit and About go where each system has them. */
export const MENUS: { title: string; items: (CommandId | "-")[] }[] = [
  { title: "File", items: ["new", "open", "-", "save", "saveAs"] },
  {
    title: "Edit",
    items: ["undo", "redo", "-", "cut", "copy", "paste", "delete", "duplicate", "selectAll", "-", "split", "quantize"],
  },
  { title: "View", items: ["zoomIn", "zoomOut", "fit"] },
  { title: "Help", items: ["shortcuts"] },
];

export const SHORTCUTS: { title: string; note?: string; keys: Shortcut[] }[] = [
  {
    title: "Playback and timeline",
    keys: [
      { press: ["Space"], does: "Play or pause" },
      { press: ["L"], does: "Turn the loop on or off" },
      { press: ["Shift+M"], does: "Add a marker at the playhead" },
      { press: ["C"], does: "Turn the metronome on or off" },
    ],
  },
  {
    title: "Tracks",
    keys: [
      { press: ["Up"], does: "Select the track above, unless you are working on clips or notes" },
      { press: ["Down"], does: "Select the track below, unless you are working on clips or notes" },
      { press: ["M"], does: "Mute or unmute the selected track" },
      { press: ["S"], does: "Solo or unsolo the selected track" },
      { press: ["R"], does: "Arm or disarm the selected track for recording" },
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
  { title: "Files", keys: [COMMANDS.new, COMMANDS.open, COMMANDS.save, COMMANDS.saveAs, COMMANDS.quit] },
];

/** The keys to show on a system, such as "Cmd+Z". A Mac takes the Ctrl ones too, unsaid. */
export const keysOn = (system: "mac" | "windows", { press = [] }: Shortcut): string[] =>
  press
    .filter((p) => !(system === "mac" ? /^(Ctrl|Alt)\+/ : /^Cmd\+/).test(p))
    .map((p) => p.replace("Mod", system === "mac" ? "Cmd" : "Ctrl"));
