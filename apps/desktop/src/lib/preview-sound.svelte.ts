/* PREVIEW SOUND: a stand-in, not the A2G audio engine.

   A small WebAudio synth that makes the UI preview audible until the real
   engine (C++, its own process) is connected. All of it lives in this file. The
   app reaches it through the SoundEngine interface in state.svelte.ts, `status`
   for the header and `voiceOf` for the inspector; replace those and delete it.

   How it keeps time: while sound runs, the playhead is driven by the audio
   clock. Every few milliseconds #tick() looks a little ahead of the playhead and
   hands the notes and clicks found there to WebAudio, which starts them on the
   exact sample. The place looked ahead to is kept in beats travelled, not
   seconds, so tempo changes and loops can neither skip nor repeat a note.

   Audio clips are silent: their sources are only paths, and nothing loads them. */

import { BEATS_PER_BAR, isAudible, master, TOTAL_BEATS, tracks, transport } from "./state.svelte";
import type { Channel, Note, SoundEngine, Track } from "./state.svelte";

const TICK_MS = 25;
const LOOKAHEAD_S = 0.2; // survives short stalls of the page
const DELAY_S = 0.01; // on everything, so that no start time is already past
const TOO_LATE_S = 0.25; // after a long stall, older notes are dropped
const FADE_S = 0.012; // short enough to feel instant, long enough not to click
const WAIT_MS = 1000; // for the browser to start sound, before playing without
const MAX_VOICES = 160;
const OUTPUT_GAIN = 0.6; // headroom for all tracks together

/* ---- Voices ---- */

export type VoiceName = "Kit" | "Bass" | "Pad" | "Keys" | "Lead";

/** The voice a track plays with, or null for audio. The format does not say what
    a track should sound like, so the name decides, and then the kind. */
export function voiceOf(track: Track): VoiceName | null {
  if (track.kind === "audio") return null;
  if (/drum|beat|perc|\bkit\b|ドラム/i.test(track.name)) return "Kit";
  if (/bass|\bsub\b|ベース/i.test(track.name)) return "Bass";
  if (/pad|string|choir|パッド|ストリングス/i.test(track.name)) return "Pad";
  if (/piano|keys|organ|ピアノ/i.test(track.name)) return "Keys";
  if (/lead|solo|リード/i.test(track.name)) return "Lead";
  return track.kind === "instrument" ? "Keys" : "Lead";
}

/** Everything one note needs: where to play, how loud, from when to when. */
interface Cue {
  ctx: AudioContext;
  out: AudioNode;
  gain: number;
  at: number;
  off: number;
}

const frequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

/** A gain that rises to `peak`, settles at `sustain` of it and fades after the
    note ends. `decay` and `release` are time constants. Returns when to stop. */
function envelope(
  { ctx, out, gain, at, off }: Cue,
  { peak, attack, decay, sustain, release }: { peak: number; attack: number; decay: number; sustain: number; release: number },
) {
  const node = new GainNode(ctx, { gain: 0 });
  const top = Math.min(at + attack, off);
  node.gain.setValueAtTime(0, at);
  node.gain.linearRampToValueAtTime(gain * peak, top);
  node.gain.setTargetAtTime(gain * peak * sustain, top, decay);
  node.gain.setTargetAtTime(0, Math.max(off, top), release);
  node.connect(out);
  return { node, stop: Math.max(off, top) + release * 7 };
}

function oscillator(ctx: AudioContext, options: OscillatorOptions, to: AudioNode, at: number, stop: number) {
  const osc = new OscillatorNode(ctx, options);
  osc.connect(to);
  osc.start(at);
  osc.stop(stop);
  return osc;
}

function lowpass(ctx: AudioContext, cutoff: number, to: AudioNode, Q = 0.7) {
  const filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: Math.min(cutoff, 18000), Q });
  filter.connect(to);
  return filter;
}

