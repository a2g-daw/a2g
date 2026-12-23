// Selecting clips with a box or all at once, and moving markers.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CLIP,
  appUrl,
  box,
  check,
  chooser,
  click,
  clickOn,
  ev,
  key,
  mouse,
  pos,
  scratchDir,
  send,
  sleep,
  text,
} from "../browser.mjs";

const SHIFT = 8,
  ALT = 1;
await send("Page.navigate", { url: appUrl });
await sleep(2000);
const ruler = await box(".arrangement .ruler"),
  beat = ruler.w / 64;
const cmd = (k) => key(k, `Key${k.toUpperCase()}`, 4),
  undo = () => cmd("z"),
  redo = () => key("z", "KeyZ", 12),
  said = () => text(".right"),
  tip = (n) => ev(`document.querySelector('.toolbar [aria-label="${n}"]').title`),
  off = () => ev("document.querySelector('[aria-label=Undo]').disabled"),
  dirty = () => ev("!!document.querySelector('.status .file i')"),
  count = () => ev("document.querySelectorAll('.arrangement .clip').length"),
  // "piano-1 vocal-2": the selected clips by track and place in time.
  picked = () =>
    ev(
      `[...document.querySelectorAll('.row')].flatMap(r=>[...r.querySelectorAll('.clip')].sort((a,b)=>a.offsetLeft-b.offsetLeft).map((c,i)=>c.classList.contains('selected')?r.dataset.track+'-'+(i+1):'').filter(Boolean)).join(' ')`,
    );
const is = async (name, want) => {
  const got = await picked();
  check(name, got === want, got || "none");
};
/** A place on a lane: a beat, and how far down the lane from 0 to 1. */
const spot = async (track, at, down = 0.5) => {
  const l = await box(`[data-track=${track}] .lane`);
  return { x: l.l + at * beat, y: l.t + l.h * down };
};
const draw = async (from, to, { modifiers = 0, hold = false } = {}) => {
  await mouse("mousePressed", from.x, from.y, { modifiers });
  for (let i = 1; i <= 6; i++)
    await mouse("mouseMoved", from.x + ((to.x - from.x) * i) / 6, from.y + ((to.y - from.y) * i) / 6, { modifiers });
  await sleep(80);
  if (!hold) {
    await mouse("mouseReleased", to.x, to.y, { modifiers });
    await sleep(60);
  }
};
const marquee = () => ev("!!document.querySelector('.arrangement .marquee')");
const empty = () => spot("piano", 40); // between Chords and Arp

// The box.
await draw(await empty(), await spot("vocal", 50), { hold: true });
check("dragging from an empty place draws a box", await marquee());
await is("it selects what it touches, on every track", "piano-3 pad-1 vocal-2 vocal-3");
check("...and the count shows", (await text(".inspector")).includes("4 clips selected"));
{
  const b = await box(".arrangement .marquee"),
    from = await empty(),
    to = await spot("vocal", 50);
  check(
    "the box goes from the press to the pointer",
    Math.abs(b.l - from.x) < 1.5 && Math.abs(b.l + b.w - to.x) < 1.5 && Math.abs(b.t - from.y) < 1.5 && Math.abs(b.t + b.h - to.y) < 1.5,
    JSON.stringify(b),
  );
  await mouse("mouseMoved", from.x + 2 * beat, from.y + 2);
  await sleep(60);
  await is("drawing back lets go again", "");
  check("...and keeps the track that was pressed", (await text(".inspector h2")) === "Piano");
  await mouse("mouseMoved", to.x, to.y);
  await mouse("mouseReleased", to.x, to.y);
  await sleep(60);
}
check("releasing ends the box and keeps the clips", !(await marquee()));
await is("...all of them", "piano-3 pad-1 vocal-2 vocal-3");
await mouse("mouseMoved", ruler.l + 10 * beat, ruler.y + 200, { buttons: 0 });
await is("the pointer is free again", "piano-3 pad-1 vocal-2 vocal-3");
check("selecting is not an edit", (await off()) && !(await dirty()));
await draw(await spot("guitar", 36, 0.8), await spot("bass", 30, 0.2));
await is("it works up and to the left as well", "bass-1 bass-2 piano-2 pad-1 vocal-1 vocal-2 guitar-1");
await draw(await empty(), { x: ruler.l + 41 * beat, y: 1000 });
await is("a new box starts over", "pad-1 vocal-2 guitar-2");

