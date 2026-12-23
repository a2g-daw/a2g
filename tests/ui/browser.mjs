// A headless Chrome showing the app, driven over the DevTools protocol without any
// dependencies, and the helpers that the checks in parts/ share. Importing this
// starts the browser and opens the app.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
/** Where the app is served. It has to be the dev server: some checks import modules from it. */
export const appUrl = process.env.A2G_URL ?? "http://127.0.0.1:8322/";
// Everything temporary goes in one folder, which goes when the run ends, however it
// ends. Only SIGKILL cannot be caught, so each run also sweeps up after dead ones.
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
for (const f of readdirSync(tmpdir())) {
  const pid = /^a2g-run-(\d+)-/.exec(f)?.[1];
  if (pid && !alive(+pid)) {
    spawnSync("pkill", ["-KILL", "-f", `user-data-dir=.*/${f}/`]);
    rmSync(join(tmpdir(), f), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}
const scratch = mkdtempSync(join(tmpdir(), `a2g-run-${process.pid}-`));
/** A new temporary folder, deleted when the run ends. */
export const scratchDir = (name) => mkdtempSync(join(scratch, name));
function findChrome() {
  const known = [
    process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ];
  const found = known.find((path) => path && existsSync(path));
  if (!found) throw new Error("Chrome was not found. Set CHROME to the path of its program.");
  return found;
}
let chrome;
const clean = () => {
  chrome?.kill("SIGKILL");
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
};
process.on("exit", clean);
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => process.exit(1));
chrome = spawn(findChrome(), [
  "--headless=new",
  "--mute-audio",
  "--disable-gpu",
  "--hide-scrollbars",
  "--window-size=1680,1000",
  "--remote-debugging-port=0",
  `--user-data-dir=${scratchDir("chrome-")}`,
  "about:blank",
]);
const browserWs = await new Promise((ok, no) => {
  setTimeout(() => no(new Error("chrome start timeout")), 20000).unref();
  chrome.stderr.on("data", (d) => {
    const m = /ws:\/\/\S+/.exec(d);
    if (m) ok(m[0]);
  });
});
const list = await (await fetch(`http://${new URL(browserWs).host}/json`)).json();
const ws = new WebSocket(list.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
export const chooser = { open: null };
let id = 0;
const wait = new Map();
const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) {
    wait.get(d.id)(d.result ?? d);
    return;
  }
  if (d.method === "Page.fileChooserOpened") chooser.open?.(d.params.backendNodeId);
  if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description);
  if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type))
    errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
};
export const send = (method, params = {}) =>
  new Promise((r) => {
    wait.set(++id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`${e}: ${r.exceptionDetails.exception?.description}`);
  return r.result.value;
};
export const box = (sel) =>
  ev(
    `(()=>{const e=${sel.startsWith("(") ? sel : `document.querySelector(${JSON.stringify(sel)})`};const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,l:r.x,t:r.y,w:r.width,h:r.height}})()`,
  );
export const mouse = (type, x, y, extra = {}) =>
  send("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: "left",
    buttons: type === "mouseReleased" ? 0 : 1,
    clickCount: 1,
    ...extra,
  });
export const click = async (x, y) => {
  await mouse("mousePressed", x, y);
  await mouse("mouseReleased", x, y);
  await sleep(60);
};
export const clickOn = async (sel) => {
  const b = await box(sel);
  await click(b.x, b.y);
};
export const dragBy = async (sel, dx, dy) => {
  const b = await box(sel);
  await mouse("mousePressed", b.x, b.y);
  for (let i = 1; i <= 5; i++) await mouse("mouseMoved", b.x + (dx * i) / 5, b.y + (dy * i) / 5);
  await mouse("mouseReleased", b.x + dx, b.y + dy);
  await sleep(60);
};
export const key = async (k, code = k, mods = 0) => {
  const vk =
    { " ": 32, ArrowDown: 40, ArrowUp: 38, Delete: 46, Backspace: 8, Escape: 27, Enter: 13 }[k] ??
    k.toUpperCase().charCodeAt(0);
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: k,
    code,
    text: k === "Enter" ? "\r" : k.length === 1 ? k : undefined,
    windowsVirtualKeyCode: vk,
    modifiers: mods,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: k,
    code,
    windowsVirtualKeyCode: vk,
    modifiers: mods,
  });
  await sleep(60);
};
/** Saves a screenshot at `path`. */
export const shot = async (path) => {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path, Buffer.from(r.data, "base64"));
};
export const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).textContent.trim()`);
// Clip editing helpers: the nth clip of a track, and drags that can be held open.
export const CLIP = (track, i) => `(document.querySelectorAll('[data-track=${track}] .clip')[${i}])`;
export const press = (x, y) => mouse("mousePressed", x, y);
export const slide = async (x, y, dx, modifiers = 0) => {
  for (let i = 1; i <= 5; i++) await mouse("mouseMoved", x + (dx * i) / 5, y, { modifiers });
  await sleep(60);
};
export const dragClip = async (sel, grip, dx, modifiers = 0) => {
  const b = await box(sel);
  const x = grip === "start" ? b.l + 3 : grip === "end" ? b.l + b.w - 3 : b.x;
  await press(x, b.y);
  await slide(x, b.y, dx, modifiers);
  await mouse("mouseReleased", x + dx, b.y, { modifiers });
  await sleep(60);
};
// Readouts that several parts use.
export const pos = () => text(".pos b");
export const sel = () =>
  Promise.all([
    text(".inspector h2"),
    ev(`document.querySelector('.strip.selected').getAttribute('aria-label')`),
    ev(`document.querySelector('.row.selected .tname').textContent`),
  ]);
export const inspDb = () => text(".ctl output");
await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 1680,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
// The app remembers its zoom and scroll; every page here starts without them.
export const forget = (
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "try { localStorage.clear() } catch {}" })
).identifier;
await send("Page.navigate", { url: appUrl });
await sleep(2500);
let failed = 0;
export const check = (name, ok, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};

/** Prints the outcome, closes the browser and ends the process. */
export async function finish(error) {
  if (error) {
    failed++;
    console.log("ERROR", error);
  }
  console.log("console errors:", errors.length ? errors : "none");
  const gone = new Promise((r) => chrome.once("exit", r));
  chrome.kill();
  await Promise.race([gone, sleep(3000)]);
  process.exit(failed || errors.length ? 1 : 0);
}
