/* The view as `.a2g` stores it: how the project looks, not what it is. An opened
   file brings its own. localStorage keeps the settings that a new project starts
   with, which are the last ones used in a new project. */

import schema from "../../../../packages/project-format/schema/project.schema.json";
import { schemaError } from "../../../../packages/project-format/src/json-schema";
import { rollPlace, selection, transport, view } from "./state.svelte";

export interface ViewFile {
  arrangement?: { grid?: number; scrollLeft?: number; scrollTop?: number; snap?: boolean; zoom?: number };
  lowerZone?: { height?: number; tab?: string };
  mixer?: { scrollLeft?: number };
  pianoRoll?: {
    grid?: number;
    pixelsPerBeat?: number;
    rowHeight?: number;
    scrollLeft?: number;
    topPitch?: number;
  };
  playhead?: number;
  selected?: { clip?: string; track: string };
}

const KEY = "a2g.view";
const SCHEMA = schema.properties.view;
const ARRANGEMENT = SCHEMA.properties.arrangement.properties;
const LOWER_ZONE = SCHEMA.properties.lowerZone.properties;
const PIANO_ROLL = SCHEMA.properties.pianoRoll.properties;
export const DEFAULT_LOWER_HEIGHT = LOWER_ZONE.height.default;

/** The part of the view that carries over to new projects. */
export const viewSettings = () => ({
  arrangement: { grid: view.snapGrid, snap: view.snap, zoom: view.zoom },
  lowerZone: { height: view.bottomH, tab: view.bottomTab === "mixer" ? "mixer" : "pianoRoll" },
  pianoRoll: { grid: view.grid, pixelsPerBeat: view.ppb, rowHeight: view.rowH },
});

/** The whole view, for the file. */
export function takeView(): ViewFile {
  const { arrangement, lowerZone, pianoRoll } = viewSettings();
  const { track, clip } = selection;
  // Opening the piano roll brings its clip into view, so its scroll only
  // means something while it shows.
  const rollShows = view.bottomTab === "pianoroll" && track.kind !== "audio";
  return {
    arrangement: { ...arrangement, scrollLeft: view.left, scrollTop: view.top },
    lowerZone,
    mixer: { scrollLeft: view.mixerLeft },
    playhead: transport.position,
    pianoRoll: rollShows ? { ...pianoRoll, scrollLeft: view.rollLeft, topPitch: view.rollTop } : pianoRoll,
    selected: { track: track.id, clip: clip?.id },
  };
}

/** Sets the view, with the schema's defaults for whatever is missing. Sizes that
    do not suit this window are limited where they are used. */
export function applyView(saved: ViewFile) {
  const { arrangement: a = {}, lowerZone: l = {}, pianoRoll: r = {} } = saved;
  transport.seek(saved.playhead ?? SCHEMA.properties.playhead.default);
  Object.assign(view, {
    snapGrid: a.grid ?? ARRANGEMENT.grid.default,
    snap: a.snap ?? ARRANGEMENT.snap.default,
    zoom: a.zoom ?? ARRANGEMENT.zoom.default,
    left: a.scrollLeft ?? ARRANGEMENT.scrollLeft.default,
    top: a.scrollTop ?? ARRANGEMENT.scrollTop.default,
    bottomH: l.height ?? DEFAULT_LOWER_HEIGHT,
    bottomTab: (l.tab ?? LOWER_ZONE.tab.default) === "mixer" ? "mixer" : "pianoroll",
    grid: r.grid ?? PIANO_ROLL.grid.default,
    ppb: r.pixelsPerBeat ?? PIANO_ROLL.pixelsPerBeat.default,
    rowH: r.rowHeight ?? PIANO_ROLL.rowHeight.default,
    rollLeft: r.scrollLeft,
    rollTop: r.topPitch,
    mixerLeft: saved.mixer?.scrollLeft ?? SCHEMA.properties.mixer.properties.scrollLeft.default,
    editor: "arrangement",
  });
  rollPlace.next =
    r.scrollLeft !== undefined && r.topPitch !== undefined
      ? { left: r.scrollLeft, topPitch: r.topPitch, used: false }
      : null;
}

/** What a new project starts with. Damaged or outdated data counts as none. */
export function storedView(): ViewFile {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return schemaError(saved, SCHEMA) ? {} : saved;
  } catch {
    return {};
  }
}

export function storeView(data = JSON.stringify(viewSettings())) {
  try {
    localStorage.setItem(KEY, data);
  } catch {
    // Without storage, new projects just start with the defaults.
  }
}
