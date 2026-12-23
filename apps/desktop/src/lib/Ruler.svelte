<script lang="ts">
  import { alt, formatPosition } from "./format";
  import { history } from "./history.svelte";
  import { markerDrag } from "./marker-drag.svelte";
  import { deleteMarker, renameMarker } from "./markers";
  import { BEATS_PER_BAR, TICKS_PER_BEAT, timeline, TOTAL_BEATS, transport, view, type Marker } from "./state.svelte";

  let {
    ppb,
    step,
    compact = false,
  }: {
    /** Pixels per beat. */
    ppb: number;
    /** Grid step in beats that loop edges snap to; 0 for none. */
    step: number;
    /** For a low ruler: markers and loop get no strip of their own. */
    compact?: boolean;
  } = $props();

  const BEAT_LABELS_FROM = 80; // pixels per beat
  const beats = $derived(
    ppb < BEAT_LABELS_FROM
      ? []
      : Array.from({ length: TOTAL_BEATS }, (_, i) => i).filter((i) => i % BEATS_PER_BAR),
  );

  let el: HTMLDivElement;
  const bars = Array.from({ length: TOTAL_BEATS / BEATS_PER_BAR }, (_, i) => i);

  const THRESHOLD_PX = 3; // below this a press is still a click
  const HANDLE_PX = 7; // reach of the playhead's handle to either side
  const EDGE_PX = 5; // reach of a loop edge
  const SHORTEST = 0.125; // beats, for a loop drawn without snap

  /* What a press would drag: the playhead, one edge of the loop (`anchor` is
     the other one), or a new loop region (`anchor` is where it starts). */
  type Hit = { kind: "playhead" } | { kind: "edge" | "region"; anchor: number };

  const beatAt = (e: PointerEvent) => (e.clientX - el.getBoundingClientRect().left) / ppb;
  function hit(e: PointerEvent): Hit {
    const beat = beatAt(e);
    const near = (at: number, px: number) => Math.abs(at - beat) * ppb <= px;
    const { region, position } = transport;
    const onPlayhead = near(position, HANDLE_PX);
    const box = el.getBoundingClientRect();
    // Where both are in reach, the playhead has the lower half: its handle is there.
    if (region && !(onPlayhead && e.clientY > box.top + box.height / 2)) {
      if (near(region.end, EDGE_PX)) return { kind: "edge", anchor: region.start };
      if (near(region.start, EDGE_PX)) return { kind: "edge", anchor: region.end };
    }
    return onPlayhead ? { kind: "playhead" } : { kind: "region", anchor: beat };
  }

  let press: { x: number; hit: Hit; moved: boolean } | null = null;
  let over = $state<Hit["kind"]>("region");

  /** Sets the loop from `anchor` to `beat`, at least one step long. */
  function setLoop(anchor: number, beat: number, fine: boolean) {
    const unit = fine || !step ? 1 / TICKS_PER_BEAT : step;
    const least = Math.max(unit, step || SHORTEST);
    const snap = (v: number) => Math.min(TOTAL_BEATS, Math.max(0, Math.round(v / unit) * unit));
    const from = snap(anchor);
    const to = snap(beat);
    let start = Math.min(from, to);
    let end = Math.max(from, to);
    if (end - start < least) {
      if (beat < anchor) start = Math.max(0, end - least);
      else start = Math.min(start, TOTAL_BEATS - least);
      end = start + least;
    }
    transport.region = { start, end };
    transport.looping = true;
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault(); // keep mouse use from leaving a focus ring behind
    el.setPointerCapture(e.pointerId);
    press = { x: e.clientX, hit: hit(e), moved: false };
  }
  function move(e: PointerEvent) {
    if (!press) {
      over = hit(e).kind;
      return;
    }
    if (!press.moved && Math.abs(e.clientX - press.x) < THRESHOLD_PX) return;
    press.moved = true;
    if (press.hit.kind === "playhead") {
      transport.scrubbing = true;
      transport.seek(beatAt(e));
    } else setLoop(press.hit.anchor, beatAt(e), e.shiftKey);
  }
  function up(e: PointerEvent) {
    if (press && !press.moved) transport.seek(beatAt(e));
  }
  function lost() {
    press = null;
    transport.scrubbing = false;
  }
  function markerDown(e: PointerEvent & { currentTarget: HTMLElement }, marker: Marker) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    markerDrag.press(marker, e.clientX, beatAt(e));
  }
  function pressMarker(e: MouseEvent, marker: Marker) {
    if (markerDrag.moved && e.detail > 0) return; // the end of a drag, not a click
    if (!e.altKey) transport.seek(marker.beat);
    else if (!history.busy) deleteMarker(marker);
  }
  /** The first click of the two has already moved the playhead here, as any click does. */
  function markerDouble(e: MouseEvent, marker: Marker) {
    if (!e.altKey && !markerDrag.moved && !history.busy) renaming = marker.number;
  }
  let renaming = $state<number | null>(null);
  function rename(marker: Marker, name: string) {
    if (renaming !== marker.number) return; // cancelled, or already done
    renaming = null;
    renameMarker(marker, name);
  }
  function renameKey(e: KeyboardEvent & { currentTarget: HTMLInputElement }, marker: Marker) {
    if (e.isComposing) return; // Enter is still choosing Japanese text
    if (e.key === "Enter") rename(marker, e.currentTarget.value);
    else if (e.key === "Escape") renaming = null;
  }

  const FLAG_PX = $derived(compact ? 7 : 15); // the least a marker takes
  const LONGEST_PX = 120;
  /** Where a marker's flag starts. At the very end it stays in sight. */
  const flagAt = (m: Marker) => Math.min(m.beat, TOTAL_BEATS - FLAG_PX / ppb) * ppb;
  /** How wide it may be: up to the next marker, so that a long name hides none. */
  function room(m: Marker) {
    const next = Math.min(TOTAL_BEATS, ...timeline.markers.filter((o) => o.beat > m.beat).map((o) => o.beat));
    return Math.min(LONGEST_PX, Math.max(FLAG_PX, (next - m.beat) * ppb - 1));
  }
  const describe = (m: Marker) =>
    `${m.name ? `${m.name}, marker` : "Marker"} ${m.number} at ${formatPosition(m.beat)}. ` +
    `Drag to move, double-click to rename, ${alt("click")} to delete.`;

  function key(e: KeyboardEvent) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    transport.seek(transport.position + dir * (e.shiftKey ? BEATS_PER_BAR : 1));
  }
