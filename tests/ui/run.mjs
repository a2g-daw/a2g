// Runs the browser checks against a dev server of its own.
// usage: node tests/ui/run.mjs [part ...]
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { createServer } from "node:net";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "../../apps/desktop");
const known = readdirSync(join(here, "parts")).map((file) => file.replace(".mjs", ""));
const parts = process.argv.length > 2 ? process.argv.slice(2) : known;
const unknown = parts.find((part) => !known.includes(part));
if (unknown) {
  console.error(`There is no part "${unknown}". There are: ${known.join(", ")}`);
  process.exit(2);
}

/** Everything started here, to be stopped however this ends. */
const running = new Set();
function start(args, options) {
  const child = spawn(process.execPath, args, options);
  running.add(child);
  child.once("exit", () => running.delete(child));
  return child;
}
process.on("exit", () => running.forEach((child) => child.kill()));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(1));

const port = await new Promise((resolve) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});
const url = `http://127.0.0.1:${port}/`;
const vite = join(app, "node_modules/vite/bin/vite.js");
const server = start([vite, "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  cwd: app,
  stdio: ["ignore", "ignore", "inherit"],
});
for (let tries = 0; ; tries++) {
  if (
    await fetch(url).then(
      (r) => r.ok,
      () => false,
    )
  )
    break;
  if (tries === 100 || server.exitCode !== null) {
    console.error("The dev server did not start. Has `pnpm install` been run?");
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
}

const LIMIT_MS = 5 * 60_000; // a part takes about a minute at most
const failed = [];
let passed = 0;

function runPart(part) {
  return new Promise((resolve) => {
    const child = start([join(here, "part.mjs"), part], { env: { ...process.env, A2G_URL: url } });
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    const timer = setTimeout(() => {
      output += `FAIL took longer than ${LIMIT_MS / 60_000} minutes\n`;
      child.kill();
    }, LIMIT_MS);
    child.once("close", (code) => {
      clearTimeout(timer);
      const lines = output.split("\n");
      const ok = lines.filter((line) => line.startsWith("ok ")).length;
      passed += ok;
      const good = code === 0 && ok > 0;
      if (!good) failed.push(part);
      console.log(`${good ? "ok  " : "FAIL"} ${part}: ${ok} checks passed`);
      if (!good) console.log(lines.filter((line) => line && !line.startsWith("ok ")).join("\n"));
      resolve();
    });
  });
}

// Each part has a browser to itself. Some checks measure time, so leave room.
const queue = [...parts];
const lanes = Math.max(1, Math.min(parts.length, availableParallelism() - 1));
await Promise.all(
  Array.from({ length: lanes }, async () => {
    while (queue.length) await runPart(queue.shift());
  }),
);
console.log(`${passed} browser checks passed${failed.length ? `; failures in ${failed.join(", ")}` : ""}`);
process.exit(failed.length ? 1 : 0);
