// New, open and save: what is in the file, what comes back, and what is refused.
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CLIP,
  appUrl,
  box,
  check,
  chooser,
  click,
  clickOn,
  dragBy,
  dragClip,
  ev,
  key,
  mouse,
  press,
  scratchDir,
  sel,
  send,
  sleep,
  slide,
  text,
} from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
const dir = scratchDir("files-");
await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
await send("Page.setInterceptFileChooserDialog", { enabled: true });
const undo = () => key("z", "KeyZ", 4),
  off = () => ev("document.querySelector('[aria-label=Undo]').disabled"),
  said = () => text(".right"),
  name = () => text(".status .file"),
  dirty = () => ev("!!document.querySelector('.status .file i')"),
  heads = () => ev("[...document.querySelectorAll('.row .tname')].map(e=>e.textContent).join()"),
  asked = () => ev("!!document.querySelector('dialog[open]')");
const press1 = async (label) => {
  await clickOn(`.toolbar [aria-label="${label}"]`);
  await sleep(100);
};
// Runs a command and gives back the text of the file it downloads.
const saved = async (act) => {
  for (const f of readdirSync(dir)) rmSync(join(dir, f));
  await act();
  for (let i = 0; i < 50; i++) {
    const f = readdirSync(dir).filter((f) => f.endsWith(".a2g"));
    if (f.length) {
      await sleep(50);
      return { name: f[0], text: readFileSync(join(dir, f[0]), "utf8") };
    }
    await sleep(50);
  }
  throw new Error("nothing was downloaded");
};
const save = () => saved(() => key("s", "KeyS", 4));
const box2 = scratchDir("in-");
const file = (n, t) => {
  const p = join(box2, n);
  writeFileSync(p, t);
  return p;
};
const open = async (path, act = () => key("o", "KeyO", 4)) => {
  const chosen = new Promise((ok, no) => {
    chooser.open = ok;
    setTimeout(() => no(new Error("no file picker")), 5000).unref();
  });
  await act();
  const node = await chosen;
  await send("DOM.setFileInputFiles", { files: [path], backendNodeId: node });
  await sleep(250);
};
// Everything on screen that a file must bring back. The file sorts notes, so
// the order they are drawn in does not count.
const look = () =>
  ev(
    `(()=>{const on=(e)=>[...e.querySelectorAll('.toggle')].map(b=>+(b.getAttribute('aria-pressed')==='true')).join('');const at=(e)=>e.style.left+e.style.width;return JSON.stringify({rows:[...document.querySelectorAll('.row')].map(r=>[r.dataset.track,r.style.getPropertyValue('--track'),r.querySelector('.tname').textContent,r.querySelector('.tkind').textContent,r.style.height,on(r),...[...r.querySelectorAll('.clip')].map(c=>[c.getAttribute('aria-label'),at(c),c.querySelector('svg').getAttribute('viewBox'),[...c.querySelectorAll('path')].map(p=>p.getAttribute('d').split(/(?=M)/).sort().join('')).join()]).sort()]),strips:[...document.querySelectorAll('.strip')].map(s=>[s.getAttribute('aria-label'),s.querySelector('.db').textContent,s.querySelector('.pan span').textContent,on(s)]),tempo:document.querySelector('.tempo b').textContent,markers:[...document.querySelectorAll('.arrangement .marker')].map(m=>m.textContent+at(m)),loop:(l=>l&&at(l)+l.className)(document.querySelector('.arrangement .ruler .loop'))})})()`,
  );

// Save.
check(
  "a fresh project has a name and no edits",
  (await name()) === "untitled.a2g" && !(await dirty()),
  await name(),
);
check(
  "New, Open and Save are in the toolbar and nowhere else",
  (await text('.toolbar [aria-label="File"]')).replace(/\s+/g, "") === "NewOpenSave" &&
    !(await ev("!!document.querySelector('.transport .file, [aria-haspopup=menu]:not(.add)')")),
  await text('.toolbar [aria-label="File"]'),
);
await dragBy("[data-track=drums] .size", 0, 50);
check("a track height is an unsaved edit", await dirty());
await undo();
check("...until it is undone", !(await dirty()));
for (const what of [
  '.row [aria-label="Mute Bass"]',
  '.row [aria-label="Solo Bass"]',
  '.row [aria-label="Record arm Bass"]',
  '[aria-label="Mute Stereo Out"]',
]) {
  await clickOn(what);
  const marked = await dirty();
  await undo();
  check(`so is ${/="(.*)"/.exec(what)[1]}`, marked && !(await dirty()));
}
for (const what of ["volume", "pan"]) {
  await dragBy(
    what === "pan" ? '[aria-label="Stereo Out pan"]' : '[aria-label="Stereo Out volume"] .cap',
    0,
    25,
  );
  const marked = await dirty();
  await undo();
  check(`so is Stereo Out ${what}`, marked && !(await dirty()));
}
await dragBy("[data-track=drums] .size", 0, 50);
const R = await box(".arrangement .ruler"),
  beat = R.w / 64;
