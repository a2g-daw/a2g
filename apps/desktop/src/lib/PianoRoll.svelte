<script lang="ts">
  import { flushSync, untrack } from "svelte";
  import { AutoScroll, EDGE_PX, pull } from "./auto-scroll";
  import { isBlackKey, noteName, pitchName } from "./format";
  import { history } from "./history.svelte";
  import Icon from "./Icon.svelte";
  import { addNote, HIGH, LOW, noteDrag, type NoteGrip, type Point } from "./note-drag.svelte";
  import Ruler from "./Ruler.svelte";
  import { BEATS_PER_BAR, notice, rollPlace, selection, TOTAL_BEATS, transport, view } from "./state.svelte";

  const KEYS_W = 64;
  const RULER_H = 24;
  const VELOCITY_H = 48;
  const MAX_PPB = 320; // a 1/32 note is 40px wide
  const FIT_PX = 12; // space beside a clip that fills the view
  const MIN_ROW = 8;
  const MAX_ROW = 32;
  const pitches = Array.from({ length: HIGH - LOW + 1 }, (_, i) => HIGH - i);

  let scroller = $state<HTMLDivElement>();
  let grid = $state<HTMLDivElement>();
  let viewW = $state(0);
  let viewH = $state(0);
  let rulerDrag = $state(false);
  const pageW = $derived(viewW - KEYS_W); // the visible part of the grid
  const pageH = $derived(viewH - RULER_H - VELOCITY_H);

  /* Zoomed right out, the project fills the panel and never leaves a gap.
     Quarter-pixel beats and whole-pixel rows keep the lines crisp; `view`
     holds the unrounded values, so small wheel steps still add up. */
  const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
  const quarter = (v: number) => Math.floor(v * 4) / 4;
  const minPpb = $derived(clamp(quarter(pageW / TOTAL_BEATS), 6, MAX_PPB));
  const minRow = $derived(clamp(Math.ceil(pageH / pitches.length), MIN_ROW, MAX_ROW));
  const ppb = $derived(quarter(clamp(view.ppb, minPpb, MAX_PPB)));
  const rowH = $derived(Math.round(clamp(view.rowH, minRow, MAX_ROW)));

  export type Axis = "time" | "pitch";
  export function limits(axis: Axis) {
    return axis === "time"
      ? { atMin: ppb === minPpb, atMax: ppb === MAX_PPB }
      : { atMin: rowH === minRow, atMax: rowH === MAX_ROW };
  }

  /* What the last zoom held in place. The browser rounds scroll offsets, so a
     run of wheel steps reuses the exact spot instead of drifting off it. */
  let pinned: { axis: Axis; anchor: number; spot: number; scroll: number } | null = null;

  /** Zooms while the content `anchor` pixels into the visible grid stays put.
      Without one, that is the playhead if it is in view, or else the middle. */
  export function zoom(axis: Axis, factor: number, anchor?: number) {
    if (!scroller) return;
    const time = axis === "time";
    const side = time ? "scrollLeft" : "scrollTop";
    if (anchor === undefined) {
      const playhead = transport.position * ppb - scroller.scrollLeft;
      if (!time) anchor = pageH / 2;
      else anchor = playhead >= 0 && playhead <= pageW ? playhead : pageW / 2;
    }
    const scroll = scroller[side];
    const held = pinned?.axis === axis && pinned.anchor === anchor && pinned.scroll === scroll;
    const spot = held ? pinned!.spot : (scroll + anchor) / (time ? ppb : rowH);

    if (time) view.ppb = clamp(clamp(view.ppb, minPpb, MAX_PPB) * factor, minPpb, MAX_PPB);
    else view.rowH = clamp(clamp(view.rowH, minRow, MAX_ROW) * factor, minRow, MAX_ROW);
    flushSync(); // the content needs its new size before it can scroll there
    scroller[side] = spot * (time ? ppb : rowH) - anchor;
    pinned = { axis, anchor, spot, scroll: scroller[side] };
    rememberScroll(true);
    follow();
  }
  /** Fills the view with the selected clip, or the track's first one. Rows
      only change if its notes would not all fit. */
  export function fitClip() {
    const clip = selection.clip ?? track.clips[0];
    if (!scroller || !clip) return notice.show("There is no clip on this track to fit");
    view.ppb = clamp((pageW - 2 * FIT_PX) / clip.duration, minPpb, MAX_PPB);
    const p = clip.audibleNotes.map((n) => n.pitch);
    const high = Math.max(...p);
    const low = Math.min(...p);
    // One spare row above and below.
    if (p.length) view.rowH = clamp(Math.min(rowH, Math.floor(pageH / (high - low + 3))), minRow, MAX_ROW);
    flushSync();
    scroller.scrollLeft = (clip.start + clip.duration / 2) * ppb - pageW / 2;
    if (p.length) scroller.scrollTop = (HIGH - (high + low) / 2 + 0.5) * rowH - pageH / 2;
    rememberScroll(true);
    follow();
  }
  /* As in the arrangement: `view` follows only when the pixels change. */
  let seen = { left: 0, top: 0 };
  function rememberScroll(moved = false) {
    if (!scroller) return;
    // Some browsers scroll a little past the start and spring back.
    const left = Math.max(0, scroller.scrollLeft);
    const top = Math.max(0, scroller.scrollTop);
    if (moved || left !== seen.left) view.rollLeft = left / ppb;
    if (moved || top !== seen.top) view.rollTop = HIGH - top / rowH;
    seen = { left, top };
  }
  function wheel(e: WheelEvent) {
    if ((!e.ctrlKey && !e.metaKey) || !scroller) return;
    e.preventDefault();
    const box = scroller.getBoundingClientRect();
    // With Shift held, macOS reports a vertical wheel as horizontal.
    const factor = Math.exp(-(e.deltaY || e.deltaX) * 0.005);
    if (e.shiftKey) zoom("pitch", factor, clamp(e.clientY - box.top - RULER_H, 0, pageH));
    else zoom("time", factor, clamp(e.clientX - box.left - KEYS_W, 0, pageW));
  }

  /* One octave of row shading; it repeats because the top row is a C. */
  const octave = $derived(
    Array.from({ length: 12 }, (_, i) => {
      const pitch = HIGH - i;
      const fill = isBlackKey(pitch) ? "var(--row-black)" : "transparent";
      const line = pitch % 12 === 0 ? "var(--edge)" : "#26282b";
      const y = i * rowH;
      return `${fill} ${y}px ${y + rowH - 1}px, ${line} ${y + rowH - 1}px ${y + rowH}px`;
    }).join(", "),
  );
  // Grid lines closer than this turn to mush, so show every other one instead.
  const MIN_LINE_GAP = 6;
  const lineStep = $derived.by(() => {
    let step = view.grid;
    while (step * ppb < MIN_LINE_GAP) step *= 2;
    return step;
  });

  const track = $derived(selection.track);
  const notes = $derived(
    track.clips.flatMap((c) =>
      c.audibleNotes.map((n) => ({
        ...n,
        start: c.start + n.start,
        selected: selection.noteIds.has(n.id),
      })),
    ),
  );

  const ready = $derived(viewW > 0 && viewH > 0);

  // An opened file says where to look. Otherwise, bring the selected clip (or the track's first one) into view. Clips picked
  // inside the piano roll are in view already, so those leave the scroll alone.
  let placed: HTMLElement | undefined;
  $effect(() => {
    if (!scroller || !ready) return;
    const place = rollPlace.next;
    const clip = selection.clip ?? track.clips[0];
    if (placed === scroller && untrack(() => selection.scope) === "notes") return;
    placed = scroller;
    if (place && !place.used) {
      place.used = true;
      untrack(() => {
        scroller!.scrollTop = (HIGH - place.topPitch) * rowH;
        scroller!.scrollLeft = place.left * ppb;
        seen = { left: scroller!.scrollLeft, top: scroller!.scrollTop };
      });
      return;
    }
    const inClip = untrack(() => clip?.notes) ?? []; // edits must not scroll
    if (!inClip.length) return untrack(() => rememberScroll(true));
    const p = inClip.map((n) => n.pitch);
    const middle = (Math.min(...p) + Math.max(...p)) / 2;
    // Follows the selection only: not zoom, resizing or a clip being dragged.
    untrack(() => {
      scroller!.scrollTop = (HIGH - middle + 0.5) * rowH - pageH / 2;
      scroller!.scrollLeft = clip.start * ppb;
      rememberScroll(true);
    });
  });

  $effect(() => {
    if (!scroller || !transport.playing || transport.scrubbing || rulerDrag || history.busy) return;
    const x = transport.position * ppb;
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + pageW) scroller.scrollLeft = x;
  });

  type GridEvent = PointerEvent & { currentTarget: HTMLElement };
  // Measured every time, so scrolling and zooming mid-drag are harmless.
  function pointAt(x: number, y: number): Point {
    const box = grid!.getBoundingClientRect();
    return { beat: (x - box.left) / ppb, row: (y - box.top) / rowH };
  }

  /* The pointer during a grid drag. It is remembered because the content can
     move under a pointer that is standing still. */
  let pointer: { x: number; y: number; shift: boolean; fromX: number; fromY: number } | null = null;
  let overNote = false;

  function gridDown(e: GridEvent) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const target = e.target as HTMLElement;
    const id = target.closest<HTMLElement>(".note")?.dataset.id;
    const grip = (target.dataset.grip ?? "move") as NoteGrip;
    overNote = id !== undefined;
    const hit = overNote ? { id: Number(id), grip } : null;
    const { clientX: x, clientY: y, shiftKey: shift } = e;
    noteDrag.press(pointAt(x, y), { x, y }, hit, shift);
    pointer = { x, y, shift, fromX: x, fromY: y };
    auto.start();
  }
  function gridMove(e: GridEvent) {
    if (!pointer || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    pointer = { ...pointer, x: e.clientX, y: e.clientY, shift: e.shiftKey };
    noteDrag.move(pointAt(pointer.x, pointer.y), pointer, pointer.shift);
  }
  /** Brings a drag up to date after the content moved under the pointer. */
  function follow() {
    if (pointer && noteDrag.reach) {
      noteDrag.move(pointAt(pointer.x, pointer.y), pointer, pointer.shift);
    }
  }
  function endDrag() {
    noteDrag.release();
    pointer = null;
    auto.stop();
  }

  const auto = new AutoScroll(
    () => {
      const reach = noteDrag.reach;
      if (!pointer || !scroller || !reach) return { x: 0, y: 0 };
      const box = scroller.getBoundingClientRect();
      const left = box.left + KEYS_W;
      const top = box.top + RULER_H;
      const x = pull(pointer.x, pointer.fromX, left, left + pageW);
      const y = reach.pitch ? pull(pointer.y, pointer.fromY, top, top + pageH) : 0;
      // Notes cannot leave their clip, so there is no point scrolling past it.
      const { scrollLeft } = scroller;
      const done =
        x < 0
          ? scrollLeft <= reach.from * ppb - EDGE_PX
          : scrollLeft >= reach.to * ppb - pageW + EDGE_PX;
      return { x: done ? 0 : x, y };
    },
    (dx, dy) => {
      scroller?.scrollBy(dx, dy);
      follow();
    },
  );
  $effect(() => () => auto.stop());

  const REACH_PX = 6;
  const velocityAt = (e: GridEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return ((box.bottom - e.clientY) / box.height) * 127;
  };
  function velocityDown(e: GridEvent) {
    if (e.button !== 0) return;
    const { beat } = pointAt(e.clientX, e.clientY);
    const value = velocityAt(e);
    // The nearest stem wins, or else a note sounding above the pointer. Chord
    // notes share a stem position: prefer a selected one, then the closest top.
    const far = (n: (typeof notes)[number]) => Math.abs(n.start - beat) * ppb;
    const near = notes.filter((n) => far(n) <= REACH_PX);
    const under = near.length
      ? near
      : notes.filter((n) => beat >= n.start && beat < n.start + n.duration);
    const [hit] = [...under].sort(
      (a, b) =>
        Math.round(far(a) - far(b)) ||
        Number(b.selected) - Number(a.selected) ||
        Math.abs(a.velocity - value) - Math.abs(b.velocity - value),
    );
    if (!hit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    noteDrag.pressVelocity(hit.id, value);
  }
  function velocityMove(e: GridEvent) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) noteDrag.moveVelocity(velocityAt(e));
  }
  // If the roll closes mid-drag, keep what was done and close the undo step.
  $effect(() => endDrag);
