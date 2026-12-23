<script lang="ts">
  import Icon from "./Icon.svelte";

  let {
    kind,
    active,
    name,
    onToggle,
  }: {
    kind: "mute" | "solo" | "arm";
    active: boolean;
    /** Channel name, for the accessible label. */
    name: string;
    onToggle: () => void;
  } = $props();

  const LABELS = { mute: "Mute", solo: "Solo", arm: "Record arm" };
  const HINTS = { mute: "Mute (M)", solo: "Solo (S)", arm: "Record arm (R)" };
</script>

<button
  class={[`toggle ${kind}`, { active }]}
  aria-pressed={active}
  aria-label="{LABELS[kind]} {name}"
  title={HINTS[kind]}
  onclick={onToggle}
>
  {#if kind === "arm"}
    <Icon name="record" size={12} />
  {:else}
    {kind === "mute" ? "M" : "S"}
  {/if}
</button>

<style>
  .toggle {
    --on: var(--mute);
    display: grid;
    place-items: center;
    width: 24px;
    height: 20px;
    flex: none;
    border-radius: var(--r-s);
    border: 1px solid var(--edge);
    background: var(--panel);
    color: var(--text-dim);
    font-size: var(--fs-small);
    font-weight: 650;
    line-height: 1;
  }
  .solo {
    --on: var(--solo);
  }
  .arm {
    --on: var(--record);
    color: var(--text-faint);
  }
  .toggle:hover {
    background: var(--hover);
    color: var(--on);
  }
  .toggle.active {
    background: var(--on);
    border-color: var(--on);
    color: var(--on-color);
  }
  .toggle.arm.active {
    color: #fff;
  }
  .toggle.active:hover {
    background: color-mix(in srgb, var(--on) 86%, #fff);
  }
</style>
