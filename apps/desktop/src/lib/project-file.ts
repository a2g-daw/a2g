/* Reading and writing `.a2g` files. The schema in packages/project-format is
   the source of truth; its README defines the formatting.

   parseProject() never touches the open project: it returns everything a file
   holds, or throws a FileError that says what is wrong. */

import schema from "../../../../packages/project-format/schema/project.schema.json";
import { schemaError } from "./json-schema";
import { PALETTE } from "./palette";
import { BEATS_PER_BAR, Clip, master, timeline, TOTAL_BEATS, Track, tracks, transport } from "./state.svelte";
import type { Marker, TrackKind } from "./state.svelte";
import type { ViewFile } from "./view-store";

export const FORMAT_VERSION = schema.$id.split("/").at(-1)!;
/** The schema's defaults, for files that leave these out. */
const TRACK = schema.$defs.track.properties;
const MASTER = schema.properties.master.properties;
export const DEFAULT_MASTER = {
  volume: MASTER.volume.default,
  pan: MASTER.pan.default,
  muted: MASTER.muted.default,
};
export const DEFAULT_METRONOME = schema.properties.metronome.properties.enabled.default;
export const DEFAULT_SAMPLE_RATE = 44100;
const ROUNDING = 1e-6; // beats that two edges may differ by and still meet

export class FileError extends Error {}

/** Free-form details about the file, kept as they are. */
export interface Meta {
  createdWith?: string;
  notes?: string;
  title?: string;
}

/** A project file after its schema check. */
interface ProjectFile {
  format: "a2g";
  loop?: { duration: number; enabled: boolean; start: number };
  markers?: { number: number; position: number }[];
  master?: Partial<typeof DEFAULT_MASTER>;
  meta?: Meta;
  metronome?: { enabled?: boolean };
  musical: {
    sampleRate?: number;
    tempo: number;
    timeSignature: { denominator: number; numerator: number };
  };
  tracks: {
    armed?: boolean;
    clips: {
      duration: number;
      id: string;
      name?: string;
      notes?: { duration: number; pitch: number; start: number; velocity?: number }[];
      offset?: number;
      source?: string;
      start: number;
    }[];
    color?: string;
    height?: number;
    id: string;
    kind: TrackKind;
    muted?: boolean;
    name: string;
    pan?: number;
    solo?: boolean;
    volume?: number;
  }[];
  version: string;
  view?: ViewFile;
}

export interface LoadedProject {
  tracks: Track[];
  master: typeof DEFAULT_MASTER;
  markers: Marker[];
  loop: { start: number; end: number; enabled: boolean } | null;
  metronome: boolean;
  view: ViewFile;
  tempo: number;
  sampleRate: number;
  meta: Meta;
}

/* ---- Writing ---- */

/** Object keys in alphabetical order, and numbers without rounding noise. */
function normalize(value: unknown): unknown {
  if (typeof value === "number") return Number(value.toFixed(9));
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
  return Object.fromEntries(entries.map(([key, v]) => [key, normalize(v)]));
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);

/** The open project as the text of an `.a2g` file. The same project and view
    always give the same text. */
export function serializeProject(meta: Meta, sampleRate: number, view?: ViewFile): string {
  const { region, looping, metronome, tempo } = transport;
  const file: ProjectFile = {
    format: "a2g",
    version: FORMAT_VERSION,
    meta,
    musical: {
      sampleRate,
      tempo,
      timeSignature: { numerator: BEATS_PER_BAR, denominator: 4 },
    },
    loop: region
      ? { enabled: looping, start: region.start, duration: region.end - region.start }
      : undefined,
    markers: timeline.markers
      .map(({ number, beat }) => ({ number, position: beat }))
      .sort((a, b) => a.position - b.position || a.number - b.number),
    metronome: { enabled: metronome },
    view,
    master: { volume: master.volume, pan: master.pan, muted: master.muted },
    tracks: tracks.map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      color: t.color,
      volume: t.volume,
      pan: t.pan,
      muted: t.muted,
      solo: t.solo,
      armed: t.armed,
      height: t.height,
      clips: [...t.clips]
        .sort((a, b) => a.start - b.start || byId(a, b))
        .map((c) => ({
          id: c.id,
          name: c.name,
          start: c.start,
          duration: c.duration,
          offset: c.offset || undefined,
          source: c.source,
          notes: c.notes
            ?.map(({ pitch, start, duration, velocity }) => ({ pitch, start, duration, velocity }))
            .sort((a, b) => a.start - b.start || a.pitch - b.pitch || a.duration - b.duration || a.velocity - b.velocity),
        })),
    })),
  };
  return `${JSON.stringify(normalize(file), null, 2)}\n`;
}

