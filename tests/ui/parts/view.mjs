// Undo for mixer switches, the metronome, zoom keys, and what a reload keeps.
import {
  CLIP,
  appUrl,
  box,
  check,
  click,
  clickOn,
  dragBy,
  ev,
  forget,
  key,
  send,
  sleep,
  text,
} from "../browser.mjs";

const load = async () => {
  await send("Page.navigate", { url: appUrl });
  await sleep(2000);
};
await load();
const undo = () => key("z", "KeyZ", 4),
  redo = () => key("z", "KeyZ", 12),
  tip = (b = "Undo") => ev(`document.querySelector('[aria-label=${b}]').title`),
  off = () => ev("document.querySelector('[aria-label=Undo]').disabled"),
  hints = () => text(".status .keys"),
  said = () => text(".right");
const arr = () =>
  ev(
    "(()=>{const a=document.querySelector('.arrangement');return{ppb:document.querySelector('.arrangement .ruler').getBoundingClientRect().width/64,x:a.scrollLeft,y:a.scrollTop,page:a.clientWidth-248}})()",
  );
const roll = () =>
  ev(
    "(()=>{const s=document.querySelector('.roll .grid').parentElement.closest('.roll')||document.querySelector('.roll');const r=document.querySelector('.roll .ruler').getBoundingClientRect();return{ppb:r.width/64,row:document.querySelector('.note')?.getBoundingClientRect().height,l:r.x}})()",
  );
const near = (a, b, by) => Math.abs(a - b) <= by,
  on = (label) =>
    ev(`document.querySelector('[aria-label="${label}"]').getAttribute('aria-pressed')==='true'`);

// Undo: mute, solo, arm and tempo.
for (const [k, name, label] of [
  ["m", "Mute", "Mute Piano"],
  ["s", "Solo", "Solo Piano"],
  ["r", "Record arm", "Arm Piano"],
]) {
  await key(k, `Key${k.toUpperCase()}`);
  check(
    `${name} is a named step`,
    (await on(`${name} Piano`)) && (await tip()).startsWith(`Undo ${label}`),
    await tip(),
  );
  await undo();
  check(`undo ${name}`, !(await on(`${name} Piano`)) && (await off()));
  await redo();
  check(`redo ${name}`, await on(`${name} Piano`));
  await undo();
}
await clickOn('.strip [aria-label="Mute Bass"]');
await clickOn('.row [aria-label="Mute Drums"]');
await undo();
check("two mutes are two steps", (await on("Mute Bass")) && !(await on("Mute Drums")));
await undo();
check("...both undone", !(await on("Mute Bass")) && (await off()));
await clickOn('[aria-label="Mute Stereo Out"]');
await undo();
check("master mute undoes", !(await on("Mute Stereo Out")) && (await off()));
const bpm = () => text(".tempo b");
await dragBy(".tempo", 0, -40);
check("a tempo drag is one step", (await bpm()) === "140.0" && (await tip()).startsWith("Undo Change tempo"));
await undo();
check("undo tempo", (await bpm()) === "120.0" && (await off()), await bpm());
await redo();
check("redo tempo", (await bpm()) === "140.0", await bpm());
await undo();
await ev("document.querySelector('.tempo').focus()");
for (let i = 0; i < 3; i++) await key("ArrowUp");
check("tempo key steps", (await bpm()) === "126.0", await bpm());
await undo();
check("...merge into one", (await bpm()) === "120.0" && (await off()), await bpm());
await ev("document.activeElement.blur()");

// Metronome. Every frame: is it lit, and which beat is it?
const watch = (ms) =>
  ev(
    `new Promise(ok=>{const seen=[],t0=performance.now();(function f(){const c=document.querySelector('.metronome').classList,[,b,t]=document.querySelector('.pos b').textContent.split('.').map(Number);seen.push([c.contains('bar')?'bar':c.contains('beat')?'beat':'',b,t]);performance.now()-t0<${ms}?requestAnimationFrame(f):ok(seen)})()})`,
  );
await key(" ", "Space");
let seen = await watch(700);
check(
  "metronome off: no flashes",
  seen.every((s) => !s[0]),
);
await key(" ", "Space");
await key("c", "KeyC");
check("C turns the metronome on", await on("Metronome"));
seen = await watch(300);
check(
  "stopped: no flashes",
  seen.every((s) => !s[0]),
);
await key(" ", "Space");
seen = await watch(2600);
const starts = seen.filter((s, i) => s[0] && i && !seen[i - 1][0]);
check(
  "it flashes on each beat",
  starts.length >= 4 && starts.length <= 6 && starts.every((s) => s[2] < 120),
  starts.map((s) => `${s[0]}@${s[1]}.${s[2]}`).join(" "),
);
check(
  "the bar is accented",
  starts.some((s) => s[0] === "bar") && starts.every((s) => (s[0] === "bar") === (s[1] === 1)),
);
check(
  "it goes dark between beats",
  seen.some((s) => !s[0] && s[2] > 240),
);
await key(" ", "Space");
await clickOn("[aria-label=Metronome]");
check("the button turns it off", !(await on("Metronome")));
check("the metronome is not an undo step", await off());

