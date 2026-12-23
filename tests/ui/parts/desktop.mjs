// What only the desktop app does: files on disk, the menus, and closing the window. The
// Rust side is played by a stand-in here; `cargo test` covers how files are written.
import { MENUS } from "../../../apps/desktop/src/lib/command-list.ts";
import { appUrl, check, CLIP, clickOn, ev, key, send, sleep, text } from "../browser.mjs";

const standIn = () => {
  const callbacks = new Map();
  let id = 0;
  const shell = (window.shell = { calls: [], answers: {}, menu: new Map(), listeners: {} });
  const own = {
    "plugin:menu|new": ({ kind, options, handler }) => {
      if (kind === "MenuItem") shell.menu.set(options.text.split("\t")[0], { ...options, handler });
      return [++id, String(id)];
    },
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
    const { handler } = shell.menu.get(label);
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
  const wanted = MENUS.flatMap((m) => m.items).filter((i) => i !== "-").length + 1; // and Quit
  check("the menus have every command", made.length === wanted, made.join(", "));
  const plain = await ev("[...shell.menu.values()].filter(i => i.accelerator && !/^Cmd\\+/.test(i.accelerator)).length");
  check("...and take no key that belongs to text", plain === 0);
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
await pick("Redo");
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
  await pick("Delete");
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
check("Quit takes the same way", names(await calls()) === "plugin:window|close");
