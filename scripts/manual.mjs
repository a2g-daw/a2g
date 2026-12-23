// Writes the parts of the manual that follow from the code into docs/build/, where the
// chapters include them. Everything else in docs/manual* is written by hand.
//
//   shortcuts.adoc   the tables of shortcuts   from apps/desktop/src/lib/command-list.ts
//   menus.adoc       the menus and commands    from the same
//   versions.adoc    the versions as :attributes:, from apps/desktop/package.json and the
//                    schema of the format
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { COMMANDS, keysOn, MENUS, SHORTCUTS } from "../apps/desktop/src/lib/command-list.ts";

const root = new URL("../", import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const out = new URL("docs/build/", root);
mkdirSync(out, { recursive: true });
const write = (name, lines) =>
  writeFileSync(new URL(name, out), `// Made by scripts/manual.mjs. Do not edit.\n${lines.join("\n")}\n`);

const keys = (system, row) =>
  keysOn(system, row)
    .map((k) => `kbd:[${k}]`)
    .join(" or ");
const table = (cols, head, rows) => [
  `[cols="${cols}",options="header"]`,
  "|===",
  ...[head, ...rows].map((row) => `${row.map((cell) => `| ${cell}`).join(" ")}\n`),
  "|===",
  "",
];
const does = (row) => row.does + (row.desktop ? " _(desktop app)_" : "");

write(
  "shortcuts.adoc",
  SHORTCUTS.flatMap(({ title, note, keys: rows }) => [
    `== ${title}\n`,
    ...(note ? [`${note}\n`] : []),
    ...table("2,2,4", ["Mac", "Windows", "Action"], rows.map((row) => [keys("mac", row), keys("windows", row), does(row)])),
  ]),
);
write(
  "menus.adoc",
  MENUS.flatMap(({ title, items }) => [
    `.${title}`,
    ...table(
      "2,2,2,4",
      ["Command", "Mac", "Windows", "Action"],
      items
        .filter((id) => id !== "-")
        .map((id) => [COMMANDS[id].label, keys("mac", COMMANDS[id]), keys("windows", COMMANDS[id]), COMMANDS[id].does]),
    ),
  ]),
);
write("versions.adoc", [
  `:app-version: ${json("apps/desktop/package.json").version}`,
  `:format-version: ${json("packages/project-format/schema/project.schema.json").$id.split("/").at(-1)}`,
]);
