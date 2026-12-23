// Opening and saving one project per format version, and refusing the rest. The
// migrations themselves are tested in packages/project-format/test.
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { schemaError } from "../../../packages/project-format/src/json-schema.ts";
import { lost, music } from "../../../packages/project-format/test/compare.mjs";
import { appUrl, check, chooser, clickOn, ev, key, scratchDir, send, sleep, text } from "../browser.mjs";

// One saved project per format version: each must open with everything in it.
await send("Page.navigate", { url: appUrl });
await sleep(2000);
const pkg = join(import.meta.dirname, "../../../packages/project-format"),
  dir = scratchDir("files-"),
  inbox = scratchDir("in-");
await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
await send("Page.setInterceptFileChooserDialog", { enabled: true });
const save = async () => {
  for (const f of readdirSync(dir)) rmSync(join(dir, f));
  await key("s", "KeyS", 4);
  for (let i = 0; i < 60; i++) {
    const f = readdirSync(dir).find((f) => f.endsWith(".a2g"));
    if (f) {
      await sleep(50);
      return readFileSync(join(dir, f), "utf8");
    }
    await sleep(50);
  }
  throw new Error("nothing was downloaded");
};
const open = async (name, body) => {
  const path = join(inbox, name);
  writeFileSync(path, body);
  const chosen = new Promise((ok) => (chooser.open = ok));
  await key("o", "KeyO", 4);
  await send("DOM.setFileInputFiles", { files: [path], backendNodeId: await chosen });
  await sleep(300);
};
const said = () => text(".right"),
  name = () => text(".status .file"),
  dirty = () => ev("!!document.querySelector('.status .file i')"),
  screen = () =>
    ev(
      "document.querySelector('.main').innerHTML+document.querySelector('.transport').innerHTML+document.querySelector('.bottom').innerHTML",
    );
const schema = JSON.parse(readFileSync(join(pkg, "schema/project.schema.json"), "utf8")),
  current = schema.$id.split("/").at(-1),
  files = readdirSync(join(pkg, "fixtures")).filter((f) => f.endsWith(".a2g"));
for (const f of files) {
  const v = f.replace(".a2g", ""),
    body = readFileSync(join(pkg, "fixtures", f), "utf8"),
    j = JSON.parse(body),
    clips = j.tracks.flatMap((t) => t.clips).length;
  await open(f, body);
  check(
    `${v}: opens, without edits`,
    (await said()) === `Opened ${f}` && (await name()) === f && !(await dirty()),
    await said(),
  );
  const shown = await ev(
      "[document.querySelectorAll('.row').length,document.querySelectorAll('.arrangement .clip').length,document.querySelectorAll('.arrangement .marker').length,document.querySelector('.tempo b').textContent].join()",
    ),
    want = [j.tracks.length, clips, (j.markers ?? []).length, j.musical.tempo.toFixed(1)].join();
  check(`${v}: it is all on screen`, shown === want, shown);
  const out = JSON.parse(await save()),
    note = await said();
  await save();
  const again = await said();
  check(
    `${v}: saving says ${v === current ? "nothing special" : "that it was upgraded, once"}`,
    note ===
      (v === current
        ? `Saved ${f}`
        : `Saved ${f} in the current format (${current}). Older versions of A2G can no longer open it.`) &&
      again === `Saved ${f}`,
    note,
  );
  check(
    `${v}: the same music comes out`,
    JSON.stringify(music(out)) === JSON.stringify(music(j)),
    lost(music(j), music(out)) ?? "",
  );
  check(
    `${v}: and everything else in the file`,
    lost({ ...j, version: current }, out) === null && schemaError(out, schema) === null,
    lost({ ...j, version: current }, out) ?? "",
  );
  if (v === current) check(`${v}: to the same bytes`, JSON.stringify(out, null, 2) + "\n" === body);
}
// The owner's demo song, from where it lies: opened and saved, it stays as it is.
{
  const path = join(pkg, "../../examples/kyunkyun-demo.a2g"),
    before = readFileSync(path),
    chosen = new Promise((ok) => (chooser.open = ok));
  await key("o", "KeyO", 4);
  await send("DOM.setFileInputFiles", { files: [path], backendNodeId: await chosen });
  await sleep(300);
  check("the demo song opens, without edits", (await said()) === "Opened kyunkyun-demo.a2g" && !(await dirty()), await said());
  const j = JSON.parse(before),
    out = JSON.parse(await save());
  check("...with everything in it", lost({ ...j, version: current }, out) === null, lost({ ...j, version: current }, out) ?? "");
  check("...and the file itself is not touched", readFileSync(path).equals(before));
}
// Refusals, with an unsaved edit to lose.
const now = readFileSync(join(pkg, `fixtures/${current}.a2g`), "utf8");
await open("mine.a2g", now);
await clickOn('.row [aria-label="Mute Drums"]');
const mine = await screen(),
  [a, b] = current.split(".").map(Number),
  as = (version, f = () => {}) => {
    const j = JSON.parse(now);
    j.version = version;
    f(j);
    return JSON.stringify(j);
  };
const safe = async () =>
  (await screen()) === mine &&
  (await name()) === "mine.a2g" &&
  (await dirty()) &&
  !(await ev("!!document.querySelector('dialog[open]')"));
for (const [what, body, why] of [
  ["the far future", as("99.0.0"), `it uses format 99.0.0, and this version of A2G reads up to ${current}`],
  [
    "the next minor version",
    as(`${a}.${b + 1}.0`),
    `it uses format ${a}.${b + 1}.0, and this version of A2G reads up to ${current}`,
  ],
  [
    "a future file of another shape: the version is the reason given",
    as("99.0.0", (j) => {
      j.tracks = { drums: {} };
      j.novel = true;
    }),
    `it uses format 99.0.0, and this version of A2G reads up to ${current}`,
  ],
  ["a version that never was", as("0.0.9"), "it uses format 0.0.9, which this version of A2G does not know"],
  ["no version", as(undefined), "version is missing"],
  ["a version that is not one", as("latest"), "version is not in the expected form"],
  ["an old file with broken tracks", as("0.1.0", (j) => (j.tracks = 5)), "tracks must be a list"],
  [
    "an old file with a track that is not one",
    as("0.1.0", (j) => (j.tracks = [null])),
    "tracks[0] must be an object",
  ],
  [
    "an old file with a bad note",
    as("0.2.0", (j) => (j.tracks[0].clips[0].notes[0].pitch = 200)),
    "tracks[0].clips[0].notes[0].pitch must be at most 127",
  ],
  [
    "an old file with something unknown",
    as("0.1.0", (j) => (j.swing = 0.6)),
    "swing is not part of the format",
  ],
]) {
  await open("bad.a2g", body);
  const s = await said();
  check(`refused: ${what}`, s === `Cannot open bad.a2g: ${why}` && (await safe()), s);
}
