<script lang="ts" module>
  /* 16-unit grid. `fill` icons are solid; the rest are 1.4 strokes. */
  const icons = {
    toStart: { fill: true, d: "M3 3h2v10H3zM13 3.4v9.2a.5.5 0 0 1-.8.4L6 8.4a.5.5 0 0 1 0-.8L12.2 3a.5.5 0 0 1 .8.4z" },
    play: { fill: true, d: "M4 2.9v10.2a.8.8 0 0 0 1.2.7l8.4-5.1a.8.8 0 0 0 0-1.4L5.2 2.2a.8.8 0 0 0-1.2.7z" },
    pause: { fill: true, d: "M4 3.5a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5zM9 3.5a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5z" },
    stop: { fill: true, d: "M3.5 4.3a.8.8 0 0 1 .8-.8h7.4a.8.8 0 0 1 .8.8v7.4a.8.8 0 0 1-.8.8H4.3a.8.8 0 0 1-.8-.8z" },
    record: { fill: true, d: "M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3z" },
    midi: { fill: false, d: "M2.5 4.5h4M8.5 4.5h5M2.5 8h2M6.5 8h4M4.5 11.5h6M12.5 11.5h1" },
    instrument: { fill: false, d: "M2.7 3.2h10.6v9.6H2.7zM6.2 8.6v4.2M9.8 8.6v4.2M6.2 3.4v5M9.8 3.4v5" },
    audio: { fill: false, d: "M2.5 7v2M4.7 5v6M6.9 2.8v10.4M9.1 5.6v4.8M11.3 4v8M13.5 7v2" },
    new: { fill: false, d: "M9.4 2.4H3.8v11.2h8.4V5.2zM9.4 2.4v2.8h2.8" },
    open: { fill: false, d: "M2.4 12.6V3.6h4l1.4 1.6h5.4v2M2.4 12.6l1.9-5.4h10l-1.9 5.4z" },
    save: { fill: false, d: "M8 2.4v7.2M5 6.8l3 3l3-3M2.8 10.4v3h10.4v-3" },
    undo: { fill: false, d: "M6 2.8L2.8 6L6 9.2M3 6h6.4a3.6 3.6 0 0 1 0 7.2H6" },
    redo: { fill: false, d: "M10 2.8L13.2 6L10 9.2M13 6H6.6a3.6 3.6 0 0 0 0 7.2H10" },
    minus: { fill: false, d: "M4 8h8" },
    loop: { fill: false, d: "M3 7.6V7a2.6 2.6 0 0 1 2.6-2.6H13M11 2.2l2.2 2.2L11 6.6M13 8.4V9a2.6 2.6 0 0 1-2.6 2.6H3M5 9.4l-2.2 2.2L5 13.8" },
    marker: { fill: false, d: "M4 14V2.7h8.6L10.3 5.6l2.3 2.9H4" },
    metronome: { fill: false, d: "M5.7 2.6h4.6l2.4 10.8H3.3zM4 10.4h8M8 10.4l4.4-6.2" },
    fit: { fill: false, d: "M2.5 3.5v9M13.5 3.5v9M5 8h6M6.8 6.2L5 8l1.8 1.8M9.2 6.2L11 8L9.2 9.8" },
    magnet: { fill: false, d: "M3.2 2.8v5.4a4.8 4.8 0 0 0 9.6 0V2.8H9.6v5.4a1.6 1.6 0 0 1-3.2 0V2.8zM3.2 5.6h3.2M9.6 5.6h3.2" },
    cut: { fill: false, d: "M4.6 10a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6zM11.4 10a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 0 0 0-3.6zM5.5 10.2l5.1-7.8M10.5 10.2L5.4 2.4" },
    copy: { fill: false, d: "M5.8 5.8h7.4v7.4H5.8zM3.6 10.2h-.8V2.8h7.4v.8" },
    paste: { fill: false, d: "M5.6 3.6H3.4v9.8h9.2V3.6h-2.2M5.8 2.4h4.4v2.4H5.8zM6 8h4M6 10.6h4" },
    delete: { fill: false, d: "M2.8 4.4h10.4M6 4.2V2.6h4v1.6M4.2 4.6l.6 8.8h6.4l.6-8.8M6.9 7.2v3.6M9.1 7.2v3.6" },
    split: { fill: false, d: "M5.6 4.4h-3v7.2h3M10.4 4.4h3v7.2h-3M8 2.2v11.6" },
    duplicate: { fill: false, d: "M2.2 4.8h5v6.4h-5zM9.4 8h4.4M11.6 5.8v4.4" },
    selectAll: { fill: false, d: "M2.6 5V2.6H5M11 2.6h2.4V5M13.4 11v2.4H11M5 13.4H2.6V11M5.6 6.4h4.8M5.6 9.6h4.8" },
    quantize: { fill: false, d: "M3 2.6v10.8M8 2.6v10.8M13 2.6v10.8M3 5.4h3M8 8h3M3 10.6h3" },
    plus: { fill: false, d: "M4 8h8M8 4v8" },
  };
  export type IconName = keyof typeof icons;
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
  const icon = $derived(icons[name]);
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 16 16"
  aria-hidden="true"
  fill={icon.fill ? "currentColor" : "none"}
  stroke={icon.fill ? "none" : "currentColor"}
  stroke-width="1.4"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path d={icon.d} />
</svg>

<style>
  svg {
    display: block;
    flex: none;
  }
</style>
