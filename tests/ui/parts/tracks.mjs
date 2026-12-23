// Track operations, the loop, markers and arrangement scrolling.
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
  pos,
  press,
  sel,
  send,
  sleep,
  slide,
  text,
} from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
const undo = () => key("z", "KeyZ", 4),
  redo = () => key("z", "KeyZ", 12);
const tip = () => ev("document.querySelector('[aria-label=Undo]').title"),
  off = () => ev("document.querySelector('[aria-label=Undo]').disabled"),
  said = () => text(".right");
const heads = () => ev("[...document.querySelectorAll('.row .tname')].map(e=>e.textContent||e.value).join()"),
  strips = () =>
    ev("[...document.querySelectorAll('.channels .strip')].map(e=>e.getAttribute('aria-label')).join()");
const both = async (name, want) => {
  const h = await heads(),
    s = await strips();
  check(name, h === want && s === want, h === s ? h : `${h} | ${s}`);
};
const ALL = "Drums,Bass,Piano,Pad,Lead Vocal,Guitar";
const chosen = async () => (await sel()).join();
const item = (t) =>
  clickOn(`([...document.querySelectorAll('[role=menuitem]')].find(e=>e.textContent.trim()==='${t}'))`);
const right = async (id) => {
  const b = await box(`[data-track=${id}] .tile`);
  await mouse("mousePressed", b.x, b.y, { button: "right", buttons: 2 });
  await mouse("mouseReleased", b.x, b.y, { button: "right" });
  await sleep(60);
};
const dbl = async (x, y) => {
  for (const c of [1, 2]) {
    await mouse("mousePressed", x, y, { clickCount: c });
    await mouse("mouseReleased", x, y, { clickCount: c });
  }
  await sleep(80);
};
const type = async (s) => {
  await send("Input.insertText", { text: s });
  await sleep(40);
};

// Add.
for (const [kind, name] of [
  ["MIDI", "MIDI 1"],
  ["Instrument", "Instrument 1"],
  ["Audio", "Audio 1"],
]) {
  await clickOn('[aria-label="Select Bass"]');
  await clickOn('[aria-label="Add track"]');
  await item(kind);
  await both(`add ${kind} below the selected track`, ALL.replace("Bass", `Bass,${name}`));
  check("...selected everywhere", (await chosen()) === [name, name, name].join(), await chosen());
  check(
    "...with a colour of its own",
    await ev(
      "(()=>{const c=[...document.querySelectorAll('.row')].map(e=>e.style.getPropertyValue('--track'));return new Set(c).size===c.length})()",
    ),
  );
  await undo();
  await both(`undo add ${kind}`, ALL);
}
await clickOn('[aria-label="Add track"]');
await key("ArrowDown");
await key("ArrowDown");
await key("Enter");
check("the menu works from the keyboard", (await heads()).includes("Instrument 1"), await heads());
await undo();
await clickOn('[aria-label="Add track"]');
await key("Escape");
check("Escape closes the menu", await ev("!document.querySelector('[role=menu]')"));
await both("...adding nothing", ALL);

// Rename.
const n = await box("[data-track=piano] .tname");
await dbl(n.x, n.y);
await type("Rhodes  ");
await key(" ", "Space");
check("space types while renaming", await ev("!document.querySelector('.play.active')"));
await key("Enter");
await both("double-click renames", ALL.replace("Piano", "Rhodes"));
check("...as one step", (await tip()).startsWith("Undo Rename track"));
await undo();
await both("undo rename", ALL);
await dbl(n.x, n.y);
await type("Nope");
await key("Escape");
await both("Escape keeps the old name", ALL);
await dbl(n.x, n.y);
await ev("document.activeElement.value=''");
await key("Enter");
await both("an empty name is ignored", ALL);
await right("bass");
await item("Rename");
check("Rename in the menu opens the field", await ev("document.activeElement.matches('input.tname')"));
await type("Sub");
await clickOn('[aria-label="Select Guitar"]');
await both("clicking away confirms", ALL.replace("Bass", "Sub"));
await undo();

// Duplicate.
const clips = (i) => ev(`[...document.querySelectorAll('.row')][${i}].querySelectorAll('.clip').length`),
  art = (i) =>
    ev(
      `[...[...document.querySelectorAll('.row')][${i}].querySelectorAll('.clip')].map(e=>e.style.cssText+e.querySelector('path').getAttribute('d')).join()`,
    );
