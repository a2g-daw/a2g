<script lang="ts">
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { untrack } from "svelte";
  import Arrangement from "./lib/Arrangement.svelte";
  import Inspector from "./lib/Inspector.svelte";
  import Mixer from "./lib/Mixer.svelte";
  import PianoRoll from "./lib/PianoRoll.svelte";
  import { arrowsMove, commands, editingNotes, inPianoRoll, nudge, run, type Command } from "./lib/commands";
  import type { CommandId } from "./lib/command-list";
  import { desktop, editText } from "./lib/desktop";
  import { alt, formatPosition, pitchName, shifted } from "./lib/format";
  import Grids from "./lib/Grids.svelte";
  import { history } from "./lib/history.svelte";
  import { installMenus, TEXT_COMMANDS } from "./lib/menu";
  import { noteDrag } from "./lib/note-drag.svelte";
  import { clipDrag } from "./lib/clip-drag.svelte";
  import { clipMarquee } from "./lib/clip-marquee.svelte";
  import { markerDrag } from "./lib/marker-drag.svelte";
  import { previewSound } from "./lib/preview-sound.svelte";
  import { revealTrack } from "./lib/reveal";
  import { notice, selection, transport, view } from "./lib/state.svelte";
  import { applyView, DEFAULT_LOWER_HEIGHT, storedView, storeView, viewSettings } from "./lib/view-store";
  import { project } from "./lib/project.svelte";
  import SaveDialog from "./lib/SaveDialog.svelte";
  import ShortcutsDialog from "./lib/ShortcutsDialog.svelte";
  import { trackDrag } from "./lib/track-drag.svelte";
  import Toolbar from "./lib/Toolbar.svelte";
  import TransportBar from "./lib/TransportBar.svelte";
  import ZoomButtons from "./lib/ZoomButtons.svelte";

  transport.engine = previewSound;
  applyView(storedView());
  // New projects start with the settings last used in one. A file's stay with it.
  $effect(() => {
    if (project.opened) return;
    const data = JSON.stringify(viewSettings());
    const timer = setTimeout(() => storeView(data), 250); // once it settles
    return () => clearTimeout(timer);
  });

  const MIN_H = 264; // the mixer's faders stay usable down to here
  const KEEP_ABOVE = 334; // transport bar, toolbar and snap bar plus a usable strip of arrangement

  let windowH = $state(1000);
  // Clamped on read, so shrinking the window never hides the arrangement.
  const maxH = $derived(Math.max(MIN_H, windowH - KEEP_ABOVE));
  const height = $derived(Math.min(maxH, Math.max(MIN_H, view.bottomH)));
  const resize = (h: number) => (view.bottomH = Math.round(Math.min(maxH, Math.max(MIN_H, h))));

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
    resize(height + dir * 20);
  }

  let listingShortcuts = $state(false);
  /** A dialog is up, which has the keys and the menus wait for. */
  const asking = $derived(project.question !== null || listingShortcuts);

  const isTextField = (el: EventTarget | null) =>
    el instanceof HTMLElement &&
    (el.isContentEditable || el.matches("input:not([type=range]), textarea, select"));
  const isTyping = (e: Event) => isTextField(e.target);

  /* Space always means play/stop, even with a button focused (Enter still
     presses buttons), so it is caught before any control sees it. */
  function space(e: KeyboardEvent) {
    if (e.code !== "Space" || isTyping(e) || asking) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "keydown" && !e.repeat) commands.play.run();
  }
  /* A control clicked with the mouse gives focus back, so the next Space or
     arrow key drives the project rather than lighting up that control. It does so
     before the click acts, to leave alone the focus of a dialog that opens. */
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
    if (project.loads) untrack(() => arrangement.restoreScroll());
  });
  let roll = $state<PianoRoll>();
  function trackEditor(e: PointerEvent) {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest(".head, .strip")) selection.lead = "tracks";
    if (e.target.closest(".main")) view.editor = "arrangement";
    else if (e.target.closest(".bottom")) view.editor = "pianoroll";
  }
  const ZOOMS = [
    { axis: "time", label: "Time", hint: "Ctrl or ⌘ + scroll", step: 1.5, keys: ["G", "H"] },
    { axis: "pitch", label: "Pitch", hint: "Shift + Ctrl or ⌘ + scroll", step: 1.25, keys: [shifted("G"), shifted("H")] },
  ] as const;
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

  /** For what works even while a name is being typed; that is confirmed first. */
  function runConfirmed(command: Command) {
    if (isTextField(document.activeElement)) (document.activeElement as HTMLElement).blur();
    run(command);
  }
  /** Always handled, or the browser would save or open a web page. */
  function fileKeys(e: KeyboardEvent) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    const command = e.shiftKey
      ? { s: desktop && commands.saveAs }[k]
      : { s: commands.save, o: commands.open, n: desktop && commands.new }[k];
    if (!command) return;
    e.preventDefault();
    if (!e.repeat && !asking) runConfirmed(command);
  }
  function runFromMenu(id: CommandId) {
    if (id === "quit" || id === "close") return getCurrentWindow().close(); // asks about unsaved edits
    if (asking) return;
    if (id === "shortcuts") listingShortcuts = true;
    else if (id === "zoomIn") zoomTime(ZOOMS[0].step);
    else if (id === "zoomOut") zoomTime(1 / ZOOMS[0].step);
    else if (id === "fit") fit();
    else if (isTextField(document.activeElement) && TEXT_COMMANDS.has(id)) editText(id);
    else if (id in commands) runConfirmed(commands[id as keyof typeof commands]);
  }
  let typing = $state(false);
  let updateMenus = $state.raw<(typing: boolean) => void>();
  $effect(() => updateMenus?.(typing));
  $effect(() => {
    if (!desktop) return;
    // Untracked, or the menus would be made anew with every change.
    untrack(() => installMenus(runFromMenu)).then((update) => (updateMenus = update), (e) => notice.show(`The menus could not be set up: ${e}`));
    const listening = getCurrentWindow().onCloseRequested(async (e) => {
      if (!(await project.mayClose())) e.preventDefault();
    });
    return () => listening.then((stop) => stop());
  });
  function commandKeys(e: KeyboardEvent) {
    if (isTyping(e) || e.altKey || !(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) run(commands.undo);
    else if (k === "z" || (k === "y" && e.ctrlKey && !e.shiftKey)) run(commands.redo);
    else if (e.shiftKey) return;
    else if (k === "a") run(commands.selectAll);
    else if (k === "c") run(commands.copy);
    else if (!"edvx".includes(k)) return;
    else if (e.repeat) e.preventDefault(); // holding a key adds one copy, not many
    else if (k === "x") run(commands.cut);
    else if (k === "e") run(commands.split);
    else if (k === "d") run(commands.duplicate);
    else run(commands.paste);
    e.preventDefault();
  }
  // The editor that the zoom keys act on.
  const inRoll = $derived(inPianoRoll());
  function zoomTime(factor: number) {
    if (inRoll) roll?.zoom("time", factor);
    else arrangement.zoomBy(factor);
  }
  function fit() {
    if (inRoll) roll?.fitClip();
    else arrangement.fitProject();
  }
  /** G and H zoom out and in; with Shift, the piano roll's rows. */
  function zoomKey(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if (k !== "g" && k !== "h") return false;
    const z = ZOOMS[e.shiftKey ? 1 : 0];
    const factor = k === "h" ? z.step : 1 / z.step;
    if (!e.shiftKey) zoomTime(factor);
    else if (inRoll) roll?.zoom(z.axis, factor);
    return true;
  }
  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  let presses = 0;
  /** Each press is a step to undo. Holding the key adds to the same one, or a few
      seconds of it would push everything else out of the history. */
  function arrowKey(e: KeyboardEvent, [dx, dy]: [number, number]) {
    if (!e.repeat) presses++;
    if (dy && !arrowsMove()) stepTrack(dy);
    else if (!history.busy) nudge(dx, dy, `arrows ${presses}`);
  }
  function shortcuts(e: KeyboardEvent) {
    fileKeys(e);
    if (e.defaultPrevented || asking) return; // the dialog has its own keys
    commandKeys(e);
    if (isTyping(e) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement) return; // sliders own their arrow keys
    if (ARROWS[e.key]) arrowKey(e, ARROWS[e.key]);
    else if (zoomKey(e)) e.preventDefault();
    else if (e.repeat) return;
    else if (e.key === "Escape") {
      const dragging = [clipDrag, clipMarquee, noteDrag, trackDrag, markerDrag].some((d) => d.cancel());
      if (!dragging) selection.noteIds = new Set();
    } else if (e.key === "Delete" || e.key === "Backspace") run(commands.delete);
    else if (e.key === "q" && editingNotes()) run(commands.quantize);
    else if (e.shiftKey && e.key.toLowerCase() === "m") run(commands.marker);
    else if (e.key === "l") commands.loop.run();
    else if (e.key === "c") commands.metronome.run();
    else if (e.key === "f") fit();
    else if (e.key === "m") commands.mute.run();
    else if (e.key === "s") commands.solo.run();
    else if (e.key === "r") commands.arm.run();
    else return;
    e.preventDefault();
  }
</script>

<svelte:window
  bind:innerHeight={windowH}
  onkeydowncapture={space}
  onkeyupcapture={space}
  onkeydown={shortcuts}
  onclickcapture={releaseFocus}
  onpointerdowncapture={trackEditor}
  onfocusin={(e) => (typing = isTyping(e))}
  onfocusout={() => (typing = false)}
  onpagehide={() => project.opened || storeView()}
/>

{#snippet arrows()}
  {#if arrowsMove()}
    <span><kbd>Arrows</kbd> Move</span>
  {:else}
    <span><kbd>↑</kbd><kbd>↓</kbd> Track</span>
  {/if}
{/snippet}

<div class="app" style="--focus-track:{selection.track.color}">
  <Toolbar />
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
      onpointermove={(e) => grab && resize(grab.h + grab.y - e.clientY)}
      onlostpointercapture={() => (grab = null)}
      ondblclick={() => (view.bottomH = DEFAULT_LOWER_HEIGHT)}
      onkeydown={resizeKey}
    ></div>
    <div class="tabs">
      <button aria-pressed={view.bottomTab === "mixer"} onclick={commands.mixer.run}>
        Mixer
      </button>
      <button aria-pressed={view.bottomTab === "pianoroll"} onclick={commands.pianoRoll.run}>
        Piano Roll
      </button>
      {#if editingNotes()}
        <div class="grids" role="group" aria-label="Grid">
          <Grids label="Grid" value={view.grid} onPick={(beats) => (view.grid = beats)} />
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
      {#if view.over === "marker"}
        <span><kbd>Click</kbd> Go to marker</span>
        <span><kbd>Drag</kbd> Move</span>
        <span><kbd>Double-click</kbd> Rename</span>
        <span><kbd>{alt("click")}</kbd> Delete</span>
      {:else if view.over === "ruler"}
        <span><kbd>Click</kbd> Move playhead</span>
        <span><kbd>Drag</kbd> Set loop</span>
        <span><kbd>Double-click</kbd> Clear loop</span>
        <span><kbd>L</kbd> Loop on / off</span>
        <span><kbd>{shifted("M")}</kbd> Add marker</span>
        <span><kbd>{alt("click")}</kbd> Delete marker</span>
      {:else if inRoll}
        <span><kbd>Space</kbd> Play / stop</span>
        {@render arrows()}
        <span><kbd>G</kbd><kbd>H</kbd> Zoom time</span>
        <span><kbd>{shifted("G")}</kbd><kbd>{shifted("H")}</kbd> Zoom pitch</span>
        <span><kbd>F</kbd> Fit clip</span>
      {:else}
        <span><kbd>Space</kbd> Play / stop</span>
        {@render arrows()}
        <span><kbd>M</kbd> Mute</span>
        <span><kbd>S</kbd> Solo</span>
        <span><kbd>R</kbd> Arm</span>
        <span><kbd>Drag empty space</kbd> Select clips</span>
        <span><kbd>Drag ruler</kbd> Loop</span>
        <span><kbd>{shifted("M")}</kbd> Marker</span>
        <span><kbd>G</kbd><kbd>H</kbd> Zoom</span>
        <span><kbd>F</kbd> Fit project</span>
      {/if}
    </span>
    <span class={["right", { notice: notice.text }]} role="status">{notice.text || "No extensions loaded"}</span>
  </footer>
  {#if project.question}<SaveDialog />{/if}
  {#if listingShortcuts}<ShortcutsDialog onclose={() => (listingShortcuts = false)} />{/if}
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
