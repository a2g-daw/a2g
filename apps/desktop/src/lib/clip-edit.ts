/* One-off clip edits: split, nudge, duplicate, cut, copy, paste, create and delete.
   Clips on a lane never overlap, so everything placed goes through fit().
   Several clips keep their distances, in time and in tracks.
   Each "...Blocked" says why its command cannot run now, for the toolbar and for
   the message when the shortcut is used anyway. */

import { BEATS_PER_BAR, Clip, clipboard, GRIDS, newClipId, notice, selection, TICKS_PER_BEAT, TOTAL_BEATS, tracks, transport, view } from "./state.svelte";
import type { ClipInit, Note, Track } from "./state.svelte";
import { history } from "./history.svelte";
import { count } from "./note-drag.svelte";

const TICK = 1 / TICKS_PER_BEAT;
const NEW_CLIP_BEATS = 4 * BEATS_PER_BAR;

export const end = (clip: { start: number; duration: number }) => clip.start + clip.duration;
export const toTick = (beats: number) => Math.round(beats * TICKS_PER_BEAT) / TICKS_PER_BEAT;

/** The free stretches of a lane, in order, ignoring the clips in `except`. */
function gaps(track: Track, except: Clip[] = []): { from: number; to: number }[] {
  const taken = track.clips.filter((c) => !except.includes(c)).sort((a, b) => a.start - b.start);
  const froms = [0, ...taken.map(end)];
  const tos = [...taken.map((c) => c.start), TOTAL_BEATS];
  return froms.map((from, i) => ({ from, to: tos[i] }));
}

/** Beats of free space right before (-1) or after (1) a clip, ignoring the clips in `except`. */
export function roomBeside(track: Track, clip: Clip, side: number, except: Clip[] = []): number {
  const others = track.clips.filter((c) => c !== clip && !except.includes(c));
  if (side > 0) return Math.min(TOTAL_BEATS, ...others.filter((c) => c.start > clip.start).map((c) => c.start)) - end(clip);
  return clip.start - Math.max(0, ...others.filter((c) => c.start < clip.start).map(end));
}

/** A clip to be placed, `offset` beats after the point where its group goes. */
export interface Item {
  track: Track;
  offset: number;
  duration: number;
}
/** The point nearest to `wanted` where every item lands in free space, or null. */
export function fit(items: Item[], wanted: number, except?: Clip[]): number | null {
  const free = items
    .map(({ track, offset, duration }) =>
      gaps(track, except).map((g) => ({ from: g.from - offset, to: g.to - duration - offset })),
    )
    // What is free for each of two items is free for both where it overlaps.
    .reduce((a, b) =>
      a.flatMap((x) => b.map((y) => ({ from: Math.max(x.from, y.from), to: Math.min(x.to, y.to) }))).filter(roomy),
    )
    .filter(roomy)
    .map((r) => Math.max(r.from, Math.min(r.to, wanted)));
  if (!free.length) return null;
  const off = (at: number) => Math.abs(at - wanted);
  return free.reduce((best, at) => (off(at) < off(best) ? at : best));
}
const roomy = (r: { from: number; to: number }) => r.to >= r.from - 1e-6;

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

/** Copies to be placed. A track is missing if it would be past the first or last. */
type Copies = { track: Track | undefined; init: ClipInit }[];
const itemsOf = (copies: Copies): Item[] =>
  copies.map(({ track, init }) => ({ track: track!, offset: init.start, duration: init.duration }));

/** Why one of these cannot be on its track, whatever else is there. */
export function laneBlocked(track: Track | undefined, clip: { name: string; notes?: unknown }): string | undefined {
  if (!track) return `No track there for ${clip.name}`;
  if (!accepts(track, clip)) return refusal(clip);
}
export const noRoom = (n: number) => `No room there for ${n} clips`;

function placeBlocked(copies: Copies): string | undefined {
  for (const { track, init } of copies) {
    const why = laneBlocked(track, init);
    if (why) return why;
  }
  if (fit(itemsOf(copies), 0) !== null) return;
  const [{ track, init }] = copies;
  return copies.length === 1 ? `No room on ${track!.name} for ${init.name}` : noRoom(copies.length);
}
/** Adds the copies as near to `wanted` as they fit, and selects them. */
function place(verb: string, copies: Copies, wanted: number) {
  const at = fit(itemsOf(copies), wanted);
  if (at === null) return;
  const added = copies.map(({ track, init }) => ({
    track: track!,
    clip: new Clip(newClipId(), { ...init, start: at + init.start }),
  }));
  history.run({ label: count(verb, added.length, "clip") }, () => {
    for (const { track, clip } of added) track.clips = [...track.clips, clip];
  });
  selection.selectClips(added);
}

/** The selected clips' contents, with starts counted from the earliest one. */
function selected() {
  const list = selection.clips;
  const from = Math.min(...list.map(({ clip }) => clip.start));
  return list.map(({ track, clip }) => ({ track, init: { ...contentsOf(clip), start: clip.start - from } }));
}
/** For the commands that need clips to be selected. */
export const clipsBlocked = (verb: string) => (selection.clip ? undefined : `Select a clip to ${verb}`);

/** The selected clips that the playhead is inside of. */
export const splittable = () =>
  selection.clips.filter(({ clip }) => {
    const at = toTick(transport.position) - clip.start;
    return at >= TICK && at <= clip.duration - TICK;
  });