for (const b of [8, 30]) {
  await click(R.l + b * beat, R.y);
  await key("M", "KeyM", 8);
}
await press(R.l + 16 * beat, R.y);
await slide(R.l + 16 * beat, R.y, 8 * beat);
await mouse("mouseReleased", R.l + 24 * beat, R.y);
await sleep(60);
check("edits set the dirty mark", await dirty());
const demo = await saved(() => press1("Save")),
  J = JSON.parse(demo.text),
  T = (id, j = J) => j.tracks.find((t) => t.id === id);
check(
  "Save downloads a file named after the project",
  demo.name === "untitled.a2g" && (await said()) === "Saved untitled.a2g",
  `${demo.name}: ${await said()}`,
);
check("...and clears the dirty mark", !(await dirty()));
check(
  "the file has the markers",
  J.markers.map((m) => m.number).join() === "1,2" && Math.abs(J.markers[0].position - 8) < 0.06,
  JSON.stringify(J.markers),
);
check(
  "...and the loop",
  JSON.stringify(J.loop) === '{"duration":8,"enabled":true,"start":16}',
  JSON.stringify(J.loop),
);
check(
  "...and the track heights",
  J.tracks.map((t) => t.height).join() === "122,72,72,72,72,72",
  J.tracks.map((t) => t.height).join(),
);
check(
  "...and mute, solo, arm and Stereo Out",
  J.tracks.every((t) => t.muted === false && t.solo === false && t.armed === false) &&
    JSON.stringify(J.master) === '{"muted":false,"pan":0,"volume":0.7}',
  JSON.stringify(J.master),
);
check(
  "...and the view",
  JSON.stringify(J.view) ===
    '{"arrangement":{"grid":1,"scrollLeft":0,"scrollTop":0,"snap":true,"zoom":1},"lowerZone":{"height":324,"tab":"mixer"},"mixer":{"scrollLeft":0},"pianoRoll":{"grid":0.25,"pixelsPerBeat":40,"rowHeight":14},"playhead":' +
      J.view.playhead +
      ',"selected":{"track":"drums"}}',
  JSON.stringify(J.view),
);
check("...but no peaks", !/"peaks"/.test(demo.text));
check(
  "it says which format it is",
  J.format === "a2g" &&
    J.version === "0.7.0" &&
    J.musical.tempo === 120 &&
    J.musical.timeSignature.numerator === 4 &&
    J.musical.timeSignature.denominator === 4,
  J.version,
);
const count = (j) =>
  [
    j.tracks.length,
    j.tracks.flatMap((t) => t.clips).length,
    j.tracks.flatMap((t) => t.clips.flatMap((c) => c.notes ?? [])).length,
  ].join();
check("all tracks, clips and notes", /^6,15,\d{3}$/.test(count(J)), count(J));
check(
  "audio clips name a source and have no notes",
  T("vocal").clips.every((c) => c.source.startsWith("audio/") && !c.notes) &&
    T("piano").clips.every((c) => c.notes && !c.source),
);
const sorted = (v) =>
  typeof v !== "object" ||
  v === null ||
  ((Array.isArray(v) ? v : Object.values(v)).every(sorted) &&
    (Array.isArray(v) || Object.keys(v).join() === Object.keys(v).sort().join()));
check("the formatting is the documented one", sorted(J) && demo.text === JSON.stringify(J, null, 2) + "\n");
check("saving again gives the same bytes", (await save()).text === demo.text);

// Round trip.
const before = await look();
await clickOn('[aria-label="Select Bass"]');
await press1("New");
check("New without edits asks nothing", !(await asked()) && (await heads()) === "MIDI 1", await heads());
check(
  "...leaving one empty track, no edits, no history",
  (await ev("document.querySelectorAll('.clip,.arrangement .marker,.ruler .loop').length")) === 0 &&
    !(await dirty()) &&
    (await off()),
);
await clickOn('[aria-label="Zoom in"]');
await open(file("song.a2g", demo.text), () => press1("Open"));
const after = await look();
check(
  "open brings the demo back unchanged",
  after === before,
  after === before ? `${after.length} chars compared` : after.slice(0, 300),
);
check(
  "...under the file's name, without edits",
  (await name()) === "song.a2g" && !(await dirty()) && (await said()) === "Opened song.a2g",
  `${await name()} ${await said()}`,
);
check(
  "...with no history, fitted to the view",
  (await off()) && (await box(".arrangement .ruler")).w === R.w,
);
check("...with the track height it was saved with", (await box("[data-track=drums] .lane")).h === 122);
const again = await save();
check(
  "export, open, export: the same bytes",
  again.text === demo.text && again.name === "song.a2g",
  again.name,
);