const SYNTHS: Record<Exclude<VoiceName, "Kit">, (cue: Cue, pitch: number) => AudioScheduledSourceNode[]> = {
  Keys(cue, pitch) {
    const { node, stop } = envelope(cue, { peak: 0.26, attack: 0.004, decay: 0.45, sustain: 0.08, release: 0.06 });
    const f = frequency(pitch);
    const bell = new GainNode(cue.ctx, { gain: 0.25 });
    bell.connect(node);
    return [
      oscillator(cue.ctx, { type: "triangle", frequency: f }, node, cue.at, stop),
      oscillator(cue.ctx, { type: "sine", frequency: f * 2 }, bell, cue.at, stop),
    ];
  },
  Bass(cue, pitch) {
    const { node, stop } = envelope(cue, { peak: 0.5, attack: 0.005, decay: 0.25, sustain: 0.6, release: 0.03 });
    const f = frequency(pitch);
    const filter = lowpass(cue.ctx, f * 8, node, 2);
    filter.frequency.setValueAtTime(f * 8, cue.at);
    filter.frequency.setTargetAtTime(f * 3, cue.at, 0.08);
    return [
      oscillator(cue.ctx, { type: "sawtooth", frequency: f }, filter, cue.at, stop),
      oscillator(cue.ctx, { type: "sine", frequency: f }, node, cue.at, stop),
    ];
  },
  Pad(cue, pitch) {
    const { node, stop } = envelope(cue, { peak: 0.09, attack: 0.3, decay: 0.5, sustain: 0.8, release: 0.18 });
    const filter = lowpass(cue.ctx, 1400, node);
    return [-7, 7].map((detune) =>
      oscillator(cue.ctx, { type: "sawtooth", frequency: frequency(pitch), detune }, filter, cue.at, stop),
    );
  },
  Lead(cue, pitch) {
    const { node, stop } = envelope(cue, { peak: 0.18, attack: 0.008, decay: 0.2, sustain: 0.7, release: 0.04 });
    const filter = lowpass(cue.ctx, 3200, node);
    return [oscillator(cue.ctx, { type: "square", frequency: frequency(pitch) }, filter, cue.at, stop)];
  },
};

let noise: AudioBuffer | null = null;
function noiseBuffer(ctx: AudioContext) {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  noise = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate });
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** A burst of noise above `cutoff`. */
function hiss({ ctx, out, gain, at }: Cue, peak: number, cutoff: number, length: number) {
  const { node, stop } = envelope(
    { ctx, out, gain, at, off: at + length },
    { peak, attack: 0.001, decay: length / 3, sustain: 0, release: 0.01 },
  );
  const filter = new BiquadFilterNode(ctx, { type: "highpass", frequency: cutoff });
  filter.connect(node);
  const source = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx), loop: true });
  source.connect(filter);
  source.start(at);
  source.stop(stop);
  return source;
}

/** A tone that drops from `from` to `to` Hz, as a struck drum does. */
function thump({ ctx, out, gain, at }: Cue, peak: number, from: number, to: number, length: number) {
  const { node, stop } = envelope(
    { ctx, out, gain, at, off: at + length },
    { peak, attack: 0.002, decay: length / 3, sustain: 0, release: 0.02 },
  );
  const osc = oscillator(ctx, { type: "sine", frequency: from }, node, at, stop);
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length / 3);
  return osc;
}

/** Drums by General MIDI pitch. They ring out whatever the note's length. */
function drum(cue: Cue, pitch: number): AudioScheduledSourceNode[] {
  if (pitch <= 36) return [thump(cue, 0.9, 150, 48, 0.32)]; // kick
  if (pitch <= 40) return [hiss(cue, 0.4, 1500, 0.16), thump(cue, 0.35, 240, 170, 0.12)]; // snare
  if (pitch === 42 || pitch === 44) return [hiss(cue, 0.16, 8000, 0.05)]; // closed hat
  if (pitch === 46) return [hiss(cue, 0.16, 7000, 0.3)]; // open hat
  if (pitch <= 48 || pitch === 50) {
    const f = 90 * 2 ** ((pitch - 41) / 12); // toms
    return [thump(cue, 0.55, f * 1.6, f, 0.3)];
  }
  if (pitch <= 59) return [hiss(cue, 0.16, 5000, 0.9)]; // cymbals
  return [hiss(cue, 0.18, 3000, 0.06)]; // anything else: a short tick
}