await clickOn('[aria-label="Mute Piano"]');
await right("piano");
await item("Duplicate track");
await both("duplicate track", ALL.replace("Piano", "Piano,Piano 2"));
check("...with its clips", (await clips(3)) === 3 && (await art(2)) === (await art(3)));
check(
  "...and its settings",
  await ev(
    `document.querySelector('[aria-label="Mute Piano 2"]').getAttribute('aria-pressed')==='true' && document.querySelector('[aria-label="Piano volume"]').getAttribute('aria-valuenow')===document.querySelector('[aria-label="Piano 2 volume"]').getAttribute('aria-valuenow')`,
  ),
);
const was = await art(2);
await clickOn("([...document.querySelectorAll('.row')][3].querySelector('.clip'))");
await key("Delete");
check("the copy is independent", (await clips(3)) === 2 && (await art(2)) === was);
await undo();
await undo();
await both("undo duplicate", ALL);
await undo();

// Delete.
const pianoArt = await art(2);
await right("piano");
await item("Delete track");
await both("delete track", ALL.replace("Piano,", ""));
check("the next track is selected", (await chosen()) === "Pad,Pad,Pad", await chosen());
await undo();
await both("undo brings the track back", ALL);
check(
  "...with its clips, selected",
  (await art(2)) === pianoArt && (await chosen()) === "Piano,Piano,Piano",
  await chosen(),
);
await redo();
await both("redo delete", ALL.replace("Piano,", ""));
await undo();
for (const t of ["drums", "bass", "piano", "pad", "vocal"]) {
  await right(t);
  await item("Delete track");
}
await right("guitar");
await item("Delete track");
await both("the last track stays", "Guitar");
check("...and says why", (await said()).startsWith("A project needs"), await said());
for (let i = 0; i < 5; i++) await undo();
await both("all five come back in order", ALL);

// Reorder and height.
const lift = async (id, to, { below = false, hold = false } = {}) => {
  const a = await box(`[data-track=${id}] .tile`),
    r = await box(`[data-track=${to}]`),
    y = below ? r.t + r.h - 6 : r.t + 6;
  await press(a.x, a.y);
  for (let i = 1; i <= 5; i++) await mouse("mouseMoved", a.x, a.y + ((y - a.y) * i) / 5);
  await sleep(60);
  if (!hold) {
    await mouse("mouseReleased", a.x, y);
    await sleep(60);
  }
};
await lift("vocal", "bass");
await both("drag a header up; the mixer follows", "Drums,Lead Vocal,Bass,Piano,Pad,Guitar");
check("...as one step", (await tip()).startsWith("Undo Move track"));
await undo();
await both("undo reorder", ALL);
check("nothing else recorded", await off());
await lift("drums", "guitar", { below: true });
await both("drag a header to the bottom", "Bass,Piano,Pad,Lead Vocal,Guitar,Drums");
await undo();
await lift("vocal", "bass", { hold: true });
check("a line shows where it lands", await ev("!!document.querySelector('.drop')"));
await key("Escape");
await mouse("mouseReleased", 400, 200);
await both("Escape cancels a reorder", ALL);
check("...recording nothing", await off());
const tall = async () => (await box("[data-track=drums] .lane")).h;
await dragBy("[data-track=drums] .size", 0, 50);
check("drag the bottom edge to resize", (await tall()) === 122, await tall());
check("clips fill the lane", (await box(CLIP("drums", 0))).h > 110);
check("...as one step", (await tip()).startsWith("Undo Resize track"));
await undo();
check("undo resize", (await tall()) === 72 && (await off()), await tall());
await dragBy("[data-track=drums] .size", 0, -200);
const low = await tall();
await dragBy("[data-track=drums] .size", 0, 400);
check("height has limits", low === 40 && (await tall()) === 240, `${low}..${await tall()}`);
const g = await box("[data-track=drums] .size");
await dbl(g.x, g.y);
check("double-click resets the height", (await tall()) === 72, await tall());
while (!(await off())) await undo();

// Loop.
const R = await box(".arrangement .ruler"),
  beat = R.w / 64,
  beats = async () => {
    const [b, q, t] = (await pos()).split(".").map(Number);
    return (b - 1) * 4 + q - 1 + t / 480;
  };