export function splitBlocked(): string | undefined {
  if (!selection.clip) return clipsBlocked("split");
  if (splittable().length) return;
  const which = selection.clips.length > 1 ? "a selected clip" : "the selected clip";
  return `Move the playhead inside ${which} to split it`;
}
/** Cuts every selected clip under the playhead in two there, and selects the later parts. */
export function splitClips() {
  const blocked = splitBlocked();
  if (blocked) return notice.show(blocked);
  const list = splittable();
  history.run({ label: count("Split", list.length, "clip") }, () =>
    selection.selectClips(list.map(({ track, clip }) => ({ track, clip: cut(track, clip) }))),
  );
}
/** Cuts one clip in two at the playhead and returns the later part. */
function cut(track: Track, clip: Clip): Clip {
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
  clip.duration = at;
  if (clip.notes) clip.notes = left;
  track.clips = track.clips.flatMap((c) => (c === clip ? [c, later] : [c]));
  return later;
}

type Placed = { track: Track; clip: Clip }[];
/** Takes clips off their tracks and puts them on others. The first is the main one. */
export function toLanes(from: Placed, to: Placed) {
  for (const { track, clip } of from) track.clips = track.clips.filter((c) => c !== clip);
  for (const { track, clip } of to) track.clips = [...track.clips, clip];
  selection.addClip(to[0].track, to[0].clip);
}

/** Moves the selected clips one grid step to a side, less if something is in the way. */
export function nudgeClips(side: number, control: string) {
  const list = selection.clips;
  if (!list.length) return notice.show(clipsBlocked("move") ?? "");
  const clips = list.map((c) => c.clip);
  const step = view.snap ? view.snapGrid : GRIDS[GRIDS.length - 1].beats;
  const by = Math.min(step, ...list.map(({ track, clip }) => roomBeside(track, clip, side, clips)));
  if (by < 1e-6) return notice.show(`No room to the ${side < 0 ? "left" : "right"}`);
  history.run({ label: count("Move", clips.length, "clip"), control }, () => {
    for (const clip of clips) clip.start += side * by;
  });
}
/** Moves the selected clips one track up or down, at the same time, or not at all. */
export function nudgeLanes(by: number, control: string) {
  const list = selection.clips;
  const clips = list.map((c) => c.clip);
  const next = list.map(({ track, clip }) => ({ track: tracks[tracks.indexOf(track) + by], clip }));
  const why = next.map(({ track, clip }) => laneBlocked(track, clip)).find(Boolean);
  if (why) return notice.show(why);
  const taken = next.some(({ track, clip }) =>
    track.clips.some((c) => !clips.includes(c) && c.start < end(clip) - 1e-6 && end(c) > clip.start + 1e-6),
  );
  if (taken) {
    const [{ track, clip }] = next;
    return notice.show(clips.length > 1 ? noRoom(clips.length) : `No room on ${track.name} for ${clip.name}`);
  }
  history.run({ label: count("Move", clips.length, "clip"), control }, () => toLanes(list, next));
}

export const selectAllClipsBlocked = () =>
  tracks.some((t) => t.clips.length) ? undefined : "There are no clips to select";
/** The main clip stays the main one, or else it is one on the selected track if possible. */
export function selectAllClips() {
  const blocked = selectAllClipsBlocked();
  if (blocked) return notice.show(blocked);
  const main = selection.clip ?? selection.track.clips[0];
  const all = tracks.flatMap((track) => track.clips.map((clip) => ({ track, clip })));
  selection.selectClips(all.sort((a, b) => Number(b.clip === main) - Number(a.clip === main)));
}

export const duplicateBlocked = () => clipsBlocked("duplicate") ?? placeBlocked(selected());
/** Repeats the selected clips straight after the last of them. */
export function duplicateClips() {
  const blocked = duplicateBlocked();
  if (blocked) return notice.show(blocked);
  place("Duplicate", selected(), Math.max(...selection.clips.map(({ clip }) => end(clip))));
}

export function copyClips(verb = "Copied") {
  const blocked = clipsBlocked("copy");
  if (blocked) return notice.show(blocked);
  const list = selected();
  const lane = (track: Track) => tracks.indexOf(track) - tracks.indexOf(selection.track);
  clipboard.clips = list.map(({ track, init }) => ({ ...init, lane: lane(track) })); // note arrays never change in place
  notice.show(list.length === 1 ? `${verb} ${list[0].init.name}` : count(verb, list.length, "clip"));
}
export function cutClips() {
  const blocked = clipsBlocked("cut");
  if (blocked) return notice.show(blocked);
  copyClips("Cut");
  deleteClips("Cut");
}

/** The main clip goes on the selected track, and the others as far from it as they were. */
const pasted = (): Copies =>
  clipboard.clips.map(({ lane, ...init }) => ({ track: tracks[tracks.indexOf(selection.track) + lane], init }));
export const pasteBlocked = () => (clipboard.clips.length ? placeBlocked(pasted()) : "No clip copied yet");
/** Pastes with the earliest clip at the playhead, or as near to it as they all fit. */
export function pasteClips() {
  const blocked = pasteBlocked();
  if (blocked) return notice.show(blocked);
  place("Paste", pasted(), toTick(transport.position));
}

export function deleteClips(verb = "Delete") {
  history.run({ label: count(verb, selection.clips.length, "clip") }, () => selection.removeClips());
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
