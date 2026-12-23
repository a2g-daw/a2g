/* Moving a timeline marker with the pointer. */

import { history } from "./history.svelte";
import { TICKS_PER_BEAT, timeline, TOTAL_BEATS, type Marker } from "./state.svelte";

const THRESHOLD_PX = 3; // below this a press is still a click

class MarkerDrag {
  /** `x` is in client pixels, `grab` the beats between the pointer and the marker. */
  #press: { marker: Marker; home: readonly Marker[]; x: number; grab: number } | null = null;
  /** The number of the marker being moved. */
  number = $state<number | null>(null);
  /** Whether the last press became a drag, in which case the click after it means nothing. */
  moved = false;

  press(marker: Marker, x: number, beat: number) {
    this.moved = false;
    this.#press = { marker, home: timeline.markers, x, grab: beat - marker.beat };
  }
  /** Snaps to `step` beats, or to the tick if that is 0. */
  move(x: number, beat: number, step: number) {
    const p = this.#press;
    if (!p) return;
    if (!this.moved) {
      if (Math.abs(x - p.x) < THRESHOLD_PX) return;
      this.moved = true;
      this.number = p.marker.number;
      history.begin({ label: "Move marker" });
    }
    const unit = step || 1 / TICKS_PER_BEAT;
    const at = Math.min(TOTAL_BEATS, Math.max(0, Math.round((beat - p.grab) / unit) * unit));
    // A place holds only one marker, so on top of another it waits where it was last.
    if (p.home.some((m) => m !== p.marker && m.beat === at)) return;
    timeline.markers =
      at === p.marker.beat ? p.home : p.home.map((m) => (m === p.marker ? { ...m, beat: at } : m));
  }
  release() {
    if (this.number !== null) history.commit();
    this.#clear();
  }
  /** Undoes the drag in progress. Returns false if there was none. */
  cancel(): boolean {
    if (this.number === null) return false;
    history.cancel();
    this.#clear();
    return true;
  }
  #clear() {
    this.#press = null;
    this.number = null;
  }
}

export const markerDrag = new MarkerDrag();