// An edit through the same cycle.
await dragClip(CLIP("piano", 2), "move", -beat * 4);
await dragBy(".tempo", 0, -40);
await dragBy('[aria-label="Bass volume"] .cap', 0, 20);
const n = await box("[data-track=pad] .tname");
for (const c of [1, 2]) {
  await mouse("mousePressed", n.x, n.y, { clickCount: c });
  await mouse("mouseReleased", n.x, n.y, { clickCount: c });
}
await sleep(80);
await send("Input.insertText", { text: "Strings é 弦" });
const edited = await save(),
  E = JSON.parse(edited.text);
check("saving while renaming keeps the new name", T("pad", E).name === "Strings é 弦", T("pad", E).name);
check(
  "the edits are in the file",
  T("piano", E).clips[2].start === 44 && E.musical.tempo === 140 && T("bass", E).volume < 0.75,
  `${T("piano", E).clips[2].start} ${E.musical.tempo} ${T("bass", E).volume}`,
);
const editedLook = await look();
await undo();
check("undoing past a save is an edit", await dirty());
await key("z", "KeyZ", 12);
check("...and redoing it is not", !(await dirty()));
await press1("New");
await open(file("edited.a2g", edited.text));
check("an edit survives save and open", (await look()) === editedLook && (await save()).text === edited.text);
// New ids must stay clear of the ones in the file, or Svelte throws on the duplicates.
for (let i = 0; i < 2; i++) {
  const b = await box("[data-track=piano] .tile");
  await mouse("mousePressed", b.x, b.y, { button: "right", buttons: 2 });
  await mouse("mouseReleased", b.x, b.y, { button: "right" });
  await sleep(60);
  await clickOn("[role=menuitem]:nth-of-type(2)");
}
const twice = await save();
await press1("New");
await open(file("twice.a2g", twice.text));
await clickOn('[aria-label="Select Piano 2"]');
await clickOn('[aria-label="Add track"]');
await clickOn("[role=menuitem]");
await clickOn(`([...document.querySelectorAll('.row')][3].querySelector('.clip'))`);
await key("e", "KeyE", 4);
const ids = JSON.parse((await save()).text).tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]);
check("ids stay unique after opening", new Set(ids).size === ids.length && ids.length > 24, ids.length);

// The whole state: height, mute, solo, arm and Stereo Out.
await press1("New");
await open(file("song.a2g", demo.text));
await dragBy("[data-track=pad] .size", 0, 40);
await dragBy("[data-track=bass] .size", 0, -20);
await clickOn('.row [aria-label="Mute Bass"]');
await clickOn('.row [aria-label="Solo Piano"]');
await clickOn('.row [aria-label="Record arm Lead Vocal"]');
await dragBy('[aria-label="Stereo Out volume"] .cap', 0, 30);
await dragBy('[aria-label="Stereo Out pan"]', 0, 40);
await clickOn('[aria-label="Mute Stereo Out"]');
const whole = await save(),
  W = JSON.parse(whole.text),
  wholeLook = await look();
check(
  "the whole state is in the file",
  T("pad", W).height === 112 &&
    T("bass", W).height === 52 &&
    T("bass", W).muted &&
    T("piano", W).solo &&
    T("vocal", W).armed &&
    W.master.muted &&
    W.master.volume < 0.6 &&
    W.master.pan < 0,
  `${T("pad", W).height} ${JSON.stringify(W.master)}`,
);
await press1("New");
const blank = JSON.parse((await save()).text);
check(
  "New starts from the defaults",
  JSON.stringify(blank.master) === '{"muted":false,"pan":0,"volume":0.7}' && blank.tracks[0].height === 72,
  JSON.stringify(blank.master),
);
await open(file("whole.a2g", whole.text));
const on = (label) =>
  ev(`document.querySelector('[aria-label="${label}"]').getAttribute('aria-pressed')==='true'`);
