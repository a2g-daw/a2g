<script lang="ts">
  import { keysOn, SHORTCUTS } from "./command-list";
  import { mac } from "./format";

  let { onclose }: { onclose: () => void } = $props();
  const keys = (row: (typeof SHORTCUTS)[number]["keys"][number]) => keysOn(mac ? "mac" : "windows", row);
</script>

<dialog aria-labelledby="shortcuts-title" {onclose} {@attach (el) => el.showModal()}>
  <header>
    <h2 id="shortcuts-title">Keyboard shortcuts</h2>
    <form method="dialog"><button>Close</button></form>
  </header>
  <div class="groups">
    {#each SHORTCUTS as group (group.title)}
      <section>
        <h3>{group.title}</h3>
        {#if group.note}<p>{group.note}</p>{/if}
        <dl>
          {#each group.keys.filter((row) => keys(row).length) as row (row.does)}
            <div>
              <dt>{#each keys(row) as key (key)}<kbd>{key}</kbd>{/each}</dt>
              <dd>{row.does}</dd>
            </div>
          {/each}
        </dl>
      </section>
    {/each}
  </div>
</dialog>

<style>
  dialog {
    width: min(860px, calc(100vw - 48px));
    max-height: calc(100vh - 48px);
    margin: auto;
    padding: 18px;
    border: 1px solid var(--edge);
    border-radius: 8px;
    background: var(--raised);
    color: var(--text);
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.6);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }
  h2 {
    margin: 0;
    font-size: var(--fs-title);
    font-weight: 650;
  }
  button {
    height: 28px;
    padding: 0 14px;
    border-radius: var(--r-m);
    background: var(--hover);
    font-weight: 500;
  }
  button:hover {
    background: var(--edge);
  }
  .groups {
    columns: 2;
    column-gap: 28px;
  }
  section {
    break-inside: avoid;
    margin-bottom: 16px;
  }
  h3 {
    margin: 0 0 4px;
    font-size: inherit;
    font-weight: 600;
  }
  p {
    margin: 0 0 4px;
    color: var(--text-dim);
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    gap: 10px;
    padding: 3px 0;
  }
  dt {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-content: start;
    gap: 4px;
    width: 116px;
  }
  dd {
    margin: 0;
    color: var(--text-dim);
  }
  kbd {
    padding: 0 5px;
    border-radius: var(--r-s);
    background: var(--hover);
    font: inherit;
    font-size: var(--fs-small);
    white-space: nowrap;
  }
</style>
