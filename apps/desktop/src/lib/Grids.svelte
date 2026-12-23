<script lang="ts">
  import { GRIDS } from "./state.svelte";

  let {
    label,
    value,
    dim = false,
    onPick,
  }: {
    /** Accessible name; "Grid" is what shows. */
    label: string;
    value: number;
    /** True while the grid has no effect. */
    dim?: boolean;
    onPick: (beats: number) => void;
  } = $props();
</script>

<div class={["steps", { dim }]} role="group" aria-label={label}>
  <span>Grid</span>
  {#each GRIDS as g (g.label)}
    <button aria-pressed={value === g.beats} onclick={() => onPick(g.beats)}>{g.label}</button>
  {/each}
</div>

<style>
  .steps {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  span {
    margin-right: 6px;
  }
  button {
    height: 20px;
    padding: 0 7px;
    border-radius: var(--r-s);
    font-weight: 500;
    color: var(--text-dim);
  }
  button:hover {
    background: var(--hover);
    color: var(--text);
  }
  button[aria-pressed="true"] {
    background: var(--raised);
    color: var(--text);
    font-weight: 600;
  }
  .dim button {
    color: var(--text-faint);
  }
</style>