check(
  "track height, mute and Stereo Out level are restored",
  (await box("[data-track=pad] .lane")).h === 112 &&
    (await on("Mute Bass")) &&
    (await text(".strip.master .db")) !== "−3.1" &&
    (await on("Mute Stereo Out")),
  await text(".strip.master .db"),
);
check("...and everything else", (await look()) === wholeLook && !(await dirty()) && (await off()));
check("...to the same bytes", (await save()).text === whole.text);
await clickOn('.row [aria-label="Mute Bass"]');
check("changing a mute marks the project", await dirty());
await press1("New");
check("...so New asks before dropping it", await asked());
check("...with Save ready for Enter", await ev("document.activeElement.matches('dialog .save')"));
await key("Escape");
await sleep(60);
{
  const j = JSON.parse(demo.text);
  j.version = "0.2.0";
  delete j.master;
  for (const t of j.tracks) for (const k of ["height", "muted", "solo", "armed"]) delete t[k];
  await undo();
  await open(file("v020.a2g", JSON.stringify(j)));
  const now = JSON.parse((await save()).text);
  check(
    "a 0.2.0 file opens with the defaults, not what was there before",
    (await name()) === "v020.a2g" &&
      now.version === "0.7.0" &&
      now.tracks.length === 6 &&
      now.tracks.every((t) => t.height === 72 && !t.muted && !t.solo && !t.armed) &&
      JSON.stringify(now.master) === '{"muted":false,"pan":0,"volume":0.7}' &&
      now.markers.length === 2 &&
      now.loop.duration === 8,
    await said(),
  );
}
{
  const j = JSON.parse(demo.text);
  j.master = { volume: 1 };
  await open(file("part.a2g", JSON.stringify(j)));
  check(
    "a partly given Stereo Out gets the rest by default",
    JSON.stringify(JSON.parse((await save()).text).master) === '{"muted":false,"pan":0,"volume":1}' &&
      (await text(".strip.master .db")) === "0.0",
  );
}

// The metronome switch.
{
  await undo();
  await open(file("song.a2g", demo.text));
  if (await asked()) await clickOn("dialog .discard");
  await sleep(100);
  const lit = () =>
    ev("document.querySelector('[aria-label=Metronome]').getAttribute('aria-pressed')==='true'");
  check(
    "the metronome starts off, and is written",
    !(await lit()) && J.metronome.enabled === false && !(await dirty()),
    JSON.stringify(J.metronome),
  );
  await clickOn("[aria-label=Metronome]");
  check("switching the metronome is an unsaved edit", await dirty());
  await press1("New");
  check("...so New asks", await asked());
  await key("Escape");
  await sleep(60);
  await clickOn("[aria-label=Metronome]");
  check("...and switching it back is not", !(await dirty()));
  await key("c", "KeyC");
  const m = await save();
  check("the metronome is saved", JSON.parse(m.text).metronome.enabled === true && !(await dirty()));
  await press1("New");
  check("New turns it off", !(await lit()) && !(await dirty()));
  await open(file("click.a2g", m.text));
  check("opening turns it back on", (await name()) === "click.a2g" && (await lit()) && !(await dirty()));
  check("...to the same bytes", (await save()).text === m.text);
  const j = JSON.parse(demo.text);
  j.version = "0.3.0";
  delete j.metronome;
  await open(file("v030.a2g", JSON.stringify(j)));
  check(
    "a 0.3.0 file opens with it off",
    (await name()) === "v030.a2g" && !(await lit()) && !(await dirty()),
    await said(),
  );
}

