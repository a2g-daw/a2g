// Transport, selection, faders, meters and the lower panel.
import {
  box,
  check,
  click,
  clickOn,
  dragBy,
  ev,
  inspDb,
  key,
  mouse,
  pos,
  press,
  sel,
  sleep,
  text,
} from "../browser.mjs";

await key(" ", "Space");
await sleep(500);
const a = await pos();
await sleep(200);
const b = await pos();
check("space plays", a !== b, `${a} -> ${b}`);
await key(" ", "Space");
const c = await pos();
await sleep(200);
check("space stops", c === (await pos()), c);
await ev(`document.querySelector('[aria-label="Mute Drums"]').focus()`);
await key(" ", "Space");
check(
  "space on focused button plays, does not press it",
  await ev(
    `document.querySelector('[aria-label="Mute Drums"]').getAttribute('aria-pressed')==='false' && !!document.querySelector('.play.active')`,
  ),
);
await key(" ", "Space");
const r = await box(".arrangement .ruler");
await click(r.l + r.w / 2 + 1, r.y);
check("ruler click seeks", (await pos()).startsWith("9.1."), await pos());
await dragBy(".arrangement .ruler", r.w / 4, 0);
check("ruler drag scrubs", /^1[23]\./.test(await pos()), await pos());
await dragBy(".arrangement .ruler .cap", 3000, 0);
check("scrub clamps at end", (await pos()).startsWith("16.4."), await pos());
await clickOn('[aria-label="Verse 1, Lead Vocal"]');
let s = await sel();
check(
  "clip click selects everywhere",
  s.every((x) => x === "Lead Vocal"),
  s.join(),
);
check("clip shown in inspector", (await text(".inspector")).includes("Verse 1"));
const F = '[aria-label="Drums volume"]';
const cap = await box(`${F} .cap`);
await dragBy(`${F} .cap`, 0, 30);
const cap2 = await box(`${F} .cap`);
check("fader follows pointer 1:1", Math.abs(cap2.y - cap.y - 30) < 1, `${cap.y} -> ${cap2.y}`);
s = await sel();
check(
  "fader selects its track",
  s.every((x) => x === "Drums"),
  s.join(),
);
check("fader -> inspector", (await inspDb()) === `${await text(".strip.selected .db")}dB`, await inspDb());
const before = await text(".strip.selected .db");
const vol = await box(".ctl input");
await click(vol.l + vol.w * 0.3, vol.y);
check(
  "inspector volume -> fader",
  before !== (await text(".strip.selected .db")) &&
    (await inspDb()) === `${await text(".strip.selected .db")}dB`,
  await inspDb(),
);
const pan = await box("(document.querySelectorAll('.ctl input')[1])");
await click(pan.l + pan.w * 0.8, pan.y);
check(
  "inspector pan -> knob",
  (await text(".strip.selected .pan span")).startsWith("R"),
  await text(".strip.selected .pan span"),
);
await dragBy('[aria-label="Drums pan"]', 0, 60);
check(
  "knob drag -> inspector pan",
  (await text(".ctl:nth-of-type(2) output, .ctl + .ctl output")) ===
    (await text(".strip.selected .pan span")),
  await text(".ctl + .ctl output"),
);
for (const k of ["Mute", "Solo", "Record arm"]) {
  const q = `[...document.querySelectorAll('[aria-label="${k} Bass"]')].map(e=>e.getAttribute('aria-pressed')).join()`;
  await clickOn(`[aria-label="${k} Bass"]`);
  const on = await ev(q);
  await clickOn(`[aria-label="${k} Bass"]`);
  check(`${k} toggles in header+mixer`, on === "true,true" && (await ev(q)) === "false,false", on);
}
await key("ArrowDown");
s = await sel();
check(
  "arrow selects next",
  s.every((x) => x === "Bass"),
  s.join(),
);
await key("m", "KeyM");
check(
  "M mutes selected",
  (await ev(`document.querySelector('[aria-label="Mute Bass"]').getAttribute('aria-pressed')`)) === "true",
);
const h0 = (await box(".bottom")).h;
await dragBy(".resizer", 0, -100);
const h1 = (await box(".bottom")).h;
check("bottom resizes", h1 - h0 === 100, `${h0} -> ${h1}`);
await dragBy(".resizer", 0, -900);
check("resize clamps", (await box(".main")).h > 150, (await box(".main")).h);
await clickOn('[aria-label="Zoom in"]');
check("zoom widens timeline", (await box(".arrangement .ruler")).w > r.w * 1.4);
await dragBy(".tempo", 0, -40);
check("tempo drag", (await text(".tempo b")) === "140.0", await text(".tempo b"));
check("mouse use leaves no focus behind", await ev("document.activeElement === document.body"));
await ev("document.querySelector('.arrangement').scrollLeft = 400");
await sleep(100);
const nm = await box("(document.querySelector('[data-track=pad] .name span'))"),
  hd = await box("[data-track=pad] .head");
check("clip name stays visible when scrolled", nm.l >= hd.l + hd.w, `${nm.l}`);
for (let i = 0; i < 6; i++) await key("ArrowDown");
const g = await box("[data-track=guitar] .head"),
  ar = await box(".arrangement");
check("stepping scrolls the track into view", g.t >= ar.t + 30 && g.t + g.h <= ar.t + ar.h + 1, `${g.t}`);
for (let i = 0; i < 6; i++) await key("ArrowUp");
const d0 = await box("[data-track=drums] .head");
check("...and back up, clear of the ruler", d0.t >= ar.t + 30, `${d0.t}`);
const st = await box(".arrangement");
const sl = await ev("document.querySelector('.arrangement').scrollLeft");
check("stepping keeps horizontal scroll", sl === 400, sl);
await clickOn('[aria-label="Record"]');
check(
  "record starts playback",
  await ev("!!document.querySelector('.rec.active') && !!document.querySelector('.play.active')"),
);
await clickOn('[aria-label="Stop"]');
check(
  "stop clears record",
  await ev("!document.querySelector('.rec.active') && !document.querySelector('.play.active')"),
);
await clickOn('[aria-label="Stop"]');
check("stop when stopped returns to start", (await pos()) === "1.1.000", await pos());
