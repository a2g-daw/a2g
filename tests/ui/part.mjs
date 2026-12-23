// Runs one part of the browser checks: node tests/ui/part.mjs <name>
import { finish } from "./browser.mjs";

try {
  await import(`./parts/${process.argv[2]}.mjs`);
  await finish();
} catch (error) {
  await finish(error);
}
