/* Brings a project file of any earlier version up to the current one, one
   version at a time. The policy is in ../README.md under "Compatibility".

   Rules for a step:
   - It never changes once released, and neither do the values in it. They are
     what files of that version meant, whatever the schema's defaults become.
   - It never drops anything. What cannot stay where it was moves somewhere safe.
   - A value that is already there wins over the one it would add.
   - The file has not been checked yet. A step passes on what it does not
     recognise, for the schema check to report. */

type Json = Record<string, unknown>;

/** Why a file cannot be opened, in words for the user. */
export class FileError extends Error {}

interface Step {
  /** Major and minor version it reads. Patch versions share a format. */
  from: string;
  /** The full version it produces. */
  to: string;
  up: (file: Json) => Json;
}

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const eachTrack = (file: Json, up: (track: Json) => Json): Json =>
  Array.isArray(file.tracks)
    ? { ...file, tracks: file.tracks.map((track: unknown) => (isObject(track) ? up(track) : track)) }
    : file;

/** Every step there is, oldest first. A new version adds one at the end. */
export const STEPS: readonly Step[] = [
  {
    from: "0.1",
    to: "0.2.0",
    // Markers and the loop arrived. Without them there simply are none.
    up: (file) => file,
  },
  {
    from: "0.2",
    to: "0.3.0",
    // Track height, mute, solo, arm and Stereo Out arrived. Until then every
    // project opened, and sounded, like this.
    up: (file) => ({
      master: { muted: false, pan: 0, volume: 0.7 },
      ...eachTrack(file, (track) => ({ armed: false, height: 72, muted: false, solo: false, ...track })),
    }),
  },
  {
    from: "0.3",
    to: "0.4.0",
    // The metronome switch arrived. It used to be off after opening.
    up: (file) => ({ metronome: { enabled: false }, ...file }),
  },
  {
    from: "0.4",
    to: "0.5.0",
    // The view arrived. An older file has none, and gets the app's defaults.
    up: (file) => file,
  },
  {
    from: "0.5",
    to: "0.6.0",
    // The playhead and mixer scroll joined the view, both optional.
    up: (file) => file,
  },
  {
    from: "0.6",
    to: "0.7.0",
    // Markers can have a name. Older ones have none, and show their number as before.
    up: (file) => file,
  },
];

/** Returns `file` as the version `current`, leaving the original as it was.
    Refuses one from a newer version, or from a version that never existed. */
export function migrate(file: Json, current: string): Json {
  const parts = /^(\d+)\.(\d+)\.\d+$/.exec(String(file.version));
  if (!parts) return file; // the schema check says what is wrong
  const [major, minor] = parts.slice(1).map(Number);
  const [ourMajor, ourMinor] = current.split(".").map(Number);
  if (major > ourMajor || (major === ourMajor && minor > ourMinor)) {
    throw new FileError(`it uses format ${file.version}, and this version of A2G reads up to ${current}`);
  }
  let at = `${major}.${minor}`;
  let next = file;
  while (at !== `${ourMajor}.${ourMinor}`) {
    const step = STEPS.find((s) => s.from === at);
    if (!step) throw new FileError(`it uses format ${file.version}, which this version of A2G does not know`);
    next = { ...step.up(next), version: step.to };
    at = step.to.split(".").slice(0, 2).join(".");
  }
  return next;
}
