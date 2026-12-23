// Cut, and working on several clips at once.
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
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
  scratchDir,
  send,
  sleep,
  text,
} from "../browser.mjs";

const SHIFT = 8;
let ruler, beat;
const fresh = async () => {
  await send("Page.navigate", { url: appUrl });
  await sleep(2000);
  ruler = await box(".arrangement .ruler");
  beat = ruler.w / 64;
};
await fresh();
const cmd = (k) => key(k, `Key${k.toUpperCase()}`, 4),
  undo = () => cmd("z"),
  head = (b) => click(ruler.l + b * beat, ruler.y),
  said = () => text(".right"),
  tip = (n) => ev(`document.querySelector('.toolbar [aria-label="${n}"]').title`),
  off = () => ev("document.querySelector('[aria-label=Undo]').disabled"),
  press1 = (n) => clickOn(`.toolbar [aria-label="${n}"]`);
const add = async (sel) => {
  const b = await box(sel);
  await mouse("mousePressed", b.x, b.y, { modifiers: SHIFT });
  await mouse("mouseReleased", b.x, b.y, { modifiers: SHIFT });
  await sleep(60);
};
// Selects exactly these, the last one being the main clip.
const pick = async (first, ...more) => {
  await clickOn(CLIP(...first));
  for (const clip of more) await add(CLIP(...clip));
};
const remove = async (...clips) => {
  await pick(...clips);
  await key("Delete");
};
// Lanes as "start+length" pairs in beats, in time order; the selected ones are marked.
const lanes = (...names) =>
  ev(
    `${JSON.stringify(names)}.map(t=>{const l=document.querySelector('[data-track='+t+'] .lane').getBoundingClientRect().x;return t+': '+[...document.querySelectorAll('[data-track='+t+'] .clip')].map(e=>{const r=e.getBoundingClientRect();return[+((r.x-l)/${beat}).toFixed(2),+((r.width+1)/${beat}).toFixed(2),e.classList.contains('selected')?'*':'']}).sort((a,b)=>a[0]-b[0]).map(p=>p[0]+'+'+p[1]+p[2]).join(' ')}).join(' | ')`,
  );
const ALL = ["drums", "bass", "piano", "pad", "vocal", "guitar"];
const plain = async () => (await lanes(...ALL)).replaceAll("*", "");
const is = async (name, want) => {
  const got = await lanes(...want.split(" | ").map((lane) => lane.split(":")[0]));
  check(name, got === want, got);
};
// Drags a clip by beats and onto a lane, and leaves it held if asked.
const carry = async (sel, beats, to, { hold = false, modifiers = 0 } = {}) => {
  const b = await box(sel),
    y = (await box(`[data-track=${to}] .lane`)).y;
  await mouse("mousePressed", b.x, b.y, { modifiers });
  for (let i = 1; i <= 5; i++)
    await mouse("mouseMoved", b.x + (beats * beat * i) / 5, b.y + ((y - b.y) * i) / 5);
  await sleep(80);
  if (!hold) {
    await mouse("mouseReleased", b.x + beats * beat, y);
    await sleep(60);
  }
};
const original = await plain();

// Selecting.
await pick(["piano", 0], ["piano", 2], ["vocal", 0]);
await is("Shift-click adds clips, on any track", "piano: 0+16* 16+16 48+16* | vocal: 16+16* 32+16 48+16");
check("the inspector counts them", (await text(".inspector")).includes("3 clips selected"));
check(
  "so do the tooltips",
  (await tip("Delete")).startsWith("Delete 3 clips (") && (await tip("Cut")).startsWith("Cut 3 clips ("),
  await tip("Delete"),
);
check(
  "split needs the playhead inside one of them",
  (await tip("Split")).endsWith("Move the playhead inside a selected clip to split it"),
  await tip("Split"),
);
await add(CLIP("piano", 0));
await is("Shift-click again takes one out", "piano: 0+16 16+16 48+16* | vocal: 16+16* 32+16 48+16");
await add(CLIP("vocal", 0));
await is("...also the last one clicked", "piano: 0+16 16+16 48+16* | vocal: 16+16 32+16 48+16");
check("...and another takes its place", (await text(".inspector h2")) === "Piano");
await add(CLIP("piano", 2));
check("...down to none", (await ev("document.querySelectorAll('.clip.selected').length")) === 0);
await pick(["piano", 0], ["vocal", 0]);
{
  const lane = await box("[data-track=vocal] .lane");
  await mouse("mousePressed", lane.l + 4 * beat, lane.y, { modifiers: SHIFT });
  await mouse("mouseReleased", lane.l + 4 * beat, lane.y, { modifiers: SHIFT });
  await sleep(60);
  await is("Shift-click beside a clip changes nothing", "piano: 0+16* 16+16 48+16 | vocal: 16+16* 32+16 48+16");
  await clickOn(CLIP("piano", 0));
  await is("a plain click selects one", "piano: 0+16* 16+16 48+16 | vocal: 16+16 32+16 48+16");
  await add(CLIP("vocal", 0));
  await click(lane.l + 4 * beat, lane.y);
  check("a click beside the clips selects none", (await plain()) === (await lanes(...ALL)));
}
check("selecting is not an edit", (await off()) && !(await ev("!!document.querySelector('.status .file i')")));

