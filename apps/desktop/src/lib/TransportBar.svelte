<script lang="ts">
  import { drag } from "./drag";
  import { formatPosition, formatTime, shifted, shortcut } from "./format";
  import { history, tempoEdit } from "./history.svelte";
  import Icon from "./Icon.svelte";
  import { addMarker } from "./markers";
  import Menu from "./Menu.svelte";
  import { previewSound } from "./preview-sound.svelte";
  import { project } from "./project.svelte";
  import { DEFAULT_TEMPO, transport } from "./state.svelte";

  const MIN_TEMPO = 40;
  const MAX_TEMPO = 240;

  // Never more than is true: the audio engine itself is not connected yet.
  const SOUND = {
    off: {
      label: "Engine not connected",
      hint: "The audio engine is not connected yet. Play uses a simple preview sound.",
    },
    on: {
      label: "Preview sound",
      hint: "A simple built-in synth stands in for the audio engine, which is not connected yet. Audio clips are silent.",
    },
    failed: {
      label: "No sound",
      hint: "This browser would not start the preview sound. The audio engine is not connected yet.",
    },
  };

  let fileButton = $state<HTMLButtonElement>();
  let fileMenu = $state.raw<{ x: number; y: number } | null>(null);
  function toggleFileMenu() {
    const { left, bottom } = fileButton!.getBoundingClientRect();
    fileMenu = fileMenu ? null : { x: left, y: bottom + 4 };
  }
  const FILE_ITEMS = [
    { label: "New", run: () => project.new() },
    { label: "Open…", keys: shortcut("O"), run: () => project.open() },
    { label: "Save", keys: shortcut("S"), run: () => project.save() },
  ];

  const undoKeys = shortcut("Z");
  const redoKeys = shortcut("Z", true);
</script>

