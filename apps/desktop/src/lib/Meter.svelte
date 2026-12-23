<script lang="ts">
  import { gainToTravel } from "./format";
  import type { Channel } from "./state.svelte";

  let { channel, width = 5 }: { channel: Channel; width?: number } = $props();
</script>

{#snippet bar(level: number, peak: number)}
  <span class="bar" style="width:{width}px">
    <i class="fill" style="clip-path:inset({(1 - gainToTravel(level)) * 100}% 0 0 0)"></i>
    {#if peak > 0}
      <i class="peak" style="bottom:calc({gainToTravel(peak) * 100}% - 1px)"></i>
    {/if}
  </span>
{/snippet}

<span class="meter" aria-hidden="true">
  {@render bar(channel.left, channel.peakLeft)}
  {@render bar(channel.right, channel.peakRight)}
</span>

<style>
  .meter {
    display: flex;
    gap: 1px;
    height: 100%;
  }
  .bar {
    position: relative;
    height: 100%;
    background: var(--well);
    border-radius: 1px;
    overflow: hidden;
  }
  .fill {
    position: absolute;
    inset: 0;
    /* Travel scale: 50% is -6 dB, 71% is 0 dB; anything above is clipping. */
    background: linear-gradient(
      to top,
      color-mix(in srgb, var(--meter) 70%, #000) 0%,
      var(--meter) 50%,
      var(--meter-warn) 60%,
      var(--meter-warn) 70.7%,
      var(--meter-peak) 70.7%
    );
  }
  .peak {
    position: absolute;
    left: 0;
    right: 0;
    height: 1px;
    background: var(--text);
  }
</style>