// The view: saved and restored, but never an edit.
{
  const seen = () =>
    ev(
      `(()=>{const q=(s)=>document.querySelector(s),a=q('.arrangement'),r=q('.roll'),on=(s)=>[...document.querySelectorAll(s+' [aria-pressed=true]')].map(e=>e.textContent.trim()).join(),w=(s)=>q(s)?.getBoundingClientRect().width/64;return JSON.stringify({beat:w('.arrangement .ruler'),x:a.scrollLeft,y:a.scrollTop,snap:q('.snap').getAttribute('aria-pressed'),snapGrid:on('[aria-label="Snap grid"]'),tab:[...document.querySelectorAll('.tabs > [aria-pressed=true]')].map(e=>e.textContent.trim()).join(),h:q('.bottom').getBoundingClientRect().height,grid:on('.tabs [aria-label=Grid]'),roll:r&&{beat:w('.roll .ruler'),row:q('.note')?.getBoundingClientRect().height,x:r.scrollLeft,y:r.scrollTop},pos:q('.pos b').textContent,mixer:q('.channels')?.scrollLeft,track:q('.inspector h2').textContent,clips:[...document.querySelectorAll('.clip.selected')].map(e=>e.getAttribute('aria-label')+e.style.left).length,context:q('.context')?.textContent.trim()})})()`,
    );
  const size = async (width, height) => {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(250);
    },
    scrollTo = (sel, x, y) =>
      ev(`(()=>{const e=document.querySelector('${sel}');e.scrollLeft=${x};e.scrollTop=${y}})()`),
    snapGrid = (n) => clickOn(`[aria-label="Snap grid"] button:nth-of-type(${n})`);
  await press1("New");
  await open(file("song.a2g", demo.text));
  const plain = await seen();
  await clickOn(CLIP("piano", 2));
  await clickOn(".tabs button:nth-child(2)");
  await sleep(150);
  for (const b of ["Zoom in", "Zoom in", "Zoom in time", "Zoom out pitch"])
    await clickOn(`[aria-label="${b}"]`);
  await clickOn(".snap");
  await snapGrid(3);
  await clickOn(".tabs [aria-label=Grid] button:nth-of-type(2)");
  await dragBy(".resizer", 0, -90);
  await scrollTo(".arrangement", 611, 37);
  await scrollTo(".roll", 1234, 85);
  await sleep(100);
  const mine = await seen(),
    M = JSON.parse(mine);
  check(
    "a view with nothing left at its default",
    M.x === 611 &&
      M.y === 37 &&
      M.snap === "false" &&
      M.snapGrid === "1/16" &&
      M.grid === "1/8" &&
      M.tab === "Piano Roll" &&
      M.h === 414 &&
      M.roll.x === 1234 &&
      M.roll.y === 85 &&
      M.context === "Piano / Arp",
    mine,
  );
  check("changing the view is not an edit", !(await dirty()) && (await off()));
  const v = await save(),
    V = JSON.parse(v.text);
  check(
    "the view is in the file",
    V.view.arrangement.zoom === 2.25 &&
      V.view.arrangement.snap === false &&
      V.view.arrangement.scrollTop === 37 &&
      V.view.pianoRoll.scrollLeft > 0 &&
      V.view.lowerZone.tab === "pianoRoll" &&
      V.view.lowerZone.height === 414 &&
      V.view.selected.clip === T("piano", V).clips[2].id,
    JSON.stringify(V.view),
  );
  check(
    "...and nothing else changed",
    JSON.stringify({ ...V, view: 0 }) === JSON.stringify({ ...J, view: 0 }),
  );
  await press1("New");
  check(
    "New asks nothing, and does not inherit the file's view",
    !(await asked()) &&
      JSON.parse(await seen()).snap === "true" &&
      JSON.parse(await seen()).tab === "Mixer" &&
      JSON.parse(await seen()).x === 0,
    await seen(),
  );
  await open(file("view.a2g", v.text));
  check("opening restores the view", (await seen()) === mine && !(await dirty()), await seen());
  check("...to the same bytes", (await save()).text === v.text);
  await open(file("song.a2g", demo.text));
  check("another file brings its own", (await seen()) === plain, await seen());
  await clickOn(".tabs button:nth-child(2)");
  await clickOn(CLIP("bass", 0));
  await open(file("view.a2g", v.text));
  check("also with the piano roll already open", (await seen()) === mine, await seen());
  await size(1280, 760);
  const small = await save();
  await press1("New");
  await open(file("view.a2g", v.text));
  check(
    "a smaller window does not wear the view down",
    (await save()).text === v.text &&
      !(await dirty()) &&
      JSON.parse(small.text).view.arrangement.zoom === 2.25,
  );
  await size(1680, 1000);
  // Settings carry over between new projects, but not into files.
  await press1("New");
  await clickOn(".snap");
  await snapGrid(2);
  await dragBy(".resizer", 0, -50);
  await sleep(400);
  check("in a new project they are no edit either", !(await dirty()));
  await press1("New");
  {
    const s = JSON.parse(await seen());
    check(
      "the next new project starts with the last settings",
      s.snap === "false" && s.snapGrid === "1/8" && s.h === 374,
      JSON.stringify(s),
    );
  }
  const j = JSON.parse(demo.text);
  j.version = "0.4.0";
  delete j.view;
  await open(file("v040.a2g", JSON.stringify(j)));
  {
    const s = JSON.parse(await seen());
    check(
      "a file without a view opens with the defaults, not those settings",
      s.beat === JSON.parse(plain).beat &&
        s.x === 0 &&
        s.y === 0 &&
        s.pos === "1.1.000" &&
        s.snap === "true" &&
        s.snapGrid === "1/4" &&
        s.tab === "Mixer" &&
        s.h === 324 &&
        s.track === "Drums" &&
        s.clips === 0 &&
        !(await dirty()),
      JSON.stringify(s),
    );
  }
  await clickOn(".snap");
  await sleep(400);
  await clickOn(".snap");
  check(
    "a file's view is not stored for new projects",
    (await ev("JSON.parse(localStorage.getItem('a2g.view')).lowerZone.height")) === 374,
  );
  j.view = {
    selected: { track: "gone", clip: "x" },
    arrangement: { zoom: 500 },
    lowerZone: { height: 9000 },
    playhead: 900,
    mixer: { scrollLeft: 50 },
  };
  j.version = "0.6.0";
  await open(file("odd.a2g", JSON.stringify(j)));
  {
    const s = JSON.parse(await seen());
    check(
      "sizes and ids that do not suit are limited or ignored",
      (await name()) === "odd.a2g" &&
        s.track === "Drums" &&
        s.pos.startsWith("16.4.") &&
        s.mixer === 0 &&
        s.h === 666 &&
        s.beat < 180,
      JSON.stringify(s),
    );
  }
}

