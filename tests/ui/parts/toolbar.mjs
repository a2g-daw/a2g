// The toolbar: every button does what its shortcut does, on the same context.
import {
  CLIP,
  appUrl,
  box,
  check,
  click,
  clickOn,
  ev,
  key,
  mouse,
  press,
  sel,
  send,
  sleep,
  slide,
  text,
} from "../browser.mjs";

// Round 13. Every button acts as its shortcut does, on the same context.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
const FILE = ["New", "Open", "Save"],
  ALL = ["Undo", "Redo", "Cut", "Copy", "Paste", "Delete", "Split", "Duplicate", "Select all", "Quantize"],
  B = (n) => `.toolbar [aria-label="${n}"]`,
  press1 = (n) => clickOn(B(n));
const live = () =>
    ev(
      "[...document.querySelectorAll('.toolbar [role=group]:not([aria-label=File]) button:not(:disabled)')].map(b=>b.getAttribute('aria-label')).join()",
    ),
  tip = (n) => ev(`document.querySelector('${B(n)}').title`);
const can = async (name, want) => {
  const got = await live();
  check(name, got === want, got || "none");
};
const clips = (t) => ev(`document.querySelectorAll('[data-track=${t}] .clip').length`),
  said = () => text(".right"),
  undo = () => key("z", "KeyZ", 4);
const r = await box(".arrangement .ruler"),
  beat = r.w / 64,
  head = (b) => click(r.l + b * beat, r.y);
check(
  "the toolbar has every command, once",
  (await ev(
    "[...document.querySelectorAll('.toolbar button')].map(b=>b.getAttribute('aria-label')).join()",
  )) === [...FILE, ...ALL].join() &&
    (await ev(
      `${JSON.stringify([...FILE, ...ALL])}.every(n=>document.querySelectorAll('[aria-label="'+n+'"]').length===1) && !document.querySelector('.tabs .quantize')`,
    )),
);
const keys = {
  Undo: "⌘Z",
  Redo: "⇧⌘Z",
  Cut: "⌘X",
  Copy: "⌘C",
  Paste: "⌘V",
  Delete: "Del",
  Split: "⌘E",
  Duplicate: "⌘D",
  "Select all": "⌘A",
  Quantize: "Q",
};
const tipsOk = async () => {
  for (const n of ALL) {
    const t = await tip(n);
    if (!t.startsWith(n) || !t.includes(`(${keys[n]})`)) return t;
  }
  return "";
};
check("tooltips name the command and its shortcut", (await tipsOk()) === "", await tipsOk());

check(
  "...of the File group too",
  (await tip("New")) === "New project" &&
    (await tip("Open")) === "Open a project (⌘O)" &&
    (await tip("Save")) === "Save the project (⌘S)",
);
check(
  "the groups, from the left",
  (await ev(
    "[...document.querySelectorAll('.toolbar [role=group]')].map(g=>g.getAttribute('aria-label')).join()",
  )) === "File,History,Clipboard,Edit",
);
{
  const bar = await box(".toolbar"),
    transport = await box(".transport");
  check(
    "the toolbar is the top row, with the transport right below it",
    bar.t === 0 && transport.t === bar.h && (await box(".main")).t === bar.h + transport.h,
    `${bar.t}, ${transport.t}`,
  );
}
check(
  "the transport has no file or editing commands",
  (await ev("[...document.querySelectorAll('.transport button')].map(b=>b.getAttribute('aria-label')).join()")) ===
    "Return to start,Play,Stop,Record,Loop,Add marker,Metronome",
);

