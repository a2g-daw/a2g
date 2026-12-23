// The preview sound, compared with the notes of the project.
import {
  appUrl,
  box,
  check,
  click,
  clickOn,
  dragBy,
  ev,
  key,
  mouse,
  pos,
  press,
  send,
  sleep,
  slide,
  text,
} from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
const label = () => text(".engine"),
  look = () => ev("a2gPreviewSound()"),
  space = () => key(" ", "Space"),
  near = (a, b, by = 0.003) => Math.abs(a - b) <= by;
const R = await box(".arrangement .ruler"),
  beat = R.w / 64,
  go = (b) => click(R.l + b * beat, R.y),
  toStart = () => clickOn('[aria-label="Return to start"]');
const all = async () =>
  ev(
    "import('/src/lib/state.svelte.ts').then(s=>s.tracks.flatMap(t=>t.clips.flatMap(c=>c.audibleNotes.map(n=>({channel:t.id,pitch:n.pitch,beat:c.start+n.start,velocity:n.velocity,duration:n.duration})))))",
  );
const notes = await all();
// Plays for a while and gives back the events of that run only.
const play = async (ms) => {
  const from = (await look()).events.length;
  await space();
  await sleep(ms);
  const o = await look();
  o.events = o.events.slice(from);
  return o;
};
const loudest = async (ms) => {
  let top = 0;
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(100))
    top = Math.max(top, (await look()).peak);
  return top;
};
const id = (e) => `${e.channel} ${e.pitch}@${+e.beat.toFixed(4)}`,
  struck = (o) => o.events.filter((e) => e.kind === "note");

check(
  "before Play, no sound is claimed or started",
  (await label()) === "Engine not connected" && (await look()).state === "none",
  await label(),
);
let o = await play(1500);
check(
  "Play starts the preview sound and says so",
  (await label()) === "Preview sound" && o.state === "running",
  await label(),
);
check(
  "...without claiming the engine",
  (await ev("document.querySelector('.engine').title")).includes("which is not connected yet"),
);
const line = o.events.filter((e) => e.channel === "bass" && e.beat < 3);
check(
  "the bass line is scheduled as written",
  line.map((e) => `${e.pitch}@${e.beat}`).join(" ") === "33@0 33@1.5 45@2",
  line.map((e) => `${e.pitch}@${e.beat}`).join(" "),
);
check(
  "...half a second to the beat",
  line.length === 3 && line.every((e) => near(e.time - line[0].time, e.beat / 2)),
  line.map((e) => (e.time - line[0].time).toFixed(4)).join(" "),
);
check(
  "...and in step with the playhead",
  struck(o).length > 20 &&
    struck(o)
      .filter((e) => e.beat > 0)
      .every((e) => near(e.time, o.now + (e.beat - o.position) / 2 + o.delay)),
  `${o.position.toFixed(3)} at ${o.now.toFixed(3)}`,
);
await sleep(1500);
const o2 = await look();
check(
  "the playhead runs on the audio clock",
  near(o2.position - o.position, (o2.now - o.now) * 2, 1e-6),
  `${o2.position - o.position} beats in ${o2.now - o.now} s`,
);
const last = Math.max(...struck(o2).map((e) => e.beat)),
  want = notes
    .filter((n) => n.beat <= last)
    .map(id)
    .sort()
    .join(),
  got = o2.events
    .filter((e) => e.kind === "note")
    .map(id)
    .sort()
    .join();
check(
  "every note once, none missing",
  got === want,
  `${got.split(",").length} notes in ${last.toFixed(2)} beats`,
);
check(
  "it looks only a little ahead",
  last <= o2.position + 0.42 && last > o2.position - 0.6,
  `${last} vs ${o2.position.toFixed(2)}, ${o2.pending} pending`,
);
check(
  "drums, bass, piano and pad each get a voice",
  ["drums Kit", "bass Bass", "piano Keys", "pad Pad"].every((v) =>
    o2.events.some((e) => `${e.channel} ${e.voice}` === v),
  ),
);
check("audio clips make no events", !o2.events.some((e) => ["vocal", "guitar"].includes(e.channel)));
check(
  "velocity sets the gain",
  struck(o2).every((e) => {
    const n = notes.find((n) => id(n) === id(e));
    return near(e.gain, (n.velocity / 127) ** 1.5, 1e-6);
  }),
);
check("sound really comes out", (await loudest(500)) > 0.02);

// The mixer.
const strips = async () => {
    await sleep(90);
    return look();
  },
  gain = (o, t) => {
    const s = t ? o.strips[t] : o.master;
    return `${s.left.toFixed(3)}/${s.right.toFixed(3)}`;
  };
