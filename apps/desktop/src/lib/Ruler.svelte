<script lang="ts">
  import { formatPosition } from "./format";
  import { BEATS_PER_BAR, TOTAL_BEATS, transport } from "./state.svelte";

  let { ppb }: { /** Pixels per beat. */ ppb: number } = $props();

  const BEAT_LABELS_FROM = 80; // pixels per beat
  const beats = $derived(
    ppb < BEAT_LABELS_FROM
      ? []
      : Array.from({ length: TOTAL_BEATS }, (_, i) => i).filter((i) => i % BEATS_PER_BAR),
  );

  let el: HTMLDivElement;
  const bars = Array.from({ length: TOTAL_BEATS / BEATS_PER_BAR }, (_, i) => i);

  function seek(e: PointerEvent) {
    transport.seek((e.clientX - el.getBoundingClientRect().left) / ppb);
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault(); // keep mouse use from leaving a focus ring behind
    el.setPointerCapture(e.pointerId);
    transport.scrubbing = true;
    seek(e);
  }
  function key(e: KeyboardEvent) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    transport.seek(transport.position + dir * (e.shiftKey ? BEATS_PER_BAR : 1));
  }
</script>

<div
  bind:this={el}
  class="ruler"
  style="width:{TOTAL_BEATS * ppb}px; --beat:{ppb}px; --bar:{ppb * BEATS_PER_BAR}px"
  role="slider"
  tabindex="0"
  aria-label="Playhead position"
  aria-valuemin="0"
  aria-valuemax={TOTAL_BEATS}
  aria-valuenow={Math.floor(transport.position)}
  aria-valuetext={formatPosition(transport.position)}
  title="Click or drag to move the playhead"
  onpointerdown={down}
  onpointermove={(e) => transport.scrubbing && seek(e)}
  onlostpointercapture={() => (transport.scrubbing = false)}
  onkeydown={key}
>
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

<style>
  .ruler {
    position: relative;
    flex: none;
    height: 100%;
    overflow: hidden;
    cursor: pointer;
    touch-action: none;
    background:
      repeating-linear-gradient(to right, var(--edge) 0 1px, transparent 1px var(--beat)) 0 100% /
        100% 5px no-repeat,
      var(--panel);
  }
  .ruler:hover {
    background-color: var(--raised);
  }
  .ruler:focus-visible {
    outline-offset: -2px;
  }
  .bar {
    position: absolute;
    top: 0;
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