// Shift.
await clickOn(CLIP("drums", 0));
await draw(await empty(), await spot("piano", 50), { modifiers: SHIFT });
await is("with Shift it adds", "drums-1 piano-3");
check("...and the main clip stays", (await text(".inspector h2")) === "Drums");
await draw(await empty(), await spot("piano", 50), { modifiers: SHIFT });
await is("what is selected already stays so", "drums-1 piano-3");

// Escape.
await draw(await empty(), await spot("vocal", 50), { hold: true, modifiers: SHIFT });
await key("Escape");
await is("Escape gives back what was selected, with Shift", "drums-1 piano-3");
check("...and ends the box", !(await marquee()));
await mouse("mouseMoved", ruler.l + 50 * beat, ruler.y + 300);
await is("...for good, while the button is still down", "drums-1 piano-3");
await mouse("mouseReleased", ruler.l + 50 * beat, ruler.y + 300);
await draw(await empty(), await spot("vocal", 50), { hold: true });
await key("Escape");
await mouse("mouseReleased", ruler.l + 50 * beat, ruler.y + 300);
await sleep(60);
await is("...and without", "drums-1 piano-3");
check("...on the same track", (await text(".inspector h2")) === "Drums");

// The gestures around it.
{
  const p = await empty();
  await draw(p, { x: p.x + 2, y: p.y }, { hold: true });
  check("a tiny wobble draws nothing", !(await marquee()));
  await mouse("mouseReleased", p.x + 2, p.y);
  await is("...and is a click, which selects none", "");
  await click(p.x, p.y);
  await mouse("mousePressed", p.x, p.y, { clickCount: 2 });
  await mouse("mouseReleased", p.x, p.y, { clickCount: 2 });
  await sleep(80);
  check("double-click still creates a clip", (await count()) === 16, await count());
  await undo();
  await draw(await spot("piano", 52), await spot("piano", 46), { hold: true });
  check("a drag from a clip still moves it", !(await marquee()) && (await ev("!!document.querySelector('.clip.dragging')")));
  await key("Escape");
  await mouse("mouseReleased", p.x, p.y);
  await draw({ x: ruler.l + 8 * beat, y: ruler.y }, { x: ruler.l + 16 * beat, y: ruler.y }, { hold: true });
  check("a drag on the ruler still draws the loop", !(await marquee()) && (await ev("!!document.querySelector('.ruler .loop')")));
  await mouse("mouseReleased", ruler.l + 16 * beat, ruler.y);
  await key("l", "KeyL");
}

// From the blank area below the tracks.
{
  const g = await box("[data-track=guitar] .lane"),
    from = { x: ruler.l + 40 * beat, y: g.t + g.h + 40 },
    track = () => text(".inspector h2"),
    done = async (at) => {
      await mouse("mouseReleased", at.x, at.y);
      await sleep(60);
    };
  await clickOn(CLIP("bass", 0));
  await mouse("mousePressed", from.x, from.y);
  await sleep(60);
  check("a press below the tracks changes nothing", (await picked()) === "bass-1" && (await track()) === "Bass", await picked());
  await done(from);
  check("...nor does a click", (await picked()) === "bass-1" && (await track()) === "Bass", await picked());
  let to = { x: from.x + 3 * beat, y: from.y + 8 };
  await draw(from, to, { hold: true });
  {
    const b = await box(".arrangement .marquee");
    check(
      "a drag there draws a box, before it touches a track",
      Math.abs(b.t - from.y) < 1.5 && Math.abs(b.h - 8) < 1.5 && Math.abs(b.w - 3 * beat) < 1.5,
      JSON.stringify(b),
    );
  }
  check("...the track stays, the clips start over", (await picked()) === "" && (await track()) === "Bass", await track());
  await done(to);
  to = await spot("vocal", 50);
  await draw(from, to, { hold: true });
  await is("up over the tracks it selects what it touches", "vocal-2 vocal-3 guitar-2");
  await key("Escape");
  await done(to);
  check("Escape puts back what there was", (await picked()) === "" && (await track()) === "Bass", await picked());
  await clickOn(CLIP("bass", 0));
  await draw(from, await spot("guitar", 50));
  await is("without Shift it replaces", "guitar-2");
  await clickOn(CLIP("bass", 0));
  await draw(from, await spot("guitar", 50), { modifiers: SHIFT });
  await is("with Shift it adds", "bass-1 guitar-2");
  await draw(await spot("guitar", 36, 0.8), { x: from.x + 4 * beat, y: from.y }, { hold: true });
  {
    const b = await box(".arrangement .marquee");
    check("a box from a track reaches below them too", Math.abs(b.t + b.h - from.y) < 1.5, JSON.stringify(b));
  }
  await key("Escape");
  await done(from);
  const n = await count();
  for (const clickCount of [1, 2]) {
    await mouse("mousePressed", from.x, from.y, { clickCount });
    await mouse("mouseReleased", from.x, from.y, { clickCount });
  }
  await sleep(80);
  check("a double-click there creates no clip", (await count()) === n && (await off()));
}

