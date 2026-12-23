<script lang="ts">
  import { tick } from "svelte";
  import { clipDrag } from "./clip-drag.svelte";
  import { createClip } from "./clip-edit";
  import ClipView from "./ClipView.svelte";
  import Icon from "./Icon.svelte";
  import Meter from "./Meter.svelte";
  import Ruler from "./Ruler.svelte";
  import {
    BEATS_PER_BAR,
    isAudible,
    KIND_LABELS,
    selection,
    TOTAL_BEATS,
    tracks,
    transport,
  } from "./state.svelte";
  import TrackToggles from "./TrackToggles.svelte";
  import ZoomButtons from "./ZoomButtons.svelte";

  const HEADER_W = 248;
  const MAX_ZOOM = 8;

  let scroller: HTMLDivElement;
  let viewW = $state(0);
  let zoom = $state(1); // 1 = the whole project fits the window

  // Quarter-pixel steps keep every bar line on a whole pixel.
  const snap = (v: number) => Math.floor(v * 4) / 4;
  const ppb = $derived(Math.max(6, snap(((viewW - HEADER_W) / TOTAL_BEATS) * zoom)));

  /** Zooms around `anchor`, a pixel offset inside the visible timeline. */
  async function zoomBy(factor: number, anchor = (viewW - HEADER_W) / 2) {
    const beat = (scroller.scrollLeft + anchor) / ppb;
    zoom = Math.min(MAX_ZOOM, Math.max(1, zoom * factor));
    await tick();
    scroller.scrollLeft = beat * ppb - anchor;
  }
  function wheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const anchor = e.clientX - scroller.getBoundingClientRect().left - HEADER_W;
    zoomBy(Math.exp(-e.deltaY * 0.005), Math.max(0, anchor));
  }

  const beatAt = (x: number) =>
    (x - scroller.getBoundingClientRect().left + scroller.scrollLeft - HEADER_W) / ppb;

  /** The track at client `y`; above or below the lanes, the nearest one. */
  function trackAt(y: number) {
    const rows = [...scroller.querySelectorAll("[data-track]")];
    const i = rows.findIndex((row) => y < row.getBoundingClientRect().bottom);
    return tracks[i < 0 ? tracks.length - 1 : i];
  }
  function dragClip(e: PointerEvent) {
    if (!e.buttons) return clipDrag.release(); // the button went up out of sight
    const { clientX: x, clientY: y } = e;
    clipDrag.move({ x, y, beat: beatAt(x) }, trackAt(y), e.shiftKey);
  }

  // Page the view along when the playhead runs out of it.
  $effect(() => {
    if (!transport.playing || transport.scrubbing || clipDrag.clip) return;
    const x = transport.position * ppb;
    const page = viewW - HEADER_W;
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + page) scroller.scrollLeft = x;
  });
</script>

<svelte:window
  onpointermove={dragClip}
  onpointerup={() => clipDrag.release()}
  onpointercancel={() => clipDrag.release()}
/>

<section
  class={["arrangement", clipDrag.clip && (clipDrag.grip === "move" ? "moving" : "trimming")]}
  aria-label="Arrangement"
  bind:this={scroller}
  bind:clientWidth={viewW}
  onwheel={wheel}
>
  <div
    class="inner"
    style="width:{HEADER_W + TOTAL_BEATS * ppb}px; --header:{HEADER_W}px;
           --beat:{ppb}px; --bar:{ppb * BEATS_PER_BAR}px"
  >
    <div class="grid"></div>

    <div class="top">
      <div class="corner">
        <span>Tracks</span>
        <ZoomButtons
          hint="Ctrl or ⌘ + scroll"
          atMin={zoom === 1}
          atMax={zoom === MAX_ZOOM}
          onZoom={(factor) => zoomBy(factor)}
        />
      </div>
      <Ruler {ppb} />
    </div>

    {#each tracks as t (t.id)}
      <div class={["row", { selected: t.id === selection.trackId }]} data-track={t.id} style="--track:{t.color}">
        <div class="head">
          <button
            class="pick"
            aria-label="Select {t.name}"
            aria-pressed={t.id === selection.trackId}
            onclick={() => selection.selectTrack(t.id)}
          ></button>
          <span class="tile"><Icon name={t.kind} /></span>
          <span class="label">
            <span class="tname">{t.name}</span>
            <span class="tkind">{KIND_LABELS[t.kind]}</span>
          </span>
          <TrackToggles track={t} />
          <span class="level"><Meter channel={t} width={3} /></span>
        </div>
        <div
          class={["lane", { silent: !isAudible(t) }]}
          role="group"
          aria-label="{t.name} clips"
          onpointerdown={(e) => {
            selection.selectTrack(t.id);
            if (e.target === e.currentTarget) selection.deselectClip();
          }}
          ondblclick={(e) => e.target === e.currentTarget && createClip(t, beatAt(e.clientX))}
        >
          {#each t.clips as c (c.id)}
            <ClipView track={t} clip={c} {ppb} />
          {/each}
        </div>
      </div>
    {/each}
    <div class="rest"></div>

    <div class="playhead" style="transform:translateX({transport.position * ppb}px)"></div>
  </div>
</section>

<style>
  .arrangement {
    flex: 1;
    min-width: 0;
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

  .top {
    position: sticky;
    top: 0;
    z-index: 4;
    display: flex;
    height: 30px;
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
    height: 72px;
    scroll-margin-top: 30px; /* the sticky ruler */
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
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 13px;
    font-weight: 600;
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
  .lane.silent :global(.clip:not(.selected) .name) {
    color: var(--text-dim);
  }
  .rest {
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