function click(cue: Cue, accent: boolean): AudioScheduledSourceNode[] {
  return [thump(cue, accent ? 0.5 : 0.3, accent ? 2000 : 1300, accent ? 1900 : 1250, 0.05)];
}

/* ---- Mixer ---- */

/** Volume, balance and mute for one channel, with the same sums as the meters. */
class Strip {
  readonly input: GainNode;
  readonly #left: GainNode;
  readonly #right: GainNode;
  readonly #out: ChannelMergerNode;
  #set = { left: 0, right: 0 };

  constructor(readonly ctx: AudioContext, to: AudioNode) {
    // Always stereo, so that the splitter finds a right side.
    this.input = new GainNode(ctx, { channelCount: 2, channelCountMode: "explicit" });
    this.#left = new GainNode(ctx, { gain: 0 });
    this.#right = new GainNode(ctx, { gain: 0 });
    this.#out = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    this.input.connect(split);
    split.connect(this.#left, 0).connect(this.#out, 0, 0);
    split.connect(this.#right, 1).connect(this.#out, 0, 1);
    this.#out.connect(to);
  }
  update(channel: Channel, audible: boolean) {
    const gain = audible ? channel.volume : 0;
    const left = gain * Math.min(1, 1 - channel.pan);
    const right = gain * Math.min(1, 1 + channel.pan);
    if (left !== this.#set.left) this.#glide(this.#left.gain, left);
    if (right !== this.#set.right) this.#glide(this.#right.gain, right);
    this.#set = { left, right };
  }
  #glide(param: AudioParam, to: number) {
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(to, now + FADE_S);
  }
  /** The gains in force right now. */
  get gains() {
    return { left: this.#left.gain.value, right: this.#right.gain.value };
  }
  dispose() {
    this.#out.disconnect();
  }
}

/* ---- Scheduler ---- */

interface SoundEvent {
  kind: "note" | "click";
  /** Track id, or "metronome". */
  channel: string;
  voice: VoiceName | "Click";
  pitch: number;
  gain: number;
  /** Where on the timeline it belongs. */
  beat: number;
  /** When it starts, on the audio clock, and for how long, in seconds. */
  time: number;
  duration: number;
  cancelled: boolean;
}
interface Voice {
  event: SoundEvent;
  /** The start in beats travelled, to tell what the playhead has reached. */
  travel: number;
  out: GainNode;
  sources: AudioScheduledSourceNode[];
}

class PreviewSound implements SoundEngine {
  /** "off" until the first Play, and whenever the browser holds sound back. */
  status = $state<"off" | "on" | "failed">("off");

  #ctx: AudioContext | null = null;
  #master!: Strip;
  #analyser!: AnalyserNode;
  #strips = new Map<string, Strip>();
  #voices = new Set<Voice>();
  #timer: ReturnType<typeof setInterval> | undefined;
  #wait: ReturnType<typeof setTimeout> | undefined;

  /** How far notes have been handed over: in beats travelled, and that place. */
  #doneTravel = 0;
  #donePosition = 0;
  /** Starts over at the next tick. */
  #restart = true;
  #origin: unknown;
  #timing: unknown[] = [];

  /** Called by the Play gesture itself, which is when browsers allow sound. */
  start() {
    this.#restart = true;
    // Sound takes a moment to start the first time. Hold the playhead until it
    // has, or the first beat would pass unheard.
    if (this.status !== "on") transport.useClock(() => 0);
    try {
      this.#ctx ??= this.#open();
    } catch (e) {
      console.info("Preview sound is not available:", e);
      this.status = "failed"; // playback goes on without sound
      transport.useClock(null);
      return;
    }
    if (this.#ctx.state !== "running") {
      clearTimeout(this.#wait);
      this.#wait = setTimeout(() => this.status !== "on" && transport.useClock(null), WAIT_MS);
      this.#ctx.resume().catch(() => {
        this.status = "failed";
        transport.useClock(null);
      });
    }
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#tick(), TICK_MS);
    this.#tick();
  }
  /** Silences everything at once, and drops what was still to come. */
  stop() {
    clearInterval(this.#timer);
    this.#silence();
  }
  dispose() {
    this.stop();
    clearTimeout(this.#wait);
    transport.useClock(null);
    this.#ctx?.close();
    this.#ctx = null;
  }

  #open(): AudioContext {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.#analyser = new AnalyserNode(ctx, { fftSize: 8192 });
    const output = new GainNode(ctx, { gain: OUTPUT_GAIN });
    output.connect(this.#analyser).connect(ctx.destination);
    this.#master = new Strip(ctx, output);
    // The browser can also take sound away later, for a phone call for example.
    const follow = () => {
      const running = ctx.state === "running";
      if (running === (this.status === "on")) return;
      this.status = running ? "on" : "off";
      transport.useClock(running ? () => ctx.currentTime : null);
      this.#restart = true;
      this.#tick();
    };
    ctx.addEventListener("statechange", follow);
    follow(); // it may be running already
    return ctx;
  }

  #mix(ctx: AudioContext) {
    for (const track of tracks) {
      let strip = this.#strips.get(track.id);
      if (!strip) this.#strips.set(track.id, (strip = new Strip(ctx, this.#master.input)));
      strip.update(track, isAudible(track));
    }
    this.#master.update(master, !master.muted);
    for (const [id, strip] of this.#strips) {
      if (tracks.some((t) => t.id === id)) continue;
      this.#silence((v) => v.event.channel === id);
      strip.dispose();
      this.#strips.delete(id);
    }
  }

  #tick() {
    const ctx = this.#ctx;
    if (!ctx || this.status !== "on" || !transport.playing) return;
    transport.sync();
    this.#mix(ctx);
    if (transport.scrubbing) {
      this.#silence();
      this.#restart = true;
      return;
    }

    const { tempo, region, looping, travel, position } = transport;
    const timing = [tempo, region, looping];
    if (this.#restart || this.#origin !== transport.origin) {
      this.#silence();
      // From where playback set off, unless sound itself came much later.
      const { origin } = transport;
      const from = ((travel - origin.travel) * 60) / tempo > TOO_LATE_S ? { travel, position } : origin;
      this.#doneTravel = from.travel;
      this.#donePosition = from.position;
      this.#catchUp();
    } else if (timing.some((v, i) => v !== this.#timing[i])) {
      // What is still ahead was timed for the old tempo or loop: do it again.
      this.#silence((v) => v.travel >= travel);
      this.#doneTravel = travel;
      this.#donePosition = position;
    }
    this.#restart = false;
    this.#origin = transport.origin;
    this.#timing = timing;

    const until = travel + (LOOKAHEAD_S * tempo) / 60;
    const { parts, end } = transport.route(this.#donePosition, until - this.#doneTravel);
    for (const { from, to } of parts) {
      const travelAt = (beat: number) => this.#doneTravel + beat - from;
      for (const track of tracks) {
        this.#eachNote(track, (note, start) => {
          if (start >= from && start < to) this.#playNote(track, note, start, travelAt(start));
        });
      }
      if (transport.metronome) {
        for (let beat = Math.ceil(from); beat < to; beat++) this.#playClick(beat, travelAt(beat));
      }
      this.#doneTravel += to - from;
    }
    this.#donePosition = end;
  }

  #eachNote(track: Track, visit: (note: Note, start: number) => void) {
    if (track.kind === "audio") return;
    for (const clip of track.clips) {
      for (const note of clip.audibleNotes) visit(note, clip.start + note.start);
    }
  }
  /** Joins held notes when starting in the middle of them. Drums only strike. */
  #catchUp() {
    const position = this.#donePosition;
    for (const track of tracks) {
      if (voiceOf(track) === "Kit") continue;
      this.#eachNote(track, (note, start) => {
        const left = start + note.duration - position;
        if (start < position && left > 0.05) {
          this.#playNote(track, { ...note, duration: left }, position, this.#doneTravel);
        }
      });
    }
  }

  #playNote(track: Track, note: Note, beat: number, travel: number) {
    const voice = voiceOf(track);
    const strip = this.#strips.get(track.id);
    if (!voice || !strip) return;
    // A held note ends where the playhead turns back.
    const { region, looping, tempo } = transport;
    const wall = looping && region && beat < region.end ? region.end : TOTAL_BEATS;
    const duration = (Math.min(note.duration, wall - beat) * 60) / tempo;
    const event = { kind: "note" as const, channel: track.id, voice, pitch: note.pitch, beat, duration };
    this.#play({ ...event, gain: (note.velocity / 127) ** 1.5 }, travel, strip, (cue) =>
      voice === "Kit" ? drum(cue, note.pitch) : SYNTHS[voice](cue, note.pitch),
    );
  }
  #playClick(beat: number, travel: number) {
    const accent = beat % BEATS_PER_BAR === 0;
    const event = { kind: "click" as const, channel: "metronome", voice: "Click" as const, beat, duration: 0.05 };
    this.#play({ ...event, pitch: accent ? 1 : 0, gain: 1 }, travel, this.#master, (cue) => click(cue, accent));
  }

  #play(
    what: Omit<SoundEvent, "time" | "cancelled">,
    travel: number,
    strip: Strip,
    make: (cue: Cue) => AudioScheduledSourceNode[],
  ) {
    const ctx = this.#ctx!;
    const now = ctx.currentTime;
    // Measured from the reading that placed the playhead: `now` may be later.
    const time = transport.syncedAt + DELAY_S + ((travel - transport.travel) * 60) / transport.tempo;
    if (time < now - TOO_LATE_S || this.#voices.size >= MAX_VOICES) return;
    const at = Math.max(now, time);
    const event: SoundEvent = { ...what, time: at, cancelled: false };
    const out = new GainNode(ctx);
    out.connect(strip.input);
    const sources = make({ ctx, out, gain: what.gain, at, off: at + what.duration });
    const voice = { event, travel, out, sources };
    this.#voices.add(voice);
    this.#log?.(event);
    let playing = sources.length;
    for (const source of sources) {
      source.addEventListener("ended", () => {
        if (--playing) return;
        out.disconnect();
        this.#voices.delete(voice);
      });
    }
  }

  /** Cuts sounding voices short and cancels those that have not started. */
  #silence(which: (voice: Voice) => boolean = () => true) {
    const now = this.#ctx?.currentTime ?? 0;
    for (const voice of this.#voices) {
      if (!which(voice)) continue;
      voice.event.cancelled = true;
      voice.out.gain.setValueAtTime(1, now);
      voice.out.gain.linearRampToValueAtTime(0, now + FADE_S);
      for (const source of voice.sources) source.stop(now + FADE_S);
      this.#voices.delete(voice);
    }
  }

  /* ---- For drive.mjs, on the dev server only ---- */

  #log: ((event: SoundEvent) => void) | null = null;
  /** What the scheduler has done and what comes out, as plain data. */
  observe() {
    const events: SoundEvent[] = [];
    this.#log = (event) => {
      events.push(event);
      if (events.length > 2000) events.shift();
    };
    return () => {
      transport.sync();
      const now = this.#ctx ? transport.syncedAt : 0;
      const samples = new Float32Array(this.#ctx ? this.#analyser.fftSize : 0);
      if (this.#ctx) this.#analyser.getFloatTimeDomainData(samples);
      return {
        state: this.#ctx?.state ?? "none",
        now,
        position: transport.position,
        delay: DELAY_S,
        events: events.map((e) => ({ ...e })),
        live: this.#voices.size,
        pending: [...this.#voices].filter((v) => v.event.time > now).length,
        strips: Object.fromEntries([...this.#strips].map(([id, strip]) => [id, strip.gains])),
        master: this.#ctx ? this.#master.gains : null,
        /** The loudest sample of the last fraction of a second; over 1 clips. */
        peak: samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0),
      };
    };
  }
}

export const previewSound = new PreviewSound();

if (import.meta.env.DEV) Object.assign(globalThis, { a2gPreviewSound: previewSound.observe() });
import.meta.hot?.dispose(() => previewSound.dispose());
