<script lang="ts">
  import { untrack } from "svelte";
  import Arrangement from "./lib/Arrangement.svelte";
  import Inspector from "./lib/Inspector.svelte";
  import Mixer from "./lib/Mixer.svelte";
  import PianoRoll from "./lib/PianoRoll.svelte";
  import { copyClip, deleteClip, duplicateClip, pasteClip, splitClip } from "./lib/clip-edit";
  import { alt, formatPosition, pitchName, shifted, shortcut } from "./lib/format";
  import Grids from "./lib/Grids.svelte";
  import { history, toggleArm, toggleMute, toggleSolo } from "./lib/history.svelte";
  import { addMarker } from "./lib/markers";
  import { deleteNotes, noteDrag } from "./lib/note-drag.svelte";
  import {
    copyNotes,
    duplicateNotes,
    pasteNotes,
    quantizeNotes,
    selectAllNotes,
  } from "./lib/note-edit";
  import { clipDrag } from "./lib/clip-drag.svelte";
  import { previewSound } from "./lib/preview-sound.svelte";
  import { revealTrack } from "./lib/reveal";
  import { notice, selection, transport, view } from "./lib/state.svelte";
  import { loadView, saveView, viewData } from "./lib/view-store";
  import { project } from "./lib/project.svelte";
  import SaveDialog from "./lib/SaveDialog.svelte";
  import { trackDrag } from "./lib/track-drag.svelte";
  import TransportBar from "./lib/TransportBar.svelte";
  import ZoomButtons from "./lib/ZoomButtons.svelte";

  transport.engine = previewSound;
  loadView();
  $effect(() => {
    const data = viewData();
    const timer = setTimeout(() => saveView(data), 250); // once it settles
    return () => clearTimeout(timer);
  });

  const DEFAULT_H = 324;
  const MIN_H = 264; // the mixer's faders stay usable down to here
  const KEEP_ABOVE = 300; // transport and snap bars plus a usable strip of arrangement

  let bottomH = $state(DEFAULT_H);
  let windowH = $state(1000);
  // Clamped on read, so shrinking the window never hides the arrangement.
  const maxH = $derived(Math.max(MIN_H, windowH - KEEP_ABOVE));
  const height = $derived(Math.min(maxH, Math.max(MIN_H, bottomH)));

  let grab: { y: number; h: number } | null = null;
  function grabStart(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab = { y: e.clientY, h: height };
  }
  function resizeKey(e: KeyboardEvent) {
    const dir = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    bottomH = height + dir * 20;
  }

  const isTyping = (e: Event) =>
    e.target instanceof HTMLElement &&
    (e.target.isContentEditable || e.target.matches("input:not([type=range]), textarea, select"));

  /* Space always means play/stop, even with a button focused (Enter still
     presses buttons), so it is caught before any control sees it. */
  function space(e: KeyboardEvent) {
    if (e.code !== "Space" || isTyping(e) || project.question) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "keydown" && !e.repeat) transport.togglePlay();
  }
  /* A control clicked with the mouse gives focus back, so the next Space or
     arrow key drives the project rather than lighting up that control. */
  function releaseFocus(e: MouseEvent) {
    if (e.detail > 0 && document.activeElement instanceof HTMLElement && !isTyping(e)) {
      document.activeElement.blur();
    }
  }
  function stepTrack(by: number) {
    selection.step(by);
    revealTrack();
  }
  let arrangement: Arrangement;
  $effect(() => {
    if (project.loads) untrack(() => arrangement.showProject());
  });
  let roll = $state<PianoRoll>();
  function trackEditor(e: PointerEvent) {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest(".main")) view.editor = "arrangement";
    else if (e.target.closest(".bottom")) view.editor = "pianoroll";
  }
  const ZOOMS = [
    { axis: "time", label: "Time", hint: "Ctrl or ⌘ + scroll", step: 1.5, keys: ["G", "H"] },
    { axis: "pitch", label: "Pitch", hint: "Shift + Ctrl or ⌘ + scroll", step: 1.25, keys: [shifted("G"), shifted("H")] },
  ] as const;
  const editingNotes = $derived(view.bottomTab === "pianoroll" && selection.track.kind !== "audio");
  const noteInfo = $derived.by(() => {
    const picked = selection.track.clips.flatMap((c) =>
      c.audibleNotes
        .filter((n) => selection.noteIds.has(n.id))
        .map((n) => ({ ...n, at: c.start + n.start })),
    );
    if (picked.length > 1) return `${picked.length} notes selected`;
    const [n] = picked;
    return n
      ? `${pitchName(n.pitch)} at ${formatPosition(n.at)}, velocity ${n.velocity}`
      : "Double-click in a clip to add a note";
  });

  // Working in the piano roll, commands never fall through to the clip.
  const onNotes = $derived(editingNotes && selection.scope === "notes");
  /** Runs an edit, unless a drag is still going on. */
  function edit(command: () => void) {
    if (!history.busy) command();
  }
  /** Save and open work even while a name is being typed; that is confirmed
      first. Always handled, or the browser would save or open a web page. */
  function fileKeys(e: KeyboardEvent) {
    const k = e.key.toLowerCase();
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || (k !== "s" && k !== "o")) return;
    e.preventDefault();
    if (e.repeat || history.busy || project.question) return;
    if (isTyping(e)) (e.target as HTMLElement).blur();
    if (k === "s") project.save();
    else project.open();
  }
  function commandKeys(e: KeyboardEvent) {
    if (isTyping(e) || e.altKey || !(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) history.undo();
    else if (k === "z" || (k === "y" && e.ctrlKey)) history.redo();
    else if (e.shiftKey) return;
    else if (k === "a" && editingNotes) edit(selectAllNotes);
    else if (k === "c") edit(onNotes ? copyNotes : copyClip);
    else if (!"edv".includes(k)) return;
    else if (e.repeat) e.preventDefault(); // holding a key adds one copy, not many
    else if (k === "e") edit(splitClip);
    else if (k === "d") edit(onNotes ? duplicateNotes : duplicateClip);
    else edit(onNotes ? pasteNotes : pasteClip);
    e.preventDefault();
  }
  // The editor that the zoom keys act on.
  const inRoll = $derived(editingNotes && view.editor === "pianoroll");
  /** G and H zoom out and in; with Shift, the piano roll's rows. */
  function zoomKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (k !== "g" && k !== "h") return false;
    const z = ZOOMS[e.shiftKey ? 1 : 0];
    const factor = k === "h" ? z.step : 1 / z.step;
    if (inRoll) roll?.zoom(z.axis, factor);
    else if (!e.shiftKey) arrangement.zoomBy(factor);
    return true;
  }
  function shortcuts(e: KeyboardEvent) {
    fileKeys(e);
    if (e.defaultPrevented || project.question) return; // the dialog has its own keys
    commandKeys(e);
    if (isTyping(e) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement) return; // sliders own their arrow keys
    const track = selection.track;
    if (e.key === "ArrowUp") stepTrack(-1);
    else if (e.key === "ArrowDown") stepTrack(1);
    else if (zoomKey(e)) e.preventDefault();
    else if (e.repeat) return;
    else if (e.key === "Escape") {
      const dragging = clipDrag.cancel() || noteDrag.cancel() || trackDrag.cancel();
      if (!dragging) selection.noteIds = new Set();
    } else if (e.key === "Delete" || e.key === "Backspace") edit(onNotes ? deleteNotes : deleteClip);
    else if (e.key === "q" && editingNotes) edit(quantizeNotes);
    else if (e.shiftKey && e.key.toLowerCase() === "m") edit(addMarker);
    else if (e.key === "l") transport.toggleLoop();
    else if (e.key === "c") transport.metronome = !transport.metronome;
    else if (e.key === "f" && inRoll) roll?.fitClip();
    else if (e.key === "f") arrangement.fitProject();
    else if (e.key === "m") toggleMute(track);
    else if (e.key === "s") toggleSolo(track);
    else if (e.key === "r") toggleArm(track);
    else return;
    e.preventDefault();
  }