// The playhead and the loop switch.
{
  const pos = () => text(".pos b"),
    loop = () =>
      ev(
        "(()=>{const b=document.querySelector('[aria-label=Loop]'),l=document.querySelector('.arrangement .ruler .loop');return b.getAttribute('aria-pressed')+' '+(l?l.style.left+l.style.width:'none')})()",
      ),
    playing = () => ev("!!document.querySelector('.play.active')");
  await press1("New");
  await open(file("song.a2g", demo.text));
  const r = await box(".arrangement .ruler"),
    region = (await loop()).split(" ")[1];
  await click(r.l + (37.3 * r.w) / 64, r.y);
  const at = await pos();
  check(
    "moving the playhead is not an edit",
    at.startsWith("10.2.") && !(await dirty()) && (await off()),
    at,
  );
  const on = await save(),
    O = JSON.parse(on.text);
  check(
    "the playhead and the loop switch are in the file",
    Math.abs(O.view.playhead - 37.3) < 0.1 && O.loop.enabled === true,
    `${O.view.playhead} ${JSON.stringify(O.loop)}`,
  );
  await press1("New");
  check(
    "New starts at the beginning, without a loop",
    (await pos()) === "1.1.000" && (await loop()) === "false none",
    `${await pos()} ${await loop()}`,
  );
  await open(file("mid.a2g", on.text));
  check(
    "the playhead is back, and the loop on",
    (await pos()) === at && (await loop()) === `true ${region}` && region !== "none",
    `${await pos()} ${await loop()}`,
  );
  check("...stopped, and without edits", !(await playing()) && !(await dirty()) && (await off()));
  check("...to the same bytes", (await save()).text === on.text);
  await key("l", "KeyL");
  check("switching the loop off is an edit", await dirty());
  const offText = (await save()).text;
  await press1("New");
  await open(file("off.a2g", offText));
  check(
    "a loop that is off comes back off, in place",
    (await loop()) === `false ${region}` && JSON.parse(offText).loop.enabled === false && !(await dirty()),
    await loop(),
  );
  await key(" ", "Space");
  await sleep(500);
  const live = await save();
  check("saving does not stop playback, or make it an edit", (await playing()) && !(await dirty()));
  await sleep(300);
  await open(file("live.a2g", live.text));
  const back = JSON.parse(live.text).view.playhead,
    shown = await pos();
  await sleep(200);
  check(
    "saved while playing: stopped where it was saved",
    back > 37.4 &&
      !(await playing()) &&
      (await pos()) === shown &&
      shown ===
        `${Math.floor(back / 4) + 1}.${(Math.floor(back) % 4) + 1}.${String(Math.floor((back % 1) * 480 + 1e-4)).padStart(3, "0")}`,
    `${back} ${shown}`,
  );
  await key(" ", "Space");
  await sleep(400);
  await key(" ", "Space");
  const [bar, bt, tk] = (await pos()).split(".").map(Number),
    now = (bar - 1) * 4 + bt - 1 + tk / 480;
  check("Play goes on from there", now > back && now < back + 2, `${back} -> ${now}`);
  const j = JSON.parse(on.text);
  j.version = "0.5.0";
  delete j.view.playhead;
  delete j.view.mixer;
  await open(file("v050.a2g", JSON.stringify(j)));
  check(
    "a 0.5.0 file opens at the beginning",
    (await name()) === "v050.a2g" && (await pos()) === "1.1.000" && !(await dirty()),
    await pos(),
  );
}

