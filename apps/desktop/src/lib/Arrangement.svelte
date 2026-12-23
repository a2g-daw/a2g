<script lang="ts">
  import { tick, untrack } from "svelte";
  import { AutoScroll, pull } from "./auto-scroll";
  import { clipDrag } from "./clip-drag.svelte";
  import { createClip } from "./clip-edit";
  import { clipMarquee } from "./clip-marquee.svelte";
  import ClipView from "./ClipView.svelte";
  import Grids from "./Grids.svelte";
  import { history } from "./history.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import Menu, { type MenuItem } from "./Menu.svelte";
  import Meter from "./Meter.svelte";
  import { nameKey } from "./name-field";
  import { revealTrack } from "./reveal";
  import Ruler from "./Ruler.svelte";
  import {
    BEATS_PER_BAR,
    isAudible,
    KIND_LABELS,
    selection,
    timeline,
    TOTAL_BEATS,
    tracks,
    transport,
    view,
    type Track,
    type TrackKind,
  } from "./state.svelte";
  import { resetHeight, trackDrag, type TrackGrip } from "./track-drag.svelte";
  import { addTrack, deleteTrack, duplicateTrack, renameTrack } from "./track-edit";
  import TrackToggles from "./TrackToggles.svelte";
  import ZoomButtons from "./ZoomButtons.svelte";

  const HEADER_W = 248;
  const TOP_H = 42; // the ruler
  const MAX_ZOOM = 8;
  const MIN_STEP_PX = 8; // grid lines closer than this are left out

  let scroller: HTMLElement;
  let viewW = $state(0);
  let rulerDrag = $state(false);
  const zoom = $derived(Math.min(MAX_ZOOM, Math.max(1, view.zoom)));

  // Quarter-pixel steps keep every bar line on a whole pixel.
  const snap = (v: number) => Math.floor(v * 4) / 4;
  const ppb = $derived(Math.max(6, snap(((viewW - HEADER_W) / TOTAL_BEATS) * zoom)));

  /** Zooms around `anchor`, a pixel offset inside the visible timeline. Without
      one, that is the playhead if it is in view, or else the middle. */
  export async function zoomBy(factor: number, anchor?: number) {
    if (anchor === undefined) {
      const page = viewW - HEADER_W;
      const playhead = transport.position * ppb - scroller.scrollLeft;
      anchor = playhead >= 0 && playhead <= page ? playhead : page / 2;
    }
    const beat = (scroller.scrollLeft + anchor) / ppb;
    view.zoom = Math.min(MAX_ZOOM, Math.max(1, zoom * factor));
    await tick();
    scroller.scrollLeft = beat * ppb - anchor;
    rememberScroll(true);
    follow();
  }
  /** Makes the whole song visible. */
  export const fitProject = () => zoomBy(0, 0);

  /* The scroll in pixels as last seen. `view` only follows when that changes, so
     what a file says survives rounding, and a window too small to show it. */
  let seen = { left: 0, top: 0 };
  /** `zoomed` means the same pixels are now another place. */
  function rememberScroll(zoomed = false) {
    // Some browsers scroll a little past the start and spring back.
    const left = Math.max(0, scroller.scrollLeft);
    const top = Math.max(0, scroller.scrollTop);
    if (zoomed || left !== seen.left) view.left = left / ppb;
    if (top !== seen.top) view.top = top;
    seen = { left, top };
  }
  /** Scrolls to where `view` says, for a project that was just opened. */
  export async function restoreScroll() {
    await tick(); // the timeline takes its width from the same change
    scroller.scrollLeft = view.left * ppb;
    scroller.scrollTop = view.top;
    seen = { left: scroller.scrollLeft, top: scroller.scrollTop };
  }
  // The scale depends on the width, so resizing keeps the first visible beat.
  $effect(() => {
    if (viewW) untrack(restoreScroll);
  });
  function wheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const anchor = e.clientX - scroller.getBoundingClientRect().left - HEADER_W;
    zoomBy(Math.exp(-e.deltaY * 0.005), Math.max(0, anchor));
  }

  const beatAt = (x: number) =>
    (x - scroller.getBoundingClientRect().left + scroller.scrollLeft - HEADER_W) / ppb;

  /** A place on the timeline, in beats and in pixels below the top of the first lane. */
  const pointAt = (x: number, y: number) => ({
    beat: beatAt(x),
    y: y - scroller.getBoundingClientRect().top + scroller.scrollTop - TOP_H,
  });

  /** A press on an empty place: on a lane, or below them all. */
  function emptyDown(e: PointerEvent, track: Track | null) {
    if (e.button !== 0) return;
    const { clientX: x, clientY: y } = e;
    clipMarquee.press(track, pointAt(x, y), { x, y }, e.shiftKey);
  }

  /** The track at client `y`; above or below the lanes, the nearest one. */
  function trackAt(y: number) {
    const rows = [...scroller.querySelectorAll("[data-track]")];
    const i = rows.findIndex((row) => y < row.getBoundingClientRect().bottom);
    return tracks[i < 0 ? tracks.length - 1 : i];
  }
  /** The gap between tracks nearest to client `y`: 0 is above the first. */
  function slotAt(y: number) {
    const rows = [...scroller.querySelectorAll("[data-track]")];
    return rows.filter((row) => {
      const box = row.getBoundingClientRect();
      return y > box.top + box.height / 2;
    }).length;
  }

  /* The pointer while a button is down. It is remembered because the content
     can scroll under a pointer that is standing still. */
  let pointer: { x: number; y: number; shift: boolean; fromX: number; fromY: number } | null = null;

  function pointerDown(e: PointerEvent) {
    if (e.button !== 0 || !scroller.contains(e.target as Node)) return;
    const { clientX: x, clientY: y } = e;
    pointer = { x, y, shift: e.shiftKey, fromX: x, fromY: y };
    auto.start();
  }
  function pointerMove(e: PointerEvent) {
    if (!pointer) return;
    if (!e.buttons) return release(); // the button went up out of sight
    pointer = { ...pointer, x: e.clientX, y: e.clientY, shift: e.shiftKey };
    follow();
  }
  /** Brings a drag up to date with the pointer. */
  function follow() {
    if (!pointer) return;
    const { x, y, shift } = pointer;
    clipDrag.move({ x, y, beat: beatAt(x) }, trackAt(y), shift);
    clipMarquee.move(pointAt(x, y), { x, y }, scroller.scrollHeight - TOP_H);
    trackDrag.move(y, slotAt(y));
  }
  function release() {
    pointer = null;
    auto.stop();
    clipDrag.release();
    clipMarquee.release();
    trackDrag.release();
  }
  const reordering = $derived(trackDrag.track !== null && trackDrag.grip === "order");
  const auto = new AutoScroll(
    () => {
      if (!pointer || !(clipDrag.clip || clipMarquee.box || reordering)) return { x: 0, y: 0 };
      const { left, top } = scroller.getBoundingClientRect();
      const upDown = !clipDrag.clip || clipDrag.grip === "move";
      return {
        x: reordering ? 0 : pull(pointer.x, pointer.fromX, left + HEADER_W, left + viewW),
        y: upDown ? pull(pointer.y, pointer.fromY, top + TOP_H, top + scroller.clientHeight) : 0,
      };
    },
    (dx, dy) => {
      scroller.scrollBy(dx, dy);
      follow();
    },
  );
  $effect(() => () => auto.stop());

  function headDown(e: PointerEvent, track: Track) {
    const target = e.target as HTMLElement;
    if (e.button !== 0 || e.ctrlKey || target.closest(".toggles, input")) return;
    selection.selectTrack(track.id);
    trackDrag.press(track, (target.dataset.grip ?? "order") as TrackGrip, e.clientY);
  }
  function headDouble(e: MouseEvent, track: Track) {
    const target = e.target as HTMLElement;
    if (target.dataset.grip) resetHeight(track);
    else if (target.closest(".tname")) renaming = track.id;
  }
  /** The y of the line showing where a dragged track would land, if it moves. */
  const dropY = $derived.by(() => {
    if (!reordering || !trackDrag.track) return null;
    const from = tracks.indexOf(trackDrag.track);
    if (trackDrag.slot === from || trackDrag.slot === from + 1) return null;
    return tracks.slice(0, trackDrag.slot).reduce((y, t) => y + t.height, TOP_H);
  });

  let renaming = $state<string | null>(null);
  function rename(track: Track, name: string) {
    if (renaming !== track.id) return; // cancelled, or already done
    renaming = null;
    renameTrack(track, name);
  }

  let menu = $state.raw<{ x: number; y: number; label: string; items: MenuItem[] } | null>(null);
  const KINDS: TrackKind[] = ["midi", "instrument", "audio"];
  function addMenu(e: MouseEvent & { currentTarget: HTMLElement }) {
    const { left, bottom } = e.currentTarget.getBoundingClientRect();
    const items = KINDS.map((kind) => ({
      label: KIND_LABELS[kind],
      icon: kind as IconName,
      run: () => {
        addTrack(kind);
        revealTrack();
      },
    }));
    menu = { x: left, y: bottom + 4, label: "Add track", items };
  }
  function headMenu(e: MouseEvent, track: Track) {
    e.preventDefault();
    if (history.busy) return;
    selection.selectTrack(track.id);
    const items = [
      { label: "Rename", run: () => (renaming = track.id) },
      {
        label: "Duplicate track",
        run: () => {
          duplicateTrack(track);
          revealTrack();
        },
      },
      { label: "Delete track", run: () => deleteTrack(track) },
    ];
    menu = { x: e.clientX, y: e.clientY, label: track.name, items };
  }

  // Page the view along when the playhead runs out of it.
  $effect(() => {
    if (!transport.playing || transport.scrubbing || rulerDrag || clipDrag.clip || clipMarquee.box) return;
    const x = transport.position * ppb;
    const page = viewW - HEADER_W;
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + page) scroller.scrollLeft = x;
  });
