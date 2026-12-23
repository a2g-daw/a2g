// Split, duplicate, copy, paste, moving between lanes, and quantize.
import {
  CLIP,
  appUrl,
  box,
  check,
  click,
  clickOn,
  dragClip,
  ev,
  key,
  mouse,
  press,
  send,
  sleep,
  text,
} from "../browser.mjs";

// Round 7: split, duplicate, clipboard, lanes, quantize. Starts from a fresh page.
const fresh = async () => {
  await send("Page.navigate", { url: appUrl });
  await sleep(2000);
};
await fresh();
const cmd = (k) => key(k, `Key${k.toUpperCase()}`, 4),
  undo = () => cmd("z"),
  redo = () => key("z", "KeyZ", 12);
const ruler = await box(".arrangement .ruler"),
  beat = ruler.w / 64;
const head = (b) => click(ruler.l + b * beat, ruler.y);
const info = (k) =>
  ev(
    `[...document.querySelectorAll('.inspector dt')].find(d => d.textContent === '${k}')?.nextElementSibling.textContent`,
  );
const span = async () => `${await info("Start")} / ${await info("Length")}`;
const is = async (name, want) => {
  const got = await span();
  check(name, got === want, got);
};
// A lane as "start+length" pairs in beats, in time order.
const lane = (t) =>
  ev(
    `(()=>{const l=document.querySelector('[data-track=${t}] .lane').getBoundingClientRect().x;return [...document.querySelectorAll('[data-track=${t}] .clip')].map(e=>{const r=e.getBoundingClientRect();return[+((r.x-l)/${beat}).toFixed(2),+((r.width+1)/${beat}).toFixed(2)]}).sort((a,b)=>a[0]-b[0]).map(p=>p.join('+')).join(' ')})()`,
  );
const lanes = async (name, t, want) => {
  const got = await lane(t);
  check(name, got === want, got);
};
const path = (t, i) => ev(`${CLIP(t, i)}.querySelector('path').getAttribute('d')`),
  viewBox = (t, i) => ev(`${CLIP(t, i)}.querySelector('svg').getAttribute('viewBox')`);
const said = () => text(".right");
const tip = () => ev("document.querySelector('[aria-label=Undo]').title");
const off = () => ev("document.querySelector('[aria-label=Undo]').disabled");
const dbl = async (x, y) => {
  for (const c of [1, 2]) {
    await mouse("mousePressed", x, y, { clickCount: c });
    await mouse("mouseReleased", x, y, { clickCount: c });
  }
  await sleep(80);
};
const carry = async (sel, dx, to, { hold } = {}) => {
  const b = await box(sel),
    y = (await box(`[data-track=${to}] .lane`)).y;
  await press(b.x, b.y);
  for (let i = 1; i <= 5; i++) await mouse("mouseMoved", b.x + (dx * i) / 5, b.y + ((y - b.y) * i) / 5);
  await sleep(60);
  if (!hold) {
    await mouse("mouseReleased", b.x + dx, y);
    await sleep(60);
  }
};

// Split. Beat 4.64 crosses the three notes of the second bar's first chord.
const whole = await path("piano", 0);
await head(4.64);
await cmd("e");
const tick = Math.round(4.64 * 480) / 480;
await lanes("split cuts the clip at the playhead", "piano", "0+4.64 4.64+11.36 16+16 48+16");
check("later part is selected", (await info("Notes")) === "27", await info("Notes"));
await clickOn(CLIP("piano", 0));
check("crossing notes are cut in two", (await info("Notes")) === "12", await info("Notes"));
const ends = await ev(
  `(()=>{const f=(i)=>[...document.querySelectorAll('[data-track=piano] .clip')[i].querySelector('path').getAttribute('d').matchAll(/M([\\d.e-]+) [\\d.]+h([\\d.]+)/g)].map(m=>[+m[1],m[2]/0.94]);const L=f(0).filter(n=>n[0]===4).map(n=>n[0]+n[1]),R=f(1).filter(n=>n[0]===0).map(n=>n[1]);return{L,R}})()`,
);
check(
  "both halves meet at the cut",
  ends.L.length === 3 &&
    ends.R.length === 3 &&
    ends.L.every((v) => Math.abs(v - tick) < 0.002) &&
    ends.R.every((v) => Math.abs(v - (5.4 - tick)) < 0.002),
  JSON.stringify(ends),
);
check("split is one named step", (await tip()).startsWith("Undo Split clip"));
await undo();
await lanes("undo split restores the clip", "piano", "0+16 16+16 48+16");
check("...with its notes", (await path("piano", 0)) === whole && (await off()));
await redo();
await lanes("redo split", "piano", "0+4.64 4.64+11.36 16+16 48+16");
await undo();
await clickOn(CLIP("vocal", 0));
await head(20);
await cmd("e");
check(
  "audio split moves the offset",
  (await viewBox("vocal", 0)) === "0 0 4 1" && (await viewBox("vocal", 1)) === "4 0 12 1",
  await viewBox("vocal", 1),
);
await undo();
await clickOn(CLIP("vocal", 0));
await head(4);
await cmd("e");
check(
  "split away from the playhead explains itself",
  (await said()).startsWith("Move the playhead") && (await off()),
  await said(),
);
// A piece shorter than a beat must still trim without running over its neighbour.
await clickOn(CLIP("piano", 1));
await head(16.48);
await cmd("e");
await dragClip(CLIP("piano", 1), "start", 4);
await lanes("trimming a sliver never overlaps", "piano", "0+16 16+0.48 16.48+15.52 48+16");
while (!(await off())) await undo();

