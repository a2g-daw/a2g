<script lang="ts">
  import Icon from "./Icon.svelte";

  let {
    axis = "",
    hint,
    atMin,
    atMax,
    step = 1.5,
    keys,
    onZoom,
    fit,
  }: {
    /** What is zoomed, when there is more than one choice: "time", "pitch". */
    axis?: string;
    /** The wheel shortcut, for the tooltips. */
    hint: string;
    atMin: boolean;
    atMax: boolean;
    step?: number;
    /** The keys for zooming out and in. */
    keys: readonly [string, string];
    onZoom: (factor: number) => void;
    /** Adds a button that fits something to the view. */
    fit?: { label: string; run: () => void };
  } = $props();

  const suffix = $derived(axis && ` ${axis}`);
</script>

<div class="zoom">
  <button
    aria-label="Zoom out{suffix}"
    title="Zoom out{suffix} ({keys[0]}, or {hint})"
    disabled={atMin}
    onclick={() => onZoom(1 / step)}><Icon name="minus" size={14} /></button
  >
  <button
    aria-label="Zoom in{suffix}"
    title="Zoom in{suffix} ({keys[1]}, or {hint})"
    disabled={atMax}
    onclick={() => onZoom(step)}><Icon name="plus" size={14} /></button
  >
  {#if fit}
    <button aria-label={fit.label} title="{fit.label} (F)" onclick={fit.run}
      ><Icon name="fit" size={14} /></button
    >
  {/if}
</div>

<style>
  .zoom {
    display: flex;
    gap: 2px;
  }
  button {
    display: grid;
    place-items: center;
    width: 22px;
    height: 20px;
    border-radius: var(--r-s);
    color: var(--text-dim);
  }
  button:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  button:disabled {
    color: var(--edge);
    cursor: default;
  }
</style>