o = await strips();
check(
  "volume and pan reach the strips",
  gain(o, "piano") === "0.700/0.630" && gain(o, "bass") === "0.750/0.750" && gain(o) === "0.700/0.700",
  `${gain(o, "piano")} ${gain(o, "bass")} ${gain(o)}`,
);
await clickOn('.row [aria-label="Mute Bass"]');
o = await strips();
check(
  "mute takes a track to zero",
  gain(o, "bass") === "0.000/0.000" && gain(o, "drums") === "0.800/0.800",
  gain(o, "bass"),
);
await clickOn('.row [aria-label="Mute Bass"]');
o = await strips();
check("...and back", gain(o, "bass") === "0.750/0.750");
await clickOn('.row [aria-label="Solo Piano"]');
o = await strips();
check(
  "solo isolates a track",
  ["drums", "bass", "pad", "vocal", "guitar"].every((t) => gain(o, t) === "0.000/0.000") &&
    gain(o, "piano") === "0.700/0.630",
);
await clickOn('.row [aria-label="Solo Piano"]');
await dragBy('[aria-label="Drums volume"] .cap', 0, 30);
await dragBy('[aria-label="Stereo Out pan"]', 0, -60);
o = await strips();
const drums = o.strips.drums.left;
check("a fader moves the sound while playing", drums > 0.1 && drums < 0.75, gain(o, "drums"));
check("Stereo Out pan works", o.master.left < 0.65 && near(o.master.right, 0.7), gain(o));
await key("z", "KeyZ", 4);
await key("z", "KeyZ", 4);
o = await strips();
check(
  "undo is heard as well",
  gain(o, "drums") === "0.800/0.800" && gain(o) === "0.700/0.700",
  gain(o, "drums"),
);
await clickOn('[aria-label="Mute Stereo Out"]');
await sleep(350);
o = await look();
check("Stereo Out mute silences everything", o.peak === 0 && gain(o) === "0.000/0.000" && o.live > 0, o.peak);
await clickOn('[aria-label="Mute Stereo Out"]');
await clickOn('.row [aria-label="Solo Guitar"]');
await sleep(350);
check("audio clips are silent, as the header says", (await look()).peak === 0);
await clickOn('.row [aria-label="Solo Guitar"]');

// Stop, pause, jumps.
const quiet = async (name) => {
  const o = await look(),
    late = o.events.filter((e) => e.time > o.now);
  check(
    `${name} silences what sounds and cancels what was to come`,
    o.live === 0 && o.pending === 0 && late.every((e) => e.cancelled) && o.events.some((e) => e.cancelled),
    `${late.length} ahead`,
  );
  await sleep(350);
  const p = await look();
  check("...and nothing follows", p.events.length === o.events.length && p.peak === 0, p.peak);
};
await toStart();
await sleep(400);
await clickOn("[aria-label=Stop]");
await quiet("Stop");
await space();
await sleep(400);
await space();
await quiet("Pause");
check("the label stays true when stopped", (await label()) === "Preview sound");
await go(6);
o = await play(300);
const held = o.events.filter((e) => e.channel === "pad");
check(
  "starting inside a held chord joins it",
  held.length === 4 && held.every((e) => near(e.duration, (3.95 - (e.beat - 4)) / 2, 0.01)),
  held.map((e) => e.duration.toFixed(2)).join(),
);
check(
  "...but strikes no drum late",
  o.events.filter((e) => e.channel === "drums").every((e) => notes.some((n) => id(n) === id(e))),
);
let from = (await look()).events.length;
await go(20.02);
await sleep(300);
o = await look();
let fresh = o.events.slice(from);
check(
  "a jump while playing moves the sound",
  fresh.length > 0 &&
    o.events.slice(0, from).every((e) => e.time < o.now) &&
    fresh.some((e) => e.beat >= 20) &&
    Math.max(...fresh.map((e) => e.beat)) < 21.5,
  fresh.map((e) => e.beat.toFixed(2)).join(" "),
);
from = o.events.length;
await toStart();
await sleep(200);
fresh = (await look()).events.slice(from);
check(
  "a jump right onto a note plays it",
  fresh.some((e) => e.channel === "drums" && e.pitch === 36 && e.beat === 0) &&
    fresh.some((e) => e.channel === "bass" && e.beat === 0),
  fresh.map((e) => e.beat.toFixed(2)).join(" "),
);
const cap = await box(".arrangement .ruler .cap");
await press(cap.x, cap.y);
for (const d of [10, 40, 60]) await mouse("mouseMoved", cap.x + d, cap.y);
await sleep(100);
o = await look();
check("dragging the playhead is silent", o.live === 0);
await mouse("mouseReleased", cap.x + 60, cap.y);
await sleep(150);
check("...until it is let go", (await look()).live > 0);
await space();

