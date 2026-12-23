/* Moving and trimming clips with the pointer. Clips on a lane never overlap:
   a move settles in the nearest gap that fits, a trim stops at its neighbour.
   Selected clips move together, by the same beats and the same number of tracks. */

import { end, fit, laneBlocked, noRoom, type Item } from "./clip-edit";
import { PEAKS_PER_BEAT } from "./demo";
import { history } from "./history.svelte";
import { count } from "./note-drag.svelte";
import { selection, TICKS_PER_BEAT, TOTAL_BEATS, tracks, view, type Clip, type Track } from "./state.svelte";

export type Grip = "move" | "start" | "end";

/** Where the pointer is: client pixels, and beats on the timeline. */
export interface ClipPointer {
  x: number;
  y: number;
  beat: number;
}

const THRESHOLD_PX = 3; // below this a press is still a click

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const SHORTEST = 0.125; // beats, with snap off
// One grid step, or less for a clip that is already shorter.
const minLength = (clip: Clip) => Math.min(view.snap ? view.snapGrid : SHORTEST, clip.duration);

function trimStart(track: Track, clip: Clip, wanted: number) {
  const before = track.clips.filter((c) => c !== clip && c.start < clip.start).map(end);
  // Audio cannot start earlier than its recording does.
  const source = clip.peaks ? clip.start - clip.offset : 0;
  const start = clamp(wanted, Math.max(0, source, ...before), end(clip) - minLength(clip));
  const by = start - clip.start;
  if (clip.peaks) clip.offset += by; // the waveform stays put under the edge
  clip.duration -= by;
  clip.start = start;
}

function trimEnd(track: Track, clip: Clip, wanted: number) {
  const after = track.clips.filter((c) => c.start > clip.start).map((c) => c.start);
  const source = clip.peaks?.length // unknown sources set no limit
    ? clip.start - clip.offset + clip.peaks.length / PEAKS_PER_BEAT
    : TOTAL_BEATS;
  const limit = Math.min(TOTAL_BEATS, source, ...after);
  clip.duration = clamp(wanted, clip.start + minLength(clip), limit) - clip.start;
}

interface Press {
  track: Track;
  clip: Clip;
  grip: Grip;
  from: ClipPointer;
  /** Beats between the pointer and the edge being dragged. */
  grab: number;
  /** What moves: each clip, the lane it is on now, its distance from the held one,
      and where it started when the drag began. */
  group: (Item & { clip: Clip; start: number })[];
  /** The same, on the lanes they came from. */
  home: Press["group"];
  /** What the press means if the pointer lifts without having moved. */
  click: () => void;
}

class ClipDrag {
  #press: Press | null = null;
  /** The clip being changed; null until the pointer has really moved. */
  clip = $state<Clip | null>(null);
  grip = $state<Grip>("move");
  /** Why the clip cannot go on the lane under the pointer, if it cannot. */
  blocked = $state("");
  pointer = $state.raw<ClipPointer>({ x: 0, y: 0, beat: 0 });

  /** Selects the clip too. With `add`, that adds it to the selection or takes it out. */
  press(track: Track, clip: Clip, grip: Grip, from: ClipPointer, add: boolean) {
    const had = selection.hasClip(clip);
    if (add || had) selection.addClip(track, clip);
    else selection.selectClip(track, clip);
    const click = () => {
      if (!add) selection.selectClip(track, clip);
      else if (had) selection.dropClip(clip);
    };
    const edge = grip === "end" ? end(clip) : clip.start;
    const group = selection.clips.map(({ track, clip: c }) => {
      const { start, duration } = c;
      return { track, clip: c, start, duration, offset: start - clip.start };
    });
    this.#press = { track, clip, grip, from, grab: from.beat - edge, group, home: group, click };
  }
  /** `over` is the track under the pointer. Snaps to the arrangement's grid, or
      to the tick when snap is off or `fine`. */
  move(to: ClipPointer, over: Track, fine: boolean) {
    const p = this.#press;
    if (!p) return;
    if (!this.clip) {
      const dy = p.grip === "move" ? to.y - p.from.y : 0;
      if (Math.hypot(to.x - p.from.x, dy) < THRESHOLD_PX) return;
      if (p.grip !== "move") selection.selectClip(p.track, p.clip); // trims only this one
      history.begin({ label: p.grip === "move" ? count("Move", p.group.length, "clip") : "Trim clip" });
      this.clip = p.clip;
      this.grip = p.grip;
    }
    this.pointer = to;
    const step = fine || !view.snap ? TICKS_PER_BEAT : 1 / view.snapGrid;
    const wanted = Math.round((to.beat - p.grab) * step) / step;
    if (p.grip === "start") trimStart(p.track, p.clip, wanted);
    else if (p.grip === "end") trimEnd(p.track, p.clip, wanted);
    else this.#moveTo(p, over, wanted);
  }
  #moveTo(p: Press, over: Track, wanted: number) {
    const clips = p.group.map((g) => g.clip);
    this.blocked = "";
    const by = tracks.indexOf(over) - tracks.indexOf(p.track);
    if (by) {
      const next = p.group.map((g) => ({ ...g, track: tracks[tracks.indexOf(g.track) + by] }));
      const why = next.map((g) => laneBlocked(g.track, g.clip)).find(Boolean);
      if (why) this.blocked = why;
      else if (fit(next, wanted, clips) === null) {
        this.blocked = clips.length > 1 ? noRoom(clips.length) : `No room on ${over.name}`;
      } else this.#toLanes(p, next);
    }
    if (this.blocked && clips.length > 1) {
      // All or nothing: they wait where the drag began, not halfway.
      this.#toLanes(p, p.home);
      for (const g of p.home) g.clip.start = g.start;
      return;
    }
    const at = fit(p.group, wanted, clips);
    if (at !== null) for (const g of p.group) g.clip.start = at + g.offset;
  }
  #toLanes(p: Press, next: Press["group"]) {
    if (next.every((g, i) => g.track === p.group[i].track)) return;
    for (const g of p.group) g.track.clips = g.track.clips.filter((c) => c !== g.clip);
    for (const g of next) g.track.clips = [...g.track.clips, g.clip];
    p.group = next;
    p.track = next[0].track; // the held clip is the main one, which comes first
    selection.addClip(p.track, p.clip);
  }
  release() {
    if (this.clip) history.commit();
    else this.#press?.click();
    this.#clear();
  }
  /** Undoes the drag in progress. Returns false if there was none. */
  cancel(): boolean {
    if (!this.clip) return false;
    history.cancel();
    this.#clear();
    return true;
  }
  #clear() {
    this.#press = null;
    this.clip = null;
    this.blocked = "";
  }
}

export const clipDrag = new ClipDrag();
