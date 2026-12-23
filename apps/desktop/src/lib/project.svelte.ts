/* The open project file: new, open, save, and whether there are unsaved edits. */

import { desktop, openFile, saveFile, saveFileAs } from "./desktop";
import { history } from "./history.svelte";
import { PALETTE } from "./palette";
import {
  DEFAULT_MASTER,
  DEFAULT_METRONOME,
  DEFAULT_SAMPLE_RATE,
  FileError,
  FORMAT_VERSION,
  parseProject,
  serializeProject,
} from "./project-file";
import type { LoadedProject, Meta } from "./project-file";
import {
  DEFAULT_TEMPO,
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
import { applyView, storedView, takeView } from "./view-store";

const UNTITLED = "untitled.a2g";
const NEW_META: Meta = { createdWith: "A2G" };
const LONG_MS = 10_000; // for messages that take a while to read

type Answer = "save" | "discard" | "cancel";

const firstTrack = () =>
  new Track({ id: newTrackId(), name: "MIDI 1", kind: "midi", color: PALETTE[0], volume: 1, pan: 0 });

const baseName = (path: string) => path.replace(/^.*[\\/]/, "");

/** Lets the user pick a file and reads it. Resolves to undefined if they do not. */
async function pickFile(): Promise<{ name: string; text: string; path?: string } | undefined> {
  if (desktop) {
    const file = await openFile();
    return file ? { ...file, name: baseName(file.path) } : undefined;
  }
  const file = await new Promise<File | undefined>((resolve) => {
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
  if (!file) return;
  const text = await file.text().catch((e) => {
    console.warn(e);
    throw `Cannot open ${file.name}: the file could not be read`;
  });
  return { name: file.name, text };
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
  /** True for a project that came from a file, which has its own view. */
  opened = $state(false);
  /** The file on disk, in the desktop app. Unset until the project was opened or saved. */
  #path: string | undefined;
  /** A file dialog is up or a file is being written, so nothing else may start. */
  #busy = false;
  #meta = $state.raw(NEW_META);
  /** The project without its view, because looking around is not an edit. */
  #text = $derived(serializeProject(this.#meta, this.sampleRate));
  #saved = $state.raw("");
  /** Opened from an older format, and not saved in the current one yet. */
  #upgraded = false;

  constructor() {
    this.#saved = this.#text;
  }
  /** True when there is something to save, other than the view. */
  get dirty() {
    return this.#text !== this.#saved;
  }

  /** Saves the project: in the desktop app to its file, or to one that the user picks if
      it has none or if `elsewhere`; in a browser as a download. False if it was not saved. */
  async save(elsewhere = false): Promise<boolean> {
    if (history.busy || this.#busy) return false;
    const saved = this.#text; // edits made meanwhile are not in the file
    const text = serializeProject(this.#meta, this.sampleRate, takeView());
    if (desktop) {
      this.#busy = true;
      try {
        if (this.#path && !elsewhere) await saveFile(this.#path, text);
        else {
          const path = await saveFileAs(this.fileName, text);
          if (!path) return false;
          this.#path = path;
          this.fileName = baseName(path);
        }
      } catch (e) {
        notice.show(`Not saved. ${this.fileName}: ${e}`, LONG_MS);
        return false;
      } finally {
        this.#busy = false;
      }
    } else download(this.fileName, text);
    this.#saved = saved;
    if (this.#upgraded) {
      const now = `Saved ${this.fileName} in the current format (${FORMAT_VERSION})`;
      notice.show(`${now}. Older versions of A2G can no longer open it.`, LONG_MS);
    } else notice.show(`Saved ${this.fileName}`);
    this.#upgraded = false;
    return true;
  }

  async open() {
    if (this.question || this.#busy) return;
    let file: { name: string; text: string; path?: string } | undefined;
    this.#busy = desktop; // not every browser tells when its dialog is cancelled
    try {
      file = await pickFile();
    } catch (e) {
      return notice.show(String(e), LONG_MS);
    } finally {
      this.#busy = false;
    }
    if (!file) return;
    let loaded: LoadedProject;
    try {
      loaded = parseProject(file.text);
    } catch (e) {
      const reason = e instanceof FileError ? e.message : "the file could not be read";
      if (!(e instanceof FileError)) console.warn(e);
      return notice.show(`Cannot open ${file.name}: ${reason}`, LONG_MS);
    }
    if (!(await this.#mayReplace())) return;
    this.#replace(loaded, file.path ? file.name : `${file.name.replace(/\.[^.]*$/, "")}.a2g`, true, file.path);
    notice.show(`Opened ${file.name}`);
  }

  async new() {
    if (this.question || this.#busy || !(await this.#mayReplace())) return;
    this.#replace(
      {
        tracks: [],
        master: DEFAULT_MASTER,
        markers: [],
        loop: null,
        metronome: DEFAULT_METRONOME,
        view: storedView(),
        tempo: DEFAULT_TEMPO,
        sampleRate: DEFAULT_SAMPLE_RATE,
        meta: NEW_META,
        upgraded: false,
      },
      UNTITLED,
      false,
    );
  }

  /** Whether the app may close: true once the user has saved or given up unsaved edits. */
  async mayClose(): Promise<boolean> {
    return !this.question && !this.#busy && (await this.#mayReplace());
  }

  /** Asks first if there are unsaved edits. False means leave things alone. */
  async #mayReplace(): Promise<boolean> {
    if (!this.dirty) return true;
    const answer = await new Promise<Answer>((answer) => (this.question = { answer }));
    this.question = null;
    return answer === "save" ? this.save() : answer === "discard";
  }

  #replace(next: LoadedProject, fileName: string, opened: boolean, path?: string) {
    history.clear();
    reserveIds(next.tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]));
    tracks.splice(0, tracks.length, ...(next.tracks.length ? next.tracks : [firstTrack()]));
    Object.assign(master, next.master);
    timeline.markers = next.markers;
    Object.assign(transport, { playing: false, recording: false, tempo: next.tempo });
    transport.region = next.loop && { start: next.loop.start, end: next.loop.end };
    transport.looping = next.loop?.enabled ?? false;
    transport.metronome = next.metronome;
    this.opened = opened; // before the view changes, or it would be stored
    applyView(next.view);
    const { selected } = next.view;
    const track = tracks.find((t) => t.id === selected?.track) ?? tracks[0];
    const clip = track.clips.find((c) => c.id === selected?.clip);
    selection.selectTrack(track.id);
    selection.deselectClip();
    if (clip) selection.selectClip(track, clip);
    selection.lead = "tracks"; // nobody picked that clip just now
    this.#meta = next.meta;
    this.#upgraded = next.upgraded;
    this.sampleRate = next.sampleRate;
    this.fileName = fileName;
    this.#path = path;
    this.#saved = this.#text;
    this.loads++;
  }
}

export const project = new Project();
