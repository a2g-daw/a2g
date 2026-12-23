// Moving, trimming and deleting clips, and the mixer.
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
  inspDb,
  key,
  mouse,
  press,
  send,
  sleep,
  slide,
  text,
} from "../browser.mjs";

// Round 4: clip editing, headroom, transport order. Starts from a fresh page.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
const beat = (await box(".arrangement .ruler")).w / 64;
const info = (k) =>
  ev(
    `[...document.querySelectorAll('.inspector dt')].find(d => d.textContent === '${k}')?.nextElementSibling.textContent`,
  );
const span = async () => `${await info("Start")} / ${await info("Length")}`;
const is = async (name, want) => {
  const got = await span();
  check(name, got === want, got);
};
const count = (t) => ev(`document.querySelectorAll('[data-track=${t}] .clip').length`);
const viewBox = (t, i) =>
  ev(`document.querySelectorAll('[data-track=${t}] .clip svg')[${i}].getAttribute('viewBox')`);

await dragClip(CLIP("piano", 1), "move", beat * 3.3);
await is("clip move snaps to the beat", "5.4.000 / 4 bars");
check(
  "clip moves on screen",
  Math.abs((await box(CLIP("piano", 1))).l - (await box(".arrangement .ruler")).l - 19 * beat) < 0.5,
);
await dragClip(CLIP("piano", 1), "move", 2);
await is("a click with a tiny wobble does not move it", "5.4.000 / 4 bars");
await dragClip(CLIP("piano", 1), "move", beat * 1.5, 8);
await is("Shift moves off the grid", "6.1.240 / 4 bars");
await dragClip(CLIP("piano", 1), "move", -beat * 9);
await is("move stops at the previous clip", "5.1.000 / 4 bars");
await dragClip(CLIP("piano", 0), "move", beat * 60);
await is("move jumps to the nearest gap that fits", "9.1.000 / 4 bars");
await dragClip(CLIP("piano", 0), "move", -beat * 60);
await is("move clamps at the project start", "1.1.000 / 4 bars");
await dragClip(CLIP("vocal", 0), "move", -beat * 40);
await is("audio clip moves", "1.1.000 / 4 bars");
await dragClip(CLIP("vocal", 2), "end", -beat * 4);
await dragClip(CLIP("vocal", 2), "move", beat * 20);
await is("move clamps at the project end", "14.1.000 / 3 bars");

await dragClip(CLIP("guitar", 0), "end", -beat * 6.2);
await is("right trim snaps", "1.1.000 / 6 bars 2 beats");
await dragClip(CLIP("guitar", 0), "start", beat * 5);
await is("left trim moves start, keeps end", "2.2.000 / 5 bars 1 beat");
check(
  "waveform stays anchored on left trim",
  (await viewBox("guitar", 0)) === "5 0 21 1",
  await viewBox("guitar", 0),
);
await dragClip(CLIP("guitar", 0), "start", -beat * 20);
await is("left trim stops where the audio starts", "1.1.000 / 6 bars 2 beats");
await dragClip(CLIP("guitar", 0), "end", beat * 50);
await is("right trim stops where the audio ends", "1.1.000 / 8 bars");
await dragClip(CLIP("guitar", 0), "end", -beat * 60);
await is("minimum length is one beat", "1.1.000 / 1 beat");

await clickOn(CLIP("piano", 2));
const n0 = Number(await info("Notes"));
await dragClip(CLIP("piano", 2), "start", beat * 4);
await is("MIDI left trim", "14.1.000 / 3 bars");
check(
  "MIDI pattern anchors to the clip start",
  (await viewBox("piano", 2)).startsWith("0 0 12 "),
  await viewBox("piano", 2),
);
check(
  "trimmed-off notes are hidden",
  n0 === 64 && Number(await info("Notes")) === 48,
  `${n0} -> ${await info("Notes")}`,
);
await dragClip(CLIP("bass", 0), "end", beat * 5);
await is("trim stops at the next clip", "1.1.000 / 8 bars");

let c0 = await box(CLIP("piano", 1));
await press(c0.x, c0.y);
await slide(c0.x, c0.y, beat * 4);
check(
  "readout shows the target while dragging",
  (await text(".readout")) === "6.1.000",
  await text(".readout"),
);
await key("Delete");
check("Delete is ignored mid-drag", (await count("piano")) === 3);
await key("Escape");
await mouse("mouseReleased", c0.x, c0.y);
await sleep(60);
await is("Escape cancels the drag", "5.1.000 / 4 bars");
check("readout goes away", await ev("!document.querySelector('.readout')"));

c0 = await box(CLIP("pad", 0));
await click(c0.x, c0.y);
await mouse("mousePressed", c0.x, c0.y, { clickCount: 2 });
await mouse("mouseReleased", c0.x, c0.y, { clickCount: 2 });
await sleep(100);
check(
  "double-click opens the piano roll for that track",
  (await ev("!!document.querySelector('.roll')")) && (await text(".context")).startsWith("Pad"),
  await text(".context"),
);
await clickOn(".tabs button:nth-child(1)");
c0 = await box(CLIP("vocal", 1));
await click(c0.x, c0.y);
await mouse("mousePressed", c0.x, c0.y, { clickCount: 2 });
await mouse("mouseReleased", c0.x, c0.y, { clickCount: 2 });
await sleep(100);
check("double-click on audio stays in the mixer", await ev("!!document.querySelector('.mixer')"));
await key("Delete");
check("Delete removes the selected clip", (await count("vocal")) === 2);
await key("Delete");
check("Delete with no clip selected does nothing", (await count("vocal")) === 2);
await clickOn(CLIP("vocal", 0));
await key("Backspace");
check("Backspace removes it too", (await count("vocal")) === 1);
await clickOn(CLIP("vocal", 0));
const lane = await box("[data-track=vocal] .lane");
await click(lane.l + beat * 20, lane.y);
await key("Delete");
check("clicking empty lane deselects the clip", (await count("vocal")) === 1);

const V = '[aria-label="Bass volume"]';
check(
  "default level unchanged",
  (await text("[data-track=bass] .db")) === "−2.5",
  await text("[data-track=bass] .db"),
);
await dragBy(`${V} .cap`, 0, -300);
check(
  "fader tops out at +6 dB",
  (await text(".strip.selected .db")) === "+6.0" && (await inspDb()) === "+6.0dB",
  await inspDb(),
);
const vs = await box(V);
for (const n of [1, 2]) {
  await mouse("mousePressed", vs.x, vs.y, { clickCount: n });
  await mouse("mouseReleased", vs.x, vs.y, { clickCount: n });
}
await sleep(60);
const cp = await box(`${V} .cap`),
  un = await box(`${V} .ticks .unity`);
check(
  "double-click returns to 0 dB, on its mark",
  (await text(".strip.selected .db")) === "0.0" && Math.abs(cp.y - un.y) < 1,
  `${cp.y} / ${un.y}`,
);
const iv = await box(".ctl input");
await click(iv.l + iv.w - 2, iv.y);
check("inspector volume reaches +6 dB", (await text(".strip.selected .db")) === "+6.0", await inspDb());
const order = await ev(
  "[...document.querySelectorAll('.controls button')].map(b => b.getAttribute('aria-label')).join()",
);
check("transport order", order === "Return to start,Play,Stop,Record", order);
