// Undo and redo, and editing notes in the piano roll.
import {
  CLIP,
  appUrl,
  box,
  check,
  click,
  clickOn,
  dragBy,
  dragClip,
  ev,
  key,
  mouse,
  press,
  send,
  sleep,
  slide,
  text,
} from "../browser.mjs";

// Round 5: undo history and note editing. Starts from a fresh page.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
const beat = (await box(".arrangement .ruler")).w / 64;
const info = (k) =>
  ev(
    `[...document.querySelectorAll('.inspector dt')].find(d => d.textContent === '${k}')?.nextElementSibling.textContent`,
  );
const undo = () => key("z", "KeyZ", 4),
  redo = () => key("z", "KeyZ", 12);
const tip = (which) => ev(`document.querySelector('[aria-label=${which}]').title`);
const off = (which) => ev(`document.querySelector('[aria-label=${which}]').disabled`);
const count = (t) => ev(`document.querySelectorAll('[data-track=${t}] .clip').length`);
check("history starts empty", (await off("Undo")) && (await off("Redo")));

await dragClip(CLIP("piano", 1), "move", beat * 3);
check("clip moved", (await info("Start")) === "5.4.000", await info("Start"));
check("button names the edit", (await tip("Undo")).startsWith("Undo Move clip"), await tip("Undo"));
await undo();
check("undo clip move", (await info("Start")) === "5.1.000" && (await off("Undo")), await info("Start"));
await redo();
check("redo clip move", (await info("Start")) === "5.4.000" && (await off("Redo")), await info("Start"));
await key("z", "KeyZ", 2);
check("Ctrl+Z undoes too", (await info("Start")) === "5.1.000");
await key("y", "KeyY", 2);
check("Ctrl+Y redoes", (await info("Start")) === "5.4.000");
await clickOn('[aria-label="Undo"]');
check("undo button", (await info("Start")) === "5.1.000");
await dragClip(CLIP("guitar", 0), "start", beat * 4);
check("a new edit clears redo", await off("Redo"));
await undo();
check(
  "undo audio trim restores its offset",
  (await ev(`${CLIP("guitar", 0)}.querySelector('svg').getAttribute('viewBox')`)) === "0 0 32 1",
);
await clickOn(CLIP("vocal", 0));
await key("Delete");
check("clip deleted", (await count("vocal")) === 2);
await undo();
check("undo clip delete", (await count("vocal")) === 3);
await clickOn(CLIP("vocal", 0));
check("selecting is not undoable", (await tip("Undo")) === "Undo (⌘Z). Nothing to undo", await tip("Undo"));
{
  const g = await box(CLIP("piano", 1));
  await press(g.x, g.y);
  await slide(g.x, g.y, beat * 2);
  await undo();
  await key("Escape");
  await mouse("mouseReleased", g.x, g.y);
  await sleep(60);
}
check("a cancelled drag leaves no entry", await off("Undo"));

const db = () => text("[data-track=bass] .db");
const d0 = await db();
await dragBy('[aria-label="Bass volume"] .cap', 0, 40);
const d1 = await db();
await undo();
check(
  "a fader drag is one undo step",
  d1 !== d0 && (await db()) === d0 && (await off("Undo")),
  `${d0} -> ${d1} -> ${await db()}`,
);
await redo();
check("redo volume", (await db()) === d1);
await undo();
const pn = () => text("[data-track=bass] .pan span");
await dragBy('[aria-label="Bass pan"]', 0, 40);
const p1 = await pn();
await undo();
check("undo pan", p1 !== "C" && (await pn()) === "C", p1);
{
  const v = await box(".ctl input");
  await press(v.l + 20, v.y);
  await slide(v.l + 20, v.y, 40);
  await mouse("mouseReleased", v.l + 60, v.y);
  await sleep(60);
}
check("inspector slider drag is recorded", (await tip("Undo")).startsWith("Undo Change volume"));
await undo();
check("...as one undo step", (await db()) === d0 && (await off("Undo")), await db());

