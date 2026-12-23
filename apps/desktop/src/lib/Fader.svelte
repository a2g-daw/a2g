<script lang="ts">
  import { drag } from "./drag";
  import { dbToTravel, formatDb, gainToTravel, travelToGain, UNITY_TRAVEL } from "./format";
  import { volumeEdit } from "./history.svelte";
  import Meter from "./Meter.svelte";
  import type { Channel } from "./state.svelte";

  let { channel, meterWidth }: { channel: Channel; meterWidth?: number } = $props();

  const CAP_H = 24;
  const MARKS = [
    { label: "+6", at: 1 },
    { label: "0", at: UNITY_TRAVEL, unity: true },
    { label: "6", at: dbToTravel(-6), minor: true },
    { label: "12", at: dbToTravel(-12) },
    { label: "24", at: dbToTravel(-24), minor: true },
    { label: "∞", at: 0 },
  ];
</script>

<div class="fader" style="--cap:{CAP_H}px">
  <div class="scale" aria-hidden="true">
    {#each MARKS as m (m.label)}
      <span class={{ unity: m.unity, minor: m.minor }} style="bottom:{m.at * 100}%">{m.label}</span>
    {/each}
  </div>
  <div
    class="slot"
    role="slider"
    tabindex="0"
    aria-label="{channel.name} volume"
    aria-orientation="vertical"
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow={Math.round(gainToTravel(channel.volume) * 100)}
    aria-valuetext="{formatDb(channel.volume)} dB"
    title="Drag to set volume. Shift for fine control, double-click for 0 dB."
    {@attach drag({
      edit: volumeEdit(channel),
      get: () => gainToTravel(channel.volume),
      set: (v) => (channel.volume = travelToGain(v)),
      reset: () => (channel.volume = 1),
      travel: (node) => node.clientHeight - CAP_H,
    })}
  >
    <span class="ticks">
      {#each MARKS as m (m.label)}
        <i class={{ unity: m.unity, minor: m.minor }} style="bottom:{m.at * 100}%"></i>
      {/each}
    </span>
    <span class="rail"></span>
    <span class="cap" style="bottom:calc({gainToTravel(channel.volume)} * (100% - {CAP_H}px))"
    ></span>
  </div>
  <div class="level"><Meter {channel} width={meterWidth} /></div>
</div>

<style>
  .fader {
    display: flex;
    justify-content: center;
    gap: 5px;
    flex: 1;
    min-height: 0;
  }
  /* Scale and meter share the cap's travel, so all three line up. */
  .scale,
  .level {
    width: 20px; /* equal sides centre the cap in the strip */
    margin: calc(var(--cap) / 2) 0;
  }
  .scale {
    position: relative;
    container-type: size;
    font-size: var(--fs-micro);
    line-height: 1;
    color: var(--text-faint);
  }
  .scale span {
    position: absolute;
    right: 0;
    transform: translateY(50%);
  }
  .scale .unity {
    color: var(--text);
    font-weight: 700;
  }
  .ticks {
    position: absolute;
    inset: calc(var(--cap) / 2) 0;
    container-type: size;
  }
  .ticks i {
    position: absolute;
    inset-inline: 2px;
    height: 1px;
    margin-bottom: -0.5px;
    background: var(--edge);
  }
  .ticks .unity {
    inset-inline: 0;
    height: 2px;
    margin-bottom: -1px;
    background: var(--text-dim);
  }
  /* A short panel has no room for every mark. */
  @container (max-height: 80px) {
    .minor {
      display: none;
    }
  }
  .slot {
    position: relative;
    width: 36px;
    border-radius: var(--r-s);
    cursor: grab;
  }
  .slot:active {
    cursor: grabbing;
  }
  .rail {
    position: absolute;
    left: 50%;
    top: calc(var(--cap) / 2 - 3px);
    bottom: calc(var(--cap) / 2 - 3px);
    width: 4px;
    margin-left: -2px;
    border-radius: 2px;
    background: var(--well);
    box-shadow: 0 1px 0 rgb(255 255 255 / 0.06);
  }
  .cap {
    position: absolute;
    left: 7px;
    right: 7px;
    height: var(--cap);
    border-radius: 3px;
    background: linear-gradient(#6b6f76, #4b4e54 46%, #3a3c41 54%, #505359);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.22),
      0 0 0 1px rgb(0 0 0 / 0.55),
      0 3px 5px rgb(0 0 0 / 0.45);
  }
  .cap::after {
    content: "";
    position: absolute;
    left: 2px;
    right: 2px;
    top: calc(50% - 1px);
    height: 2px;
    border-radius: 1px;
    background: var(--c, var(--text));
  }
  .slot:hover .cap,
  .slot:active .cap {
    filter: brightness(1.18);
  }
</style>
