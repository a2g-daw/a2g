// What only the desktop app does: files on disk, the menus, and closing the window. The
// Rust side is played by a stand-in here; `cargo test` covers how files are written.
import { MENUS } from "../../../apps/desktop/src/lib/command-list.ts";
import { appUrl, check, CLIP, clickOn, ev, key, send, sleep, text } from "../browser.mjs";

const standIn = () => {
  const callbacks = new Map();
  let id = 0;
  const shell = (window.shell = { calls: [], answers: {}, menu: new Map(), submenus: [], listeners: {} });
  const byRid = (rid) => [...shell.menu.values()].find((i) => i.rid === rid);
  const own = {
    "plugin:menu|new": ({ kind, options, handler }) => {
      if (kind === "MenuItem" || kind === "Check") shell.menu.set(options.text.split("\t")[0], { enabled: true, ...options, handler, rid: ++id });
      if (kind === "Submenu") shell.submenus.push(options.text);
      return [id, String(id)];
    },
    "plugin:menu|set_enabled": ({ rid, enabled }) => void (byRid(rid).enabled = enabled),
    "plugin:menu|set_checked": ({ rid, checked }) => void (byRid(rid).checked = checked),
    "plugin:event|listen": ({ event, handler }) => ((shell.listeners[event] = handler), ++id),
    "plugin:app|version": () => "0.0.0",
  };
  window.isTauri = true;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
    transformCallback: (f) => (callbacks.set(++id, f), id),
    unregisterCallback: (n) => callbacks.delete(n),
    async invoke(command, args) {
      if (own[command]) return own[command](args);
      shell.calls.push([command, args]);
      const answer = shell.answers[command];
      if (answer?.error) throw answer.error;
      return answer ?? null;
    },
  };
  let n = {};
  shell.pick = (label) => {
    const item = shell.menu.get(label);
    if (!item.enabled) throw new Error(`${label} is dimmed`);
    if ("checked" in item) item.checked = !item.checked; // as the system does
    const { handler } = item;
    n[label] ??= 0;
    callbacks.get(handler.id)({ index: n[label]++, message: label });
  };
  shell.close = () => callbacks.get(shell.listeners["tauri://close-requested"])({ event: "", id: 0, payload: null });
};
await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${standIn})()` });
await send("Page.navigate", { url: appUrl });
await sleep(2000);

const pick = async (label) => {
  await ev(`shell.pick(${JSON.stringify(label)})`);
  await sleep(80);
};
const answer = (command, value) => ev(`void (shell.answers.${command} = ${JSON.stringify(value)})`);
/** What was asked of the shell since the last time. */
const calls = () => ev("shell.calls.splice(0)");
const names = (list) => list.map(([command]) => command).join(" ");
const file = () => text(".status .file span"),
  said = () => text(".status .right"),
  dirty = () => ev("!!document.querySelector('.status .file i')"),
  asked = () => ev("!!document.querySelector('dialog')");
const edit = async () => {
  await clickOn(CLIP("piano", 0));
  await key("Delete");
};

// The menus.
{
  const made = await ev("[...shell.menu.keys()]");
  const flat = (items) => items.flatMap((i) => i.items ? flat(i.items) : i === "-" ? [] : [i]);
  const wanted = flat(MENUS).length + 2; // and Close and Quit
  check("the menus have every command", made.length === wanted, made.join(", "));
  const plain = await ev("[...shell.menu.values()].filter(i => i.accelerator && !/^Cmd\\+/.test(i.accelerator)).length");
  check("...and take no key that belongs to text", plain === 0);
  const top = await ev("shell.submenus.join()");
  check("the menus, from the left", top === "Export,A2G,File,Edit,Track,Transport,View,Window,Help", top);
}
/** The items of these names that can be picked. */
const live = (...labels) => ev(`${JSON.stringify(labels)}.filter(l => shell.menu.get(l).enabled).join()`);
const on = (...labels) => ev(`${JSON.stringify(labels)}.filter(l => shell.menu.get(l).checked).join()`);
{
  const exports = await ev("[...shell.menu.values()].filter(i => / – /.test(i.text)).map(i => i.text + (i.enabled ? '!' : '')).join()");
  check(
    "Export has what is to come, dimmed, with the reason",
    exports === "Audio Mixdown (WAV) – needs the audio engine,Stems (One WAV per Track) – needs the audio engine,MIDI File – not built yet",
    exports,
  );
  const EDIT = ["Undo", "Redo", "Cut", "Copy", "Paste", "Duplicate", "Delete", "Select All", "Split at Playhead", "Quantize"];
  await clickOn('[aria-label="Select Guitar"]');
  check("the Edit menu dims what cannot run, as the toolbar does", (await live(...EDIT)) === "Select All", await live(...EDIT));
  await clickOn(CLIP("piano", 1));
  check("...and follows the selection", (await live(...EDIT)) === "Cut,Copy,Duplicate,Delete,Select All", await live(...EDIT));
  const ticks = () => on("Mute", "Solo", "Arm for Recording", "Loop", "Metronome", "Mixer", "Piano Roll");
  check("ticks show what is on", (await ticks()) === "Mixer", await ticks());
  for (const label of ["Mute", "Metronome", "Piano Roll", "Piano Roll"]) await pick(label);
  check("...and stay true, also when nothing changes", (await ticks()) === "Mute,Metronome,Piano Roll", await ticks());
  await key("m", "KeyM");
  await key("c", "KeyC");
  await pick("Mixer");
  check("...and when a key does it", (await ticks()) === "Mixer", await ticks());
  check("Loop waits for a region", (await live("Loop")) === "");
  const rows = () => ev("[...document.querySelectorAll('.row .tname')].map(e => e.textContent.trim()).join()");
  const before = await rows();
  await pick("Add Audio Track");
  check("Track adds a track", (await rows()) === before.replace("Piano,", "Piano,Audio 1,"), await rows());
  await pick("Delete Track");
  check("...and deletes it", (await rows()) === before, await rows());
  await pick("Play or Pause");
  check("Transport plays", await ev("!!document.querySelector('[aria-label=Pause]')"));
  await pick("Stop");
  await pick("Return to Start");
  check("...stops and returns", (await text(".pos b")) === "1.1.000");
  check("all of that on the same menus", (await ev("shell.submenus.length")) === 9);
  await send("Page.navigate", { url: appUrl });
  await sleep(2000);
}

// Saving.
await calls();
await edit();
check("an edit shows as unsaved", await dirty());
await pick("Save");
let made = await calls();
check("the first save asks for a place", names(made) === "save_project_as" && made[0][1].name === "untitled.a2g", names(made));
check("...and if none is picked, nothing is saved", (await dirty()) && (await file()) === "untitled.a2g");
await answer("save_project_as", "/Music/First song.a2g");
await key("s", "KeyS", 4);
made = await calls();
check("saved, it has the name of the file", (await file()) === "First song.a2g" && !(await dirty()) && (await said()) === "Saved First song.a2g", await said());
check("...and the file has the project", JSON.parse(made[0][1].text).tracks.length === 6);
await pick("Undo");
check("the Edit menu works", await dirty());
await key("s", "KeyS", 4);
made = await calls();
check("the next save goes to the same file", names(made) === "save_project" && made[0][1].path === "/Music/First song.a2g" && !(await dirty()), names(made));
await answer("save_project_as", "C:\\Songs\\Second.a2g");
await key("S", "KeyS", 12);
check("Save As asks again", names(await calls()) === "save_project_as" && (await file()) === "Second.a2g", await file());
await edit();
await answer("save_project", { error: "No space left on device" });
await pick("Save");
check("a failed save says so and stays unsaved", (await dirty()) && /^Not saved.*No space left/.test(await said()), await said());

// New and Open.
await calls();
await key("n", "KeyN", 4);
check("New asks about unsaved edits", await asked());
await pick("Save As…");
await clickOn("dialog .save");
await sleep(80);
check("...and if saving fails, the project stays", (await file()) === "Second.a2g" && (await dirty()));
await answer("save_project", null);
await key("n", "KeyN", 4);
await clickOn("dialog .save");
await sleep(80);
check("...or goes once it is saved", (await file()) === "untitled.a2g" && (await ev("document.querySelectorAll('.row').length")) === 1);
await calls();
await pick("Save");
check("a new project has no file yet", names(await calls()) === "save_project_as");
await answer("open_project", { path: "/Music/First song.a2g", text: made[0][1].text });
await pick("Open…");
check("Open reads the picked file", (await file()) === "First song.a2g" && (await ev("document.querySelectorAll('.row').length")) === 6, await said());
await calls();
await pick("Save");
made = await calls();
check("...and saving goes back to it", names(made) === "save_project" && made[0][1].path === "/Music/First song.a2g");
await answer("open_project", { error: "Cannot open /x.a2g: Permission denied" });
await key("o", "KeyO", 4);
check("a file that cannot be read is said", (await said()) === "Cannot open /x.a2g: Permission denied", await said());

// Text fields, zoom and help.
{
  const rename = (n) => ev(`document.querySelector('.tname').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,detail:${n}}))`);
  await rename(2);
  await sleep(80);
  const typing = await ev("document.activeElement.matches('input.tname')");
  check("while a name is typed, the Edit menu is for its text", (await live("Copy", "Paste", "Split at Playhead")) === "Copy,Paste");
  await calls();
  await pick("Paste");
  made = await calls();
  check("Paste goes to a text field that is in use", typing && names(made) === "edit_text" && made[0][1].action === "paste", names(made));
  await key("Escape");
  const width = () => ev("document.querySelector('.arrangement .ruler').getBoundingClientRect().width");
  const before = await width();
  await pick("Zoom In");
  await sleep(100);
  const zoomed = await width();
  await pick("Zoom to Fit");
  await sleep(100);
  check("View zooms", zoomed > before * 1.4 && Math.abs((await width()) - before) < 2, `${before} ${zoomed} ${await width()}`);
  await pick("Keyboard Shortcuts");
  check("Help lists the shortcuts", /⇧|Cmd\+Shift\+S/.test(await text("dialog")) && !/Alt\+F4|Ctrl/.test(await text("dialog")));
  const was = await ev("document.querySelectorAll('.arrangement .clip').length");
  await key("m", "KeyM");
  await pick("Select All");
  await pick("Mute");
  check("...and has the app to itself", (await ev("document.querySelectorAll('.arrangement .clip').length")) === was && !(await dirty()));
  await clickOn("dialog button");
  check("...until it is closed", !(await asked()));
}

// Closing the window.
await calls();
await ev("shell.close()");
await sleep(80);
check("with nothing unsaved, the window just closes", names(await calls()) === "plugin:window|destroy");
await edit();
await ev("void shell.close()");
await sleep(80);
check("with unsaved edits it asks first", (await asked()) && names(await calls()) === "");
await key("Escape");
check("...and stays if told to", !(await asked()) && names(await calls()) === "");
await ev("void shell.close()");
await sleep(80);
await clickOn("dialog .save");
await sleep(80);
check("...or saves, then closes", names(await calls()) === "save_project plugin:window|destroy");
await edit();
await ev("void shell.close()");
await sleep(80);
await clickOn("dialog .discard");
await sleep(80);
check("...or just closes", names(await calls()) === "plugin:window|destroy");
await pick("Quit A2G");
await pick("Close Window");
check("Quit and Close Window take the same way", names(await calls()) === "plugin:window|close plugin:window|close");