// Notes, through the pointer. Positions are project beats and MIDI pitches.
await clickOn(".tabs button:nth-child(2)");
await clickOn(CLIP("piano", 0));
await sleep(150);
const all = () =>
  ev(
    `(()=>{const g=document.querySelector('.roll .grid').getBoundingClientRect();return [...document.querySelectorAll('.note')].map(e=>{const r=e.getBoundingClientRect();return{start:+((r.x-g.x)/40).toFixed(3),dur:+((r.width+1)/40).toFixed(3),pitch:96-Math.round((r.y-g.y)/14),sel:e.classList.contains('selected'),x:r.x,y:r.y+r.height/2,w:r.width}})})()`,
  );
const find = async (pitch, start) =>
  (await all()).find((n) => n.pitch === pitch && Math.abs(n.start - start) < 0.01);
const spot = async (pitch, b) => {
  const g = await box(".roll .grid");
  return { x: g.l + b * 40, y: g.t + (96 - pitch) * 14 + 7 };
};
const dragPt = async (x, y, dx, dy, modifiers = 0) => {
  await mouse("mousePressed", x, y, { modifiers });
  for (let i = 1; i <= 5; i++) await mouse("mouseMoved", x + (dx * i) / 5, y + (dy * i) / 5, { modifiers });
  await mouse("mouseReleased", x + dx, y + dy, { modifiers });
  await sleep(60);
};
const clickN = async (n, modifiers = 0) => {
  const x = n.x + n.w / 2;
  await mouse("mousePressed", x, n.y, { modifiers });
  await mouse("mouseReleased", x, n.y, { modifiers });
  await sleep(60);
};
const picked = async () => (await all()).filter((n) => n.sel).length;
const preview = () => ev(`${CLIP("piano", 0)}.querySelector('path').getAttribute('d')`);
const dbl = async (p) => {
  for (const c of [1, 2]) {
    await mouse("mousePressed", p.x, p.y, { clickCount: c });
    await mouse("mouseReleased", p.x, p.y, { clickCount: c });
  }
  await sleep(80);
};
const total = (await all()).length,
  art = await preview(),
  scroll = await ev(
    "document.querySelector('.roll').scrollLeft + ',' + document.querySelector('.roll').scrollTop",
  );

await clickN(await find(57, 0));
check("click selects a note", (await picked()) === 1 && (await find(57, 0)).sel, await text(".note-info"));
await clickN(await find(60, 0), 8);
check("Shift+click adds", (await picked()) === 2);
await clickN(await find(60, 0), 8);
check("Shift+click removes", (await picked()) === 1);
await key("Escape");
check("Escape clears the selection", (await picked()) === 0);

let n = await find(64, 0);
await dragPt(n.x + n.w / 2, n.y, 22, -28);
check("move snaps in time and pitch", !!(await find(66, 0.5)) && !(await find(64, 0)));
check("arrangement preview follows", (await preview()) !== art);
await undo();
check("undo note move", !!(await find(64, 0)) && (await preview()) === art);
await redo();
check("redo note move", !!(await find(66, 0.5)));
await undo();
n = await find(64, 0);
await dragPt(n.x + n.w / 2, n.y, 7, 0, 8);
check(
  "Shift moves off the grid",
  !!(await find(64, 0.175)),
  JSON.stringify((await all()).filter((m) => m.sel).map((m) => m.start)),
);
await undo();
n = await find(64, 0);
await dragPt(n.x + n.w / 2, n.y, -200, 0);
check("notes stop at the clip start", !!(await find(64, 0)));
n = await find(59, 15);
await dragPt(n.x + n.w / 2, n.y, 300, 0);
check(
  "notes stop at the clip end",
  !!(await find(59, 15.1)),
  JSON.stringify((await all()).filter((m) => m.sel).map((m) => m.start)),
);
await undo();

n = await find(57, 0);
await dragPt(n.x + n.w - 2, n.y, 25, 0);
check("right edge resizes", (await find(57, 0)).dur === 2, (await find(57, 0)).dur);
await undo();
n = await find(57, 0);
await dragPt(n.x + 2, n.y, 20, 0);
check("left edge resizes, end stays", (await find(57, 0.5))?.dur === 0.9, (await find(57, 0.5))?.dur);
await undo();
check("undo resize", (await find(57, 0)).dur === 1.4);

