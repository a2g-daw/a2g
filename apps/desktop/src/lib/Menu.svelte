<script lang="ts" module>
  import type { IconName } from "./Icon.svelte";

  export interface MenuItem {
    label: string;
    icon?: IconName;
    /** Its shortcut, for show. */
    keys?: string;
    run: () => void;
  }
</script>

<script lang="ts">
  import Icon from "./Icon.svelte";

  let {
    x,
    y,
    label,
    items,
    opener,
    onClose,
  }: {
    x: number;
    y: number;
    label: string;
    items: MenuItem[];
    /** A button that closes the menu itself when pressed again. */
    opener?: HTMLElement;
    onClose: () => void;
  } = $props();

  let el: HTMLElement;
  let width = $state(0);
  let height = $state(0);
  // Kept inside the window, away from the edges.
  const left = $derived(Math.max(4, Math.min(x, window.innerWidth - width - 4)));
  const top = $derived(Math.max(4, Math.min(y, window.innerHeight - height - 4)));

  // Focus goes back only to a control that was reached with the keyboard.
  const focused = document.activeElement;
  const back = focused instanceof HTMLElement && focused.matches(":focus-visible") ? focused : null;

  function pick(e: MouseEvent, item: MenuItem) {
    e.stopPropagation(); // the app would take focus from what the item opens
    onClose();
    item.run();
  }
  /* Caught before the app's shortcuts, which must not act behind a menu. */
  function key(e: KeyboardEvent) {
    if (e.code === "Space") return; // always play and stop
    e.stopPropagation();
    if (e.key === "Enter") return; // presses the focused item
    e.preventDefault();
    if (e.key === "Escape" || e.key === "Tab") {
      onClose();
      back?.focus();
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    const buttons = [...el.querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = at < 0 && step < 0 ? buttons.length - 1 : at + step;
    buttons[(next + buttons.length) % buttons.length].focus();
  }
  function outside(e: PointerEvent) {
    const target = e.target as Node;
    if (!el.contains(target) && !opener?.contains(target)) onClose();
  }
</script>

<svelte:window
  onkeydowncapture={key}
  onpointerdowncapture={outside}
  onwheelcapture={onClose}
  onresize={onClose}
  onblur={onClose}
/>

<div
  bind:this={el}
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  class="menu"
  role="menu"
  tabindex="-1"
  aria-label={label}
  style="left:{left}px; top:{top}px"
  oncontextmenu={(e) => e.preventDefault()}
>
  {#each items as item (item.label)}
    <button role="menuitem" onclick={(e) => pick(e, item)}>
      {#if item.icon}<Icon name={item.icon} size={14} />{/if}{item.label}
      {#if item.keys}<span>{item.keys}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .menu {
    position: fixed;
    z-index: 20;
    min-width: 156px;
    padding: 4px;
    border: 1px solid var(--edge);
    border-radius: 6px;
    background: var(--raised);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.55);
  }
  button {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    height: 26px;
    padding: 0 10px;
    border-radius: var(--r-s);
    text-align: left;
    white-space: nowrap;
  }
  span {
    margin-left: auto;
    padding-left: 20px;
    color: var(--text-faint);
  }
  button:hover,
  button:focus-visible {
    background: color-mix(in srgb, var(--text) 16%, var(--raised));
    outline: none;
  }
</style>