const region = () =>
    ev(
      `(()=>{const e=document.querySelector('.arrangement .ruler .loop');if(!e)return 'none';const r=e.getBoundingClientRect();return [(r.x-${R.l})/${beat},r.width/${beat}].map(v=>+v.toFixed(2)).join('+')})()`,
    ),
  looping = () => ev("document.querySelector('[aria-label=Loop]').getAttribute('aria-pressed')==='true'");
const sweep = async (a, b, mods = 0) => {
  const x = R.l + a * beat;
  await press(x, R.y);
  await slide(x, R.y, (b - a) * beat, mods);
  await mouse("mouseReleased", R.l + b * beat, R.y);
  await sleep(60);
};
await clickOn("[aria-label=Loop]");
check(
  "loop without a region explains itself",
  (await said()).startsWith("Drag along the ruler") && !(await looping()),
  await said(),
);
const p0 = await pos();
await sweep(8.2, 11.9);
check(
  "dragging the ruler sets a snapped loop",
  (await region()) === "8+4" && (await looping()),
  await region(),
);
check("...without moving the playhead", (await pos()) === p0, await pos());
check("the loop shows over the lanes", await ev("!!document.querySelector('.inner > .loop.on')"));
await sweep(12, 9.8);
check("an edge can be dragged", (await region()) === "8+2", await region());
await sweep(20.9, 18.1);
check("dragging backwards works", (await region()) === "18+3", await region());
await sweep(8.2, 9.55, 8);
check("Shift ignores the grid", /^8\.2\d?\+1\.3/.test(await region()), await region());
await sweep(20, 22);
await click(R.l + 21 * beat, R.y);
check(
  "a click still moves the playhead",
  Math.abs((await beats()) - 21) < 0.06 && (await region()) === "20+2",
  await pos(),
);
await key(" ", "Space");
const seen = [];
for (let i = 0; i < 24; i++) {
  await sleep(100);
  seen.push(await beats());
}
await key(" ", "Space");
const wraps = seen.filter((v, i) => i && v < seen[i - 1]).length;
check(
  "the playhead wraps inside the loop",
  wraps >= 2 && seen.every((v) => v >= 20 && v < 22),
  `${wraps} wraps, ${Math.min(...seen)}..${Math.max(...seen)}`,
);
await clickOn("[aria-label=Loop]");
await click(R.l + 21.5 * beat, R.y);
await key(" ", "Space");
await sleep(700);
await key(" ", "Space");
check("loop off: it plays on", !(await looping()) && (await beats()) > 22, await pos());
await key("l", "KeyL");
check("L turns it back on", await looping());
await mouse("mouseMoved", R.l + 40, R.y, { buttons: 0 });
await sleep(60);
check(
  "the status bar explains the ruler",
  /Set loop.*Clear loop/.test(await text(".keys")),
  await text(".keys"),
);
await dbl(R.l + 40 * beat, R.y);
check("double-click clears the loop", (await region()) === "none" && !(await looping()));
check("the loop is not an undo step", await off());

// Markers.
const flags = () => ev("[...document.querySelectorAll('.arrangement .marker')].map(e=>e.textContent).join()");
const M = (i) => `.arrangement [aria-label="Marker ${i}"]`;
await click(R.l + 12 * beat, R.y);
await clickOn('[aria-label="Add marker"]');
await click(R.l + 30 * beat, R.y);
await key("M", "KeyM", 8);
check("button and Shift+M add numbered markers", (await flags()) === "1,2", await flags());
check("Shift+M does not mute", await ev("!document.querySelector('.row .mute.active')"));
await key("M", "KeyM", 8);
check(
  "no second marker on the same spot",
  (await flags()) === "1,2" && (await said()) === "Marker 2 is already here",
  await said(),
);
await clickOn(M(1));
check("clicking a marker jumps to it", Math.abs((await beats()) - 12) < 0.06, await pos());
check("...and sets no loop", (await region()) === "none");
const m1 = await box(M(1));
await mouse("mousePressed", m1.x, m1.y, { modifiers: 1 });
await mouse("mouseReleased", m1.x, m1.y, { modifiers: 1 });
await sleep(60);
check("Alt+click deletes it", (await flags()) === "2", await flags());
await undo();
check("undo restores it", (await flags()) === "1,2");
await undo();
await undo();
check("adding is undoable", (await flags()) === "" && (await off()));

