<script lang="ts">
  import ToggleButton from "./ToggleButton.svelte";
  import type { Track } from "./state.svelte";

  let { track }: { track: Track } = $props();
</script>

<div class="toggles">
  <ToggleButton
    kind="mute"
    name={track.name}
    active={track.muted}
    onToggle={() => (track.muted = !track.muted)}
  />
  <ToggleButton
    kind="solo"
    name={track.name}
    active={track.solo}
    onToggle={() => (track.solo = !track.solo)}
  />
  <ToggleButton
    kind="arm"
    name={track.name}
    active={track.armed}
    onToggle={() => (track.armed = !track.armed)}
  />
</div>

<style>
  .toggles {
    display: flex;
    gap: 3px;
  }
</style>
