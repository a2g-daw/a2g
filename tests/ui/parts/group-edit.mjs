// Splitting and trimming several clips at once.
import { CLIP, appUrl, box, check, click, clickOn, dragClip, ev, key, mouse, send, sleep, text } from "../browser.mjs";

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
  off = () => ev("document.querySelector('[aria-label=Undo]').disabled");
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
const original = await plain();
/** Everything that a clip shows: its place, its notes and its waveform. */
const drawn = () =>
  ev(
    `JSON.stringify([...document.querySelectorAll('.arrangement .clip')].map(e=>[e.getAttribute('aria-label'),e.style.left,e.style.width,e.querySelector('svg').getAttribute('viewBox'),[...e.querySelectorAll('path')].map(p=>p.getAttribute('d'))]).sort())`,
  );
const untouched = await drawn();

// Split, with the playhead at beat 20.64: through notes of the piano, and past the first drums clip.
const four = [["guitar", 0], ["drums", 0], ["bass", 0], ["piano", 1]];
await pick(...four);
await head(20.64);
check("the button says how many it will split", (await tip("Split")).startsWith("Split 3 clips at the playhead"), await tip("Split"));
await cmd("e");
await is(
  "Split cuts each selected clip under the playhead, and selects the later parts",
  "drums: 0+16 16+16 32+8 40+24 | bass: 0+20.64 20.64+11.36* 32+32 | piano: 0+16 16+4.64 20.64+11.36* 48+16 | vocal: 16+16 32+16 48+16 | guitar: 0+20.64 20.64+11.36* 40+24",
);
check("...with the main clip still the main one", (await text(".inspector h2")) === "Piano", await text(".inspector h2"));
check("...as one named step", (await tip("Undo")).startsWith("Undo Split 3 clips"), await tip("Undo"));
const together = await drawn();
await undo();
check("one undo joins them all, notes and all", (await drawn()) === untouched && (await off()));
for (const clip of [["guitar", 0], ["bass", 0], ["piano", 1]]) {
  await pick(clip);
  await cmd("e");
}
check("each is cut just as if split alone, notes included", (await drawn()) === together);
check("...and notes really were cut", (await drawn()).length !== untouched.length);
for (let i = 0; i < 3; i++) await undo();
await pick(["drums", 0], ["vocal", 1]);
await cmd("e");
check("if it crosses none, it says so", (await said()) === "Move the playhead inside a selected clip to split it", await said());
check("...and cuts none", (await plain()) === original && (await off()));

// Trim. The guitar's recording ends where its clip does.
await pick(["guitar", 0], ["piano", 1]);
await dragClip(CLIP("piano", 1), "end", 4 * beat);
await is("none can be made longer than one of them allows", "piano: 0+16 16+16* 48+16 | guitar: 0+32* 40+24");
check("...and that is no edit", await off());
await dragClip(CLIP("piano", 1), "end", -4 * beat);
await is("a trim shortens all by the same", "piano: 0+16 16+12* 48+16 | guitar: 0+28* 40+24");
check("...as one named step", (await tip("Undo")).startsWith("Undo Trim 2 clips"), await tip("Undo"));
await dragClip(CLIP("piano", 1), "end", 9 * beat);
await is("all stop where the first one must", "piano: 0+16 16+16* 48+16 | guitar: 0+32* 40+24");
await undo();
await dragClip(CLIP("guitar", 0), "end", -40 * beat);
await is("...also at the shortest length", "piano: 0+16 16+1* 48+16 | guitar: 0+17* 40+24");
await undo();
await undo();
check("each undo takes back one trim", (await drawn()) === untouched && (await off()));
await pick(["vocal", 0], ["piano", 1]);
await dragClip(CLIP("piano", 1), "start", 3 * beat);
await is("the left edges too", "piano: 0+16 19+13* 48+16 | vocal: 19+13* 32+16 48+16");
check(
  "...with the waveform in place",
  (await ev(`${CLIP("vocal", 0)}.querySelector('svg').getAttribute('viewBox')`)) === "3 0 13 1",
);
await dragClip(CLIP("vocal", 0), "start", -9 * beat);
await is("...and back as far as they go", "piano: 0+16 16+16* 48+16 | vocal: 16+16* 32+16 48+16");
await undo();
await undo();
await pick(["drums", 0], ["drums", 1]);
await dragClip(CLIP("drums", 1), "end", -2 * beat);
await is("two on one track", "drums: 0+14* 16+14* 32+8 40+24");
await dragClip(CLIP("drums", 1), "start", -5 * beat);
await is("...never overlap", "drums: 0+14* 16+14* 32+8 40+24");
await undo();
{
  const b = await box(CLIP("drums", 1)),
    x = b.l + b.w - 3;
  await mouse("mousePressed", x, b.y);
  for (let i = 1; i <= 4; i++) await mouse("mouseMoved", x - i * beat, b.y);
  await sleep(80);
  check(
    "all look held, with one readout",
    (await ev("document.querySelectorAll('.clip.dragging').length + ' ' + document.querySelectorAll('.readout').length")) === "2 1",
  );
  await key("Escape");
  await mouse("mouseReleased", x, b.y);
  await sleep(60);
  check("Escape puts all of them back", (await drawn()) === untouched && (await off()));
}
await click(ruler.l + 40 * beat, (await box("[data-track=piano] .lane")).y);
await dragClip(CLIP("guitar", 0), "end", -4 * beat);
{
  const b = await box(CLIP("piano", 1)),
    x = b.l + b.w - 3;
  await mouse("mousePressed", x, b.y, { modifiers: SHIFT });
  for (let i = 1; i <= 4; i++) await mouse("mouseMoved", x - i * beat, b.y);
  await mouse("mouseReleased", x - 4 * beat, b.y);
  await sleep(60);
  const got = await lanes("piano", "guitar");
  check("Shift and drag adds the clip and trims both", got === "piano: 0+16 16+12* 48+16 | guitar: 0+24* 40+24", got);
}
