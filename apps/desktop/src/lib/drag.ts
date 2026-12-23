/* Relative-drag behaviour for faders, knobs and number fields.
   Works on a normalised 0..1 value. Shift = fine, double-click = reset. */

import { history, type Edit } from "./history.svelte";

export interface DragOptions {
  /** Set for project values, to make each drag one undo step. */
  edit?: Edit;
  get: () => number;
  set: (value: number) => void;
  reset: () => void;
  /** Pixels of vertical travel that cover the whole range. */
  travel: (node: HTMLElement) => number;
}

const FINE = 0.15;
const KEYS: Record<string, number> = {
  ArrowUp: 0.01,
  ArrowRight: 0.01,
  ArrowDown: -0.01,
  ArrowLeft: -0.01,
  PageUp: 0.1,
  PageDown: -0.1,
  Home: -1,
  End: 1,
};

/** Svelte attachment: `{@attach drag({ ... })}`. */
export const drag = (options: DragOptions) => (node: HTMLElement) => {
  const apply = (v: number) => options.set(Math.min(1, Math.max(0, v)));

  // Unclamped, so the control stays glued to the pointer past either end.
  let value = 0;
  let lastY = 0;
  let recording = false;

  function record(change: () => void) {
    if (options.edit) history.run(options.edit, change);
    else change();
  }

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault(); // keep mouse use from leaving a focus ring behind
    node.setPointerCapture(e.pointerId);
    value = options.get();
    lastY = e.clientY;
    if (options.edit) {
      history.begin(options.edit);
      recording = true;
    }
  }
  function up() {
    if (recording) history.commit();
    recording = false;
  }
  function move(e: PointerEvent) {
    if (!node.hasPointerCapture(e.pointerId)) return;
    value += ((lastY - e.clientY) / options.travel(node)) * (e.shiftKey ? FINE : 1);
    lastY = e.clientY;
    apply(value);
  }
  function key(e: KeyboardEvent) {
    const step = KEYS[e.key];
    if (!step || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    record(() => apply(options.get() + step * (e.shiftKey ? FINE : 1)));
  }
  const reset = () => record(options.reset);

  node.style.touchAction = "none";
  node.addEventListener("pointerdown", down);
  node.addEventListener("pointermove", move);
  node.addEventListener("lostpointercapture", up);
  node.addEventListener("keydown", key);
  node.addEventListener("dblclick", reset);
  return () => {
    up();
    node.removeEventListener("pointerdown", down);
    node.removeEventListener("pointermove", move);
    node.removeEventListener("lostpointercapture", up);
    node.removeEventListener("keydown", key);
    node.removeEventListener("dblclick", reset);
  };
};
