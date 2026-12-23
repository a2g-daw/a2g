import { tick } from "svelte";
import { selection } from "./state.svelte";

/** Scrolls the selected track into view, in the arrangement and the mixer. */
export async function revealTrack() {
  await tick();
  for (const el of document.querySelectorAll(`[data-track="${CSS.escape(selection.trackId)}"]`)) {
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}
