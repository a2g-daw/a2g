/* Keeps zoom and scroll across reloads. This belongs to the window, not the
   project, so it stays out of `.a2g`. */

import { view } from "./state.svelte";

const KEY = "a2g.view";
const FIELDS = ["zoom", "left", "top", "ppb", "rowH"] as const;

/** Unusable or missing values leave the defaults; the editors clamp the rest. */
export function loadView() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    for (const field of FIELDS) {
      if (Number.isFinite(saved?.[field])) view[field] = saved[field];
    }
  } catch {
    // No storage, or damaged: start with the defaults.
  }
}

/** The current view as it will be stored. */
export const viewData = () => JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f, view[f]])));

export function saveView(data = viewData()) {
  try {
    localStorage.setItem(KEY, data);
  } catch {
    // Without storage the view just starts fresh next time.
  }
}
