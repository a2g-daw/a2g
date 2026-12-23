/* Adding, renaming and deleting timeline markers. */

import { toTick } from "./clip-edit";
import { history } from "./history.svelte";
import { notice, timeline, transport, type Marker } from "./state.svelte";

/** Adds a marker at the playhead, numbered one above the highest so far. */
export function addMarker() {
  const beat = toTick(transport.position);
  const here = timeline.markers.find((m) => m.beat === beat);
  if (here) return notice.show(`Marker ${here.number} is already here`);
  const number = Math.max(0, ...timeline.markers.map((m) => m.number)) + 1;
  history.run({ label: "Add marker" }, () => {
    timeline.markers = [...timeline.markers, { number, beat }];
  });
}

/** Without a name, a marker shows its number again. */
export function renameMarker(marker: Marker, name: string) {
  const wanted = name.trim() || undefined;
  if (wanted === marker.name) return;
  history.run({ label: "Rename marker" }, () => {
    timeline.markers = timeline.markers.map((m) => (m === marker ? { ...m, name: wanted } : m));
  });
}

export function deleteMarker(marker: Marker) {
  history.run({ label: "Delete marker" }, () => {
    timeline.markers = timeline.markers.filter((m) => m !== marker);
  });
}