// Clips.
await clickOn('[aria-label="Select Guitar"]');
await can("nothing selected: only select all", "Select all");
check(
  "...and the tooltip says why",
  (await tip("Split")) === "Split clip at the playhead (⌘E). Select a clip to split",
  await tip("Split"),
);
await clickOn(CLIP("piano", 1));
await head(4);
await can("a clip: copy, delete, duplicate", "Cut,Copy,Delete,Duplicate,Select all");
check(
  "...not split, away from the playhead",
  (await tip("Split")).endsWith("Move the playhead inside the selected clip to split it"),
  await tip("Split"),
);
await press1("Split");
check("a disabled button does nothing", (await clips("piano")) === 3);
await head(20);
await can("playhead inside it: split as well", "Cut,Copy,Delete,Split,Duplicate,Select all");
await press1("Split");
check("Split splits", (await clips("piano")) === 4);
await can("...and can be undone", "Undo,Cut,Copy,Delete,Duplicate,Select all");
check("the tooltip names the edit", (await tip("Undo")) === "Undo Split clip (⌘Z)", await tip("Undo"));
await press1("Undo");
check("Undo undoes", (await clips("piano")) === 3);
check("...and Redo names it", (await tip("Redo")) === "Redo Split clip (⇧⌘Z)", await tip("Redo"));
await press1("Redo");
check("Redo redoes", (await clips("piano")) === 4);
await press1("Undo");
await clickOn(CLIP("piano", 1));
await press1("Duplicate");
check("Duplicate duplicates", (await clips("piano")) === 4);
check(
  "a full lane blocks another",
  !(await live()).includes("Duplicate") && (await tip("Duplicate")).endsWith("No room on Piano for Chords"),
  await tip("Duplicate"),
);
await press1("Undo");
await clickOn(CLIP("piano", 2));
await press1("Copy");
check("Copy copies", (await said()) === "Copied Arp", await said());
check("...and there is room to paste", (await live()).includes("Paste"));
await clickOn('[aria-label="Select Guitar"]');
check(
  "notes cannot be pasted onto audio",
  !(await live()).includes("Paste") &&
    (await tip("Paste")).endsWith("Note clips need a MIDI or instrument track"),
  await tip("Paste"),
);
await clickOn(CLIP("piano", 2));
await press1("Delete");
check("Delete deletes", (await clips("piano")) === 2);
await head(40);
await press1("Paste");
check("Paste pastes", (await clips("piano")) === 3);
await undo();
await undo();
check("a button leaves no focus behind", await ev("document.activeElement === document.body"));
{
  await clickOn(CLIP("piano", 1));
  await head(20);
  const g = await box(CLIP("piano", 1));
  await press(g.x, g.y);
  await slide(g.x, g.y, beat * 2);
  await ev(`document.querySelector('${B("Split")}').click()`);
  check("nothing runs during a drag", (await clips("piano")) === 3);
  await key("Escape");
  await mouse("mouseReleased", g.x, g.y);
  await sleep(60);
}

// Notes. The clip commands turn into note commands.
await clickOn(".tabs button:nth-child(2)");
await clickOn(CLIP("piano", 0));
await sleep(150);
const notes = () => ev("document.querySelectorAll('.note').length"),
  picked = () => ev("document.querySelectorAll('.note.selected').length"),
  total = await notes();