// The keyboard, as with Enter on a focused clip.
await ev(`${CLIP("piano", 0)}.click()`);
await ev(`${CLIP("piano", 1)}.dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}))`);
await is("Shift works without a mouse too", "piano: 0+16* 16+16* 48+16");

// The file has only the main clip, as before.
{
  const dir = scratchDir("files-");
  await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  const save = async () => {
    for (const f of readdirSync(dir)) rmSync(join(dir, f));
    await cmd("s");
    for (let i = 0; i < 60; i++) {
      await sleep(50);
      const f = readdirSync(dir).find((f) => f.endsWith(".a2g"));
      if (f) {
        await sleep(50);
        return readFileSync(join(dir, f), "utf8");
      }
    }
    throw new Error("nothing was downloaded");
  };
  await pick(["piano", 1]);
  const one = await save();
  await pick(["vocal", 0], ["drums", 1], ["piano", 1]);
  check("the selection is not saved", (await save()) === one);
}

// Delete.
await pick(["piano", 0], ["piano", 2], ["vocal", 0]);
await key("Delete");
await is("Delete takes them all", "piano: 16+16 | vocal: 32+16 48+16");
check("...as one named step", (await tip("Undo")).startsWith("Undo Delete 3 clips"), await tip("Undo"));
await undo();
check("...and one undo brings them back", (await plain()) === original && (await off()));

// Moving together. Guitar is free from bar 9 on, so both can go right.
await remove(["guitar", 1]);
await pick(["guitar", 0], ["piano", 1]);
await dragClip(CLIP("piano", 1), "move", 8 * beat);
await is("they move by the same beats", "piano: 0+16 24+16* 48+16 | guitar: 8+32*");
check("...as one named step", (await tip("Undo")).startsWith("Undo Move 2 clips"), await tip("Undo"));
await undo();
await is("one undo", "piano: 0+16 16+16* 48+16 | guitar: 0+32*");
await dragClip(CLIP("guitar", 0), "move", 30 * beat);
await is("all stop where one runs out of room", "piano: 0+16 32+16* 48+16 | guitar: 16+32*");
await undo();
await dragClip(CLIP("piano", 1), "move", 2);
await is("a press without a move is a click", "piano: 0+16 16+16* 48+16 | guitar: 0+32");
await carry(CLIP("guitar", 0), 4, "guitar", { modifiers: SHIFT });
await is("Shift and drag adds a clip and moves both", "piano: 0+16 20+16* 48+16 | guitar: 4+32*");
await undo();
await carry(CLIP("guitar", 0), 4, "guitar", { hold: true });
check(
  "all of them look held, with one readout",
  (await ev("document.querySelectorAll('.clip.dragging').length + ' ' + document.querySelectorAll('.readout').length")) === "2 1",
);
await key("Escape");
await mouse("mouseReleased", 700, 300);
await is("Escape puts all of them back", "piano: 0+16 16+16* 48+16 | guitar: 0+32*");
await clickOn(CLIP("piano", 0));
await dragClip(CLIP("guitar", 0), "end", -8 * beat);
await is("trimming a clip that is not selected takes only that one", "piano: 0+16 16+16 48+16 | guitar: 0+24*");
await undo();
await undo();
check("back to the start", (await plain()) === original && (await off()));

// Moving to other tracks: all or nothing.
await pick(["vocal", 0], ["piano", 2]);
await carry(CLIP("piano", 2), -4, "bass", { hold: true });
check(
  "a kind of track that refuses one stops all, with the reason",
  (await text(".readout")) === "Audio clips need an audio track",
  await text(".readout"),
);
await mouse("mouseReleased", 700, 300);
await sleep(60);
check("...and nothing has moved, not even sideways", (await plain()) === original && (await off()));
await pick(["piano", 0], ["piano", 1]);
await carry(CLIP("piano", 1), 0, "bass", { hold: true });
check("so does a full track", (await text(".readout")) === "No room there for 2 clips", await text(".readout"));
await key("Escape");
await mouse("mouseReleased", 700, 300);
await pick(["drums", 0], ["bass", 0]);
await carry(CLIP("bass", 0), 0, "drums", { hold: true });
check("and the last track", (await text(".readout")) === "No track there for Main Beat", await text(".readout"));
await key("Escape");
await mouse("mouseReleased", 700, 300);
await sleep(60);
check("...all without a trace", (await plain()) === original && (await off()));
await remove(["drums", 2], ["drums", 3]);
await pick(["bass", 1], ["piano", 2]);
await carry(CLIP("piano", 2), 0, "bass");
await is(
  "they can take each other's place",
  "drums: 0+16 16+16 32+32* | bass: 0+32 48+16* | piano: 0+16 16+16",
);
check("the selected track follows", (await text(".inspector h2")) === "Bass");
await undo();
await is("one undo returns both", "drums: 0+16 16+16 | bass: 0+32 32+32* | piano: 0+16 16+16 48+16*");
await undo();

