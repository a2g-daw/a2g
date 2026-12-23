// The arrow keys: moving clips and notes, or going through the tracks.
import { appUrl, box, check, clickOn, dragClip, ev, key, mouse, send, sleep, text } from "../browser.mjs";

const SHIFT = 8;
// The nth clip in time. A clip that changed tracks comes last on the page.
const CLIP = (track, i) =>
  `([...document.querySelectorAll('[data-track=${track}] .clip')].sort((a,b)=>a.offsetLeft-b.offsetLeft)[${i}])`;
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
const original = await plain();
const arrow = { left: () => key("ArrowLeft"), right: () => key("ArrowRight"), up: () => key("ArrowUp"), down: () => key("ArrowDown") };
const track = () => text(".inspector h2"),
  hint = async () => /Arrows Move/.test(await text(".status .keys"));
const refuses = async (name, why, before) => {
  check(name, (await said()) === why && (await plain()) === before, await said());
};

// At first, up and down go through the tracks, though the demo opens with a clip selected.
await arrow.down();
check("at first, down selects the next track", (await track()) === "Pad" && (await plain()) === original && !(await hint()), await track());

// Clips, sideways.
await pick(["piano", 2]);
check("with a clip picked, the hints say what the arrows do", await hint());
await arrow.left();
await is("left moves the clip by one grid step", "piano: 0+16 16+16 47+16*");
check("...as one named step", (await tip("Undo")).startsWith("Undo Move clip"), await tip("Undo"));
await arrow.left();
await undo();
await is("each press is a step to undo, however quick", "piano: 0+16 16+16 47+16*");
await arrow.right();
await is("right moves it back", "piano: 0+16 16+16 48+16*");
const full = await plain();
await arrow.right();
await refuses("at the end of the song it says so", "No room to the right", full);
await clickOn('[aria-label="Snap grid"] button:nth-of-type(2)');
await arrow.left();
await is("the step is the grid's", "piano: 0+16 16+16 47.5+16*");
await clickOn(".snap");
await arrow.left();
await is("with Snap off it is 1/32", "piano: 0+16 16+16 47.38+16*");
await clickOn(".snap");
await clickOn('[aria-label="Snap grid"] button:nth-of-type(1)');
await fresh();
await pick(["piano", 1]);
await arrow.left();
await refuses("a clip in the way stops it", "No room to the left", original);
await pick(["piano", 0], ["piano", 1]);
await arrow.right();
await is("neighbours move as one", "piano: 1+16* 17+16* 48+16");
await arrow.left();
// Something nearer than a step.
await pick(["piano", 2]);
await dragClip(CLIP("piano", 2), "move", -15.5 * beat, SHIFT);
await arrow.left();
{
  const got = await lanes("piano");
  check("less than a step away, it stops there", got === "piano: 0+16 16+16 32+16*", got);
}
await fresh();
await remove(["guitar", 1]);
await pick(["guitar", 0], ["piano", 1]);
for (let i = 0; i < 2; i++) await arrow.right();
await is("a group keeps its distances", "piano: 0+16 18+16* 48+16 | guitar: 2+32*");
check("...and is named as one", (await tip("Undo")).startsWith("Undo Move 2 clips"), await tip("Undo"));

// Holding the key.
{
  await fresh();
  await pick(["piano", 1]);
  const down = (autoRepeat) =>
    send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39, autoRepeat });
  await down(false);
  for (let i = 0; i < 5; i++) {
    await sleep(40);
    await down(true);
  }
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await sleep(60);
  await is("holding the key repeats", "piano: 0+16 22+16* 48+16");
  await undo();
  check("...as one step to undo", (await plain()) === original && (await off()));
}

// Clips, to other tracks.
await fresh();
await remove(["bass", 0]);
await pick(["piano", 1]);
await arrow.up();
await is("up moves the clip to the track above, at the same time", "bass: 16+16* 32+32 | piano: 0+16 48+16");
check("...with the selected track", (await track()) === "Bass" && (await tip("Undo")).startsWith("Undo Move clip"), await track());
await arrow.down();
await is("down moves it back", "bass: 32+32 | piano: 0+16 16+16* 48+16");
const there = await plain();
await arrow.down();
await refuses("no room: nothing moves", "No room on Pad for Chords", there);
await pick(["vocal", 0]);
await arrow.up();
await refuses("another kind of track: nothing moves", "Audio clips need an audio track", there);
await pick(["drums", 0]);
await arrow.up();
await refuses("no track there: nothing moves", "No track there for Main Beat", there);
await pick(["piano", 0], ["piano", 1]);
await arrow.up();
await is("a group moves together", "bass: 0+16* 16+16* 32+32 | piano: 48+16");
await undo();
await is("...and back in one undo", "bass: 32+32 | piano: 0+16* 16+16* 48+16");
await pick(["piano", 0], ["piano", 2]);
await arrow.up();
await refuses("...or not at all, if one of them cannot", "No room there for 2 clips", there);