check(
  "the piano roll adds quantize",
  (await live()).endsWith("Select all,Quantize"),
  await live(),
);
check("select all means clips after a click on one", (await tip("Select all")) === "Select all clips (⌘A)");
await clickOn(".tabs button:nth-child(2)");
check(
  "...and notes after a click in the piano roll",
  (await tip("Select all")) === "Select all notes in the clip (⌘A)",
  await tip("Select all"),
);
await press1("Select all");
check("Select all selects the clip's notes", (await picked()) === 36, await picked());
check(
  "tooltips now speak of notes",
  (await tip("Duplicate")).startsWith("Duplicate notes (") &&
    (await tip("Copy")).startsWith("Copy notes (") &&
    (await tip("Delete")).startsWith("Delete notes (") &&
    (await tip("Quantize")) === "Quantize selected notes to 1/16 (Q)",
  await tip("Quantize"),
);
check("...all with their shortcuts", (await tipsOk()) === "", await tipsOk());
await key("Escape");
check(
  "no notes selected: no cut, copy, delete or duplicate",
  !/Cut|Copy|Delete|Duplicate/.test(await live()),
  await live(),
);
const n = await box("(document.querySelectorAll('.note')[0])");
await click(n.x, n.y);
await press1("Duplicate");
check(
  "Duplicate takes the note, not the clip",
  (await notes()) === total + 1 && (await clips("piano")) === 3,
  await notes(),
);
await press1("Undo");
await click(n.x, n.y);
await press1("Copy");
const q = await box(".roll .ruler");
await click(q.l + 20 * 40, q.y);
check("no pasting outside the clip", !(await live()).includes("Paste"));
await click(q.l + 8.5 * 40, q.y);
await press1("Paste");
check("Paste adds the note", (await notes()) === total + 1);
await press1("Delete");
check("Delete removes it again, and only it", (await notes()) === total && (await clips("piano")) === 3);
// Quantize, from off the grid.
const left = () => ev("document.querySelectorAll('.note')[0].getBoundingClientRect().x"),
  l0 = await left();
await mouse("mousePressed", n.x, n.y);
for (let i = 1; i <= 4; i++) await mouse("mouseMoved", n.x + i, n.y, { modifiers: 8 });
await mouse("mouseReleased", n.x + 4, n.y, { modifiers: 8 });
await sleep(60);
const l1 = await left();
await press1("Quantize");
check(
  "Quantize snaps the note back",
  l1 - l0 > 3 && Math.abs((await left()) - l0) < 0.1,
  `${l0} -> ${l1} -> ${await left()}`,
);
await clickOn('[aria-label="Select Guitar"]');
await can("an audio track: no note commands", "Undo,Select all");
check(
  "...and why",
  (await tip("Quantize")).endsWith("Open a MIDI or instrument track in the Piano Roll first"),
  await tip("Quantize"),
);

// Fit: nothing is pushed off at 1280, in either set of hints, nor the toolbar itself.
const whole = (sel) =>
  ev(
    `(()=>{const e=document.querySelector('${sel}'),r=e.getBoundingClientRect(),l=e.lastElementChild.getBoundingClientRect();return{ok:e.scrollWidth<=e.clientWidth&&l.right<=innerWidth&&r.bottom<=innerHeight,info:e.scrollWidth+' in '+e.clientWidth}})()`,
  );
for (const [w, h] of [
  [1280, 760],
  [1680, 1000],
]) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: w,
    height: h,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(200);
  for (const [name, at] of [
    ["arrangement", CLIP("piano", 0)],
    ["piano roll", ".tabs button:nth-child(2)"],
  ]) {
    await clickOn(at);
    const k = await whole(".status .keys"),
      t = await whole(".toolbar");
    const own = /Fit clip/.test(await text(".status .keys")) === (name === "piano roll");
    const labels = await ev(
      "[...document.querySelectorAll('.toolbar button span')].every(s=>s.offsetWidth>0&&s.scrollWidth<=s.offsetWidth)",
    );
    check(`${w}: ${name} hints and toolbar fit, labels and all`, own && k.ok && t.ok && labels, `${k.info}, ${t.info}`);
  }
}
await send("Emulation.setDeviceMetricsOverride", {
  width: 1001,
  height: 760,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(200);
const t9 = await whole(".toolbar");
check(
  "the labels stay for as long as they fit",
  t9.ok && (await ev("document.querySelector('.toolbar span').offsetWidth")) > 0,
  t9.info,
);
await send("Emulation.setDeviceMetricsOverride", {
  width: 800,
  height: 760,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(200);
const t8 = await whole(".toolbar");
check(
  "a narrow window keeps the icons",
  t8.ok && (await ev("document.querySelector('.toolbar span').offsetWidth")) === 0,
  t8.info,
);