<header class="transport">
  <div class="brand">
    <!-- Seven steps, A to G. -->
    <svg width="27" height="20" viewBox="0 0 27 20" aria-hidden="true">
      {#each [0, 1, 2, 3, 4, 5, 6] as i (i)}
        <rect x={i * 4} y={14 - i * 2.33} width="3" height={6 + i * 2.33} rx="1" />
      {/each}
    </svg>
    <span class="logo">A2G</span>
    <button
      bind:this={fileButton}
      class="file"
      aria-haspopup="menu"
      aria-expanded={fileMenu !== null}
      onclick={toggleFileMenu}>File</button
    >
    <span class="stage">UI preview</span>
    <div class="history" role="group" aria-label="History">
      <button
        aria-label="Undo"
        title={history.undoLabel ? `Undo ${history.undoLabel} (${undoKeys})` : "Nothing to undo"}
        disabled={!history.undoLabel}
        onclick={() => history.undo()}><Icon name="undo" /></button
      >
      <button
        aria-label="Redo"
        title={history.redoLabel ? `Redo ${history.redoLabel} (${redoKeys})` : "Nothing to redo"}
        disabled={!history.redoLabel}
        onclick={() => history.redo()}><Icon name="redo" /></button
      >
    </div>
  </div>

  <div class="controls" role="group" aria-label="Transport">
    <button aria-label="Return to start" title="Return to start" onclick={() => transport.toStart()}>
      <Icon name="toStart" />
    </button>
    <button
      class={["play", { active: transport.playing }]}
      aria-label={transport.playing ? "Pause" : "Play"}
      title="{transport.playing ? 'Pause' : 'Play'} (Space)"
      onclick={() => transport.togglePlay()}
    >
      <Icon name={transport.playing ? "pause" : "play"} />
    </button>
    <button
      aria-label="Stop"
      title="Stop. Press again to return to start."
      onclick={() => transport.stop()}
    >
      <Icon name="stop" />
    </button>
    <button
      class={["rec", { active: transport.recording }]}
      aria-label="Record"
      aria-pressed={transport.recording}
      title="Record"
      onclick={() => transport.toggleRecord()}
    >
      <Icon name="record" />
    </button>
  </div>

  <div class="modes" role="group" aria-label="Timeline">
    <button
      class={["loop", { active: transport.looping }]}
      aria-label="Loop"
      aria-pressed={transport.looping}
      title="Loop on or off (L). Drag along the ruler to set the region."
      onclick={() => transport.toggleLoop()}
    >
      <Icon name="loop" />
    </button>
    <button
      aria-label="Add marker"
      title="Add a marker at the playhead ({shifted('M')})"
      onclick={() => history.busy || addMarker()}
    >
      <Icon name="marker" />
    </button>
    <button
      class={["metronome", { active: transport.metronome }, transport.click]}
      aria-label="Metronome"
      aria-pressed={transport.metronome}
      title="Metronome on or off (C). It clicks and flashes on each beat."
      onclick={() => (transport.metronome = !transport.metronome)}
    >
      <Icon name="metronome" />
    </button>
  </div>

  <div class="display">
    <div class="field pos">
      <b>{formatPosition(transport.position)}</b>
    </div>
    <div class="field time">
      <b>{formatTime(transport.position, transport.tempo)}</b>
    </div>
    <div
      class="field tempo"
      role="slider"
      tabindex="0"
      aria-label="Tempo"
      aria-valuemin={MIN_TEMPO}
      aria-valuemax={MAX_TEMPO}
      aria-valuenow={transport.tempo}
      title="Drag up or down to change tempo. Double-click for {DEFAULT_TEMPO}."
      {@attach drag({
        edit: tempoEdit,
        get: () => (transport.tempo - MIN_TEMPO) / (MAX_TEMPO - MIN_TEMPO),
        set: (v) =>
          (transport.tempo = Math.round((MIN_TEMPO + v * (MAX_TEMPO - MIN_TEMPO)) * 10) / 10),
        reset: () => (transport.tempo = DEFAULT_TEMPO),
        travel: () => 400,
      })}
    >
      <b>{transport.tempo.toFixed(1)}</b><span>BPM</span>
    </div>
    <div class="field"><b>4/4</b></div>
    <div class="field rate"><b>{project.sampleRate / 1000}</b><span>kHz</span></div>
  </div>

  <div class={["engine", previewSound.status]} role="status" title={SOUND[previewSound.status].hint}>
    <i></i>{SOUND[previewSound.status].label}
  </div>
</header>
{#if fileMenu}
  <Menu {...fileMenu} label="File" items={FILE_ITEMS} opener={fileButton} onClose={() => (fileMenu = null)} />
{/if}

<style>
  .transport {
    display: flex;
    align-items: center;
    gap: 16px;
    height: 56px;
    flex: none;
    padding: 0 14px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }
  /* Equal side columns keep the transport centred in the window. */
  .brand,
  .engine {
    flex: 1 1 0;
    display: flex;
    align-items: center;
    white-space: nowrap;
  }
  .brand {
    gap: 9px;
  }
  .brand > svg {
    fill: var(--text);
  }
  .logo {
    font-size: 17px;
    font-weight: 750;
    letter-spacing: 0.02em;
  }
  .file {
    height: 26px;
    padding: 0 9px;
    border-radius: var(--r-m);
    font-weight: 500;
    color: var(--text-dim);
  }
  .file:hover,
  .file[aria-expanded="true"] {
    background: var(--hover);
    color: var(--text);
  }
  .stage {
    color: var(--text-faint);
  }

  .history {
    display: flex;
    gap: 2px;
    margin-left: auto;
  }
  .history button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: var(--r-m);
    color: var(--text-dim);
  }
  .history button:hover:not(:disabled) {
    background: var(--hover);
    color: var(--text);
  }
  .history button:disabled {
    color: var(--edge);
    cursor: default;
  }

  :is(.controls, .modes) {
    display: flex;
    gap: 1px;
    border-radius: var(--r-m);
    background: var(--line);
    box-shadow: 0 0 0 1px var(--line);
  }
  :is(.controls, .modes) button {
    display: grid;
    place-items: center;
    width: 42px;
    height: 36px;
    background: linear-gradient(#36383d, var(--raised));
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.07);
    color: var(--text);
  }
  :is(.controls, .modes) button:first-child {
    border-radius: var(--r-m) 0 0 var(--r-m);
  }
  :is(.controls, .modes) button:last-child {
    border-radius: 0 var(--r-m) var(--r-m) 0;
  }
  :is(.controls, .modes) button:hover {
    background: #42454b;
  }
  :is(.controls, .modes) button:active {
    background: var(--raised);
  }
  :is(.controls, .modes) button:focus-visible {
    z-index: 1;
  }
  .modes .loop.active {
    background: var(--play);
    color: var(--on-color);
  }
  /* On is a tint, so that the clicks stand out: green, or white on the bar. */
  .modes .metronome.active {
    background: color-mix(in srgb, var(--play) 20%, var(--raised));
    color: var(--play);
  }
  .modes .metronome.beat {
    background: color-mix(in srgb, var(--play) 70%, var(--raised));
    color: var(--on-color);
  }
  .modes .metronome.bar {
    background: var(--playhead);
    color: var(--on-color);
  }
  .controls .play {
    width: 54px;
  }
  .controls .play.active {
    background: var(--play);
    color: var(--on-color);
  }
  .controls .rec {
    color: var(--record);
  }
  .controls .rec.active {
    background: var(--record);
    color: #fff;
  }

  .display {
    display: flex;
    align-items: stretch;
    height: 38px;
    border-radius: var(--r-m);
    background: var(--well);
    box-shadow:
      inset 0 1px 3px rgb(0 0 0 / 0.6),
      0 1px 0 rgb(255 255 255 / 0.05);
  }
  .field {
    display: flex;
    align-items: baseline;
    gap: 5px;
    padding: 0 12px;
    line-height: 38px;
    white-space: nowrap;
  }
  .field + .field {
    border-left: 1px solid var(--panel);
  }
  .field b {
    font-size: var(--fs-title);
    font-weight: 500;
  }
  .field span {
    font-size: var(--fs-small);
    color: var(--text-faint);
  }
  .pos b {
    min-width: 88px;
    text-align: right;
    font-size: var(--fs-display);
    font-weight: 600;
  }
  .tempo {
    cursor: ns-resize;
  }
  .tempo:hover {
    background: var(--panel);
  }
  .tempo b {
    min-width: 38px;
    text-align: right;
  }

  .engine {
    justify-content: flex-end;
    gap: 7px;
    color: var(--text-faint);
  }
  .engine i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    border: 1.5px solid currentColor;
  }
  /* Half filled: there is sound, but not from the engine. */
  .engine.on {
    color: var(--text-dim);
  }
  .engine.on i {
    background: linear-gradient(to right, currentColor 50%, transparent 50%);
  }
  @media (max-width: 1400px) {
    .stage {
      display: none;
    }
  }
  @media (max-width: 1100px) {
    .rate,
    .time {
      display: none;
    }
  }
</style>
