<script lang="ts">
  import { project } from "./project.svelte";

  let save: HTMLButtonElement;
  const answer = (a: "save" | "discard" | "cancel") => project.question?.answer(a);
</script>

<dialog
  aria-labelledby="save-title"
  {@attach (el) => {
    el.showModal();
    save.focus();
  }}
  oncancel={(e) => {
    e.preventDefault();
    answer("cancel");
  }}
>
  <h2 id="save-title">Save your edits to {project.fileName}?</h2>
  <p>They will be lost if you don’t save them.</p>
  <div class="answers">
    <button class="discard" onclick={() => answer("discard")}>Don’t save</button>
    <button onclick={() => answer("cancel")}>Cancel</button>
    <button class="save" bind:this={save} onclick={() => answer("save")}>Save</button>
  </div>
</dialog>

<style>
  dialog {
    width: 380px;
    margin: auto;
    padding: 18px 18px 16px;
    border: 1px solid var(--edge);
    border-radius: 8px;
    background: var(--raised);
    color: var(--text);
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.6);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }
  h2 {
    margin: 0;
    overflow-wrap: anywhere;
    font-size: var(--fs-title);
    font-weight: 650;
  }
  p {
    margin: 6px 0 18px;
    color: var(--text-dim);
  }
  .answers {
    display: flex;
    gap: 8px;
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
  .discard {
    margin-right: auto;
  }
  .save {
    background: var(--text);
    color: var(--on-color);
  }
  .save:hover {
    background: #fff;
  }
</style>