// Snap.
const at = async (t, i) => {
    const c = await box(CLIP(t, i)),
      l = await box(`[data-track=${t}] .lane`);
    return +((c.l - l.l) / beat).toFixed(3);
  },
  len = async (t, i) => +(((await box(CLIP(t, i))).w + 1) / beat).toFixed(2);
const grid = (i) => clickOn(`[aria-label="Snap grid"] button:nth-of-type(${i})`);
await dragClip(CLIP("piano", 2), "move", -beat * 2.3);
check("snap on: lands on the beat", (await at("piano", 2)) === 46, await at("piano", 2));
await undo();
await clickOn(".snap");
await dragClip(CLIP("piano", 2), "move", -beat * 2.3);
check("snap off: lands off the grid", Math.abs((await at("piano", 2)) - 45.7) < 0.05, await at("piano", 2));
await undo();
await clickOn(".snap");
await grid(2);
await dragClip(CLIP("piano", 2), "move", -beat * 2.4);
check("the 1/8 grid gives half beats", (await at("piano", 2)) === 45.5, await at("piano", 2));
await undo();
await grid(3);
await dragClip(CLIP("piano", 2), "end", -beat * 15.7);
check("trims down to one grid step", (await len("piano", 2)) === 0.25, await len("piano", 2));
await undo();
await clickOn(".tabs button:nth-child(2)");
check(
  "the piano roll keeps its own grid",
  (await ev(`document.querySelector('.grids [aria-pressed=true]').textContent`)) === "1/16",
);
await clickOn(".grids button:nth-of-type(1)");
check(
  "...both ways",
  (await ev(`document.querySelector('[aria-label="Snap grid"] [aria-pressed=true]').textContent`)) === "1/16",
);
await clickOn(".tabs button:nth-child(1)");
await grid(1);

// Auto-scroll.
for (let i = 0; i < 3; i++) await clickOn('[aria-label="Zoom in"]');
const scrolled = () => ev("document.querySelector('.arrangement').scrollLeft");
await ev("document.querySelector('.arrangement').scrollLeft = 0");
await sleep(60);
const view = await box(".arrangement"),
  big = (await box(".arrangement .ruler")).w / 64,
  edge = view.l + view.w - 4;
// Lane space for a long haul: only the first piano clip is left.
for (const i of [2, 1]) {
  await ev(`${CLIP("piano", i)}.click()`);
  await key("Delete");
}
await ev("document.querySelector('.arrangement').scrollLeft = 0");
await sleep(60);
const c = await box("[data-track=piano] .clip .name"),
  x0 = view.l + 248 + 60;
await press(x0, c.y);
for (const x of [x0 + 200, edge - 60, edge]) await mouse("mouseMoved", x, c.y);
const s0 = await scrolled();
await sleep(900);
const s1 = await scrolled();
check("holding a clip at the right edge scrolls", s1 > s0 + 60, `${s0} -> ${s1}`);
const under = ((await at("piano", 0)) * beat) / big,
  want = (s1 + edge - view.l - 248) / big - 60 / big;
check("the clip stays under the pointer", Math.abs(under - want) < 2.5, `${under} ~ ${want}`);
for (const x of [x0 + 200, x0 - 40, x0 - 58]) await mouse("mouseMoved", x, c.y);
const s2 = await scrolled();
await sleep(700);
check("...and at the left edge scrolls back", (await scrolled()) < s2 - 40, `${s2} -> ${await scrolled()}`);
await mouse("mouseReleased", x0 - 58, c.y);
await sleep(80);
const s3 = await scrolled();
await sleep(200);
check("it stops on release", (await scrolled()) === s3);
check(
  "a drag that ends where it began records nothing",
  (await at("piano", 0)) === 0 && (await tip()).startsWith("Undo Delete clip"),
  await tip(),
);
await ev("document.querySelector('.arrangement').scrollLeft = 0");
await sleep(60);
await press(x0, c.y);
for (const x of [x0 + 200, edge]) await mouse("mouseMoved", x, c.y);
await sleep(500);
await mouse("mouseReleased", edge, c.y);
await sleep(60);
check(
  "a scrolled drag is one step",
  (await at("piano", 0)) > 0 && (await tip()).startsWith("Undo Move clip"),
  await tip(),
);
await undo();
check("...undone in one", (await at("piano", 0)) === 0);
check("no focus left behind", await ev("document.activeElement === document.body"));
