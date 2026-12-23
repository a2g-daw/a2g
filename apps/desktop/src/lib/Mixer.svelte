<script lang="ts">
  import { tick } from "svelte";
  import Fader from "./Fader.svelte";
  import { formatDb, formatPan } from "./format";
  import { toggleMute } from "./history.svelte";
  import Knob from "./Knob.svelte";
  import { isAudible, master, selection, tracks, view } from "./state.svelte";
  import ToggleButton from "./ToggleButton.svelte";
  import TrackToggles from "./TrackToggles.svelte";

  const MIN_STRIP = 148;
  let trackArea = $state(0);
  // Whole strip widths always fill the console; spare ones show as blank bays.
  const stripW = $derived(trackArea / Math.max(1, Math.floor(trackArea / MIN_STRIP)));

  /* `view` follows only when the pixels change, as in the arrangement, so that a
     window wide enough for every strip does not wear down what a file says. */
  let scroller = $state<HTMLElement>();
  let seen = 0;
  function rememberScroll() {
    if (!scroller || scroller.scrollLeft === seen) return;
    seen = scroller.scrollLeft;
    view.mixerLeft = Math.max(0, seen) / stripW;
  }
  $effect(() => {
    if (stripW) restoreScroll(view.mixerLeft * stripW);
  });
  async function restoreScroll(left: number) {
    await tick(); // the strips take their width from the same change
    // Writing back what the user just scrolled to could stop a moving scroll.
    if (!scroller) return;
    if (Math.abs(scroller.scrollLeft - left) > 1) scroller.scrollLeft = left;
    seen = scroller.scrollLeft;
  }
</script>

<div class="mixer">
  <div
    class="channels"
    bind:this={scroller}
    bind:clientWidth={trackArea}
    onscroll={rememberScroll}
    style="--strip:{stripW}px"
  >
    {#each tracks as t (t.id)}
      <div
        class={["strip", { selected: t.id === selection.trackId, silent: !isAudible(t) }]}
        data-track={t.id}
        style="--c:{t.color}"
        role="group"
        aria-label={t.name}
        onpointerdown={() => selection.selectTrack(t.id)}
      >
        <button
          class="name"
          aria-pressed={t.id === selection.trackId}
          onclick={() => selection.selectTrack(t.id)}>{t.name}</button
        >
        <div class="pan"><Knob channel={t} /><span>{formatPan(t.pan)}</span></div>
        <Fader channel={t} />
        <div class="db">{formatDb(t.volume)}</div>
        <TrackToggles track={t} />
      </div>
    {/each}
  </div>

  <div class="strip master" style="--c:{master.color}" role="group" aria-label={master.name}>
    <div class="name">{master.name}</div>
    <div class="pan"><Knob channel={master} /><span>{formatPan(master.pan)}</span></div>
    <Fader channel={master} meterWidth={9} />
    <div class="db">{formatDb(master.volume)}</div>
    <ToggleButton
      kind="mute"
      name={master.name}
      active={master.muted}
      onToggle={() => toggleMute(master)}
    />
  </div>
</div>

<style>
  .mixer {
    display: flex;
    gap: 8px;
    height: 100%;
    padding: 8px;
    background: var(--canvas);
  }
  .channels,
  .strip.master {
    border-radius: 6px;
    box-shadow: 0 0 0 1px var(--line);
  }
  .channels {
    display: flex;
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    /* The console bed: one blank bay per strip width. */
    background:
      repeating-linear-gradient(
        to right,
        transparent 0 calc(var(--strip) - 1px),
        var(--line) calc(var(--strip) - 1px) var(--strip)
      ),
      linear-gradient(#1b1c1f, #18191b);
  }
  .strip {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: var(--strip);
    flex: none;
    padding-bottom: 10px;
    background: var(--panel);
    border-right: 1px solid var(--line);
  }
  .strip.selected {
    background: var(--raised);
  }
  .strip.master {
    width: 160px;
    border-right: none;
    overflow: hidden;
  }
  .name {
    width: 100%;
    flex: none;
    height: 24px;
    padding: 0 8px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: center;
    line-height: 22px;
    font-weight: 600;
    border-top: 2px solid var(--c);
  }
  button.name:hover {
    background: var(--hover);
  }
  .selected .name,
  .selected button.name:hover {
    background: var(--c);
    color: var(--on-color);
  }
  .name:focus-visible {
    outline-offset: -2px;
  }
  .pan {
    position: relative; /* the knob is centred; its value hangs beside it */
  }
  .pan span {
    position: absolute;
    left: calc(100% + 5px);
    top: 7px;
    line-height: 1;
    font-size: var(--fs-small);
    color: var(--text-dim);
  }
  .db {
    min-width: 48px;
    padding: 1px 6px;
    text-align: center;
    border-radius: var(--r-s);
    background: var(--well);
    font-size: var(--fs-small);
    font-weight: 500;
  }
  .silent .db,
  .silent .pan span {
    color: var(--text-faint);
  }
</style>
