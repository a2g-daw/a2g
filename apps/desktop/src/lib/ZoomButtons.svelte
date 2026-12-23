<script lang="ts">
  import Icon from "./Icon.svelte";

  let {
    axis = "",
    hint,
    atMin,
    atMax,
    step = 1.5,
    onZoom,
  }: {
    /** What is zoomed, when there is more than one choice: "time", "pitch". */
    axis?: string;
    /** The wheel shortcut, for the tooltip. */
    hint: string;
    atMin: boolean;
    atMax: boolean;
    step?: number;
    onZoom: (factor: number) => void;
  } = $props();

  const suffix = $derived(axis && ` ${axis}`);
</script>

<div class="zoom">
  <button
    aria-label="Zoom out{suffix}"
    title="Zoom out{suffix} ({hint})"
    disabled={atMin}
    onclick={() => onZoom(1 / step)}><Icon name="minus" size={14} /></button
  >
  <button
    aria-label="Zoom in{suffix}"
    title="Zoom in{suffix} ({hint})"
    disabled={atMax}
    onclick={() => onZoom(step)}><Icon name="plus" size={14} /></button
  >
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
