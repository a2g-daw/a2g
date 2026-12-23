<script lang="ts">
  import { toggleArm, toggleMute, toggleSolo } from "./history.svelte";
  import ToggleButton from "./ToggleButton.svelte";
  import type { Track } from "./state.svelte";

  let { track }: { track: Track } = $props();
</script>

<div class="toggles">
  <ToggleButton
    kind="mute"
    name={track.name}
    active={track.muted}
    onToggle={() => toggleMute(track)}
  />
  <ToggleButton
    kind="solo"
    name={track.name}
    active={track.solo}
    onToggle={() => toggleSolo(track)}
  />
  <ToggleButton
    kind="arm"
    name={track.name}
    active={track.armed}
    onToggle={() => toggleArm(track)}
  />
</div>

<style>
  .toggles {
    display: flex;
    gap: 3px;
  }
</style>
