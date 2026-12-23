// Naming markers, what else the pointer does on them, and the hints for it.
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
  slide,
  text,
} from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
const ruler = await box(".arrangement .ruler"),
  beat = ruler.w / 64;
const cmd = (k) => key(k, `Key${k.toUpperCase()}`, 4),
  undo = () => cmd("z"),
  redo = () => key("z", "KeyZ", 12),
  tip = (n) => ev(`document.querySelector('.toolbar [aria-label="${n}"]').title`),
  dirty = () => ev("!!document.querySelector('.status .file i')"),
  hints = () => text(".status .keys"),
  type = (t) => send("Input.insertText", { text: t }),
  field = () => ev("document.querySelector('input.marker')?.value ?? null"),
  M = (i, where = ".arrangement") => `${where} .marker[aria-label^="Marker ${i}"]`,
  flags = () => ev("[...document.querySelectorAll('.arrangement button.marker')].map(e=>e.textContent).join(' | ')");
const is = async (name, want) => {
  const got = await flags();
  check(name, got === want, got);
};
const double = async (sel, modifiers = 0) => {
  const b = await box(sel);
  for (const clickCount of [1, 2]) {
    await mouse("mousePressed", b.x, b.y, { clickCount, modifiers });
    await mouse("mouseReleased", b.x, b.y, { clickCount, modifiers });
  }
  await sleep(100);
};
const name = async (i, to) => {
  await double(M(i));
  await type(to);
  await key("Enter");
};

for (const b of [8, 12, 40]) {
  await click(ruler.l + b * beat, ruler.y);
  await key("M", "KeyM", 8);
}
await is("markers start with their numbers", "1 | 2 | 3");

// Naming.
await double(M(3));
check("double-click opens a field, empty for a marker without a name", (await field()) === "");
check("...with the keyboard in it", await ev("document.activeElement.matches('input.marker')"));
check("...and the number behind it", (await ev("document.querySelector('input.marker').placeholder")) === "3");
await type("Chorus");
await key("Enter");
await is("Enter names it", "1 | 2 | Chorus");
check("...and closes the field", (await field()) === null);
check("it is one named step", (await tip("Undo")).startsWith("Undo Rename marker"), await tip("Undo"));
await undo();
await is("one undo takes the name away", "1 | 2 | 3");
await redo();
await is("redo gives it back", "1 | 2 | Chorus");
await double(M(3));
check("a second time the name is there to edit", (await field()) === "Chorus");
await type("Bridge");
await key("Escape");
await is("Escape keeps the old name", "1 | 2 | Chorus");
check("...and closes the field too", (await field()) === null);
await double(M(3));
await type("Outro");
await clickOn(CLIP("drums", 0));
await is("a click elsewhere confirms, as with tracks", "1 | 2 | Outro");
{
  const before = await tip("Undo");
  await double(M(3));
  await key("Enter");
  check("the same name is not an edit", (await tip("Undo")) === before, await tip("Undo"));
}
await double(M(3));
await type("m s ");
check("shortcut letters are only typed", (await field()) === "m s ");
await key("Backspace");
await key("Escape");
await is("...and Backspace deletes no marker or clip", "1 | 2 | Outro");

// No name.
await double(M(3));
await key("Backspace");
await key("Enter");
await is("an empty name brings the number back", "1 | 2 | 3");
check("...as one step", (await tip("Undo")).startsWith("Undo Rename marker"));
await undo();
await is("...that can be undone", "1 | 2 | Outro");
await name(3, "   ");
await is("only spaces are no name either", "1 | 2 | 3");
await undo();

// Long names.
const LONG = "A very long name for the first marker";
await name(1, LONG);
{
  const [a, b] = [await box(M(1)), await box(M(2))];
  check("a long name stops before the next marker", a.l + a.w <= b.l + 0.5 && a.w > 15, `${a.l + a.w} <= ${b.l}`);
  check(
    "...cut with an ellipsis",
    await ev(
      `(()=>{const e=document.querySelector('${M(1)}');return e.scrollWidth>e.clientWidth&&getComputedStyle(e).textOverflow==='ellipsis'})()`,
    ),
  );
  check(
    "...and whole in the tooltip",
    (await ev(`document.querySelector('${M(1)}').title`)).startsWith(LONG),
    await ev(`document.querySelector('${M(1)}').title`),
  );
  await name(3, LONG);
  const c = await box(M(3));
  check("with room, it stops at 120 pixels", c.w <= 120.5 && c.w > 100, c.w);
  await undo();
}

