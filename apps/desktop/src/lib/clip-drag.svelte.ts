/* Moving and trimming clips with the pointer. Clips on a lane never overlap:
   a move settles in the nearest gap that fits, a trim stops at its neighbour. */

import { PEAKS_PER_BEAT } from "./demo";
import { history } from "./history.svelte";
import { TICKS_PER_BEAT, TOTAL_BEATS, type Clip, type Track } from "./state.svelte";

export type Grip = "move" | "start" | "end";

const MIN_LENGTH = 1; // beats
const THRESHOLD_PX = 3; // below this a press is still a click

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const end = (clip: Clip) => clip.start + clip.duration;

function moveTo(track: Track, clip: Clip, wanted: number) {
  const others = track.clips.filter((c) => c !== clip).sort((a, b) => a.start - b.start);
  let best = clip.start;
  let distance = Infinity;
  let from = 0;
  for (const to of [...others.map((c) => c.start), TOTAL_BEATS]) {
    if (to - from >= clip.duration) {
      const start = clamp(wanted, from, to - clip.duration);
      if (Math.abs(start - wanted) < distance) {
        best = start;
        distance = Math.abs(start - wanted);
      }
    }
    const next = others.find((c) => c.start === to);
    if (next) from = end(next);
  }
  clip.start = best;
}

function trimStart(track: Track, clip: Clip, wanted: number) {
  const before = track.clips.filter((c) => c !== clip && c.start < clip.start).map(end);
  // Audio cannot start earlier than its recording does.
  const source = clip.peaks ? clip.start - clip.offset : 0;
  const start = clamp(wanted, Math.max(0, source, ...before), end(clip) - MIN_LENGTH);
  const by = start - clip.start;
  if (clip.peaks) clip.offset += by; // the waveform stays put under the edge
  clip.duration -= by;
  clip.start = start;
}

function trimEnd(track: Track, clip: Clip, wanted: number) {
  const after = track.clips.filter((c) => c.start > clip.start).map((c) => c.start);
  const source = clip.peaks
    ? clip.start - clip.offset + clip.peaks.length / PEAKS_PER_BEAT
    : TOTAL_BEATS;
  const limit = Math.min(TOTAL_BEATS, source, ...after);
  clip.duration = clamp(wanted, clip.start + MIN_LENGTH, limit) - clip.start;
}

interface Press {
  track: Track;
  clip: Clip;
  grip: Grip;
  x: number;
  /** Beats between the pointer and the edge being dragged. */
  grab: number;
}

class ClipDrag {
  #press: Press | null = null;
  /** The clip being changed; null until the pointer has really moved. */
  clip = $state<Clip | null>(null);
  grip = $state<Grip>("move");

  /** `beat` is the timeline position under the pointer, `x` its client X. */
  press(track: Track, clip: Clip, grip: Grip, beat: number, x: number) {
    const edge = grip === "end" ? end(clip) : clip.start;
    this.#press = { track, clip, grip, x, grab: beat - edge };
  }
  /** Snaps to the beat, or to the tick when `fine`. */
  move(beat: number, x: number, fine: boolean) {
    const p = this.#press;
    if (!p || (!this.clip && Math.abs(x - p.x) < THRESHOLD_PX)) return;
    if (!this.clip) history.begin({ label: p.grip === "move" ? "Move clip" : "Trim clip" });
    this.clip = p.clip;
    this.grip = p.grip;
    const step = fine ? TICKS_PER_BEAT : 1;
    const wanted = Math.round((beat - p.grab) * step) / step;
    const apply = { move: moveTo, start: trimStart, end: trimEnd }[p.grip];
    apply(p.track, p.clip, wanted);
  }
  release() {
    if (this.clip) history.commit();
    this.#press = null;
    this.clip = null;
  }
  /** Undoes the drag in progress. Returns false if there was none. */
  cancel(): boolean {
    if (!this.clip) return false;
    history.cancel();
    this.#press = null;
    this.clip = null;
    return true;
  }
}

export const clipDrag = new ClipDrag();