// Zoom keys and fit, in the arrangement.
const fit = (await arr()).ppb;
check("the hints name the zoom keys", /GH Zoom.*F Fit project/.test(await hints()), await hints());
const q = await box(".arrangement .ruler");
await click(q.l + 32 * fit, q.y);
const line = async () => (await box(".inner > .playhead")).l;
const l0 = await line();
await key("h", "KeyH");
await key("h", "KeyH");
const z2 = await arr();
check("H zooms in", near(z2.ppb, fit * 2.25, 0.5), `${fit} -> ${z2.ppb}`);
check("...around the playhead", near(await line(), l0, 2), `${l0} -> ${await line()}`);
await key("g", "KeyG");
check("G zooms out", near((await arr()).ppb, fit * 1.5, 0.5));
await key("h", "KeyH");
await key("f", "KeyF");
let a = await arr();
check("F fits the project", a.ppb === fit && a.x === 0 && a.ppb * 64 <= a.page, JSON.stringify(a));
await clickOn('[aria-label="Zoom in"]');
await clickOn('[aria-label="Fit project"]');
a = await arr();
check("so does the button", a.ppb === fit && a.x === 0);

// ...and in the piano roll.
await clickOn(CLIP("piano", 2));
await clickOn(".tabs button:nth-child(2)");
await sleep(150);
check("the hints follow the editor", /GH Zoom time.*Fit clip/.test(await hints()), await hints());
const rollHints = await hints(),
  r0 = await roll();
await key("h", "KeyH");
check(
  "H zooms the roll in use",
  near((await roll()).ppb, r0.ppb * 1.5, 0.3) && (await arr()).ppb === fit,
  (await roll()).ppb,
);
await key("G", "KeyG", 8);
check("Shift+G zooms pitch", (await roll()).row < r0.row, `${r0.row} -> ${(await roll()).row}`);
const fits = async (name, from, len) => {
  const r = await roll(),
    left = r.l + from * r.ppb,
    right = left + len * r.ppb,
    v = await box(".roll");
  const out = await ev(
    `(()=>{const v=document.querySelector('.roll').getBoundingClientRect();return [...document.querySelectorAll('.note')].filter(e=>{const r=e.getBoundingClientRect(),c=r.x+r.width/2;return c>${left}&&c<${right}&&(r.y<v.y+24||r.bottom>v.bottom-48)}).length})()`,
  );
  check(
    name,
    left >= v.l + 64 - 1 && right <= v.l + v.w + 1 && right - left > (v.w - 64) * 0.9 && out === 0,
    `${left}..${right} of ${v.l + 64}..${v.l + v.w}, ${out} notes hidden`,
  );
};
await key("f", "KeyF");
await fits("F fits the clip, every note in view", 48, 16);
await clickOn(CLIP("piano", 0));
check("a click in the arrangement moves the keys there", /Fit project/.test(await hints()));
check(
  "no hints for what the toolbar has",
  !/Split|Duplicate|Delete|Select all|Quantize/.test(rollHints + (await hints())) &&
    /Mute.*Solo.*Arm.*Loop.*Marker/.test(await hints()),
  await hints(),
);
await clickOn('[aria-label="Fit clip"]');
await fits("so does the button", 0, 16);
await clickOn(CLIP("pad", 0));
await clickOn('[aria-label="Fit clip"]');
await fits("a clip as long as the song fits too", 0, 64);
await clickOn(CLIP("piano", 0));
await clickOn('[aria-label="Add track"]');
await clickOn("[role=menuitem]");
await clickOn('[aria-label="Fit clip"]');
check("nothing to fit explains itself", (await said()).startsWith("There is no clip"), await said());
await undo();

// Across a reload, with a window low enough to scroll the tracks.
await clickOn(CLIP("piano", 0));
await clickOn('[aria-label="Fit clip"]');
await key("h", "KeyH");
await clickOn('[aria-label="Zoom out pitch"]');
await clickOn('[aria-label="Zoom in"]');
await clickOn('[aria-label="Zoom in"]');
await dragBy(".resizer", 0, -300);
await ev("(()=>{const a=document.querySelector('.arrangement');a.scrollLeft=700;a.scrollTop=60})()");
await sleep(400);
const h1 = (await box(".bottom")).h,
  a1 = await arr(),
  r1 = await roll();
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: forget });
await load();
let a2 = await arr();
check("arrangement zoom survives a reload", a2.ppb === a1.ppb && a1.ppb > fit * 2, `${a1.ppb} -> ${a2.ppb}`);
check(
  "...but not its scroll, which belongs to the project",
  a1.x === 700 && a2.x === 0,
  `${a1.x} -> ${a2.x}`,
);
check(
  "the open tab and its height survive too",
  (await ev("!!document.querySelector('.roll')")) && (await box(".bottom")).h === h1,
  `${h1} -> ${(await box(".bottom")).h}`,
);
await clickOn(".tabs button:nth-child(2)");
await sleep(150);
const r2 = await roll();
check(
  "piano-roll zoom survives a reload",
  r2.ppb === r1.ppb && r2.row === r1.row && r1.row !== r0.row,
  JSON.stringify([r1, r2]),
);
const snapped = () => ev("document.querySelector('.snap').getAttribute('aria-pressed')");
await clickOn(".snap");
await load();
check("snap too, saved on the way out", (await snapped()) === "false");
// Resizing the window keeps the first visible beat.
{
  await ev("document.querySelector('.arrangement').scrollLeft=700");
  await sleep(80);
  const w1 = await arr();
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(250);
  const w2 = await arr();
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1680,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(250);
  check(
    "a resize keeps the first visible beat",
    w2.ppb < w1.ppb && near(w2.x / w2.ppb, w1.x / w1.ppb, 0.05) && near((await arr()).x, 700, 1),
    `${w1.x / w1.ppb} -> ${w2.x / w2.ppb}`,
  );
}
await key("f", "KeyF");
await ev("addEventListener('pagehide',()=>localStorage.setItem('a2g.view','{broken'))");
await load();
check("damaged saved data falls back to the defaults", (await arr()).ppb === fit && (await arr()).x === 0);