</script>

<svelte:window
  bind:innerHeight={windowH}
  onkeydowncapture={space}
  onkeyupcapture={space}
  onkeydown={shortcuts}
  onclick={releaseFocus}
  onpointerdowncapture={trackEditor}
  onpagehide={() => saveView()}
/>

<div class="app" style="--focus-track:{selection.track.color}">
  <TransportBar />

  <div class="main">
    <Inspector />
    <Arrangement bind:this={arrangement} />
  </div>

  <div class="bottom" style="height:{height}px">
    <!-- A focusable separator is the ARIA window-splitter pattern. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div
      class="resizer"
      role="separator"
      tabindex="0"
      aria-label="Resize lower panel"
      aria-orientation="horizontal"
      aria-valuemin={MIN_H}
      aria-valuemax={maxH}
      aria-valuenow={height}
      title="Drag to resize. Double-click to reset."
      onpointerdown={grabStart}
      onpointermove={(e) => grab && (bottomH = grab.h + grab.y - e.clientY)}
      onlostpointercapture={() => (grab = null)}
      ondblclick={() => (bottomH = DEFAULT_H)}
      onkeydown={resizeKey}
    ></div>
    <div class="tabs">
      <button aria-pressed={view.bottomTab === "mixer"} onclick={() => (view.bottomTab = "mixer")}>
        Mixer
      </button>
      <button aria-pressed={view.bottomTab === "pianoroll"} onclick={() => (view.bottomTab = view.editor = "pianoroll")}>
        Piano Roll
      </button>
      {#if editingNotes}
        <div class="grids" role="group" aria-label="Grid">
          <Grids label="Grid" value={view.grid} onPick={(beats) => (view.grid = beats)} />
          <button
            class="quantize"
            title="Snap the selected notes, or the whole clip, to the grid (Q)"
            onclick={() => edit(quantizeNotes)}>Quantize</button
          >
        </div>
        {#if roll}
          <div class="zooms" role="group" aria-label="Piano roll zoom">
            {#each ZOOMS as z (z.axis)}
              <span>{z.label}</span>
              <ZoomButtons
                axis={z.axis}
                hint={z.hint}
                step={z.step}
                keys={z.keys}
                fit={z.axis === "time" ? { label: "Fit clip", run: () => roll?.fitClip() } : undefined}
                {...roll.limits(z.axis)}
                onZoom={(factor) => roll?.zoom(z.axis, factor)}
              />
            {/each}
          </div>
        {/if}
        <span class="note-info">{noteInfo}</span>
      {/if}
      {#if view.bottomTab === "pianoroll"}
        <span class="context">
          <i></i>{selection.track.name}{selection.clip ? ` / ${selection.clip.name}` : ""}
        </span>
      {/if}
    </div>
    <div class="bottom-body">
      {#if view.bottomTab === "mixer"}
        <Mixer />
      {:else}
        <PianoRoll bind:this={roll} />
      {/if}
    </div>
  </div>

  <footer class="status">
    <span class="file" title={project.dirty ? "This project has unsaved edits" : "No unsaved edits"}>
      <span>{project.fileName}</span>
      {#if project.dirty}<i role="img" aria-label="Unsaved edits"></i>{/if}
    </span>
    <span class="keys">
      {#if view.onRuler}
        <span><kbd>Click</kbd> Move playhead</span>
        <span><kbd>Drag</kbd> Set loop</span>
        <span><kbd>Double-click</kbd> Clear loop</span>
        <span><kbd>L</kbd> Loop on / off</span>
        <span><kbd>{shifted("M")}</kbd> Add marker</span>
        <span><kbd>{alt("click")}</kbd> Delete marker</span>
      {:else if inRoll}
        <span><kbd>Space</kbd> Play / stop</span>
        <span><kbd>↑</kbd><kbd>↓</kbd> Track</span>
        <span><kbd>Del</kbd> Delete</span>
        <span><kbd>{shortcut("A")}</kbd> Select all</span>
        <span><kbd>{shortcut("D")}</kbd> Duplicate</span>
        <span><kbd>Q</kbd> Quantize</span>
        <span><kbd>G</kbd><kbd>H</kbd> Zoom time</span>
        <span><kbd>{shifted("G")}</kbd><kbd>{shifted("H")}</kbd> Zoom pitch</span>
        <span><kbd>F</kbd> Fit clip</span>
      {:else}
        <span><kbd>Space</kbd> Play / stop</span>
        <span><kbd>↑</kbd><kbd>↓</kbd> Track</span>
        <span><kbd>M</kbd> Mute</span>
        <span><kbd>S</kbd> Solo</span>
        <span><kbd>R</kbd> Arm</span>
        <span><kbd>Del</kbd> Delete</span>
        <span><kbd>{shortcut("E")}</kbd> Split</span>
        <span><kbd>{shortcut("D")}</kbd> Duplicate</span>
        <span><kbd>Drag ruler</kbd> Loop</span>
        <span><kbd>{shifted("M")}</kbd> Marker</span>
        <span><kbd>G</kbd><kbd>H</kbd> Zoom</span>
        <span><kbd>F</kbd> Fit project</span>
      {/if}
    </span>
    <span class={["right", { notice: notice.text }]} role="status">{notice.text || "No extensions loaded"}</span>
  </footer>
  {#if project.question}<SaveDialog />{/if}
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
  }
  .main {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .bottom {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: none;
    background: var(--panel);
    border-top: 1px solid var(--line);
  }
  .resizer {
    position: absolute;
    z-index: 5;
    inset: -5px 0 auto;
    height: 9px;
    cursor: ns-resize;
    touch-action: none;
  }
  .resizer::after {
    content: "";
    position: absolute;
    inset: 4px 0 auto;
    height: 2px;
  }
  .resizer:hover::after,
  .resizer:active::after,
  .resizer:focus-visible::after {
    background: var(--focus-track);
  }
  .resizer:focus-visible {
    outline: none;
  }

  .tabs {
    display: flex;
    align-items: stretch;
    flex: none;
    height: 32px;
    padding: 0 6px;
    border-bottom: 1px solid var(--line);
  }
  .tabs button {
    padding: 0 12px;
    border-block: 2px solid transparent;
    font-weight: 500;
    color: var(--text-dim);
  }
  .tabs button:hover {
    color: var(--text);
  }
  .tabs button:focus-visible {
    outline-offset: -3px;
  }
  .tabs button[aria-pressed="true"] {
    color: var(--text);
    font-weight: 600;
    border-bottom-color: var(--focus-track);
  }
  .tabs .grids,
  .zooms {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: 18px;
    padding-left: 18px;
    border-left: 1px solid var(--line-soft);
    font-size: var(--fs-small);
    color: var(--text-faint);
  }
  .zooms span:not(:first-child) {
    margin-left: 10px;
  }
  .tabs .grids .quantize {
    height: 20px;
    padding: 0 7px;
    border: none;
    border-radius: var(--r-s);
    margin-left: 8px;
    background: var(--raised);
  }
  .tabs .grids .quantize:hover {
    background: var(--hover);
  }
  .note-info {
    align-self: center;
    margin-left: 18px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: var(--fs-small);
    color: var(--text-faint);
  }
  .context {
    flex: none;
    display: flex;
    align-items: center;
    gap: 7px;
    margin-left: auto;
    padding-right: 8px;
    color: var(--text-dim);
  }
  .context i {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--focus-track);
  }
  .bottom-body {
    flex: 1;
    min-height: 0;
  }

  .status {
    display: flex;
    align-items: center;
    height: 26px;
    flex: none;
    padding: 0 14px;
    background: var(--panel);
    border-top: 1px solid var(--line);
    color: var(--text-faint);
    font-size: var(--fs-small);
    white-space: nowrap;
  }
  .status > :first-child,
  .right {
    flex: 1 1 0;
  }
  .file {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    margin-right: 12px;
  }
  .file span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .file i {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: var(--text);
  }
  .right {
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: right;
  }
  /* A message matters more than the hints, which give way to it. */
  .right.notice {
    flex: none;
    max-width: 60%;
    margin-left: 16px;
    color: var(--text);
  }
  .keys {
    display: flex;
    min-width: 0;
    overflow: hidden;
    gap: 16px;
  }
  kbd {
    display: inline-block;
    min-width: 16px;
    margin-right: 3px;
    padding: 0 4px;
    text-align: center;
    border-radius: var(--r-s);
    background: var(--raised);
    color: var(--text-dim);
    font: inherit;
    font-size: var(--fs-micro);
    line-height: 15px;
  }
</style>