// What has the arrows.
await pick(["piano", 1]);
await clickOn('[aria-label="Select Piano"]');
check("after a click on a track header they are the tracks'", !(await hint()));
await arrow.down();
check("...even with a clip selected", (await track()) === "Pad" && (await plain()) === there, await track());
await arrow.up();
check("...and stay so", (await track()) === "Piano");
await pick(["piano", 1]);
await clickOn(".strip.selected");
await arrow.up();
check("the same goes for a mixer strip", (await track()) === "Bass" && (await plain()) === there, await track());
await arrow.left();
await refuses("with no clip selected, left says so", "Select a clip to move", there);
await cmd("a");
check("selecting by key counts as picking clips", await hint());
await pick(["piano", 1]);
await ev("document.querySelector('.tempo').focus()");
await arrow.up();
check("the tempo keeps its arrows", (await text(".tempo b")) !== "120.0" && (await plain()) === there, await text(".tempo b"));
await undo();
{
  await ev("document.querySelector('.arrangement .ruler').focus()");
  const p = await text(".pos b");
  await arrow.right();
  check("so does the ruler", (await text(".pos b")) !== p && (await plain()) === there, await text(".pos b"));
  await ev("document.activeElement.blur()");
}
{
  const slider = "document.querySelector('.inspector input[type=range]')",
    v = await ev(`${slider}.value`);
  await ev(`${slider}.focus()`);
  await arrow.right();
  check("...a slider", (await ev(`${slider}.value`)) !== v && (await plain()) === there, `${v} -> ${await ev(`${slider}.value`)}`);
  await ev("document.activeElement.blur()");
  await undo();
}
{
  const b = await box("[data-track=piano] .tname");
  for (const clickCount of [1, 2]) {
    await mouse("mousePressed", b.x, b.y, { clickCount });
    await mouse("mouseReleased", b.x, b.y, { clickCount });
  }
  await sleep(80);
  await arrow.left();
  await arrow.up();
  check("...and a name being typed", (await ev("!!document.querySelector('input.tname')")) && (await plain()) === there);
  await key("Escape");
}
{
  const b = await box(CLIP("piano", 1));
  await mouse("mousePressed", b.x, b.y);
  for (let i = 1; i <= 3; i++) await mouse("mouseMoved", b.x + i * beat, b.y);
  await sleep(60);
  const held = await plain();
  await arrow.left();
  check("during a drag they do nothing", (await plain()) === held);
  await key("Escape");
  await mouse("mouseReleased", b.x, b.y);
}

// Notes.
await fresh();
await clickOn(CLIP("piano", 0));
await clickOn(".tabs button:nth-child(2)");
await sleep(200);
const unmoved = await plain();
await arrow.right();
check("in the piano roll with no notes selected, no clip moves", (await said()) === "Select notes to move" && (await plain()) === unmoved, await said());
await arrow.down();
check("...and down selects the next track, as before", (await track()) === "Pad", await track());
await clickOn(CLIP("piano", 0));
await sleep(200);
const note = (i) => `(document.querySelectorAll('.note')[${i}])`,
  rollBeat = (await box(".roll .ruler")).w / 64,
  places = () =>
    ev(
      `[...document.querySelectorAll('.note.selected')].map(e=>[parseFloat(e.style.left),parseFloat(e.style.top)])`,
    ),
  row = (await ev(`${note(0)}.offsetHeight`)) + 1;
// The first note that starts later than the clip does.
const i = await ev("[...document.querySelectorAll('.note')].findIndex(e=>parseFloat(e.style.left)>0)");
await clickOn(note(i));
check("with a note selected the hints change here too", await hint());
let [[x0, y0]] = await places();
const moved = async (name, dx, dy) => {
  const [[x, y]] = await places();
  check(name, Math.abs(x - x0 - dx) < 0.5 && Math.abs(y - y0 - dy) < 0.5, `${x - x0}, ${y - y0}`);
};
await arrow.right();
await moved("right moves a note by the piano roll's grid", 0.25 * rollBeat, 0);
check("...as one named step", (await tip("Undo")).startsWith("Undo Move note"), await tip("Undo"));
await arrow.left();
await arrow.up();
await moved("up is a semitone higher", 0, -row);
await arrow.down();
await arrow.down();
await moved("down is a semitone lower", 0, row);
await undo();
await moved("one undo takes back one press", 0, 0);
check("...and no clip or track has moved", (await plain()) === unmoved && (await track()) === "Piano");
await cmd("a");
const all = JSON.stringify(await places());
await arrow.left();
check("all notes stop at the start of the clip", (await said()) === "At the start of the clip" && JSON.stringify(await places()) === all, await said());
await arrow.up();
{
  const now = await places(),
    then = JSON.parse(all);
  check("all of them change pitch together", now.length === 36 && now.every(([x, y], n) => x === then[n][0] && Math.abs(y - then[n][1] + row) < 0.5));
  check("...in one step", (await tip("Undo")).startsWith("Undo Move 36 notes"), await tip("Undo"));
}
for (let n = 0; n < 60 && (await said()) !== "At the highest note"; n++) await arrow.up();
check("they stop at the top of the keyboard, together", (await said()) === "At the highest note", await said());
{
  const tops = (await places()).map((p) => p[1]);
  check("...with their intervals", Math.min(...tops) === 0 && new Set(tops).size === new Set(JSON.parse(all).map((p) => p[1])).size);
}
await clickOn('[aria-label="Select Piano"]');
await arrow.up();
check("a click on a header gives up and down back to the tracks", (await track()) === "Bass", await track());
