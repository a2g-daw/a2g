<script lang="ts">
  import { commands, run, type Command } from "./commands";
  import Icon, { type IconName } from "./Icon.svelte";

  const GROUPS: { label: string; items: { label: string; icon: IconName; command: Command }[] }[] = [
    {
      label: "File",
      items: [
        { label: "New", icon: "new", command: commands.new },
        { label: "Open", icon: "open", command: commands.open },
        { label: "Save", icon: "save", command: commands.save },
      ],
    },
    {
      label: "History",
      items: [
        { label: "Undo", icon: "undo", command: commands.undo },
        { label: "Redo", icon: "redo", command: commands.redo },
      ],
    },
    {
      label: "Clipboard",
      items: [
        { label: "Cut", icon: "cut", command: commands.cut },
        { label: "Copy", icon: "copy", command: commands.copy },
        { label: "Paste", icon: "paste", command: commands.paste },
        { label: "Delete", icon: "delete", command: commands.delete },
      ],
    },
    {
      label: "Edit",
      items: [
        { label: "Split", icon: "split", command: commands.split },
        { label: "Duplicate", icon: "duplicate", command: commands.duplicate },
        { label: "Select all", icon: "selectAll", command: commands.selectAll },
        { label: "Quantize", icon: "quantize", command: commands.quantize },
      ],
    },
  ];

  /** "Split clip at the playhead (⌘E). Select a clip to split" */
  const tip = (name: string, keys?: string, blocked?: string) =>
    `${name}${keys ? ` (${keys})` : ""}${blocked ? `. ${blocked}` : ""}`;
</script>

<div class="toolbar">
  {#each GROUPS as group (group.label)}
    <div class="group" role="group" aria-label={group.label}>
      {#each group.items as { label, icon, command } (label)}
        <button
          aria-label={label}
          title={tip(command.name(), command.keys, command.blocked?.())}
          disabled={command.blocked?.() !== undefined}
          onclick={() => run(command)}><Icon name={icon} size={15} /><span>{label}</span></button
        >
      {/each}
    </div>
  {/each}
</div>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    flex: none;
    height: 34px;
    padding: 0 8px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }
  .group {
    display: flex;
    gap: 2px;
  }
  .group + .group {
    margin-left: 8px;
    padding-left: 8px;
    border-left: 1px solid var(--line-soft);
  }
  button {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 8px 0 6px;
    border-radius: var(--r-s);
    font-weight: 500;
    white-space: nowrap;
    color: var(--text-dim);
  }
  button:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  button:active:not(:disabled) {
    background: var(--raised);
  }
  button:disabled {
    color: #5c6067; /* still readable: the row is there to show what exists */
    cursor: default;
  }
  /* Where the labels stop fitting. */
  @media (max-width: 1000px) {
    button {
      padding: 0 6px;
    }
    span {
      display: none;
    }
  }
</style>