// Duplicate, copy and paste.
await clickOn(CLIP("piano", 1));
await cmd("d");
await lanes("duplicate lands right after", "piano", "0+16 16+16 32+16 48+16");
await is("the copy is selected", "9.1.000 / 4 bars");
check("the copy has the notes", (await info("Notes")) === "36");
await cmd("d");
check("a full lane says so", (await said()) === "No room on Piano for Chords", await said());
await undo();
await lanes("undo duplicate", "piano", "0+16 16+16 48+16");
await clickOn(CLIP("piano", 0));
await cmd("d");
await lanes("duplicate finds the nearest gap", "piano", "0+16 16+16 32+16 48+16");
await undo();
await clickOn(CLIP("piano", 2));
await cmd("c");
await key("Delete");
await head(34);
await cmd("v");
await lanes("paste goes to the playhead", "piano", "0+16 16+16 34+16");
check("...after the original is gone", (await info("Notes")) === "64");
await head(20);
await cmd("v");
await lanes("no overlap: paste refuses a lane without room", "piano", "0+16 16+16 34+16");
await undo();
await cmd("v");
await lanes("paste settles in the nearest gap", "piano", "0+16 16+16 32+16");
await undo();
await undo();
await clickOn(CLIP("piano", 2));
await cmd("c");
await clickOn(CLIP("bass", 1));
await key("Delete");
await head(40);
await cmd("v");
await lanes("paste goes to the selected track", "bass", "0+32 40+16");
await undo();
await clickOn('[aria-label="Select Guitar"]');
await cmd("v");
check(
  "notes do not paste onto audio",
  (await said()) === "Note clips need a MIDI or instrument track",
  await said(),
);
await undo();

// Between lanes.
await clickOn(CLIP("bass", 1));
await key("Delete");
const art = await path("piano", 2),
  hue = await ev(`getComputedStyle(${CLIP("piano", 2)}).getPropertyValue('--c')`);
await carry(CLIP("piano", 2), -beat * 8, "bass");
await lanes("clip moves to another lane", "bass", "0+32 40+16");
await lanes("...and leaves the old one", "piano", "0+16 16+16");
check(
  "selection follows it",
  (await text(".inspector h2")) === "Bass" &&
    (await info("Name")) === "Arp" &&
    (await info("Notes")) === "64",
);
{
  const now = await ev(`getComputedStyle(${CLIP("bass", 1)}).getPropertyValue('--c')`),
    bass = await ev(`getComputedStyle(${CLIP("bass", 0)}).getPropertyValue('--c')`);
  check("it takes the new track's colour", now === bass && now !== hue, `${hue} -> ${now}`);
}
await undo();
await lanes("undo brings it back", "piano", "0+16 16+16 48+16");
await lanes("...in one step", "bass", "0+32");
check(
  "selection follows undo",
  (await text(".inspector h2")) === "Piano" && (await path("piano", 2)) === art,
);
await redo();
await lanes("redo lane change", "bass", "0+32 40+16");
await undo();
await carry(CLIP("piano", 2), 0, "drums", { hold: true });
check(
  "a full lane is refused, with a reason",
  (await text(".readout")) === "No room on Drums",
  await text(".readout"),
);
await key("Escape");
await mouse("mouseReleased", 700, 300);
await carry(CLIP("piano", 2), 0, "guitar", { hold: true });
check(
  "an audio lane refuses notes",
  (await text(".readout")).startsWith("Note clips need"),
  await text(".readout"),
);
await key("Escape");
await mouse("mouseReleased", 700, 300);
await sleep(60);
await lanes("Escape leaves it where it was", "piano", "0+16 16+16 48+16");
await clickOn(CLIP("guitar", 1));
await key("Delete");
await carry(CLIP("vocal", 0), beat * 24, "guitar");
await lanes("audio moves between audio lanes", "guitar", "0+32 40+16");
await undo();
await undo();

// Create. Bass is still empty from bar 9.
const bl = await box("[data-track=bass] .lane");
await dbl(bl.l + 38.4 * beat, bl.y);
await lanes("double-click creates four bars from that bar", "bass", "0+32 36+16");
check("new clip is empty and selected", (await info("Notes")) === "0" && (await info("Name")) === "Bass");
check("creating is undoable", (await tip()).startsWith("Undo Create clip"));
await dbl(bl.l + 60 * beat, bl.y);
await lanes("creating shortens to the gap", "bass", "0+32 36+16 52+12");
await undo();
await undo();
const gl = await box("[data-track=guitar] .lane");
await dbl(gl.l + 36 * beat, gl.y);
await lanes("audio lanes create nothing", "guitar", "0+32 40+24");

