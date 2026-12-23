/* One-off track edits: add, duplicate, rename, delete and move. */

import { contentsOf } from "./clip-edit";
import { history } from "./history.svelte";
import { PALETTE } from "./palette";
import { revealTrack } from "./reveal";
import { Clip, KIND_LABELS, newClipId, newTrackId, notice, selection, Track, tracks, type TrackKind } from "./state.svelte";

/** The first palette colour that the fewest tracks use. */
function nextColor(): string {
  const uses = (color: string) => tracks.filter((t) => t.color === color).length;
  return PALETTE.reduce((best, c) => (uses(c) < uses(best) ? c : best));
}

/** "Piano" becomes "Piano 2", or the next number that no track has yet. */
function numbered(base: string, from: number): string {
  let n = from;
  while (tracks.some((t) => t.name === `${base} ${n}`)) n++;
  return `${base} ${n}`;
}

function insertBelow(label: string, above: Track, track: Track) {
  history.run({ label }, () => tracks.splice(tracks.indexOf(above) + 1, 0, track));
  selection.selectTrack(track.id);
  revealTrack();
}

/** Adds an empty track below the selected one. */
export function addTrack(kind: TrackKind) {
  const label = KIND_LABELS[kind];
  const init = { id: newTrackId(), name: numbered(label, 1), kind, color: nextColor(), volume: 1, pan: 0 };
  insertBelow(`Add ${label} track`, selection.track, new Track(init));
}

export function duplicateTrack(track: Track) {
  const { kind, color, volume, pan, height, muted, solo, armed } = track;
  const name = numbered(track.name.replace(/ \d+$/, ""), 2);
  const clips = track.clips.map((c) => new Clip(newClipId(), contentsOf(c)));
  const copy = new Track({ id: newTrackId(), name, kind, color, volume, pan }, clips);
  Object.assign(copy, { height, muted, solo, armed });
  insertBelow("Duplicate track", track, copy);
}

export function renameTrack(track: Track, name: string) {
  const wanted = name.trim();
  if (wanted) history.run({ label: "Rename track" }, () => (track.name = wanted));
}

export const deleteTrackBlocked = () => (tracks.length === 1 ? "A project needs at least one track" : undefined);
export function deleteTrack(track: Track) {
  const blocked = deleteTrackBlocked();
  if (blocked) return notice.show(blocked);
  const i = tracks.indexOf(track);
  history.run({ label: "Delete track" }, () => tracks.splice(i, 1));
  selection.reconcile(i);
}

/** Moves a track to `slot`: the gap above the track with that index. */
export function moveTrack(track: Track, slot: number) {
  const from = tracks.indexOf(track);
  const to = slot > from ? slot - 1 : slot;
  if (to === from) return;
  tracks.splice(from, 1);
  tracks.splice(to, 0, track);
}