</script>

<div
  class={["timeline", { compact }]}
  style="width:{TOTAL_BEATS * ppb}px; --beat:{ppb}px; --bar:{ppb * BEATS_PER_BAR}px"
  role="group"
  aria-label="Timeline"
  onpointerover={(e) => (view.over = (e.target as Element).closest(".marker") ? "marker" : "ruler")}
  onpointerleave={() => (view.over = null)}
>
  <div
    bind:this={el}
    class={["ruler", over]}
    role="slider"
    tabindex="0"
    aria-label="Playhead position"
    aria-valuemin="0"
    aria-valuemax={TOTAL_BEATS}
    aria-valuenow={Math.floor(transport.position)}
    aria-valuetext={formatPosition(transport.position)}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onlostpointercapture={lost}
    ondblclick={() => transport.clearLoop()}
    onkeydown={key}
  >
    {#if transport.region}
      <span
        class={["loop", { on: transport.looping }]}
        style="left:{transport.region.start * ppb}px;
               width:{(transport.region.end - transport.region.start) * ppb}px"
      ></span>
    {/if}
    {#each bars as b (b)}
      <span class="bar" style="left:{b * BEATS_PER_BAR * ppb}px">{b + 1}</span>
    {/each}
    {#each beats as b (b)}
      <span class="bar beat" style="left:{b * ppb}px">
        {Math.floor(b / BEATS_PER_BAR) + 1}.{(b % BEATS_PER_BAR) + 1}
      </span>
    {/each}
    <span class="cap" style="transform:translateX({transport.position * ppb}px)"></span>
  </div>
  {#each timeline.markers as m (m.number)}
    {#if renaming === m.number}
      <input
        class="marker"
        style="left:{Math.min(m.beat * ppb, TOTAL_BEATS * ppb - LONGEST_PX)}px; width:{LONGEST_PX}px"
        value={m.name ?? ""}
        placeholder={String(m.number)}
        aria-label="Marker name"
        maxlength="60"
        spellcheck="false"
        {@attach (el) => {
          el.focus();
          el.select();
        }}
        onkeydown={(e) => renameKey(e, m)}
        onblur={(e) => rename(m, e.currentTarget.value)}
      />
    {:else}
      <button
        class={["marker", { moving: markerDrag.number === m.number }]}
        style="left:{flagAt(m)}px; max-width:{room(m)}px"
        aria-label={m.name ? `Marker ${m.number}, ${m.name}` : `Marker ${m.number}`}
        title={describe(m)}
        onpointerdown={(e) => markerDown(e, m)}
        onpointermove={(e) => markerDrag.move(e.clientX, beatAt(e), e.shiftKey ? 0 : step)}
        onlostpointercapture={() => markerDrag.release()}
        ondblclick={(e) => markerDouble(e, m)}
        onclick={(e) => pressMarker(e, m)}>{compact ? "" : (m.name ?? m.number)}</button
      >
    {/if}
    {#if markerDrag.number === m.number}
      <span class={["readout", { flip: m.beat > TOTAL_BEATS / 2 }]} style="left:{m.beat * ppb}px"
        >{formatPosition(m.beat)}</span
      >
    {/if}
  {/each}
</div>

<style>
  .timeline {
    --strip: 14px; /* the loop and the markers, above the bar numbers */
    position: relative;
    flex: none;
    height: 100%;
    overflow: hidden;
  }
  .compact {
    --strip: 0px;
  }
  .ruler {
    position: relative;
    height: 100%;
    overflow: hidden;
    cursor: pointer;
    touch-action: none;
    background:
      repeating-linear-gradient(to right, var(--edge) 0 1px, transparent 1px var(--beat)) 0 100% /
        100% 5px no-repeat,
      var(--panel);
  }
  .ruler.edge {
    cursor: ew-resize;
  }
  .ruler.playhead {
    cursor: grab;
  }
  .ruler.playhead:active {
    cursor: grabbing;
  }
  .loop {
    position: absolute;
    top: 0;
    bottom: 0;
    --l: var(--text-faint);
    background:
      linear-gradient(var(--l), var(--l)) 0 0 / 100% max(3px, var(--strip) - 6px) no-repeat,
      color-mix(in srgb, var(--l) 14%, transparent);
    box-shadow:
      inset 1px 0 var(--l),
      inset -1px 0 var(--l);
    pointer-events: none;
  }
  .loop.on {
    --l: var(--play);
  }
  .marker {
    position: absolute;
    top: 0;
    min-width: 15px;
    height: var(--strip);
    padding: 0 4px;
    border-radius: 0 var(--r-s) var(--r-s) 0;
    background: var(--text-dim);
    color: var(--on-color);
    font-size: var(--fs-micro);
    font-weight: 700;
    line-height: var(--strip);
    text-align: center;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    touch-action: none;
  }
  .compact button.marker {
    min-width: 0;
    width: 7px;
    height: 9px;
    padding: 0;
  }
  /* A little larger than the strip, to be readable, and over what is beside it. */
  input.marker {
    z-index: 1;
    height: 18px;
    padding: 0 4px;
    border: none;
    border-radius: 2px;
    outline: 1px solid var(--focus-ring);
    outline-offset: -1px;
    background: var(--well);
    color: var(--text);
    font-size: var(--fs-small);
    font-weight: 500;
    line-height: 18px;
    text-align: left;
    cursor: text;
    user-select: text;
    -webkit-user-select: text;
  }
  .marker.moving {
    z-index: 1;
    cursor: ew-resize;
  }
  /* Beside the marker, over the bar numbers. */
  .readout {
    position: absolute;
    z-index: 1;
    bottom: 3px;
    margin-left: 6px;
    padding: 2px 6px;
    border-radius: var(--r-s);
    background: var(--raised);
    box-shadow: 0 0 0 1px var(--edge);
    font-size: var(--fs-small);
    white-space: nowrap;
    pointer-events: none;
  }
  .readout.flip {
    transform: translateX(calc(-100% - 12px));
  }
  button.marker:hover {
    background: var(--text);
  }
  button.marker:focus-visible {
    outline-offset: -2px;
    outline-color: var(--on-color);
  }
  .ruler:hover {
    background-color: var(--raised);
  }
  .ruler:focus-visible {
    outline-offset: -2px;
  }
  .bar {
    position: absolute;
    top: var(--strip);
    bottom: 0;
    padding: 6px 0 0 6px;
    border-left: 1px solid var(--edge);
    font-size: var(--fs-small);
    line-height: 1;
    font-weight: 500;
    color: var(--text-dim);
    pointer-events: none;
  }
  .beat {
    border-left-color: transparent; /* the tick marks it already */
    color: var(--text-faint);
  }
  .cap {
    position: absolute;
    left: -6px;
    bottom: 0;
    width: 13px;
    height: 11px;
    background: var(--playhead);
    clip-path: polygon(0 0, 100% 0, 100% 40%, 50% 100%, 0 40%);
    pointer-events: none;
  }
</style>
