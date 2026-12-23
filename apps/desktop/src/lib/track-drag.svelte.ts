/* Dragging track headers: up or down to reorder, or by the bottom edge to
   change the height. Each drag is one undo step. */

import { history } from "./history.svelte";
import { DEFAULT_HEIGHT, MAX_HEIGHT, MIN_HEIGHT, type Track } from "./state.svelte";
import { moveTrack } from "./track-edit";

export type TrackGrip = "order" | "height";

const THRESHOLD_PX = { order: 4, height: 1 }; // below this a press is still a click

class TrackDrag {
  #press: { track: Track; grip: TrackGrip; y: number; height: number } | null = null;
  /** The track being dragged; null until the pointer has really moved. */
  track = $state<Track | null>(null);
  grip = $state<TrackGrip>("order");
  /** Where the track would land: the gap above the track with this index. */
  slot = $state(0);

  press(track: Track, grip: TrackGrip, y: number) {
    this.#press = { track, grip, y, height: track.height };
  }
  move(y: number, slot: number) {
    const p = this.#press;
    if (!p) return;
    if (!this.track) {
      if (Math.abs(y - p.y) < THRESHOLD_PX[p.grip]) return;
      history.begin({ label: p.grip === "order" ? "Move track" : "Resize track" });
      this.track = p.track;
      this.grip = p.grip;
    }
    this.slot = slot;
    if (p.grip === "height") {
      p.track.height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(p.height + y - p.y)));
    }
  }
  release() {
    if (this.track) {
      if (this.grip === "order") moveTrack(this.track, this.slot);
      history.commit();
    }
    this.#clear();
  }
  /** Undoes the drag in progress. Returns false if there was none. */
  cancel(): boolean {
    if (!this.track) return false;
    history.cancel();
    this.#clear();
    return true;
  }
  #clear() {
    this.#press = null;
    this.track = null;
  }
}

export const trackDrag = new TrackDrag();

export const resetHeight = (track: Track) =>
  history.run({ label: "Resize track" }, () => (track.height = DEFAULT_HEIGHT));
