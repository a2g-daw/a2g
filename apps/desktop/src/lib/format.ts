/* Unit conversion and readout formatting shared by every control. */

import { keysOn, type Shortcut } from "./command-list";

export const mac = /Mac/.test(navigator.platform);
/** The shortcut of a command as the platform writes it: "⇧⌘Z" or "Ctrl+Shift+Z". */
export function shortcut(command: Shortcut): string | undefined {
  const [keys] = keysOn(mac ? "mac" : "windows", command);
  return mac ? keys?.replace("Cmd+Shift+", "⇧⌘").replace("Cmd+", "⌘") : keys;
}

/** A mouse action with Alt held, the same way. */
export const alt = (action: string) => (mac ? `⌥-${action}` : `Alt+${action}`);
/** A letter with Shift held. */
export const shifted = (key: string) => (mac ? `⇧${key}` : `Shift+${key}`);

export const TICKS_PER_BEAT = 480;

/** Fader travel (0..1) for a linear gain: +6 dB at the top (gain 2, the
    format's maximum), 0 dB at 71%, -6 dB halfway. */
export const gainToTravel = (gain: number) => Math.sqrt(gain / 2);
export const travelToGain = (travel: number) => travel * travel * 2;
export const UNITY_TRAVEL = gainToTravel(1);
export const dbToTravel = (db: number) => gainToTravel(10 ** (db / 20));

export function formatDb(gain: number): string {
  if (gain < 0.0005) return "−∞";
  const db = (20 * Math.log10(gain)).toFixed(1);
  if (Number(db) === 0) return "0.0";
  return gain > 1 ? `+${db}` : db.replace("-", "−");
}

export function formatPan(pan: number): string {
  const v = Math.round(pan * 100);
  return v === 0 ? "C" : v < 0 ? `L${-v}` : `R${v}`;
}

export function formatPosition(beats: number): string {
  // The nudge keeps whole ticks whole despite floating-point error.
  const ticks = Math.floor(beats * TICKS_PER_BEAT + 1e-6);
  const beat = Math.floor(ticks / TICKS_PER_BEAT);
  const tick = String(ticks % TICKS_PER_BEAT).padStart(3, "0");
  return `${Math.floor(beat / 4) + 1}.${(beat % 4) + 1}.${tick}`;
}

/** "4 bars", "1 bar 2 beats", "1.25 beats". */
export function formatLength(beats: number): string {
  const count = (n: number, unit: string) => (n ? [`${n} ${unit}${n === 1 ? "" : "s"}`] : []);
  const total = Math.round(beats * 100) / 100;
  const rest = Math.round((total % 4) * 100) / 100;
  return [...count(Math.floor(total / 4), "bar"), ...count(rest, "beat")].join(" ");
}

export function formatTime(beats: number, tempo: number): string {
  const ms = Math.floor((beats * 60000) / tempo);
  const pad = (v: number, len = 2) => String(v).padStart(len, "0");
  return `${pad(Math.floor(ms / 60000))}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
}

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const noteName = (pitch: number) => NAMES[pitch % 12];
/** Scientific pitch: MIDI 60 is C4. */
export const pitchName = (pitch: number) => `${noteName(pitch)}${Math.floor(pitch / 12) - 1}`;
export const isBlackKey = (pitch: number) => NAMES[pitch % 12].length > 1;