</script>

<svelte:window
  onpointerdown={pointerDown}
  onpointermove={pointerMove}
  onpointerup={release}
  onpointercancel={release}
/>

<div class="frame">
  <div class="bar">
    <button
      class="snap"
      aria-pressed={view.snap}
      title="Snap clips and the loop to the grid. Hold Shift to move freely."
      onclick={() => (view.snap = !view.snap)}><Icon name="magnet" size={14} />Snap</button
    >
    <Grids label="Snap grid" value={view.snapGrid} dim={!view.snap} onPick={(beats) => (view.snapGrid = beats)} />
    <span class="zoom-label">Zoom</span>
    <ZoomButtons
      hint="Ctrl or ⌘ + scroll"
      atMin={zoom === 1}
      atMax={zoom === MAX_ZOOM}
      keys={["G", "H"]}
      fit={{ label: "Fit project", run: fitProject }}
      onZoom={(factor) => zoomBy(factor)}
    />
  </div>

  <section
    class={[
      "arrangement",
      clipDrag.clip && (clipDrag.grip === "move" ? "moving" : "trimming"),
      trackDrag.track && (reordering ? "moving" : "sizing"),
    ]}
    aria-label="Arrangement"
    bind:this={scroller}
    bind:clientWidth={viewW}
    onwheel={wheel}
    onscroll={() => rememberScroll()}
  >
    <div
      class="inner"
      style="width:{HEADER_W + TOTAL_BEATS * ppb}px; --header:{HEADER_W}px;
             --top:{TOP_H}px; --beat:{ppb}px; --bar:{ppb * BEATS_PER_BAR}px"
    >
      <div class="grid"></div>
      {#if view.snap && view.snapGrid < 1 && view.snapGrid * ppb >= MIN_STEP_PX}
        <div class="grid fine" style="--step:{view.snapGrid * ppb}px"></div>
      {/if}
      {#if transport.region}
        <div
          class={["loop", { on: transport.looping }]}
          style="left:{HEADER_W + transport.region.start * ppb}px;
                 width:{(transport.region.end - transport.region.start) * ppb}px"
        ></div>
      {/if}
      {#each timeline.markers as m (m.number)}
        <div class="marker-line" style="left:{HEADER_W + m.beat * ppb}px"></div>
      {/each}

      <div class="top">
        <div class="corner">
          <span>Tracks</span>
          <button class="add" aria-label="Add track" aria-haspopup="menu" title="Add a track below the selected one" onclick={addMenu}>
            <Icon name="plus" size={14} />Add
          </button>
        </div>
        <Ruler {ppb} step={view.snap ? view.snapGrid : 0} scroller={() => scroller} inset={HEADER_W} bind:dragging={rulerDrag} />
      </div>

      {#each tracks as t (t.id)}
        <div
          class={["row", { selected: t.id === selection.trackId, lifted: reordering && trackDrag.track === t }]}
          data-track={t.id}
          style="--track:{t.color}; height:{t.height}px"
        >
          <div
            class="head"
            role="group"
            aria-label="{t.name} header"
            onpointerdown={(e) => headDown(e, t)}
            ondblclick={(e) => headDouble(e, t)}
            oncontextmenu={(e) => headMenu(e, t)}
          >
            <button
              class="pick"
              aria-label="Select {t.name}"
              aria-pressed={t.id === selection.trackId}
              onclick={() => selection.selectTrack(t.id)}
            ></button>
            <span class="tile"><Icon name={t.kind} /></span>
            <span class="label">
              {#if renaming === t.id}
                <input
                  class="tname"
                  value={t.name}
                  aria-label="Track name"
                  maxlength="60"
                  spellcheck="false"
                  {@attach (el) => {
                    el.focus();
                    el.select();
                  }}
                  onkeydown={(e) => nameKey(e, (name) => rename(t, name), () => (renaming = null))}
                  onblur={(e) => rename(t, e.currentTarget.value)}
                />
              {:else}
                <span class="tname" title="Double-click to rename">{t.name}</span>
              {/if}
              <span class="tkind">{KIND_LABELS[t.kind]}</span>
            </span>
            <TrackToggles track={t} />
            <span class="level"><Meter channel={t} width={3} /></span>
            <span class="size" data-grip="height" title="Drag to change the track height. Double-click to reset."></span>
          </div>
          <div
            class={["lane", { silent: !isAudible(t) }]}
            role="group"
            aria-label="{t.name} clips"
            onpointerdown={(e) => {
              if (e.target !== e.currentTarget) return selection.selectTrack(t.id);
              emptyDown(e, t);
            }}
            ondblclick={(e) => e.target === e.currentTarget && createClip(t, beatAt(e.clientX))}
          >
            {#each t.clips as c (c.id)}
              <ClipView track={t} clip={c} {ppb} />
            {/each}
          </div>
        </div>
      {/each}
      <div class="below">
        <div class="rest"></div>
        <div class="blank" role="presentation" onpointerdown={(e) => emptyDown(e, null)}></div>
      </div>
      {#if clipMarquee.box}
        <div
          class="marquee"
          style="left:{HEADER_W + clipMarquee.box.left * ppb}px; top:{TOP_H + clipMarquee.box.top}px;
                 width:{(clipMarquee.box.right - clipMarquee.box.left) * ppb}px;
                 height:{clipMarquee.box.bottom - clipMarquee.box.top}px"
        ></div>
      {/if}
      {#if dropY !== null}
        <div class="drop" style="top:{dropY}px"></div>
      {/if}

      <div class="playhead" style="transform:translateX({transport.position * ppb}px)"></div>
    </div>
  </section>
</div>
{#if menu}
  <Menu {...menu} onClose={() => (menu = null)} />
{/if}

<style>
  .frame {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 28px;
    flex: none;
    padding: 0 8px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    font-size: var(--fs-small);
    color: var(--text-faint);
  }
  .snap,
  .add {
    display: flex;
    align-items: center;
    gap: 5px;
    height: 20px;
    border-radius: var(--r-s);
    color: var(--text-dim);
    font-weight: 500;
  }
  .snap {
    padding: 0 8px 0 6px;
  }
  .add {
    padding: 0 8px 0 4px;
    background: var(--raised);
    font-size: var(--fs-small);
  }
  .snap:hover,
  .add:hover {
    background: var(--hover);
    color: var(--text);
  }
  .snap[aria-pressed="true"] {
    background: var(--raised);
    color: var(--text);
  }
  .zoom-label {
    margin-left: auto;
  }
  .arrangement {
    flex: 1;
    min-height: 0;
    overflow: auto;
    background: var(--canvas);
  }
  .inner {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 100%;
    overflow: clip;
  }
  .grid {
    position: absolute;
    inset: 0 0 0 var(--header);
    background:
      repeating-linear-gradient(to right, var(--grid-bar) 0 1px, transparent 1px var(--bar)),
      repeating-linear-gradient(to right, var(--grid-beat) 0 1px, transparent 1px var(--beat));
  }

  .grid.fine {
    background: repeating-linear-gradient(
      to right,
      rgb(255 255 255 / 0.03) 0 1px,
      transparent 1px var(--step)
    );
  }
  .loop,
  .marker-line {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .loop.on {
    background: color-mix(in srgb, var(--play) 7%, transparent);
    box-shadow:
      inset 1px 0 color-mix(in srgb, var(--play) 55%, transparent),
      inset -1px 0 color-mix(in srgb, var(--play) 55%, transparent);
  }
  .marker-line {
    width: 1px;
    background: rgb(255 255 255 / 0.22);
  }

  .top {
    position: sticky;
    top: 0;
    z-index: 4;
    display: flex;
    height: var(--top);
    flex: none;
    border-bottom: 1px solid var(--line);
  }
  .corner,
  .head,
  .rest {
    position: sticky;
    left: 0;
    z-index: 3;
    width: var(--header);
    flex: none;
    background: var(--panel);
    border-right: 1px solid var(--line);
  }
  .corner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 8px 0 12px;
    font-weight: 600;
    color: var(--text-dim);
  }
  .row {
    position: relative;
    display: flex;
    flex: none;
    scroll-margin-top: var(--top); /* the sticky ruler */
    --c: var(--track);
  }
  .head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 8px 0 12px;
    border-bottom: 1px solid var(--line);
  }
  .pick {
    position: absolute;
    inset: 0;
  }
  .pick:focus-visible {
    outline-offset: -2px;
  }
  .head:hover {
    background: color-mix(in srgb, var(--raised) 55%, var(--panel));
  }
  .lifted {
    opacity: 0.45;
  }
  .size {
    position: absolute;
    inset: auto 0 0;
    height: 6px;
    cursor: ns-resize;
  }
  .size:hover,
  .sizing .selected .size {
    background: linear-gradient(transparent 4px, var(--c) 4px);
  }
  .marquee {
    position: absolute;
    z-index: 2;
    border: 1px solid var(--playhead);
    background: rgb(255 255 255 / 0.08);
    pointer-events: none;
  }
  .drop {
    position: absolute;
    z-index: 3;
    left: 0;
    right: 0;
    height: 2px;
    margin-top: -1px;
    background: var(--playhead);
    pointer-events: none;
  }
  .selected .head {
    background: var(--raised);
  }
  .tile {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: var(--r-m);
    color: var(--c);
    background: color-mix(in srgb, var(--c) 18%, var(--panel));
    pointer-events: none;
  }
  .selected .tile {
    color: var(--on-color);
    background: var(--c);
  }
  .label {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
    pointer-events: none;
  }
  .tname {
    position: relative; /* above the header button, to be double-clicked */
    align-self: flex-start;
    max-width: 100%;
    pointer-events: auto;
    cursor: pointer;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 13px;
    font-weight: 600;
  }
  input.tname {
    width: 100%;
    margin: 0 0 0 -4px;
    padding: 0 3px;
    border: none;
    border-radius: 2px;
    outline: 1px solid var(--focus-ring);
    background: var(--well);
    color: var(--text);
    line-height: inherit;
    cursor: text;
    user-select: text;
    -webkit-user-select: text;
  }
  .tkind {
    font-size: var(--fs-small);
    color: var(--text-faint);
  }
  .head :global(.toggles) {
    position: relative;
  }
  .level {
    align-self: stretch;
    padding: 8px 0;
    pointer-events: none;
  }
  .lane {
    position: relative;
    flex: 1;
    border-bottom: 1px solid var(--line);
  }
  .selected .lane {
    background: rgb(255 255 255 / 0.035);
  }
  .lane.silent :global(.clip) {
    --c: color-mix(in srgb, var(--clip) 16%, #4b4e54);
  }
  .moving :global(*) {
    cursor: grabbing !important;
  }
  .trimming :global(*) {
    cursor: ew-resize !important;
  }
  .sizing :global(*) {
    cursor: ns-resize !important;
  }
  .lane.silent :global(.clip:not(.selected) .name) {
    color: var(--text-dim);
  }
  .below {
    position: relative;
    display: flex;
    flex: 1;
  }
  .blank {
    flex: 1;
  }

  .playhead {
    position: absolute;
    z-index: 2;
    left: var(--header);
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--playhead);
    pointer-events: none;
  }
</style>
