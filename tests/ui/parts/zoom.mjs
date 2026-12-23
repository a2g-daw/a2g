// Piano-roll zoom, and scrolling at the edge of a drag.
import { CLIP, appUrl, box, check, click, clickOn, ev, key, mouse, send, sleep, text } from "../browser.mjs";

// Round 6: piano-roll zoom and drag auto-scroll. Starts from a fresh page.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
await clickOn(".tabs button:nth-child(2)");
await clickOn(CLIP("piano", 0));
await sleep(150);
const near = (a, b, by = 1) => Math.abs(a - b) <= by;
// Raw pixels relative to the grid; the test applies the expected scale itself.
const all = () =>
  ev(
    `(()=>{const g=document.querySelector('.roll .grid').getBoundingClientRect();return [...document.querySelectorAll('.note')].map(e=>{const r=e.getBoundingClientRect();return{id:e.dataset.id,left:r.x-g.x,top:r.y-g.y,w:r.width+1,h:r.height+1,x:r.x+r.width/2,y:r.y+r.height/2,sel:e.classList.contains('selected')}})})()`,
  );
const roll = () =>
  ev(
    `(()=>{const e=document.querySelector('.roll'),r=e.getBoundingClientRect(),g=e.querySelector('.grid').getBoundingClientRect();return{sl:e.scrollLeft,st:e.scrollTop,l:r.x+64,t:r.y+24,r:r.x+e.clientWidth,b:r.y+e.clientHeight-48,gx:g.x,gy:g.y,ppb:g.width/64,row:g.height/73}})()`,
  );
const at = async (pitch, start) => {
  const z = await roll();
  return (await all()).find((n) => near(n.left, start * z.ppb) && near(n.top, (96 - pitch) * z.row));
};
const drag = async (x, y, dx, dy, { mods = 0, hold = 0 } = {}) => {
  await mouse("mousePressed", x, y, { modifiers: mods });
  for (let i = 1; i <= 5; i++)
    await mouse("mouseMoved", x + (dx * i) / 5, y + (dy * i) / 5, { modifiers: mods });
  if (hold) await sleep(hold);
  await mouse("mouseReleased", x + dx, y + dy, { modifiers: mods });
  await sleep(60);
};
const wheel = async (x, y, deltaY, modifiers) => {
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY, modifiers });
  await sleep(30);
};
const zoom = (dir, axis) => clickOn(`[aria-label="Zoom ${dir} ${axis}"]`);
const off = (label) => ev(`document.querySelector('[aria-label="${label}"]').disabled`);
const undo = () => key("z", "KeyZ", 4);
const picked = async () => (await all()).filter((n) => n.sel).length;
const headX = async () => (await box(".roll .playhead")).l;

// F4 at bar 2 (beat 4), 1.4 beats long.
const f0 = await at(65, 4);
check("default size", near(f0.w, 56) && near(f0.h, 14), `${f0.w} x ${f0.h}`);
const rl = await box(".roll .ruler");
await click(rl.l + 8 * 40, rl.y);
const h0 = await headX();
await zoom("in", "time");
let z = await roll();
const f1 = (await all()).find((n) => n.id === f0.id);
check(
  "time zoom scales position and length",
  z.ppb === 60 && near(f1.left, 240) && near(f1.w, 84),
  `${f1.left}, ${f1.w}`,
);
check("time zoom leaves pitch alone", f1.top === f0.top && f1.h === f0.h);
check("header zoom keeps the playhead in place", near(await headX(), h0), `${h0} -> ${await headX()}`);
check("playhead matches the scale", near((await headX()) - z.gx, 8 * 60));
check(
  "velocity stems line up with notes",
  await ev(
    `(()=>{const n=[...document.querySelectorAll('.note')],s=[...document.querySelectorAll('.stems i')];return n.length===s.length&&n.every((e,i)=>Math.abs(e.getBoundingClientRect().x-s[i].getBoundingClientRect().x)<0.6)})()`,
  ),
);
check("ruler matches the scale", near((await box(".roll .ruler")).w, 64 * 60));
const mid0 = (z.st + (z.b - z.t) / 2) / z.row;
await zoom("in", "pitch");
await zoom("in", "pitch");
z = await roll();
const f2 = (await all()).find((n) => n.id === f0.id);
check(
  "pitch zoom scales row and height",
  z.row === 22 && near(f2.top, 31 * 22) && near(f2.h, 22),
  `${f2.top}, ${f2.h}`,
);
check("pitch zoom leaves time alone", near(f2.left, f1.left) && f2.w === f1.w);
check("pitch zoom keeps the middle in place", near((z.st + (z.b - z.t) / 2) / z.row, mid0, 0.1));
check("keys line up with rows", (await box(".roll .key")).h === 22);