await key("Escape");
let q = await spot(62, 1.6);
await dbl(q);
check(
  "double-click adds a grid-length note",
  (await all()).length === total + 1 && (await find(62, 1.5))?.dur === 0.25,
);
check("new note is one undo step", (await tip("Undo")).startsWith("Undo Add note"));
await undo();
check("undo add", (await all()).length === total);
await redo();
check("redo add", (await all()).length === total + 1);
await undo();
await clickOn(".grids button:nth-of-type(2)");
await dbl(await spot(62, 1.6));
check("grid length is adjustable", (await find(62, 1.5))?.dur === 0.5);
await undo();
await clickOn(".grids button:nth-of-type(3)");
n = await find(57, 0);
await dbl({ x: n.x + n.w / 2, y: n.y });
check("double-click on a note adds nothing", (await all()).length === total);
await dbl(await spot(62, 36));
check("double-click outside a clip adds nothing", (await all()).length === total);

q = await spot(66, 1.45);
const q2 = await spot(56, 0);
await dragPt(q.x, q.y, q2.x - q.x + 2, q2.y - q.y);
check("marquee selects", (await picked()) === 3, await picked());
n = await find(60, 0);
await dragPt(n.x + n.w / 2, n.y, 0, 14);
check("a selection moves together", !!(await find(56, 0)) && !!(await find(59, 0)) && !!(await find(63, 0)));
await undo();
await key("Delete");
check("Delete removes the selected notes", (await all()).length === total - 3, (await all()).length);
await key("Delete");
check(
  "a second Delete does not take the clip",
  (await count("piano")) === 3 && (await all()).length === total - 3,
);
await undo();
check("undo note delete", (await all()).length === total && (await preview()) === art);

const vels = () =>
  ev(`[...document.querySelectorAll('.stems i')].map(e => Math.round(parseFloat(e.style.height) * 1.27))`);
const v0 = await vels();
const st = await box(".stems");
const vx = (await spot(60, 0)).x + 1;
await key("Escape");
await dragPt(vx, st.t + st.h * 0.3, 0, st.h * 0.2);
const v1 = await vels();
const changed = v1.filter((v, i) => v !== v0[i]);
check("velocity drag sets one note", changed.length === 1 && Math.abs(changed[0] - 64) <= 2, changed.join());
await undo();
check("undo velocity", (await vels()).join() === v0.join());
q = await spot(66, 1.45);
await dragPt(q.x, q.y, q2.x - q.x + 2, q2.y - q.y);
await dragPt(vx, st.t + st.h * 0.3, 0, st.h * 0.2);
const v2 = await vels();
check("velocity drag takes the selection along", v2.filter((v, i) => v !== v0[i]).length === 3);
await undo();
n = await find(64, 0);
await mouse("mousePressed", n.x + n.w / 2, n.y);
await mouse("mouseMoved", n.x + 80, n.y - 30);
await key("Escape");
await mouse("mouseReleased", n.x + 80, n.y - 30);
await sleep(60);
check("Escape cancels a note drag", !!(await find(64, 0)) && (await preview()) === art);
check(
  "editing never scrolled the roll",
  scroll ===
    (await ev(
      "document.querySelector('.roll').scrollLeft + ',' + document.querySelector('.roll').scrollTop",
    )),
);

await dragClip(CLIP("piano", 1), "move", beat * 2);
n = await find(57, 18);
await dragPt(n.x + n.w / 2, n.y, 0, -14);
const edited = !!(await find(58, 18));
await undo();
const mid = edited && !!(await find(57, 18));
await undo();
check("clips and notes share one history", mid && !!(await find(57, 16)));
await clickOn(CLIP("piano", 0));
await key("Delete");
check("back in the arrangement, Delete takes the clip", (await count("piano")) === 2);
await undo();
check("...and undo brings its notes back", (await all()).length === total);
const F = '[aria-label="Bass volume"]';
await clickOn(".tabs button:nth-child(1)");
for (let i = 0; i < 104; i++) {
  const b = i % 2 ? -12 : 12;
  await dragBy(`${F} .cap`, 0, b);
}
let steps = 0;
while (!(await off("Undo")) && steps < 200) {
  await undo();
  steps++;
}
check("history is capped at 100", steps === 100, steps);
