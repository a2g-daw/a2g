<script lang="ts">
  import { COMMANDS, TOOLBAR, type CommandId, type Listed } from "./command-list";
  import { commands, run, type Command } from "./commands";
  import Icon from "./Icon.svelte";

  const labelOf = (id: CommandId) => (COMMANDS[id] as Listed).short ?? COMMANDS[id].label;

  /** "Split clip at the playhead (⌘E). Select a clip to split" */
  const tip = (name: string, keys?: string, blocked?: string) =>
    `${name}${keys ? ` (${keys})` : ""}${blocked ? `. ${blocked}` : ""}`;
</script>

<div class="toolbar">
  {#each TOOLBAR as group (group.label)}
    <div class="group" role="group" aria-label={group.label}>
      {#each group.items as id (id)}
        {@const label = labelOf(id)}
        {@const command: Command = commands[id]}
        <button
          aria-label={label}
          title={tip(command.name(), command.keys, command.blocked?.())}
          disabled={command.blocked?.() !== undefined}
          onclick={() => run(command)}><Icon name={id} size={15} /><span>{label}</span></button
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