// Group commands on what the box caught.
await draw(await empty(), await spot("vocal", 50));
await key("Delete");
check("Delete takes what the box caught", (await count()) === 11, await count());
check("...as one step", (await tip("Undo")).startsWith("Undo Delete 4 clips"), await tip("Undo"));
await undo();
check("...and one undo returns it", (await count()) === 15 && (await off()));

// Scrolling at the edge.
for (let i = 0; i < 3; i++) await clickOn('.bar [aria-label="Zoom in"]');
{
  const lane = await box("[data-track=drums] .lane"),
    view = await box(".arrangement"),
    left = () => ev("document.querySelector('.arrangement').scrollLeft");
  // The first gap on Piano starts at beat 32: bring it into view.
  await ev(`document.querySelector('.arrangement').scrollLeft=${(33 * lane.w) / 64}`);
  await sleep(100);
  const row = await box("[data-track=piano] .lane"),
    s0 = await left(),
    y = row.y;
  await mouse("mousePressed", view.l + 400, y);
  for (const x of [600, 900, view.w - 4]) await mouse("mouseMoved", view.l + x, y);
  const near = await picked();
  await sleep(900);
  const s1 = await left();
  check("held at the edge, the view scrolls", s1 > s0 + 50, `${Math.round(s0)} -> ${Math.round(s1)}`);
  check("...and the box grows with it", (await picked()).includes("piano-3"), `${near || "none"} -> ${await picked()}`);
  await mouse("mouseReleased", view.l + view.w - 4, y);
  await sleep(150);
  check("...until the button is up", Math.abs((await left()) - (await (await sleep(200), left()))) < 1);
}
await key("f", "KeyF");
await sleep(100);

// Select all.
await clickOn(CLIP("bass", 0));
check("Select all speaks of clips here", (await tip("Select all")) === "Select all clips (⌘A)", await tip("Select all"));
await cmd("a");
check("Cmd+A selects every clip", (await picked()).split(" ").length === 15, await picked());
check("...with the main clip as it was", (await text(".inspector h2")) === "Bass" && (await off()));
await key("Delete");
check(
  "a group Delete takes them in one step",
  (await count()) === 0 && (await tip("Undo")).startsWith("Undo Delete 15 clips"),
  await tip("Undo"),
);
check("with no clips it says so", (await tip("Select all")).endsWith("There are no clips to select"));
await cmd("a");
check("...by key too", (await said()) === "There are no clips to select", await said());
await undo();
check("one undo brings all back", (await count()) === 15 && (await off()));
await clickOn('[aria-label="Select Guitar"]');
await clickOn('.toolbar [aria-label="Select all"]');
check(
  "the button does the same, with nothing selected and on an audio track",
  (await picked()).split(" ").length === 15 && (await text(".inspector h2")) === "Guitar",
);
await cmd("c");
check("Copy takes all", (await said()) === "Copied 15 clips", await said());
await clickOn(CLIP("piano", 0));
await ev(`${CLIP("piano", 0)}.dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))`);
await sleep(200);
await cmd("a");
check(
  "in the piano roll it still takes the notes of the clip",
  (await ev("document.querySelectorAll('.note.selected').length")) === 36 && (await picked()) === "piano-1",
);
await clickOn(".tabs button:nth-child(1)");

// Markers. Two of them, at beats 12 and 30.
const M = (i) => `.arrangement [aria-label="Marker ${i}"]`;
const beats = async () => {
  const [b, q, t] = (await pos()).split(".").map(Number);
  return (b - 1) * 4 + q - 1 + t / 480;
};
const places = () =>
  ev(
    `[...document.querySelectorAll('.arrangement .marker')].map(e=>e.textContent+'@'+(parseFloat(e.style.left)/${beat}).toFixed(2)).join(' ')`,
  );
