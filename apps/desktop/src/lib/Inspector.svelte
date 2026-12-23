<script lang="ts">
  import {
    formatDb,
    formatLength,
    formatPan,
    formatPosition,
    gainToTravel,
    travelToGain,
    UNITY_TRAVEL,
  } from "./format";
  import { history, panEdit, volumeEdit, type Edit } from "./history.svelte";
  import { voiceOf } from "./preview-sound.svelte";
  import Icon from "./Icon.svelte";
  import { KIND_LABELS, selection } from "./state.svelte";
  import TrackToggles from "./TrackToggles.svelte";

  const track = $derived(selection.track);
  const clip = $derived(selection.clip);
  const travel = $derived(gainToTravel(track.volume) * 100);
  const panAt = $derived((track.pan + 1) * 50);

  /* Native sliders: a mouse drag is one undo step, closed when the button
     lifts. Key presses have no such end, so each is its own quick edit. */
  let mouse = false;
  let open = false;
  function slide(edit: Edit, change: () => void) {
    if (!mouse) return history.run(edit, change);
    if (!open) history.begin(edit);
    open = true;
    change();
  }
  function finish() {
    if (open) history.commit();
    mouse = open = false;
  }
</script>

<svelte:window onpointerup={finish} onpointercancel={finish} />

<aside class="inspector" aria-label="Inspector">
  <header>
    <span class="tile"><Icon name={track.kind} size={18} /></span>
    <div class="title">
      <h2>{track.name}</h2>
      <span class="kind">{KIND_LABELS[track.kind]} track</span>
    </div>
  </header>

  <section>
    <div class="toggle-row"><TrackToggles {track} /></div>
    <label class="ctl">
      <span>Volume</span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.001"
        value={gainToTravel(track.volume)}
        style="--from:0%; --to:{travel}%; --rest:{UNITY_TRAVEL}"
        title="Double-click for 0 dB"
        aria-valuetext="{formatDb(track.volume)} dB"
        onpointerdown={() => (mouse = true)}
        oninput={(e) => {
          const gain = travelToGain(e.currentTarget.valueAsNumber);
          slide(volumeEdit(track), () => (track.volume = gain));
        }}
        ondblclick={() => history.run(volumeEdit(track), () => (track.volume = 1))}
      />
      <output>{formatDb(track.volume)}<small>dB</small></output>
    </label>
    <label class="ctl">
      <span>Pan</span>
      <input
        type="range"
        min="-1"
        max="1"
        step="0.01"
        value={track.pan}
        style="--from:{Math.min(50, panAt)}%; --to:{Math.max(50, panAt)}%; --rest:0.5"
        title="Double-click to centre"
        aria-valuetext={formatPan(track.pan)}
        onpointerdown={() => (mouse = true)}
        oninput={(e) => {
          const pan = e.currentTarget.valueAsNumber;
          slide(panEdit(track), () => (track.pan = pan));
        }}
        ondblclick={() => history.run(panEdit(track), () => (track.pan = 0))}
      />
      <output>{formatPan(track.pan)}</output>
    </label>
  </section>

  <section>
    <h3>Routing</h3>
    <dl>
      <dt>Input</dt>
      <dd class="none">None</dd>
      <dt>Output</dt>
      <dd>Stereo Out</dd>
      <dt>Preview sound</dt>
      <dd class={{ none: !voiceOf(track) }} title="Until instruments arrive, the track's name and kind choose a simple voice.">
        {voiceOf(track) ?? "Silent"}
      </dd>
    </dl>
  </section>

  <section>
    <h3>Clip</h3>
    {#if selection.clips.length > 1}
      <p class="hint">{selection.clips.length} clips selected.</p>
    {:else if clip}
      <dl>
        <dt>Name</dt>
        <dd>{clip.name}</dd>
        <dt>Start</dt>
        <dd>{formatPosition(clip.start)}</dd>
        <dt>Length</dt>
        <dd>{formatLength(clip.duration)}</dd>
        {#if clip.notes}
          <dt>Notes</dt>
          <dd>{clip.audibleNotes.length}</dd>
        {:else if clip.source}
          <dt>Source</dt>
          <dd class="source" title={clip.source}>{clip.source.split("/").at(-1)}</dd>
        {/if}
      </dl>
    {:else}
      <p class="hint">Click a clip to see its details.</p>
    {/if}
  </section>

  <section>
    <h3>Inserts</h3>
    <ol class="slots">
      {#each [1, 2, 3, 4] as slot (slot)}
        <li><span>{slot}</span>Empty</li>
      {/each}
    </ol>
  </section>

  <section>
    <h3>Sends</h3>
    <dl>
      <dt>Reverb</dt>
      <dd class="none">Off</dd>
      <dt>Delay</dt>
      <dd class="none">Off</dd>
    </dl>
  </section>
</aside>

<style>
  .inspector {
    width: 232px;
    flex: none;
    overflow-y: auto;
    background: var(--panel);
    border-right: 1px solid var(--line);
    --c: var(--focus-track);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px 0;
  }
  .tile {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    flex: none;
    border-radius: var(--r-m);
    background: var(--c);
    color: var(--on-color);
  }
  .title {
    min-width: 0;
  }
  h2,
  h3,
  dl,
  ol,
  p {
    margin: 0;
  }
  h2 {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: var(--fs-title);
    font-weight: 650;
    line-height: 1.25;
  }
  .kind {
    font-size: var(--fs-small);
    color: var(--text-faint);
  }
  section {
    padding: 12px 14px;
  }
  section + section {
    border-top: 1px solid var(--line-soft);
  }
  h3 {
    margin-bottom: 6px;
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--text);
  }
  .toggle-row {
    margin-bottom: 8px;
  }
  .toggle-row :global(.toggle) {
    flex: 1;
    height: 24px;
  }

  .ctl {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 26px;
    color: var(--text-dim);
  }
  .ctl span {
    width: 44px;
    flex: none;
  }
  .ctl output {
    width: 50px;
    flex: none;
    text-align: right;
    white-space: nowrap;
    color: var(--text);
  }
  .ctl small {
    margin-left: 3px;
    font-size: var(--fs-micro);
    color: var(--text-faint);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 16px;
    appearance: none;
    /* A tick at the resting value (0 dB, or centre). The thumb is 10px wide,
       so its centre travels between 5px and 100% - 5px. */
    background: linear-gradient(var(--text-faint), var(--text-faint)) no-repeat
      calc(4.5px + var(--rest) * (100% - 9px)) 50% / 1px 12px;
    border-radius: var(--r-s);
    cursor: pointer;
  }
  input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(
      to right,
      var(--well) var(--from),
      var(--c) var(--from) var(--to),
      var(--well) var(--to)
    );
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 10px;
    height: 16px;
    margin-top: -6px;
    border-radius: 3px;
    background: linear-gradient(#d9dbde, #a9acb2);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.6);
  }
  input:hover::-webkit-slider-thumb {
    background: #f2f3f4;
  }

  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    row-gap: 5px;
  }
  dt {
    color: var(--text-dim);
  }
  dd {
    margin: 0;
    text-align: right;
  }
  .source {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .none,
  .hint {
    color: var(--text-faint);
  }
  .slots {
    padding: 0;
    list-style: none;
    border-radius: var(--r-m);
    background: var(--canvas);
  }
  .slots li {
    display: flex;
    gap: 10px;
    padding: 4px 10px;
    color: var(--text-faint);
  }
  .slots li + li {
    border-top: 1px solid var(--panel);
  }
</style>
