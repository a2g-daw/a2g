/* One-off clip edits: split, duplicate, copy, paste, create and delete.
   Clips on a lane never overlap, so everything placed goes through fit().
   Each "...Blocked" says why its command cannot run now, for the toolbar and for
   the message when the shortcut is used anyway. */

import { BEATS_PER_BAR, Clip, clipboard, newClipId, notice, selection, TICKS_PER_BEAT, TOTAL_BEATS, transport } from "./state.svelte";
import type { ClipInit, Note, Track } from "./state.svelte";
import { history } from "./history.svelte";

const TICK = 1 / TICKS_PER_BEAT;
const NEW_CLIP_BEATS = 4 * BEATS_PER_BAR;

export const end = (clip: { start: number; duration: number }) => clip.start + clip.duration;
export const toTick = (beats: number) => Math.round(beats * TICKS_PER_BEAT) / TICKS_PER_BEAT;

/** The free stretches of a lane, in order, ignoring the clip `except`. */
function gaps(track: Track, except?: Clip): { from: number; to: number }[] {
  const taken = track.clips.filter((c) => c !== except).sort((a, b) => a.start - b.start);
  const froms = [0, ...taken.map(end)];
  const tos = [...taken.map((c) => c.start), TOTAL_BEATS];
  return froms.map((from, i) => ({ from, to: tos[i] }));
}

/** The start nearest to `wanted` where `duration` beats are free, or null. */
export function fit(track: Track, duration: number, wanted: number, except?: Clip): number | null {
  const starts = gaps(track, except)
    .filter((g) => g.to - g.from >= duration - 1e-6)
    .map((g) => Math.max(g.from, Math.min(g.to - duration, wanted)));
  if (!starts.length) return null;
  const off = (start: number) => Math.abs(start - wanted);
  return starts.reduce((best, s) => (off(s) < off(best) ? s : best));
}

/** Audio only plays on audio tracks, and notes only on the other two kinds. */
export const accepts = (track: Track, clip: { notes?: unknown }) =>
  (track.kind === "audio") === (clip.notes === undefined);

export const refusal = (clip: { notes?: unknown }) =>
  clip.notes ? "Note clips need a MIDI or instrument track" : "Audio clips need an audio track";

export const contentsOf = ({ name, source, start, duration, offset, notes }: Clip): ClipInit => ({
  name,
  source,
  start,
  duration,
  offset,
  notes,
});

function placeBlocked(track: Track, init: ClipInit): string | undefined {
  if (!accepts(track, init)) return refusal(init);
  if (fit(track, init.duration, 0) === null) return `No room on ${track.name} for ${init.name}`;
}
/** Adds a copy of `init` near `wanted` and selects it. */
function place(label: string, track: Track, init: ClipInit, wanted: number) {
  const start = fit(track, init.duration, wanted);
  if (start === null) return;
  const clip = new Clip(newClipId(), { ...init, start });
  history.run({ label }, () => (track.clips = [...track.clips, clip]));
  selection.selectClip(track, clip);
}

export function splitBlocked(): string | undefined {
  const { clip } = selection;
  if (!clip) return "Select a clip to split";
  const at = toTick(transport.position) - clip.start;
  if (at < TICK || at > clip.duration - TICK) return "Move the playhead inside the selected clip to split it";
}
/** Cuts the selected clip in two at the playhead and selects the later part. */
export function splitClip() {
  const blocked = splitBlocked();
  const { clip, track } = selection;
  if (blocked || !clip) return notice.show(blocked ?? "");
  const at = toTick(transport.position) - clip.start;
  // A note across the cut becomes two notes, one on each side.
  const left: Note[] = [];
  const right: Note[] = [];
  for (const n of clip.notes ?? []) {
    const before = at - n.start;
    if (before < TICK) right.push({ ...n, start: Math.max(0, -before) });
    else if (n.duration - before < TICK) left.push(n);
    else {
      left.push({ ...n, duration: before });
      right.push({ ...n, start: 0, duration: n.duration - before });
    }
  }
  const later = new Clip(newClipId(), {
    ...contentsOf(clip),
    start: clip.start + at,
    duration: clip.duration - at,
    offset: clip.peaks ? clip.offset + at : 0,
    notes: clip.notes && right,
  });
  history.run({ label: "Split clip" }, () => {
    clip.duration = at;
    if (clip.notes) clip.notes = left;
    track.clips = track.clips.flatMap((c) => (c === clip ? [c, later] : [c]));
  });
  selection.selectClip(track, later);
}

export function duplicateBlocked(): string | undefined {
  const { clip, track } = selection;
  return clip ? placeBlocked(track, contentsOf(clip)) : "Select a clip to duplicate";
}
export function duplicateClip() {
  const blocked = duplicateBlocked();
  const { clip, track } = selection;
  if (blocked || !clip) return notice.show(blocked ?? "");
  place("Duplicate clip", track, contentsOf(clip), end(clip));
}

export const copyBlocked = () => (selection.clip ? undefined : "Select a clip to copy");
export function copyClip() {
  const { clip } = selection;
  if (!clip) return notice.show(copyBlocked() ?? "");
  clipboard.clip = contentsOf(clip); // note arrays never change in place
  notice.show(`Copied ${clip.name}`);
}
export const pasteBlocked = () =>
  clipboard.clip ? placeBlocked(selection.track, clipboard.clip) : "No clip copied yet";
/** Pastes onto the selected track, at the playhead or the nearest gap to it. */
export function pasteClip() {
  const blocked = pasteBlocked();
  if (blocked || !clipboard.clip) return notice.show(blocked ?? "");
  place("Paste clip", selection.track, clipboard.clip, toTick(transport.position));
}

export const deleteBlocked = () => (selection.clip ? undefined : "Select a clip to delete");
export function deleteClip() {
  history.run({ label: "Delete clip" }, () => selection.removeClip());
}

/** Creates an empty clip in the gap at `beat`: four bars from the start of
    that bar, moved or shortened as needed to stay inside the gap. */
export function createClip(track: Track, beat: number) {
  if (track.kind === "audio") return notice.show("Empty clips can only go on MIDI and instrument tracks");
  const gap = gaps(track).find((g) => beat >= g.from && beat < g.to);
  if (!gap) return;
  const duration = Math.min(NEW_CLIP_BEATS, gap.to - gap.from);
  const bar = Math.floor(beat / BEATS_PER_BAR) * BEATS_PER_BAR;
  const start = Math.max(gap.from, Math.min(gap.to - duration, bar));
  const init = { name: track.name, start, duration, notes: [] };
  const clip = new Clip(newClipId(), init);
  history.run({ label: "Create clip" }, () => (track.clips = [...track.clips, clip]));
  selection.selectClip(track, clip);
}
