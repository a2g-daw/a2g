<script lang="ts">
  import { clipDrag, type Grip } from "./clip-drag.svelte";
  import { PEAKS_PER_BEAT } from "./demo";
  import { formatLength, formatPosition } from "./format";
  import { selection, view, type Clip, type Track } from "./state.svelte";

  let { track, clip, ppb }: { track: Track; clip: Clip; ppb: number } = $props();

  const selected = $derived(selection.hasClip(clip));

  const held = $derived(clipDrag.clip === clip);
  const dragging = $derived(held || (selected && clipDrag.clip !== null)); // the others move along
  const readout = $derived.by(() => {
    if (clipDrag.blocked) return clipDrag.blocked;
    if (clipDrag.grip === "move") return formatPosition(clip.start);
    const edge = clipDrag.grip === "start" ? clip.start : clip.start + clip.duration;
    return `${formatPosition(edge)}, ${formatLength(clip.duration)}`;
  });

  // Only the press is handled here. Arrangement follows the pointer from then
  // on, because this element goes away when the clip changes lanes.
  function down(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button !== 0) return;
    const lane = e.currentTarget.parentElement!.getBoundingClientRect();
    const grip = ((e.target as HTMLElement).dataset.grip ?? "move") as Grip;
    const beat = (e.clientX - lane.left) / ppb;
    clipDrag.press(track, clip, grip, { x: e.clientX, y: e.clientY, beat }, e.shiftKey);
  }
  /** Enter on a focused clip. Mouse clicks are clipDrag's, which knows a click from a drag. */
  function click(e: MouseEvent) {
    if (e.detail > 0) return;
    if (!e.shiftKey) selection.selectClip(track, clip);
    else if (selected) selection.dropClip(clip);
    else selection.addClip(track, clip);
  }

  /** Mirrored waveform outline, one unit per beat and one unit high. */
  function wavePath(peaks: number[]): string {
    const at = (i: number, y: number) => `${(i / PEAKS_PER_BEAT).toFixed(3)} ${y.toFixed(3)}`;
    const top = peaks.map((p, i) => at(i, 0.5 - p * 0.48));
    const bottom = peaks.map((p, i) => at(i, 0.5 + p * 0.44)).reverse();
    return `M${top.join("L")}L${bottom.join("L")}Z`;
  }

  /* Pitch range is per track, so notes keep their height from clip to clip. */
  const range = $derived.by(() => {
    const pitches = track.clips.flatMap((c) => c.notes ?? []).map((n) => n.pitch);
    if (!pitches.length) return { top: 60, rows: 14 };
    const low = Math.min(...pitches);
    const high = Math.max(...pitches);
    const slack = Math.max(0, 14 - (high - low + 1)) / 2;
    return { top: high + slack, rows: high - low + 1 + slack * 2 };
  });
  const wave = $derived(clip.peaks?.length ? wavePath(clip.peaks) : "");
  const notesPath = $derived(
    (clip.notes ?? [])
      .map((n) => `M${n.start} ${range.top - n.pitch + 0.08}h${n.duration * 0.94}v.84h${-n.duration * 0.94}z`)
      .join(""),
  );
</script>

<button
  class={["clip", { selected, dragging }, dragging && clipDrag.grip]}
  aria-pressed={selected}
  aria-label="{clip.name}, {track.name}"
  style="--clip:{track.color}; left:{clip.start * ppb}px; width:{clip.duration * ppb - 1}px"
  onclick={click}
  ondblclick={() => clip.notes && (view.bottomTab = view.editor = "pianoroll")}
  onpointerdown={down}
>
  <span class="name"><span>{clip.name}</span></span>
  {#if clip.peaks}
    <svg viewBox="{clip.offset} 0 {clip.duration} 1" preserveAspectRatio="none" aria-hidden="true">
      <path d="M{clip.offset} .5h{clip.duration}" class="zero" />
      <path d={wave} />
    </svg>
  {:else}
    <svg viewBox="0 0 {clip.duration} {range.rows}" preserveAspectRatio="none" aria-hidden="true">
      <path d={notesPath} />
    </svg>
  {/if}
  <span class="grip start" data-grip="start"></span>
  <span class="grip end" data-grip="end"></span>
</button>
{#if held}
  <div class={["readout", { flip: clipDrag.pointer.x > window.innerWidth - 220 }]}
    style="left:{clipDrag.pointer.beat * ppb}px"
  >{readout}</div>
{/if}

<style>
  .clip {
    --c: var(--clip);
    position: absolute;
    top: 3px;
    bottom: 4px;
    display: flex;
    flex-direction: column;
    overflow: clip; /* not hidden: that would trap the sticky name */
    text-align: left;
    cursor: grab;
    touch-action: none;
    border-radius: var(--r-m);
    background: linear-gradient(
      color-mix(in srgb, var(--c) 40%, var(--canvas)),
      color-mix(in srgb, var(--c) 27%, var(--canvas))
    );
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent),
      0 1px 3px rgb(0 0 0 / 0.5);
  }
  .name {
    flex: none;
    height: 17px;
    padding: 0 7px;
    overflow: clip;
    white-space: nowrap;
    font-size: var(--fs-small);
    font-weight: 600;
    line-height: 17px;
    color: var(--on-color);
    background: color-mix(in srgb, var(--c) 86%, var(--canvas));
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.25);
  }
  /* Keeps the name readable while the clip's start is scrolled away. */
  .name span {
    position: sticky;
    left: calc(var(--header) + 7px);
  }
  svg {
    display: block;
    flex: 1;
    width: 100%;
    min-height: 0;
    margin: 4px 0;
    fill: color-mix(in srgb, var(--c) 78%, #fff);
  }
  .zero {
    stroke: color-mix(in srgb, var(--c) 60%, transparent);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .grip {
    position: absolute;
    top: 0;
    bottom: 0;
    width: min(7px, 25%);
    cursor: ew-resize;
  }
  .grip.start {
    left: 0;
  }
  .grip.end {
    right: 0;
  }
  .grip:hover,
  .clip.dragging.start .grip.start,
  .clip.dragging.end .grip.end {
    background: rgb(255 255 255 / 0.45);
  }
  .clip.dragging {
    cursor: grabbing;
    box-shadow: 0 6px 16px rgb(0 0 0 / 0.6);
  }
  .clip.dragging.start,
  .clip.dragging.end {
    cursor: ew-resize;
  }
  .readout {
    position: absolute;
    z-index: 2;
    top: 25px;
    margin-left: 14px;
    padding: 3px 7px;
    border-radius: var(--r-s);
    background: var(--well);
    color: var(--text);
    font-size: var(--fs-small);
    font-weight: 500;
    white-space: nowrap;
    pointer-events: none;
  }
  .readout.flip {
    margin-left: -10px;
    transform: translateX(-100%);
  }
  .clip:hover {
    filter: brightness(1.1);
  }
  .clip.selected {
    outline: 2px solid var(--playhead);
    outline-offset: -1px;
  }
  .clip.selected .name {
    background: color-mix(in srgb, var(--c) 70%, #fff);
  }
  .clip:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 1px;
  }
</style>