// Editing at 60 px/beat and 22 px/row.
await ev("document.querySelector('.roll').scrollTop = 28 * 22");
await sleep(60);
z = await roll(); // F4 clear of the ruler
let n = await at(65, 4);
await drag(n.x, n.y, 60 * 1.2, -22 * 2);
check(
  "zoomed drag lands on the right pitch and beat",
  !!(await at(67, 5.25)) && (await text(".note-info")).startsWith("G4 at 2.2.120"),
  await text(".note-info"),
);
await undo();
n = await at(65, 4);
await drag(n.left + z.gx + n.w - 4, n.y, 60 * 0.6, 0);
check("zoomed resize snaps to the grid", near((await at(65, 4)).w, 2 * 60), (await at(65, 4)).w / 60);
await undo();
z = await roll();
const pt = (pitch, beat) => ({ x: z.gx + beat * z.ppb, y: z.gy + (96 - pitch + 0.5) * z.row });
let p = pt(63, 6.6);
for (const c of [1, 2]) {
  await mouse("mousePressed", p.x, p.y, { clickCount: c });
  await mouse("mouseReleased", p.x, p.y, { clickCount: c });
}
await sleep(60);
check(
  "zoomed double-click adds in the right cell",
  near((await at(63, 6.5))?.w, 15),
  await text(".note-info"),
);
await undo();
await key("Escape");
p = pt(66, 5.45);
let p2 = pt(59, 4.02);
await drag(p.x, p.y, p2.x - p.x, p2.y - p.y);
check("zoomed marquee selects what it covers", (await picked()) === 2, await picked());
await key("Escape");
const st = await box(".stems");
await drag(z.gx + 4 * z.ppb + 1, st.t + st.h * 0.2, 0, st.h * 0.3);
check(
  "zoomed velocity drag hits the note above",
  (await picked()) === 1 &&
    near((await all()).find((m) => m.sel).left, 4 * z.ppb) &&
    (await text(".note-info")).endsWith("velocity 64"),
  await text(".note-info"),
);
await undo();
await key("Escape");

// Wheel zoom holds the spot under the pointer, however many steps it takes.
const wx = z.l + 500,
  wy = z.t + 90;
const under = async () => {
  const q = await roll();
  return { ...q, beat: (wx - q.gx) / q.ppb, spot: (wy - q.gy) / q.row };
};
const u0 = await under();
for (let i = 0; i < 12; i++) await wheel(wx, wy, -17, 2);
const u1 = await under();
check(
  "Ctrl+wheel zooms time around the pointer",
  u1.ppb > 150 && near(u1.beat * u1.ppb, u0.beat * u1.ppb) && u1.row === u0.row,
  `${u0.beat} -> ${u1.beat} at ${u1.ppb}`,
);
check(
  "beats are numbered when zoomed in",
  await ev("document.querySelectorAll('.roll .ruler .beat').length === 48"),
);
for (let i = 0; i < 8; i++) await wheel(wx, wy, 11, 10);
const u2 = await under();
check(
  "Ctrl+Shift+wheel zooms pitch around the pointer",
  u2.row < 18 && near(u2.spot, u1.spot, 0.1) && u2.ppb === u1.ppb,
  `${u1.spot} -> ${u2.spot} at ${u2.row}`,
);
await wheel(wx, wy, 30, 4);
check("Cmd+wheel works too", (await roll()).ppb < u2.ppb);

