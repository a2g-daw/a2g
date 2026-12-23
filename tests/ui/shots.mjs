// Screenshots of the app in its main states, for reviews and the manual.
// usage: node tests/ui/shots.mjs <path and start of the file names>
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  CLIP,
  appUrl,
  box,
  chooser,
  click,
  clickOn,
  dragBy,
  ev,
  key,
  mouse,
  press,
  scratchDir,
  send,
  shot,
  sleep,
  slide,
  finish,
} from "./browser.mjs";

const out = process.argv[2] ?? "shot";
await shot(`${out}-start.png`);
await clickOn('[aria-label="Verse 1, Lead Vocal"]');
await clickOn('[aria-label="Mute Pad"]');
await clickOn('[aria-label="Record arm Lead Vocal"]');
const r = await box(".arrangement .ruler");
await click(r.l + r.w * 0.36, r.y);
await key(" ", "Space");
await sleep(900);
await shot(`${out}-playing.png`);
await key(" ", "Space");
await clickOn(".tabs button:nth-child(2)");
await shot(`${out}-pianoroll-empty.png`);
await clickOn('[aria-label="Chords, Piano"]');
await sleep(200);
{
  const n = await box("(document.querySelectorAll('.note')[9])");
  await click(n.x, n.y);
  await shot(`${out}-pianoroll.png`);
  await key("Escape");
}
{
  for (const a of ["time", "time", "pitch", "pitch"]) await clickOn(`[aria-label="Zoom in ${a}"]`);
  const n = await ev(
    `(()=>{const r=[...document.querySelectorAll('.note')].map(e=>e.getBoundingClientRect()).filter(r=>r.x>700&&r.y>740&&r.y<880)[0];return{x:r.x+r.width/2,y:r.y+r.height/2}})()`,
  );
  await click(n.x, n.y);
  await shot(`${out}-zoomed.png`);
  await key("Escape");
  for (const a of ["time", "time", "pitch", "pitch"]) await clickOn(`[aria-label="Zoom out ${a}"]`);
}
{
  const b = await box(CLIP("piano", 1));
  await press(b.l + b.w - 3, b.y);
  await slide(b.l + b.w - 3, b.y, 80);
  await shot(`${out}-trim.png`);
  await key("Escape");
  await mouse("mouseReleased", b.x, b.y);
}
await clickOn('[aria-label="Main Beat, Drums"]');
await clickOn('[aria-label="Zoom in"]');
await dragBy(".resizer", 0, -120);
await send("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 760,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(300);
await shot(`${out}-1280-roll.png`);
await clickOn(".tabs button:nth-child(1)");
await dragBy(".resizer", 0, 400);
await shot(`${out}-1280-mixer.png`);
// The arrangement after a split, a duplicate, a new clip and, still held, a move between lanes.
await send("Emulation.setDeviceMetricsOverride", {
  width: 1680,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const q = await box(".arrangement .ruler"),
    bt = q.w / 64;
  await click(q.l + 8 * bt, q.y);
  await key("e", "KeyE", 4);
  await key("d", "KeyD", 4);
  await clickOn(CLIP("bass", 1));
  await key("Delete");
  const c = await box(CLIP("piano", 3));
  await press(c.x, c.y);
  await mouse("mouseMoved", c.x, c.y - 40);
  await mouse("mouseMoved", c.x + bt, c.y - 72);
  await sleep(80);
  await shot(`${out}-edits.png`);
}
// Loop region and markers, zoomed so the finer snap grid shows.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const q = await box(".arrangement .ruler"),
    bt = q.w / 64;
  for (const b of [8, 32]) {
    await click(q.l + b * bt, q.y);
    await key("M", "KeyM", 8);
  }
  await mouse("mousePressed", q.l + 16 * bt, q.y);
  await slide(q.l + 16 * bt, q.y, 16 * bt);
  await mouse("mouseReleased", q.l + 32 * bt, q.y);
  await click(q.l + 21 * bt, q.y);
  await key(" ", "Space");
  await sleep(700);
  await key(" ", "Space");
  await shot(`${out}-loop.png`);
  await clickOn('[aria-label="Snap grid"] button:nth-of-type(2)');
  await clickOn('[aria-label="Add track"]');
  await shot(`${out}-menu.png`);
  await clickOn("[role=menuitem]:nth-of-type(2)");
  const d = await box("[data-track=drums] .size");
  await dragBy("[data-track=drums] .size", 0, 60);
  const h = await box("[data-track=vocal] .tile");
  await press(h.x, h.y);
  await mouse("mouseMoved", h.x, h.y - 60);
  await mouse("mouseMoved", h.x, d.y + 70);
  await sleep(80);
  await shot(`${out}-reorder.png`);
  await key("Escape");
  await mouse("mouseReleased", h.x, h.y);
  const n = await box("[data-track=pad] .tile");
  await mouse("mousePressed", n.x, n.y, { button: "right", buttons: 2 });
  await mouse("mouseReleased", n.x, n.y, { button: "right" });
  await mouse("mouseMoved", q.l + 300, q.y, { buttons: 0 });
  await sleep(80);
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 760,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(300);
  await shot(`${out}-1280-ruler.png`);
}
// Several clips selected, on four tracks.
await send("Emulation.setDeviceMetricsOverride", {
  width: 1680,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: appUrl });
await sleep(2000);
await clickOn(CLIP("bass", 1));
for (const clip of [CLIP("vocal", 1), CLIP("guitar", 1), CLIP("piano", 2)]) {
  const b = await box(clip);
  await mouse("mousePressed", b.x, b.y, { modifiers: 8 });
  await mouse("mouseReleased", b.x, b.y, { modifiers: 8 });
}
await sleep(80);
await shot(`${out}-selection.png`);
// A box being drawn over clips on four tracks, and a marker being moved.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const guitar = await box("[data-track=guitar] .lane"),
    bass = await box("[data-track=bass] .lane"),
    bt = guitar.w / 64;
  await press(guitar.l + 36 * bt, guitar.y + 20);
  await mouse("mouseMoved", guitar.l + 40 * bt, guitar.y);
  await mouse("mouseMoved", guitar.l + 59 * bt, bass.y + 10);
  await sleep(80);
  await shot(`${out}-marquee.png`);
  await mouse("mouseReleased", guitar.l + 59 * bt, bass.y + 10);
  const q = await box(".arrangement .ruler");
  await click(q.l + 12 * bt, q.y);
  await key("M", "KeyM", 8);
  const m = await box(".arrangement .marker");
  await press(m.x, m.y);
  await slide(m.x, m.y, 10 * bt);
  await shot(`${out}-marker.png`);
  await key("Escape");
  await mouse("mouseReleased", m.x, m.y);
}
// Markers with and without a name, and one being renamed.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const q = await box(".arrangement .ruler"),
    bt = q.w / 64;
  const rename = async (i, name) => {
    const m = await box(`.arrangement .marker[aria-label^="Marker ${i}"]`);
    for (const clickCount of [1, 2]) {
      await mouse("mousePressed", m.x, m.y, { clickCount });
      await mouse("mouseReleased", m.x, m.y, { clickCount });
    }
    await sleep(80);
    await send("Input.insertText", { text: name });
  };
  for (const b of [0, 8, 16, 20, 32, 48]) {
    await click(q.l + b * bt, q.y);
    await key("M", "KeyM", 8);
  }
  for (const [i, name] of [
    [1, "Intro"],
    [3, "A long name before the next"],
    [5, "サビ"],
  ]) {
    await rename(i, name);
    await key("Enter");
  }
  const m = await box('.arrangement .marker[aria-label^="Marker 5"]');
  await mouse("mouseMoved", m.x, m.y, { buttons: 0 });
  await sleep(100);
  await shot(`${out}-marker-names.png`);
  await rename(6, "Outro");
  await sleep(100);
  await shot(`${out}-marker-rename.png`);
  await key("Escape");
}
// A marker held at the right edge while the view scrolls, and a box from below the tracks.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const g = await box("[data-track=guitar] .lane"),
    to = await box("[data-track=pad] .lane"),
    bt = g.w / 64;
  await press(g.l + 40 * bt, g.t + g.h + 40);
  await mouse("mouseMoved", g.l + 45 * bt, g.y);
  await mouse("mouseMoved", g.l + 60 * bt, to.y);
  await sleep(80);
  await shot(`${out}-marquee-below.png`);
  await mouse("mouseReleased", g.l + 60 * bt, to.y);
  for (let i = 0; i < 3; i++) await clickOn('.bar [aria-label="Zoom in"]');
  await ev("document.querySelector('.arrangement').scrollLeft=0");
  await sleep(100);
  const q = await box(".arrangement .ruler");
  await click(q.l + (6 * q.w) / 64, q.y);
  await key("M", "KeyM", 8);
  const m = await box(".arrangement .marker");
  await press(m.x, m.y);
  await mouse("mouseMoved", 1200, m.y);
  await mouse("mouseMoved", 1674, m.y, { modifiers: 8 });
  await sleep(900);
  await shot(`${out}-marker-scroll.png`);
  await key("Escape");
  await mouse("mouseReleased", 1674, m.y);
}
// Three clips before and after a split, and a trim of two, still held.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const q = await box(".arrangement .ruler"),
    bt = q.w / 64;
  await clickOn(CLIP("piano", 1));
  for (const clip of [CLIP("bass", 0), CLIP("vocal", 0)]) {
    const b = await box(clip);
    await mouse("mousePressed", b.x, b.y, { modifiers: 8 });
    await mouse("mouseReleased", b.x, b.y, { modifiers: 8 });
  }
  await click(q.l + 22 * bt, q.y);
  await mouse("mouseMoved", 900, 620, { buttons: 0 });
  await sleep(100);
  await shot(`${out}-split-before.png`);
  await key("e", "KeyE", 4);
  await shot(`${out}-split-after.png`);
  const c = await box(CLIP("piano", 2));
  await press(c.l + c.w - 3, c.y);
  await slide(c.l + c.w - 3, c.y, -4 * bt);
  await shot(`${out}-trim-group.png`);
  await key("Escape");
  await mouse("mouseReleased", c.x, c.y);
}
// The toolbar with every command available: notes selected and copied, one edit done and one undone.
await send("Emulation.setDeviceMetricsOverride", {
  width: 1680,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  await clickOn(CLIP("piano", 0));
  await clickOn(".tabs button:nth-child(2)");
  await sleep(150);
  const q = await box(".roll .ruler");
  await click(q.l + 4 * 40, q.y);
  const n = await box("(document.querySelectorAll('.note')[3])");
  await click(n.x, n.y);
  for (const i of [4, 5]) {
    const m = await box(`(document.querySelectorAll('.note')[${i}])`);
    await mouse("mousePressed", m.x, m.y, { modifiers: 8 });
    await mouse("mouseReleased", m.x, m.y, { modifiers: 8 });
  }
  await clickOn("[aria-label=Copy]");
  await clickOn("[aria-label=Duplicate]");
  await key("m", "KeyM");
  await clickOn("[aria-label=Undo]");
  const u = await box("[aria-label=Duplicate]");
  await mouse("mouseMoved", u.x, u.y, { buttons: 0 });
  await sleep(4200);
  await shot(`${out}-toolbar.png`);
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 760,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await clickOn(CLIP("piano", 0));
  await clickOn(".tabs button:nth-child(1)");
  await sleep(300);
  await shot(`${out}-1280.png`);
}
// A project reopened in the view it was saved with, after another one was opened in between.
await send("Emulation.setDeviceMetricsOverride", {
  width: 1680,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const dir = scratchDir("shot-");
  await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  await send("Page.setInterceptFileChooserDialog", { enabled: true });
  await clickOn(CLIP("bass", 1));
  await clickOn(".tabs button:nth-child(2)");
  await sleep(150);
  for (const b of ["Zoom in", "Zoom in time", "Zoom in pitch"]) await clickOn(`[aria-label="${b}"]`);
  await clickOn(".snap");
  await clickOn('[aria-label="Snap grid"] button:nth-of-type(3)');
  await dragBy(".resizer", 0, -60);
  await ev("document.querySelector('.arrangement').scrollLeft=560");
  {
    const q = await box(".arrangement .ruler"),
      bt = q.w / 64;
    await press(q.l + 32 * bt, q.y);
    await slide(q.l + 32 * bt, q.y, 16 * bt);
    await mouse("mouseReleased", q.l + 48 * bt, q.y);
    await click(q.l + 38 * bt, q.y);
  }
  await sleep(100);
  await key("s", "KeyS", 4);
  await sleep(700);
  await clickOn(".toolbar [aria-label=New]");
  await sleep(200);
  const chosen = new Promise((ok) => (chooser.open = ok));
  await key("o", "KeyO", 4);
  await send("DOM.setFileInputFiles", {
    files: [
      join(
        dir,
        readdirSync(dir).find((f) => f.endsWith(".a2g")),
      ),
    ],
    backendNodeId: await chosen,
  });
  await mouse("mouseMoved", 900, 660, { buttons: 0 });
  await sleep(400);
  await shot(`${out}.png`);
  rmSync(dir, { recursive: true });
}
// Mid-play on the first beat of a bar, metronome and loop on.
await send("Emulation.setDeviceMetricsOverride", {
  width: 1680,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await send("Page.navigate", { url: appUrl });
await sleep(2000);
{
  const q = await box(".arrangement .ruler"),
    bt = q.w / 64;
  await mouse("mousePressed", q.l + 16 * bt, q.y);
  await slide(q.l + 16 * bt, q.y, 16 * bt);
  await mouse("mouseReleased", q.l + 32 * bt, q.y);
  await clickOn("[aria-label=Metronome]");
  await click(q.l + 19 * bt, q.y);
  await mouse("mouseMoved", 900, 600, { buttons: 0 });
  await key(" ", "Space");
  for (const c of ["bar", "beat"]) {
    await ev(
      `new Promise((ok, no) => { setTimeout(() => no(new Error("no ${c} flash")), 5000); (function look() { document.querySelector(".metronome.${c}") ? ok() : requestAnimationFrame(look); })(); })`,
    );
    await shot(`${out}-${c}.png`);
  }
  await key(" ", "Space");
}
// The question before New, with an unsaved edit.
await key("M", "KeyM", 8);
await clickOn(".toolbar [aria-label=New]");
await sleep(100);
await shot(`${out}-unsaved.png`);
await clickOn("dialog .discard");
await sleep(100);
await shot(`${out}-new.png`);
// State that the file now holds: heights, mute, solo, arm, Stereo Out. Not saved yet, so the dot shows.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
await dragBy("[data-track=drums] .size", 0, 60);
await dragBy("[data-track=bass] .size", 0, -28);
await clickOn('.row [aria-label="Mute Pad"]');
await clickOn('.row [aria-label="Record arm Lead Vocal"]');
await dragBy('[aria-label="Stereo Out volume"] .cap', 0, 24);
await mouse("mouseMoved", 900, 660, { buttons: 0 });
await sleep(80);
await shot(`${out}-state.png`);
await finish();
