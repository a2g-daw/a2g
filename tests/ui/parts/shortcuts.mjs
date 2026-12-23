// The manual's list of shortcuts, held against the app in both directions: every key
// listed does something, and every key that does something is listed.
import { COMMANDS, SHORTCUTS } from "../../../apps/desktop/src/lib/command-list.ts";
import { appUrl, check, CLIP, clickOn, ev, scratchDir, send, sleep } from "../browser.mjs";

await send("Page.navigate", { url: appUrl });
await sleep(2000);
await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: scratchDir("files-") });
await send("Page.setInterceptFileChooserDialog", { enabled: true });

// "Mod" is Cmd on a Mac and Ctrl elsewhere; the app takes either on both.
// A browser has no use for the keys of the desktop app; parts/desktop.mjs tries those.
const listed = SHORTCUTS.flatMap((group) => group.keys)
  .filter((k) => !k.desktop)
  .flatMap((k) => k.press)
  .flatMap((press) => (press.startsWith("Mod+") ? ["Cmd", "Ctrl"].map((m) => press.replace("Mod", m)) : [press]))
  .sort();

/** The keys that the app acts on where it is now. It takes them from the browser,
    which is what shows. */
const handled = () =>
  ev(`(() => {
    const NAMES = { ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", " ": "Space" };
    const letters = [..."abcdefghijklmnopqrstuvwxyz"];
    const others = ["Escape", "Delete", "Backspace", " ", "Enter", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
      "Home", "End", "PageUp", "PageDown", ..."0123456789,.-+=/[]", "F1", "F2", "F3", "F5", "F12"];
    const press = (key, mods) => {
      const code = key === " " ? "Space" : key.length === 1 && /[a-z]/i.test(key) ? "Key" + key.toUpperCase() : key;
      const shown = mods.shiftKey ? key.toUpperCase() : key;
      const event = new KeyboardEvent("keydown", { key: shown, code, bubbles: true, cancelable: true, ...mods });
      return !document.body.dispatchEvent(event);
    };
    const found = [];
    for (const cmd of ["", "Cmd", "Ctrl"]) for (const shift of ["", "Shift"]) for (const key of shift || cmd ? letters : [...letters, ...others]) {
      const mods = { metaKey: cmd === "Cmd", ctrlKey: cmd === "Ctrl", shiftKey: shift !== "" };
      if (press(key, mods)) found.push([cmd, shift, NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)].filter(Boolean).join("+"));
    }
    return found;
  })()`);

await clickOn(CLIP("piano", 0));
const inArrangement = await handled();
await clickOn(".tabs button:nth-child(2)");
await sleep(200);
const inRoll = await handled();
const all = [...new Set([...inArrangement, ...inRoll])].sort();

const missing = listed.filter((k) => !all.includes(k));
const secret = all.filter((k) => !listed.includes(k));
check("every shortcut in the manual works", missing.length === 0, missing.join(", ") || `${listed.length} keys`);
check("every shortcut in the app is in the manual", secret.length === 0, secret.join(", "));
const unlisted = Object.values(COMMANDS).filter((c) => c.press && !SHORTCUTS.some((group) => group.keys.includes(c)));
check("every command with a key is among the shortcuts", unlisted.length === 0, unlisted.map((c) => c.label).join(", "));
const rollOnly = SHORTCUTS.find((g) => g.title === "Piano roll").keys.flatMap((k) => k.press);
check(
  "quantize belongs to the piano roll, and select all to both",
  rollOnly.includes("Q") && !inArrangement.includes("Q") && inRoll.includes("Q") && inArrangement.includes("Cmd+A") && inRoll.includes("Cmd+A"),
);