// Duplicate, copy, cut and paste.
await remove(["guitar", 1], ["piano", 2]);
await pick(["guitar", 0], ["piano", 1]);
await cmd("d");
await is("Duplicate repeats the group after itself", "piano: 0+16 16+16 48+16* | guitar: 0+32 32+32*");
check("...as one named step", (await tip("Undo")).startsWith("Undo Duplicate 2 clips"), await tip("Undo"));
await cmd("d");
check("...or says why not", (await said()) === "No room there for 2 clips", await said());
await undo();
await is("one undo", "piano: 0+16 16+16 | guitar: 0+32");
await pick(["guitar", 0], ["piano", 1]);
await press1("Copy");
check("Copy counts them", (await said()) === "Copied 2 clips", await said());
await head(32);
await cmd("v");
await is("Paste keeps their distances and tracks", "piano: 0+16 16+16 48+16* | guitar: 0+32 32+32*");
check("...as one named step", (await tip("Undo")).startsWith("Undo Paste 2 clips"), await tip("Undo"));
await undo();
await pick(["guitar", 0], ["piano", 1]);
const before = await plain();
await cmd("x");
await is("Cut takes them", "piano: 0+16 | guitar: ");
check(
  "...as one named step",
  (await said()) === "Cut 2 clips" && (await tip("Undo")).startsWith("Undo Cut 2 clips"),
  await said(),
);
await undo();
check("one undo brings them back", (await plain()) === before);
await key("z", "KeyZ", 12);
await head(4);
await cmd("v");
await is("...and Paste puts them at the playhead", "piano: 0+16 20+16* | guitar: 4+32*");
await undo();
await clickOn('[aria-label="Select Drums"]');
await cmd("v");
check(
  "Paste is all or nothing as well",
  (await said()) === "Audio clips need an audio track" && (await tip("Paste")).endsWith(await said()),
  await said(),
);
await is("...and pastes nothing", "drums: 0+16 16+16 32+8 40+24 | pad: 0+64");

// One clip, and the button.
await fresh();
await clickOn(CLIP("piano", 2));
await press1("Cut");
check(
  "Cut works on one clip",
  (await said()) === "Cut Arp" && (await tip("Undo")).startsWith("Undo Cut clip"),
  await said(),
);
await cmd("x");
check("with nothing selected it says so", (await said()) === "Select a clip to cut", await said());
await head(40);
await cmd("v");
await is("the clip is on the clipboard", "piano: 0+16 16+16 40+16*");

// Notes.
await clickOn(".tabs button:nth-child(2)");
await pick(["vocal", 0], ["piano", 0]);
await sleep(200);
const notes = () => ev("document.querySelectorAll('.note').length"),
  total = await notes();
const note = (i) => `(document.querySelectorAll('.note')[${i}])`;
await clickOn(note(0));
check("the piano roll works on one clip", (await ev("document.querySelectorAll('.clip.selected').length")) === 1);
await add(note(1));
const where = () =>
  ev(`JSON.stringify([...document.querySelectorAll('.note')].map(e=>[e.style.left,e.style.top,e.style.width]).sort())`);
const start = await where();
await cmd("x");
check(
  "Cut takes the notes, not the clip",
  (await notes()) === total - 2 && (await plain()).includes("piano: 0+16 16+16 40+16"),
  await notes(),
);
check(
  "...as one named step",
  (await said()) === "Cut 2 notes" && (await tip("Undo")).startsWith("Undo Cut 2 notes"),
  await said(),
);
await undo();
check("one undo brings them back", (await where()) === start);
await key("z", "KeyZ", 12);
{
  const q = await box(".roll .ruler");
  await click(q.l, q.y);
  await cmd("v");
  check("...and Paste puts them back in place", (await where()) === start, await notes());
}
await key("Escape");
await cmd("x");
check("with no notes selected it says so", (await said()) === "Select notes to cut", await said());