// The other gestures, on a marker with a name.
await click(ruler.l + 2 * beat, ruler.y);
await clickOn(M(3));
check("a click still jumps", (await pos()).startsWith("11.1.") && (await field()) === null, await pos());
{
  const b = await box(M(3));
  await mouse("mousePressed", b.x, b.y);
  await slide(b.x, b.y, 4 * beat);
  await mouse("mouseReleased", b.x + 4 * beat, b.y);
  await sleep(80);
  const at = (await box(M(3))).l;
  check("a drag still moves, and keeps the name", Math.abs(at - ruler.l - 44 * beat) < 1.5 && (await flags()).endsWith("Outro"));
  check("...without opening the field", (await field()) === null);
  await undo();
}
{
  // A click, and then a drag so soon that the browser calls the two a double-click.
  const b = await box(M(3));
  await click(b.x, b.y);
  await mouse("mousePressed", b.x, b.y, { clickCount: 2 });
  await slide(b.x, b.y, 4 * beat);
  await mouse("mouseReleased", b.x + 4 * beat, b.y, { clickCount: 2 });
  await sleep(80);
  check("a click followed by a quick drag is a move", (await field()) === null && (await tip("Undo")).startsWith("Undo Move"));
  await undo();
}
{
  const b = await box(M(2));
  await mouse("mousePressed", b.x, b.y, { modifiers: 1 });
  await mouse("mouseReleased", b.x, b.y, { modifiers: 1 });
  await sleep(80);
  check("Alt+click still deletes", (await flags()).split(" | ").length === 2, await flags());
  await undo();
}

// Hints.
const point = async (sel) => {
  const b = await box(sel);
  await mouse("mouseMoved", b.x, b.y, { buttons: 0 });
  await sleep(80);
};
await point(CLIP("drums", 0));
check("the hints name the box", /Drag empty space Select clips/.test(await hints()), await hints());
await point(M(2));
check("on a marker they name its gestures", /Go to marker.*Move.*Rename.*Delete/.test(await hints()), await hints());
await mouse("mouseMoved", ruler.l + 30 * beat, ruler.y, { buttons: 0 });
await sleep(80);
check("on the ruler, those of the ruler", /Set loop.*Clear loop/.test(await hints()), await hints());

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
  await name(2, "サビ");
  check("a rename is an unsaved edit", await dirty());
  await double(M(3));
  await key("Backspace");
  await key("Enter");
  const body = await save(),
    { markers } = JSON.parse(body);
  check(
    "names are in the file, and no empty one",
    JSON.stringify(markers) ===
      JSON.stringify([
        { name: LONG, number: 1, position: markers[0].position },
        { name: "サビ", number: 2, position: markers[1].position },
        { number: 3, position: markers[2].position },
      ]),
    JSON.stringify(markers),
  );
  const open = async (file, text) => {
    const path = join(inbox, file);
    writeFileSync(path, text);
    const chosen = new Promise((ok) => (chooser.open = ok));
    await cmd("o");
    await send("DOM.setFileInputFiles", { files: [path], backendNodeId: await chosen });
    await sleep(300);
  };
  await clickOn(".toolbar [aria-label=New]");
  await sleep(150);
  await is("a new project has none", "");
  await open("named.a2g", body);
  await is("names come back from the file", `${LONG} | サビ | 3`);
  check("...without edits", !(await dirty()));
  check("...and save to the same bytes", (await save()) === body);
  const empty = JSON.parse(body);
  empty.markers[1].name = "";
  await open("empty.a2g", JSON.stringify(empty));
  await is("an empty name written by hand reads as none", `${LONG} | 2 | 3`);
}

// The piano roll's low ruler shows no text, but names there all the same.
await clickOn(CLIP("piano", 0));
await clickOn(".tabs button:nth-child(2)");
await sleep(200);
await double(M(1, ".roll"));
await type("Intro");
await key("Enter");
await is("a marker can be named from the piano roll", "Intro | 2 | 3");
check("...where the tooltip has the name", (await ev(`document.querySelector('${M(1, ".roll")}').title`)).startsWith("Intro,"));