</script>

{#snippet marquee(a: Point, b: Point)}
  <div
    class="marquee"
    style="left:{Math.min(a.beat, b.beat) * ppb}px; top:{Math.min(a.row, b.row) * rowH}px;
           width:{Math.abs(a.beat - b.beat) * ppb}px; height:{Math.abs(a.row - b.row) * rowH}px"
  ></div>
{/snippet}

{#if track.kind === "audio"}
  <div class="empty">
    <Icon name="midi" size={24} />
    <p><b>{track.name} is an audio track</b></p>
    <p>Select a MIDI or instrument track to see its notes here.</p>
  </div>
{:else}
  <div
    class="roll"
    bind:this={scroller}
    bind:clientWidth={viewW}
    bind:clientHeight={viewH}
    onwheel={wheel}
    onscroll={() => {
      rememberScroll();
      follow();
    }}
    style="--c:{track.color}; --beat:{ppb}px; --bar:{ppb * BEATS_PER_BAR}px;
           --step:{ppb * lineStep}px; --row:{rowH}px;
           --keys:{KEYS_W}px; --ruler:{RULER_H}px; --velocity:{VELOCITY_H}px"
  >
    <div class="inner" style="width:{KEYS_W + TOTAL_BEATS * ppb}px">
      <div class="top">
        <div class="corner"></div>
        <Ruler {ppb} step={view.grid} scroller={() => scroller} inset={KEYS_W} compact bind:dragging={rulerDrag} />
      </div>

      <div class="body" style="height:{pitches.length * rowH}px">
        <div class="keys" aria-hidden="true">
          {#each pitches as p (p)}
            <div
              class={["key", { black: isBlackKey(p), c: p % 12 === 0, f: p % 12 === 5 }]}
            >
              {#if p % 12 === 0}<b>{pitchName(p)}</b>
              {:else if !isBlackKey(p) && rowH >= 11}{noteName(p)}{/if}
            </div>
          {/each}
        </div>
        <div
          bind:this={grid}
          class="grid"
          style="background-image:repeating-linear-gradient({octave})"
          role="group"
          aria-label="Notes of {track.name}"
          onpointerdown={gridDown}
          onpointermove={gridMove}
          onlostpointercapture={endDrag}
          ondblclick={(e) => !overNote && addNote(pointAt(e.clientX, e.clientY))}
        >
          {#each track.clips as c (c.id)}
            <div
              class={["region", { selected: c.id === selection.clipId }]}
              style="left:{c.start * ppb}px; width:{c.duration * ppb}px"
            ></div>
          {/each}
          <div class="beats"></div>
          {#each notes as n (n.id)}
            <div
              class={["note", { selected: n.selected }]}
              data-id={n.id}
              style="left:{n.start * ppb}px; width:{n.duration * ppb - 1}px;
                     top:{(HIGH - n.pitch) * rowH}px; height:{rowH - 1}px;
                     --v:{Math.round(45 + (n.velocity / 127) * 55)}%"
            >
              {#if n.duration * ppb > 30 && rowH >= 12}
                <span class="tag">{pitchName(n.pitch)}</span>
              {/if}
              <span class="grip start" data-grip="start"></span>
              <span class="grip end" data-grip="end"></span>
            </div>
          {/each}
          {#if noteDrag.marquee}
            {@render marquee(noteDrag.marquee.from, noteDrag.marquee.to)}
          {/if}
        </div>
      </div>

      <div class="velocity">
        <div class="vlabel">Velocity</div>
        <div
          class="stems"
          role="group"
          aria-label="Note velocities"
          onpointerdown={velocityDown}
          onpointermove={velocityMove}
          onlostpointercapture={() => noteDrag.release()}
        >
          {#each notes as n (n.id)}
            <i
              class={{ selected: n.selected }}
              style="left:{n.start * ppb}px; height:{(n.velocity / 127) * 100}%"
            ></i>
          {/each}
        </div>
      </div>

      <div class="playhead" style="transform:translateX({transport.position * ppb}px)"></div>
    </div>
  </div>
{/if}

<style>
  .empty {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    background: var(--canvas);
    color: var(--text-faint);
  }
  .empty p {
    margin: 0;
  }
  .empty b {
    font-size: var(--fs-title);
    font-weight: 600;
    color: var(--text-dim);
  }
  .roll {
    --row-black: #151618;
    height: 100%;
    overflow: auto;
    background: #1c1d20;
  }
  .inner {
    position: relative;
    overflow: clip;
  }
  .top {
    position: sticky;
    top: 0;
    z-index: 4;
    display: flex;
    height: var(--ruler);
    border-bottom: 1px solid var(--line);
  }
  .corner,
  .keys,
  .vlabel {
    position: sticky;
    left: 0;
    z-index: 3;
    width: var(--keys);
    flex: none;
    border-right: 1px solid var(--line);
    background: var(--panel);
  }
  .body {
    display: flex;
  }

  /* Keys share the grid's equal rows; black keys sit on a white bed. */
  .key {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    height: var(--row);
    padding-right: 6px;
    background: #d5d7da;
    color: #63666c;
    font-size: min(var(--fs-micro), var(--row));
    line-height: 1;
  }
  .key b {
    color: #17181a;
    font-weight: 700;
  }
  .key.c,
  .key.f {
    border-bottom: 1px solid #8d9096;
  }
  .key.black {
    background: linear-gradient(#8d9096, #8d9096) 0 50% / 100% 1px no-repeat #d5d7da;
  }
  .key.black::before {
    content: "";
    position: absolute;
    inset: 0 38% 0 0;
    background: linear-gradient(to right, #26282b, #17181a 88%, #3a3c40);
    border-radius: 0 2px 2px 0;
  }

  .grid {
    position: relative;
    flex: 1;
    overflow: clip;
    touch-action: none;
  }
  .beats {
    position: absolute;
    inset: 0;
    background:
      repeating-linear-gradient(to right, #3d4045 0 1px, transparent 1px var(--bar)),
      repeating-linear-gradient(to right, rgb(255 255 255 / 0.065) 0 1px, transparent 1px var(--beat)),
      repeating-linear-gradient(to right, rgb(255 255 255 / 0.025) 0 1px, transparent 1px var(--step));
  }
  .region {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--c) 5%, transparent);
    border-inline: 1px solid color-mix(in srgb, var(--c) 45%, transparent);
  }
  .region.selected {
    background: color-mix(in srgb, var(--c) 11%, transparent);
  }
  .note {
    position: absolute;
    overflow: clip; /* not hidden: that would trap the sticky name */
    padding-left: 4px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--c) var(--v), var(--canvas));
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.3),
      0 0 0 1px rgb(0 0 0 / 0.5);
    color: var(--on-color);
    font-size: clamp(10px, calc(var(--row) - 6px), 12px);
    font-weight: 600;
    line-height: calc(var(--row) - 1px);
    cursor: grab;
  }
  /* Keeps the name readable while the note's start is scrolled away. */
  .tag {
    position: sticky;
    left: calc(var(--keys) + 4px);
  }
  .note:active {
    cursor: grabbing;
  }
  .note:hover {
    filter: brightness(1.12);
  }
  .note.selected {
    z-index: 1;
    background: color-mix(in srgb, var(--c) 45%, #fff);
    box-shadow:
      0 0 0 1.5px var(--playhead),
      0 2px 6px rgb(0 0 0 / 0.6);
  }
  .grip {
    position: absolute;
    top: 0;
    bottom: 0;
    width: min(6px, 28%);
    cursor: ew-resize;
  }
  .grip.start {
    left: 0;
  }
  .grip.end {
    right: 0;
  }
  .marquee {
    position: absolute;
    z-index: 2;
    border: 1px solid var(--playhead);
    background: rgb(255 255 255 / 0.08);
    pointer-events: none;
  }

  .velocity {
    position: sticky;
    bottom: 0;
    z-index: 4;
    display: flex;
    height: var(--velocity);
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
  .vlabel {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--fs-micro);
    color: var(--text-faint);
  }
  .stems {
    position: relative;
    flex: 1;
    margin-top: 6px;
    overflow: clip;
    cursor: ns-resize;
    touch-action: none;
  }
  .stems i {
    position: absolute;
    bottom: 0;
    width: 3px;
    border-radius: 1px 1px 0 0;
    background: linear-gradient(var(--c), color-mix(in srgb, var(--c) 45%, var(--panel)));
  }
  .stems .selected {
    z-index: 1;
    background: var(--playhead);
  }
  .playhead {
    position: absolute;
    z-index: 2;
    left: var(--keys);
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--playhead);
    pointer-events: none;
  }
</style>