// Limits, and state across tabs.
for (let i = 0; i < 12 && !(await off("Zoom in time")); i++) await zoom("in", "time");
check("time zoom tops out at 320 px per beat", (await roll()).ppb === 320);
for (let i = 0; i < 12 && !(await off("Zoom in pitch")); i++) await zoom("in", "pitch");
check("pitch zoom tops out at 32 px", (await roll()).row === 32);
for (let i = 0; i < 12 && !(await off("Zoom out time")); i++) await zoom("out", "time");
z = await roll();
check(
  "zoomed out, the whole project fits",
  z.sl === 0 && z.ppb * 64 <= z.r - z.l && z.ppb * 64 > z.r - z.l - 17,
  z.ppb,
);
for (let i = 0; i < 12 && !(await off("Zoom out pitch")); i++) await zoom("out", "pitch");
check("pitch zoom bottoms out at 8 px", (await roll()).row === 8);
n = await at(65, 4);
await drag(n.x, n.y, z.ppb * 2, 8 * 3);
check("drag is exact zoomed right out", !!(await at(62, 6)));
await undo();
await clickOn(".tabs button:nth-child(1)");
await clickOn(".tabs button:nth-child(2)");
z = await roll();
check("zoom survives switching tabs", z.row === 8 && z.ppb < 30);

// Auto-scroll, on the 64-beat pad clip: 1/16 grid, zoomed in.
await clickOn(CLIP("pad", 0));
for (let i = 0; i < 4; i++) await zoom("in", "pitch");
for (let i = 0; i < 4; i++) await zoom("in", "time");
await ev("document.querySelector('.roll').scrollLeft = 0");
await sleep(60);
z = await roll();
const first = (await all()).find((m) => near(m.left, 0) && m.y > z.t + 20 && m.y < z.b - 20),
  cols = (m) => m.left / z.ppb;
await drag(first.x, first.y, z.r - 4 - first.x, 0, { hold: 500 });
let after = await roll();
let m = (await all()).find((k) => k.id === first.id);
check("dragging to the edge scrolls the roll", after.sl > 60, after.sl);
check(
  "...and the note stays under the pointer",
  near(m.x, z.r - 4, z.ppb * 0.2) && near(cols(m) * 4, Math.round(cols(m) * 4), 0.02) && m.top === first.top,
  `${m.x} vs ${z.r - 4}`,
);
await undo();
check(
  "...as one undo step",
  near((await all()).find((k) => k.id === first.id).left, 0) && (await off("Undo")),
);
const still = (await roll()).sl;
await sleep(150);
check("scrolling stops on release", (await roll()).sl === still);
m = (await all()).find((k) => k.x > z.l + 300 && k.x < z.r - 300 && k.y > z.t + 20 && k.y < z.b - 20);
const s0 = (await roll()).st;
await drag(m.x, m.y, 0, z.t - 10 - m.y, { hold: 300 });
check(
  "dragging past the top scrolls pitch",
  (await roll()).st < s0 - 20 && (await roll()).sl === still,
  `${s0} -> ${(await roll()).st}`,
);
await undo();
await key("Escape");
await ev("document.querySelector('.roll').scrollLeft = 0; document.querySelector('.roll').scrollTop = 0");
await sleep(60);
await drag(z.l + 100, z.t + 30, z.r + 40 - z.l - 100, 60, { hold: 500 });
check(
  "a marquee scrolls too",
  (await roll()).sl > 60 && !(await ev("!!document.querySelector('.marquee')")),
  (await roll()).sl,
);
// A clip that starts at the left edge: picking up its first note must not set the view off.
await key("Escape");
await clickOn(CLIP("piano", 1));
await sleep(100);
z = await roll();
const e0 = (await all()).find((k) => near(k.left, 16 * z.ppb) && k.y > z.t + 20 && k.y < z.b - 20);
await drag(z.l + 5, e0.y, z.ppb * 0.5, 0, { hold: 200 });
check(
  "dragging away from an edge does not scroll",
  (await roll()).sl === z.sl,
  `${z.sl} -> ${(await roll()).sl}`,
);
await undo();
await drag(e0.x, e0.y, -(e0.x - z.l + 60), 0, { hold: 700 });
check(
  "scrolling stops at the clip the notes belong to",
  (await roll()).sl >= z.sl - 40,
  `${z.sl} -> ${(await roll()).sl}`,
);