// Tempo changes and loops: nothing skipped, nothing twice.
await toStart();
from = (await look()).events.length;
await space();
await sleep(700);
await dragBy(".tempo", 0, -80);
await sleep(1300);
o = await look();
const kept = o.events.slice(from).filter((e) => e.kind === "note" && !e.cancelled),
  end = Math.max(...kept.map((e) => e.beat));
check(
  "a tempo change skips and repeats nothing",
  kept.map(id).sort().join() ===
    notes
      .filter((n) => n.beat <= end)
      .map(id)
      .sort()
      .join(),
  `${kept.length} notes, ${await text(".tempo b")} BPM`,
);
const hats = kept.filter((e) => e.channel === "drums" && e.beat > 4).sort((a, b) => a.beat - b.beat);
check(
  "...and the notes after it keep the new time",
  hats.length > 3 && hats.every((e) => near(e.time - hats[0].time, ((e.beat - hats[0].beat) * 60) / 160)),
  hats.length,
);
await space();
await key("z", "KeyZ", 4);
await press(R.l + 4 * beat, R.y);
await slide(R.l + 4 * beat, R.y, 2 * beat);
await mouse("mouseReleased", R.l + 6 * beat, R.y);
await sleep(60);
await go(5);
o = await play(3300);
fresh = struck(o);
const roots = fresh.filter((e) => e.channel === "bass" && e.beat === 4 && !e.cancelled);
check(
  "a loop comes round on time",
  roots.length >= 3 && roots.every((e, i) => near(e.time - roots[0].time, i)),
  roots.map((e) => (e.time - roots[0].time).toFixed(4)).join(" "),
);
check(
  "...and stays inside its region",
  fresh.every((e) => e.beat >= 4 && e.beat < 6),
);
const pads = fresh.filter((e) => e.channel === "pad" && e.beat === 4);
check(
  "held notes end where the loop turns back",
  pads.length > 0 && pads.every((e) => near(e.duration, 1)),
  pads[0]?.duration,
);
const laps = roots.length - 1,
  once = notes.filter((n) => n.beat >= 4 && n.beat < 6).length,
  lap = fresh.filter((e) => e.time >= roots[0].time - 0.001 && e.time < roots[laps].time - 0.001).length;
check("...each lap complete", lap === laps * once, `${lap} = ${laps} x ${once}`);
await space();
await key("l", "KeyL");

// Metronome.
await toStart();
await key("c", "KeyC");
o = await play(2800);
const clicks = o.events.filter((e) => e.kind === "click");
check(
  "the metronome clicks on every beat",
  clicks.length >= 5 && clicks.every((e, i) => e.beat === i && near(e.time - clicks[0].time, i / 2)),
  clicks.map((e) => e.beat).join(),
);
check(
  "...with the bar accented",
  clicks.every((e) => (e.pitch === 1) === (e.beat % 4 === 0)),
);
from = o.events.length;
await key("c", "KeyC");
await sleep(300);
const count = (await look()).events.filter((e) => e.kind === "click").length;
await sleep(700);
check(
  "...and stops when turned off",
  (await look()).events.filter((e) => e.kind === "click").length === count,
);
await space();

// Level, in the busiest part of the demo.
await key("c", "KeyC");
await go(48);
await space();
const top = await loudest(5000);
check("the full demo does not clip", top > 0.1 && top < 1, top.toFixed(3));
await space();
await key("c", "KeyC");
// Tracks that come and go.
await go(0.02);
await space();
await sleep(200);
await clickOn('[aria-label="Select Pad"]');
{
  const b = await box("[data-track=pad] .tile");
  await mouse("mousePressed", b.x, b.y, { button: "right", buttons: 2 });
  await mouse("mouseReleased", b.x, b.y, { button: "right" });
  await sleep(60);
  await clickOn("[role=menuitem]:nth-of-type(3)");
}
o = await strips();
check(
  "a deleted track falls silent",
  !o.strips.pad &&
    o.events.filter((e) => e.channel === "pad" && e.time + e.duration > o.now).every((e) => e.cancelled),
);
await key("z", "KeyZ", 4);
o = await strips();
check("...and undo gives it its strip back", !!o.strips.pad);
await space();

// Where the browser has no sound to give.
await send("Page.addScriptToEvaluateOnNewDocument", { source: "delete window.AudioContext" });
await send("Page.navigate", { url: appUrl });
await sleep(2000);
await space();
await sleep(500);
check(
  "without WebAudio, playback still runs and the header says so",
  (await label()) === "No sound" && (await pos()) !== "1.1.000",
  `${await label()} ${await pos()}`,
);