// The mixer's scroll, with more strips than fit.
{
  const left = () => ev("document.querySelector('.channels').scrollLeft");
  await open(file("song.a2g", demo.text));
  for (let i = 0; i < 7; i++) {
    await clickOn('[aria-label="Add track"]');
    await clickOn("[role=menuitem]");
  }
  await save();
  await ev("document.querySelector('.channels').scrollLeft=260");
  await sleep(100);
  check("scrolling the mixer is not an edit", (await left()) === 260 && !(await dirty()), await left());
  const wide = await save();
  await press1("New");
  check("New starts at the first strip", (await left()) === 0);
  await open(file("wide.a2g", wide.text));
  check("the mixer's scroll is back", (await left()) === 260 && !(await dirty()), await left());
  check("...to the same bytes", (await save()).text === wide.text);
  await clickOn(".tabs button:nth-child(2)");
  await clickOn(".tabs button:nth-child(1)");
  await sleep(100);
  check("...and survives a look at the piano roll", (await left()) === 260, await left());
  await send("Emulation.setDeviceMetricsOverride", {
    width: 2400,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(250);
  await open(file("wide.a2g", wide.text));
  check(
    "a window wide enough for all does not wear it down",
    (await left()) === 0 && (await save()).text === wide.text,
  );
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1680,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(250);
  check("...and it returns in a narrower one", Math.abs((await left()) - 260) <= 1, await left());
  await open(file("song.a2g", demo.text));
  check("a project that fits is not scrolled", (await left()) === 0);
}

// Files that must be refused, with edits and history to lose.
await press1("New");
await open(file("song.a2g", demo.text));
await dragClip(CLIP("piano", 2), "move", -beat * 4);
const mine = await look(),
  change = (f) => {
    const j = JSON.parse(demo.text);
    f(j);
    return JSON.stringify(j);
  };
for (const [what, body, why] of [
  ["cut off", demo.text.slice(0, 5000), /not valid JSON/],
  ["empty", "", /not valid JSON/],
  ["another kind of JSON", '{"name":"x"}', /not an A2G project/],
  ["null", "null", /not an A2G project/],
  ["a missing part", change((j) => delete j.musical.tempo), /musical\.tempo is missing/],
  [
    "a wrong type",
    change((j) => (j.tracks[2].clips[0].start = "0")),
    /tracks\[2\]\.clips\[0\]\.start must be a number/,
  ],
  [
    "a value out of range",
    change((j) => (j.tracks[0].clips[0].notes[3].pitch = 128)),
    /notes\[3\]\.pitch must be at most 127/,
  ],
  ["an infinite number", demo.text.replace('"tempo": 120', '"tempo": 1e999'), /tempo must be a number/],
  ["an unknown field", change((j) => (j.tracks[0].zoom = 2)), /tracks\[0\]\.zoom is not part of the format/],
  ["an empty loop", change((j) => (j.loop.duration = 0)), /loop\.duration must be more than 0/],
  ["a bad marker", change((j) => (j.markers[0].number = 1.5)), /markers\[0\]\.number must be a whole number/],
  ["a bad colour", change((j) => (j.tracks[0].color = "red")), /color is not in the expected form/],
  ["a newer format", change((j) => (j.version = "0.8.0")), /format 0\.8\.0.*up to 0\.7\.0/],
  ["a playhead before the start", change((j) => (j.view.playhead = -1)), /view\.playhead must be at least 0/],
  [
    "a grid that is not on offer",
    change((j) => (j.view.arrangement.grid = 0)),
    /view\.arrangement\.grid must be one of/,
  ],
  [
    "a zoom of nothing",
    change((j) => (j.view.pianoRoll.pixelsPerBeat = 0)),
    /pixelsPerBeat must be more than 0/,
  ],
  [
    "an unknown tab",
    change((j) => (j.view.lowerZone.tab = "browser")),
    /tab must be one of mixer, pianoRoll/,
  ],
  [
    "a metronome that is not yes or no",
    change((j) => (j.metronome.enabled = "on")),
    /metronome\.enabled must be true or false/,
  ],
  ["a track too low", change((j) => (j.tracks[0].height = 10)), /height must be at least 40/],
  [
    "a mute that is not yes or no",
    change((j) => (j.tracks[1].muted = 1)),
    /tracks\[1\]\.muted must be true or false/,
  ],
  [
    "a Stereo Out level out of range",
    change((j) => (j.master.volume = 3)),
    /master\.volume must be at most 2/,
  ],
  ["a repeated id", change((j) => (j.tracks[1].id = "drums")), /track id drums is used twice/],
  ["overlapping clips", change((j) => (j.tracks[2].clips[1].start = 8)), /overlaps Chords/],
  ["3/4 time", change((j) => (j.musical.timeSignature.numerator = 3)), /time signature is 3\/4/],
  ["a longer song", change((j) => (j.tracks[2].clips[2].start = 60)), /past bar 16/],
  [
    "notes on an audio track",
    change((j) => (j.tracks[4].clips[0].notes = [])),
    /has notes, but the track is audio/,
  ],
]) {
  await open(file("bad.a2g", body));
  const s = await said();
  check(
    `refused: ${what}`,
    s.startsWith("Cannot open bad.a2g: ") &&
      why.test(s) &&
      !(await asked()) &&
      (await look()) === mine &&
      (await name()) === "song.a2g" &&
      (await dirty()),
    s,
  );
}
check("the history is still there too", !(await off()));
await undo();
check("...and works", !(await dirty()));

// Unsaved edits. Off the marker first: a place holds only one.
{
  const r = await box(".arrangement .ruler");
  await click(r.l + (50 * r.w) / 64, r.y);
}
await key("M", "KeyM", 8);
const kept = await look();
await press1("New");
check(
  "New with unsaved edits asks first",
  await asked(),
  await ev("document.querySelector('dialog h2')?.textContent"),
);
await key("m", "KeyM");
check("shortcuts wait behind the question", !(await ev("!!document.querySelector('.row .mute.active')")));
await clickOn("dialog .answers button:nth-child(2)");
check("Cancel changes nothing", !(await asked()) && (await look()) === kept && (await dirty()));
await press1("New");
await key("Escape");
await sleep(60);
check("so does Escape", !(await asked()) && (await look()) === kept);
await open(file("edited.a2g", edited.text));
check("Open asks too", await asked());
await key("Escape");
await sleep(60);
check("...and can be cancelled", (await look()) === kept && (await name()) === "song.a2g");
await press1("New");
const q = await saved(() => clickOn("dialog .save"));
await sleep(100);
check(
  "Save saves, then goes on",
  q.name === "song.a2g" && JSON.parse(q.text).markers.length === 3 && (await heads()) === "MIDI 1",
);
check("a new project is untitled", (await name()) === "untitled.a2g");
await key("M", "KeyM", 8);
await press1("New");
await clickOn("dialog .discard");
await sleep(80);
check(
  "Don't save goes on without",
  (await ev("document.querySelectorAll('.arrangement .marker').length")) === 0 && !(await dirty()),
);

// Files made elsewhere.
await open(
  file(
    "old.a2g",
    JSON.stringify({
      format: "a2g",
      version: "0.1.0",
      meta: { title: "Old", notes: "keep me" },
      musical: { tempo: 90, sampleRate: 48000, timeSignature: { numerator: 4, denominator: 4 } },
      tracks: [
        {
          id: 'a "b"',
          name: "Keys",
          kind: "midi",
          clips: [
            { id: "x", start: 0, duration: 4, notes: [{ pitch: 60, start: 0, duration: 1 }] },
            { id: "y", start: 8, duration: 4 },
          ],
        },
        {
          id: "v",
          name: "Take",
          kind: "audio",
          clips: [{ id: "z", start: 0, duration: 8, source: "takes/one.wav" }],
        },
      ],
    }),
  ),
);
check(
  "a 0.1.0 file opens, with defaults filled in",
  (await heads()) === "Keys,Take" && (await text(".rate b")) === "48" && !(await dirty()),
  await said(),
);
await key("ArrowDown");
check("odd ids are no problem", (await text(".inspector h2")) === "Take");
await clickOn(CLIP("v", 0));
check(
  "audio without a known waveform shows its source",
  (await text(".inspector")).includes("one.wav") &&
    (await ev(`${CLIP("v", 0)}.querySelectorAll('path')[1].getAttribute('d')`)) === "",
);
await dragClip(CLIP("v", 0), "end", beat * 8);
const old = JSON.parse((await save()).text);
check(
  "...and saves as 0.7.0, details kept",
  old.version === "0.7.0" &&
    old.meta.notes === "keep me" &&
    old.meta.title === "Old" &&
    old.musical.sampleRate === 48000 &&
    old.tracks[0].clips[0].notes[0].velocity === 100 &&
    !("loop" in old),
  JSON.stringify(old.meta),
);
check(
  "...its audio can still be trimmed longer",
  old.tracks[1].clips[0].duration === 16,
  old.tracks[1].clips[0].duration,
);
await open(
  file(
    "none.a2g",
    JSON.stringify({
      format: "a2g",
      version: "0.2.0",
      musical: { tempo: 100, timeSignature: { numerator: 4, denominator: 4 } },
      tracks: [],
    }),
  ),
);
check("a project without tracks gets one", (await heads()) === "MIDI 1" && !(await dirty()));
await key("m", "KeyM");
const m = await save();
check(
  "saving has nothing left to leave out",
  (await said()).startsWith("Saved none.a2g in the current format") && JSON.parse(m.text).tracks[0].muted,
  await said(),
);
rmSync(dir, { recursive: true });
rmSync(box2, { recursive: true });
