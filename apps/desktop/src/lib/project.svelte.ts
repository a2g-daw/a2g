/* The open project file: new, open, save, and whether there are unsaved edits. */

import { history } from "./history.svelte";
import { PALETTE } from "./palette";
import { DEFAULT_SAMPLE_RATE, FileError, parseProject, serializeProject } from "./project-file";
import type { LoadedProject, Meta } from "./project-file";
import {
  DEFAULT_TEMPO,
  MASTER_VOLUME,
  master,
  newTrackId,
  notice,
  reserveIds,
  selection,
  timeline,
  Track,
  tracks,
  transport,
} from "./state.svelte";

const UNTITLED = "untitled.a2g";
const NEW_META: Meta = { createdWith: "A2G" };
const ERROR_MS = 10_000;

type Answer = "save" | "discard" | "cancel";

const firstTrack = () =>
  new Track({ id: newTrackId(), name: "MIDI 1", kind: "midi", color: PALETTE[0], volume: 1, pan: 0 });

/** Lets the user pick a file. Resolves to undefined if they do not. */
function pickFile(): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".a2g";
    input.hidden = true;
    const done = () => {
      input.remove();
      resolve(input.files?.[0]);
    };
    input.addEventListener("change", done);
    input.addEventListener("cancel", done);
    document.body.append(input); // some browsers ignore an input outside the page
    input.click();
  });
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // the download has started by then
}

class Project {
  fileName = $state(UNTITLED);
  sampleRate = $state(DEFAULT_SAMPLE_RATE);
  /** Counts the projects opened or started, for the view to follow. */
  loads = $state(0);
  /** Set while the user is asked what to do with unsaved edits. */
  question = $state.raw<{ answer: (a: Answer) => void } | null>(null);
  #meta = $state.raw(NEW_META);
  #text = $derived(serializeProject(this.#meta, this.sampleRate));
  #saved = $state.raw("");

  constructor() {
    this.#saved = this.#text;
  }
  /** True when saving now would give a different file. */
  get dirty() {
    return this.#text !== this.#saved;
  }

  save() {
    if (history.busy) return;
    download(this.fileName, this.#text);
    this.#saved = this.#text;
    // The format has no place for these yet, so do not let them vanish quietly.
    const extra =
      tracks.some((t) => t.muted || t.solo || t.armed) ||
      master.muted || master.pan !== 0 || master.volume !== MASTER_VOLUME;
    if (extra) notice.show(`Saved ${this.fileName}, without mute, solo, arm and Stereo Out settings`, ERROR_MS);
    else notice.show(`Saved ${this.fileName}`);
  }

  async open() {
    if (this.question) return;
    const file = await pickFile();
    if (!file) return;
    let loaded: LoadedProject;
    try {
      loaded = parseProject(await file.text());
    } catch (e) {
      const reason = e instanceof FileError ? e.message : "the file could not be read";
      if (!(e instanceof FileError)) console.warn(e);
      return notice.show(`Cannot open ${file.name}: ${reason}`, ERROR_MS);
    }
    if (!(await this.#mayReplace())) return;
    this.#replace(loaded, `${file.name.replace(/\.[^.]*$/, "")}.a2g`);
    notice.show(`Opened ${file.name}`);
  }

  async new() {
    if (this.question || !(await this.#mayReplace())) return;
    this.#replace(
      { tracks: [], markers: [], loop: null, tempo: DEFAULT_TEMPO, sampleRate: DEFAULT_SAMPLE_RATE, meta: NEW_META },
      UNTITLED,
    );
  }

  /** Asks first if there are unsaved edits. False means leave things alone. */
  async #mayReplace(): Promise<boolean> {
    if (!this.dirty) return true;
    const answer = await new Promise<Answer>((answer) => (this.question = { answer }));
    this.question = null;
    if (answer === "save") this.save();
    return answer !== "cancel";
  }

  #replace(next: LoadedProject, fileName: string) {
    history.clear();
    reserveIds(next.tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]));
    tracks.splice(0, tracks.length, ...(next.tracks.length ? next.tracks : [firstTrack()]));
    Object.assign(master, { volume: MASTER_VOLUME, pan: 0, muted: false });
    timeline.markers = next.markers;
    Object.assign(transport, { playing: false, recording: false, position: 0, tempo: next.tempo });
    transport.region = next.loop && { start: next.loop.start, end: next.loop.end };
    transport.looping = next.loop?.enabled ?? false;
    selection.selectTrack(tracks[0].id);
    selection.deselectClip();
    this.#meta = next.meta;
    this.sampleRate = next.sampleRate;
    this.fileName = fileName;
    this.#saved = this.#text;
    this.loads++;
  }
}

export const project = new Project();