const sits = async (name, want) => {
  const got = await places();
  check(name, got === want, got);
};
for (const b of [12, 30]) {
  await click(ruler.l + b * beat, ruler.y);
  await key("M", "KeyM", SHIFT);
}
await sits("two markers", "1@12.00 2@30.00");
await click(ruler.l + 2 * beat, ruler.y);
const slideMarker = async (i, by, { modifiers = 0, hold = false } = {}) => {
  const b = await box(M(i));
  await draw(b, { x: b.x + by * beat, y: b.y }, { modifiers, hold });
  return { x: b.x + by * beat, y: b.y };
};
let at = await slideMarker(1, 5.3, { hold: true });
check("the position shows while dragging", (await text(".arrangement .readout")) === "5.2.000", await text(".arrangement .readout"));
await mouse("mouseReleased", at.x, at.y);
await sleep(80);
await sits("a marker moves, on the beat", "1@17.00 2@30.00");
check("the readout goes away", !(await ev("!!document.querySelector('.readout')")));
check("the drag does not move the playhead", Math.abs((await beats()) - 2) < 0.06, await pos());
check("...or draw a loop on", (await ev("document.querySelector('.ruler .loop.on')")) === null);
check("it is one named step", (await tip("Undo")).startsWith("Undo Move marker"), await tip("Undo"));
await undo();
await sits("one undo", "1@12.00 2@30.00");
await redo();
await sits("and redo", "1@17.00 2@30.00");
await undo();
{
  const before = await tip("Undo");
  await slideMarker(1, 0.2);
  check("back where it was is not an edit", (await tip("Undo")) === before && (await places()) === "1@12.00 2@30.00");
}
await slideMarker(1, 1.5, { modifiers: SHIFT });
{
  const [first] = (await places()).split(" ");
  check("Shift is free of the grid", Math.abs(Number(first.slice(2)) - 13.5) < 0.05, first);
}
await undo();
at = await slideMarker(1, 18, { hold: true });
check("two markers never share a place", !/1@30.00/.test(await places()), await places());
await key("Escape");
await sits("Escape puts it back", "1@12.00 2@30.00");
await mouse("mouseReleased", at.x, at.y);
await sleep(80);
check("...and the release means nothing", Math.abs((await beats()) - 2) < 0.06, await pos());
await slideMarker(1, -40);
await sits("it stops at the start", "1@0.00 2@30.00");
await undo();

// The old gestures.
await clickOn(M(2));
check("a click still jumps", Math.abs((await beats()) - 30) < 0.06, await pos());
await sits("...and moves no marker", "1@12.00 2@30.00");
await slideMarker(1, 4);
await clickOn(M(1));
check("...also after a drag", Math.abs((await beats()) - 16) < 0.06, await pos());
await ev(`document.querySelector('${M(2)}').click()`);
check("...and from the keyboard", Math.abs((await beats()) - 30) < 0.06, await pos());
{
  const b = await box(M(2));
  await mouse("mousePressed", b.x, b.y, { modifiers: ALT });
  await mouse("mouseReleased", b.x, b.y, { modifiers: ALT });
  await sleep(60);
  await sits("Alt+click still deletes", "1@16.00");
  await undo();
}

// In the file.
{
  const dir = scratchDir("files-"),
    inbox = scratchDir("in-");
  await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  await send("Page.setInterceptFileChooserDialog", { enabled: true });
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
  await save();
  check("saved", !(await dirty()));
  await slideMarker(1, 8);
  check("moving a marker is an unsaved edit", await dirty());
  const body = await save(),
    { markers } = JSON.parse(body);
  check(
    "the new position is in the file",
    markers.length === 2 && markers[0].number === 1 && Math.abs(markers[0].position - 24) < 0.06,
    JSON.stringify(markers),
  );
  const path = join(inbox, "moved.a2g");
  writeFileSync(path, body);
  await undo();
  const chosen = new Promise((ok) => (chooser.open = ok));
  await cmd("s");
  await cmd("o");
  await send("DOM.setFileInputFiles", { files: [path], backendNodeId: await chosen });
  await sleep(300);
  await sits("...and comes back from it", "1@24.00 2@30.00");
}

// The piano roll's ruler has them too.
await clickOn(CLIP("piano", 0));
await clickOn(".tabs button:nth-child(2)");
await sleep(200);
{
  const before = await places(),
    b = await box('.roll [aria-label="Marker 1"]');
  await draw(b, { x: b.x - 2 * 40, y: b.y });
  check("a marker moves from there as well", before.startsWith("1@24") && (await places()).startsWith("1@22"), await places());
}
