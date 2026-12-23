<script lang="ts">
  import { drag } from "./drag";
  import { formatPan } from "./format";
  import { panEdit } from "./history.svelte";
  import type { Channel } from "./state.svelte";

  let { channel }: { channel: Channel } = $props();

  const SWEEP = 135; // degrees either side of centre
  const point = (deg: number, r: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(14 + r * Math.cos(a)).toFixed(2)} ${(14 + r * Math.sin(a)).toFixed(2)}`;
  };
  const arc = (from: number, to: number) =>
    `M${point(from, 11.5)}A11.5 11.5 0 ${to - from > 180 ? 1 : 0} 1 ${point(to, 11.5)}`;
  const angle = $derived(channel.pan * SWEEP);
</script>

<div
  class="knob"
  role="slider"
  tabindex="0"
  aria-label="{channel.name} pan"
  aria-valuemin="-100"
  aria-valuemax="100"
  aria-valuenow={Math.round(channel.pan * 100)}
  aria-valuetext={formatPan(channel.pan)}
  title="Drag up or down to pan. Double-click to centre."
  {@attach drag({
    edit: panEdit(channel),
    get: () => (channel.pan + 1) / 2,
    set: (v) => (channel.pan = Math.round((v * 2 - 1) * 100) / 100),
    reset: () => (channel.pan = 0),
    travel: () => 140,
  })}
>
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <path class="track" d={arc(-SWEEP, SWEEP)} />
    <path class="value" d={arc(Math.min(0, angle), Math.max(0, angle))} />
    <circle cx="14" cy="14" r="8" />
    <path class="needle" d="M14 7.5V11.5" transform="rotate({angle} 14 14)" />
  </svg>
</div>

<style>
  .knob {
    border-radius: 50%;
    cursor: ns-resize;
  }
  svg {
    display: block;
    fill: none;
    stroke-linecap: round;
  }
  .track {
    stroke: var(--well);
    stroke-width: 2.5;
  }
  .value {
    stroke: var(--c, var(--text));
    stroke-width: 2.5;
  }
  circle {
    fill: #484b51;
    stroke: rgb(0 0 0 / 0.5);
  }
  .knob:hover circle {
    fill: #575a61;
  }
  .needle {
    stroke: var(--text);
    stroke-width: 2;
  }
</style>