// Notes. Positions as [project beat, pitch, length], sorted.
await fresh();
await clickOn(".tabs button:nth-child(2)");
await clickOn(CLIP("piano", 0));
await sleep(150);
const all = () =>
  ev(
    `(()=>{const g=document.querySelector('.roll .grid').getBoundingClientRect();return [...document.querySelectorAll('.note')].map(e=>{const r=e.getBoundingClientRect();return{b:+((r.x-g.x)/40).toFixed(3),p:96-Math.round((r.y-g.y)/14),d:+((r.width+1)/40).toFixed(3),sel:e.classList.contains('selected'),x:r.x+r.width/2,y:r.y+r.height/2}})})()`,
  );
const sel = async () =>
  (await all())
    .filter((n) => n.sel)
    .map((n) => `${n.b}:${n.p}`)
    .sort()
    .join(" ");
const total = (await all()).length;
const pick = async (b, p, mods = 0) => {
  const n = (await all()).find((k) => k.b === b && k.p === p);
  await mouse("mousePressed", n.x, n.y, { modifiers: mods });
  await mouse("mouseReleased", n.x, n.y, { modifiers: mods });
  await sleep(60);
};
const rollHead = async (b) => {
  const q = await box(".roll .ruler");
  await click(q.l + b * 40, q.y);
};
await clickOn(".tabs button:nth-child(2)"); // work in the piano roll
await cmd("a");
let s = (await all()).filter((n) => n.sel);
check("select all takes the open clip only", s.length === 36 && s.every((n) => n.b < 16), s.length);
await key("Escape");
await pick(0, 57);
await pick(0, 60, 8);
await cmd("d");
check("duplicate notes: next grid line after the selection", (await sel()) === "1.5:57 1.5:60", await sel());
check("notes were added", (await all()).length === total + 2);
check("...as one step", (await tip()).startsWith("Undo Duplicate 2 notes"), await tip());
await undo();
check("undo duplicate notes", (await all()).length === total);
await key("Escape");
await pick(15, 59);
await cmd("d");
check(
  "duplicate stays inside the clip",
  (await all()).length === total && (await said()).startsWith("No room before"),
  await said(),
);
await pick(1.5, 57);
await pick(3, 64, 8);
await cmd("c");
await rollHead(8.5);
await cmd("v");
check("paste notes at the playhead, spacing kept", (await sel()) === "10:64 8.5:57", await sel());
await undo();
await rollHead(15);
await cmd("v");
check(
  "notes past the clip end are left out",
  (await sel()) === "15:57" && (await said()).startsWith("Left out note"),
  await said(),
);
await undo();
await rollHead(20);
await cmd("v");
check(
  "pasting outside the open clip explains itself",
  (await all()).length === total && (await said()).startsWith("Move the playhead"),
  await said(),
);
await clickOn(CLIP("piano", 1));
await cmd("c");
check("back in the arrangement, copy takes the clip", (await said()) === "Copied Chords", await said());
await clickOn(CLIP("piano", 0));
await sleep(60);

// Quantize: push notes off the grid with Shift, then bring them back.
const push = async (b, p, dx) => {
  const n = (await all()).find((k) => k.b === b && k.p === p);
  await mouse("mousePressed", n.x, n.y, {});
  for (let i = 1; i <= 4; i++) await mouse("mouseMoved", n.x + (dx * i) / 4, n.y, { modifiers: 8 });
  await mouse("mouseReleased", n.x + dx, n.y, { modifiers: 8 });
  await sleep(60);
};
const has = async (b, p) => (await all()).some((n) => n.b === b && n.p === p);
await push(0, 57, 4);
await push(0, 64, 6);
check("notes are off the grid", (await has(0.1, 57)) && (await has(0.15, 64)));
await key("q", "KeyQ");
check("quantize moves only the selected note", (await has(0.25, 64)) && (await has(0.1, 57)));
check("...as one step", (await tip()).startsWith("Undo Quantize note"));
await undo();
check("undo quantize", await has(0.15, 64));
await key("Escape");
await clickOn("[aria-label=Quantize]");
check(
  "with nothing selected, the whole clip",
  (await has(0.25, 64)) && (await has(0, 57)) && (await all()).length === total,
);
await key("q", "KeyQ");
check("quantizing twice changes nothing", (await said()) === "Already on the grid", await said());
await undo();
await clickOn(".grids button:nth-of-type(1)");
await cmd("a");
await key("q", "KeyQ");
check(
  "quantize follows the grid choice",
  (await all()).filter((n) => n.b < 16).every((n) => Number.isInteger(n.b)),
);
