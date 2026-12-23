/* The compatibility promise in ../README.md, tested: every version ever written
   can still be read, and nothing in it is lost. Run with `node --test`. */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { schemaError } from "../src/json-schema.ts";
import { FileError, migrate, STEPS } from "../src/migrations.ts";
import { lost, music } from "./compare.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const schema = JSON.parse(read("schema/project.schema.json"));
const current = schema.$id.split("/").at(-1);
const minor = (version) => version.split(".").slice(0, 2).join(".");
const versions = ["0.1.0", ...STEPS.map((step) => step.to)];
const fixture = (version) => JSON.parse(read(`fixtures/${version}.a2g`));

describe("the chain", () => {
  test("goes step by step from 0.1 to the current version", () => {
    STEPS.forEach((step, i) => assert.equal(step.from, minor(versions[i])));
    assert.equal(versions.at(-1), current, "the last step must lead to the schema's version");
  });
  test("has a fixture for every version", () => {
    const files = readdirSync(new URL("../fixtures", import.meta.url)).filter((f) => f.endsWith(".a2g"));
    assert.deepEqual(files.sort(), versions.map((v) => `${v}.a2g`).sort());
  });
  test("is listed in the README, version by version", () => {
    const listed = [...read("README.md").matchAll(/^\| (\d+\.\d+\.\d+) \|/gm)].map((m) => m[1]);
    assert.deepEqual(listed, [...versions].reverse());
  });
});

describe("the fixtures", () => {
  const sums = new Map(
    read("fixtures/SHA256SUMS")
      .trim()
      .split("\n")
      .map((line) => line.split("  ").reverse()),
  );
  for (const version of versions) {
    const name = `${version}.a2g`;
    test(`${version} has not been edited`, () => {
      const sum = createHash("sha256")
        .update(read(`fixtures/${name}`))
        .digest("hex");
      assert.equal(sum, sums.get(name), "a fixture never changes; add one for a new version instead");
    });
    test(`${version} has real music in it`, () => {
      const file = fixture(version);
      assert.equal(file.version, version);
      const notes = file.tracks.flatMap((t) => t.clips.flatMap((c) => c.notes ?? []));
      assert.ok(notes.length > 100);
      for (const kind of ["midi", "instrument", "audio"]) assert.ok(file.tracks.some((t) => t.kind === kind));
    });
    test(`${version} migrates to a valid ${current}, with nothing lost`, () => {
      const file = fixture(version);
      const next = migrate(file, current);
      assert.deepEqual(file, fixture(version), "the original must be left alone");
      assert.equal(next.version, current);
      assert.equal(schemaError(next, schema), null);
      assert.equal(lost({ ...file, version: current }, next), null);
      assert.deepEqual(music(next), music(file));
    });
  }
  test("0.1.0 gets the values of its time, spelled out", () => {
    const next = migrate(fixture("0.1.0"), current);
    assert.deepEqual(next.master, { muted: false, pan: 0, volume: 0.7 });
    assert.deepEqual(next.metronome, { enabled: false });
    for (const { height, muted, solo, armed } of next.tracks) {
      assert.deepEqual(
        { height, muted, solo, armed },
        { height: 72, muted: false, solo: false, armed: false },
      );
    }
  });
});

describe("marker names, new in 0.7.0", () => {
  test("the fixture has a marker with one and a marker without", () => {
    assert.deepEqual(
      fixture("0.7.0").markers.map((m) => m.name),
      [undefined, "Chorus サビ"],
    );
  });
  test("0.6.0 only gets a new version number", () => {
    const file = fixture("0.6.0");
    assert.deepEqual(STEPS.find((step) => step.to === "0.7.0").up(file), file);
  });
  test("a name must be text", () => {
    const file = fixture("0.7.0");
    file.markers[0].name = 1;
    assert.match(schemaError({ ...file, version: current }, schema), /markers\[0\]\.name/);
  });
});

test("the owner's demo song still opens, and has not been edited", () => {
  const text = read("../../examples/kyunkyun-demo.a2g");
  assert.equal(
    createHash("sha256").update(text).digest("hex"),
    "a8805185c8722ed2de434069b9d7e26bc3aa3393df52099beb09812266bb6a8b",
  );
  const file = JSON.parse(text);
  const next = migrate(file, current);
  assert.equal(schemaError(next, schema), null);
  assert.equal(lost({ ...file, version: current }, next), null);
});

describe("refusals", () => {
  const [ourMajor, ourMinor] = current.split(".").map(Number);
  const as = (version) => ({ ...fixture(current), version });
  for (const version of ["99.0.0", `${ourMajor}.${ourMinor + 1}.0`, `${ourMajor + 1}.0.0`]) {
    test(`the newer ${version}, with the reason`, () => {
      assert.throws(
        () => migrate(as(version), current),
        new FileError(`it uses format ${version}, and this version of A2G reads up to ${current}`),
      );
    });
  }
  test("a version that never existed", () => {
    assert.throws(() => migrate(as("0.0.9"), current), /does not know/);
  });
  test("a patch of a known version is read as that version", () => {
    assert.equal(schemaError(migrate(as(`${minor(current)}.7`), current), schema), null);
  });
  for (const [what, version, change, reason] of [
    ["no version", undefined, {}, /version must be text|version is missing/],
    ["a version that is not one", "latest", {}, /version is not in the expected form/],
    ["tracks that are not a list", "0.1.0", { tracks: 5 }, /^tracks must be a list$/],
    ["a track that is not one", "0.1.0", { tracks: [null] }, /^tracks\[0\] must be an object$/],
    ["a field nobody knows", "0.1.0", { swing: 0.6 }, /^swing is not part of the format$/],
  ]) {
    test(`${what}: the steps pass it on, and the schema says why`, () => {
      assert.match(schemaError(migrate({ ...as(version), ...change }, current), schema), reason);
    });
  }
});

test("the example in the manual is a valid project of the current version", () => {
  const example = JSON.parse(read("../../docs/examples/one-note.a2g"));
  assert.equal(example.version, current);
  assert.equal(schemaError(example, schema), null);
});
