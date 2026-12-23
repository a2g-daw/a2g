/* Selecting clips by drawing a box from an empty place in the arrangement.

   A point is { beat, y }: project time, and pixels down from the first lane.
   Neither depends on the scroll, so the box stays put while the view moves. */

import { end } from "./clip-edit";
import { selection, TOTAL_BEATS, tracks, type Track } from "./state.svelte";

interface Point {
  beat: number;
  y: number;
}
interface Pixels {
  x: number;
  y: number;
}
interface Press {
  at: Point;
  px: Pixels;
  /** What was selected already and stays so. */
  base: typeof selection.clips;
  /** Puts the selection back as it was before the press. */
  restore: () => void;
  /** The track that was pressed, or the selected one with Shift. */
  trackId: string;
}

const THRESHOLD_PX = 3; // below this a press is still a click

class ClipMarquee {
  #press: Press | null = null;
  /** The box, once the pointer has really moved. */
  box = $state.raw<{ left: number; right: number; top: number; bottom: number } | null>(null);

  /** A press on an empty place of the lane of `track`, or with null, below them all.
      With `add`, what is selected stays. Without, a lane is selected and all clips are
      let go of at once; below, nothing changes until a box is drawn. */
  press(track: Track | null, at: Point, px: Pixels, add: boolean) {
    const restore = selection.keep();
    if (!add && track) {
      selection.selectTrack(track.id);
      selection.deselectClip();
    }
    this.#press = { at, px, base: add ? selection.clips : [], restore, trackId: selection.track.id };
  }
  /** `bottom` is as far down as the box may reach. */
  move(to: Point, px: Pixels, bottom: number) {
    const p = this.#press;
    if (!p) return;
    if (!this.box) {
      if (Math.hypot(px.x - p.px.x, px.y - p.px.y) < THRESHOLD_PX) return;
      if (!p.base.length) selection.deselectClip();
    }
    const beat = Math.min(TOTAL_BEATS, Math.max(0, to.beat));
    const y = Math.min(bottom, Math.max(0, to.y));
    this.box = {
      left: Math.min(p.at.beat, beat),
      right: Math.max(p.at.beat, beat),
      top: Math.min(p.at.y, y),
      bottom: Math.max(p.at.y, y),
    };
    const kept = new Set(p.base.map((c) => c.clip));
    const next = [...p.base, ...this.#touched().filter((c) => !kept.has(c.clip))];
    const now = selection.clips;
    if (next.length === now.length && next.every((c) => selection.hasClip(c.clip))) return;
    selection.selectTrack(p.trackId); // for when nothing is caught any more
    selection.selectClips(next);
  }
  #touched() {
    const { left, right, top, bottom } = this.box!;
    let y = 0;
    return tracks.flatMap((track) => {
      const from = y;
      y += track.height;
      if (from >= bottom || y <= top) return [];
      return track.clips
        .filter((clip) => clip.start < right && end(clip) > left)
        .sort((a, b) => a.start - b.start)
        .map((clip) => ({ track, clip }));
    });
  }
  release() {
    this.#press = null;
    this.box = null;
  }
  /** Ends the drag in progress as if it never was. Returns false if there was none. */
  cancel(): boolean {
    if (!this.#press || !this.box) return false;
    this.#press.restore();
    this.release();
    return true;
  }
}

export const clipMarquee = new ClipMarquee();
