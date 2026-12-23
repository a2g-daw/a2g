/* Comparing two project files by what they mean. */

const by =
  (...fields) =>
  (a, b) => {
    for (const f of fields) if (a[f] !== b[f]) return a[f] < b[f] ? -1 : 1;
    return 0;
  };

/** What a file says, with what its version left unsaid. The defaults are written
    out here on purpose: taken from the code, they could not catch its mistakes. */
export const music = (file) => ({
  tempo: file.musical.tempo,
  timeSignature: file.musical.timeSignature,
  sampleRate: file.musical.sampleRate,
  tracks: file.tracks.map((t) => ({
    id: t.id,
    name: t.name,
    kind: t.kind,
    volume: t.volume ?? 1,
    pan: t.pan ?? 0,
    muted: t.muted ?? false,
    solo: t.solo ?? false,
    armed: t.armed ?? false,
    height: t.height ?? 72,
    clips: [...t.clips].sort(by("start")).map((c) => ({
      id: c.id,
      name: c.name ?? "",
      start: c.start,
      duration: c.duration,
      offset: c.offset ?? 0,
      source: c.source ?? null,
      notes: (c.notes ?? [])
        .map((n) => ({ pitch: n.pitch, start: n.start, duration: n.duration, velocity: n.velocity ?? 100 }))
        .sort(by("start", "pitch", "duration", "velocity")),
    })),
  })),
  markers: file.markers ?? [],
  loop: file.loop ?? null,
  master: { muted: false, pan: 0, volume: 0.7, ...file.master },
  metronome: file.metronome?.enabled ?? false,
});

/** The first thing in `a` that is missing or different in `b`, or null. What `b`
    has on top does not count. */
export function lost(a, b, path = "file") {
  if (typeof a !== "object" || a === null) return a === b ? null : `${path}: ${a} became ${b}`;
  for (const key of Object.keys(a)) {
    if (typeof b !== "object" || b === null || !(key in b)) return `${path}.${key} is gone`;
    const found = lost(a[key], b[key], `${path}.${key}`);
    if (found) return found;
  }
  return null;
}