/* ---- Reading ---- */

/** Refuses a file from a newer format than this app knows. */
function checkVersion(version: unknown) {
  const parts = /^(\d+)\.(\d+)\.\d+$/.exec(String(version));
  if (!parts) return; // the schema check says what is wrong
  const [major, minor] = parts.slice(1).map(Number);
  const [ourMajor, ourMinor] = FORMAT_VERSION.split(".").map(Number);
  if (major > ourMajor || (major === ourMajor && minor > ourMinor)) {
    throw new FileError(`it uses format ${version}, and this version of A2G reads up to ${FORMAT_VERSION}`);
  }
}

function checkUnique(what: string, values: (string | number)[]) {
  const twice = values.find((v, i) => values.indexOf(v) !== i);
  if (twice !== undefined) throw new FileError(`${what} ${twice} is used twice`);
}

/** Refuses what the schema allows but this preview would show or save wrongly. */
function checkSupported(file: ProjectFile) {
  const { numerator, denominator } = file.musical.timeSignature;
  if (numerator !== BEATS_PER_BAR || denominator !== 4) {
    throw new FileError(`its time signature is ${numerator}/${denominator}, and only 4/4 is supported so far`);
  }
  const { loop, markers = [] } = file;
  checkUnique("track id", file.tracks.map((t) => t.id));
  checkUnique("clip id", file.tracks.flatMap((t) => t.clips.map((c) => c.id)));
  checkUnique("marker number", markers.map((m) => m.number));

  const checkEnd = (what: string, at: number) => {
    if (at > TOTAL_BEATS + ROUNDING) {
      throw new FileError(`${what} is past bar ${TOTAL_BEATS / BEATS_PER_BAR}, the longest song supported so far`);
    }
  };
  for (const m of markers) checkEnd(`marker ${m.number}`, m.position);
  if (loop) checkEnd("the loop's end", loop.start + loop.duration);

  for (const track of file.tracks) {
    let end = 0;
    let before = "";
    for (const clip of [...track.clips].sort((a, b) => a.start - b.start)) {
      const name = `clip ${clip.name || clip.id} on ${track.name}`;
      if (track.kind === "audio" && clip.notes) throw new FileError(`${name} has notes, but the track is audio`);
      if (track.kind !== "audio" && clip.source !== undefined) {
        throw new FileError(`${name} is audio, but the track is for notes`);
      }
      if (track.kind !== "audio" && clip.offset) throw new FileError(`${name} has an offset, which is only supported for audio so far`);
      if (clip.start < end - ROUNDING) throw new FileError(`${name} overlaps ${before}`);
      end = clip.start + clip.duration;
      before = clip.name || clip.id;
      checkEnd(`the end of ${name}`, end);
    }
  }
}

export function parseProject(text: string): LoadedProject {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new FileError(`it is not valid JSON (${(e as Error).message})`);
  }
  const head = data as { format?: unknown; version?: unknown } | null;
  if (head?.format !== "a2g") throw new FileError("it is not an A2G project");
  checkVersion(head.version);
  const error = schemaError(data, schema);
  if (error) throw new FileError(error);
  const file = data as ProjectFile;
  checkSupported(file);

  const { loop, markers = [], meta = {}, musical } = file;
  return {
    tracks: file.tracks.map(({ clips, id, name, kind, color, volume = 1, pan = 0, ...saved }, i) => {
      const track = new Track(
        { id, name, kind, color: color ?? PALETTE[i % PALETTE.length], volume, pan },
        clips.map(({ id, name = "", start, duration, offset, source, notes = [] }) => {
          const content =
            kind === "audio"
              ? { source, offset }
              : { notes: notes.map((n) => ({ ...n, velocity: n.velocity ?? 100 })) };
          return new Clip(id, { name, start, duration, ...content });
        }),
      );
      return Object.assign(track, {
        height: saved.height ?? TRACK.height.default,
        muted: saved.muted ?? TRACK.muted.default,
        solo: saved.solo ?? TRACK.solo.default,
        armed: saved.armed ?? TRACK.armed.default,
      });
    }),
    master: { ...DEFAULT_MASTER, ...file.master },
    markers: markers.map(({ number, position }) => ({ number, beat: position })),
    loop: loop ? { start: loop.start, end: loop.start + loop.duration, enabled: loop.enabled } : null,
    metronome: file.metronome?.enabled ?? DEFAULT_METRONOME,
    view: file.view ?? {},
    tempo: musical.tempo,
    sampleRate: musical.sampleRate ?? DEFAULT_SAMPLE_RATE,
    meta,
  };
}
