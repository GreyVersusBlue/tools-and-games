// audio.js — The Fracture Cycle's sound (AU21, HISTORY #1123).
//
// Everything is synthesized in the browser: no file is shipped (audio wishlist
// D6). Three parts, kept apart so each can be tested without the others:
//
//   1. droneTarget(state, endingId): a PURE function of the story state. It
//      says what the drone should be doing and nothing else, so a test can walk
//      a path in plain Node and watch the answer change on the dire step. It
//      reads `state` and never writes it. A restart, or a page that has just
//      loaded, is the same function applied to a fresh state: the drone lands
//      in the right place and no one-shot is replayed, because one-shots are
//      never a function of state (they are only ever called from a click).
//   2. buildGraph(ctx): the Web Audio graph. It takes any BaseAudioContext, so
//      the page's live AudioContext and a test's OfflineAudioContext run the
//      very same code (what the tests measure is what a player hears).
//   3. createFractureAudio(): the page's driver. It owns the context (made only
//      after a gesture, which calls resume()), the mute and its storage, the
//      hidden-tab suspend, and a probe the tests read.
//
// Audio touches no story state and no random number: the noise bed is a seeded
// generator, so an offline render is the same every time and the 519 path
// hashes in smoke.mjs cannot move because of this file.
//
// The mute is a NEW key (#36), `fracture-cycle.muted` ("1" when muted). The
// ending tracker's key, `fracture-cycle-v1`, is not touched. Reading or writing
// storage can throw (a browser set to block it): both are guarded, and a blocked
// storage means "not muted" and a mute that lasts the visit.

export const MUTE_KEY = "fracture-cycle.muted";

export const ROOT = 110;                              // A2, Hz
export const DETUNE = 1.0045;                         // the second sine, about 8 cents up: a 0.5 Hz beat
export const MINOR_SECOND = ROOT * Math.pow(2, 1 / 12); // the dire partial, a semitone over the root
export const DIRE_ALIGN = -2;                         // the page's own dire check: state.align <= -2
export const FRAGMENT_ORDER = ["radiant", "dire", "invoker"];
// One glassy partial per fragment held: the 12th, 10th and 15th harmonics of
// the root, so held together they ring as one chord (E6, C#6, G#6).
export const GLASS = { radiant: ROOT * 12, dire: ROOT * 10, invoker: ROOT * 15 };
// The two endings that end in the dark. Every other ending resolves the drone.
export const DARK_ENDINGS = ["end_dire", "end_corruption"];

export const CUTOFF_CALM = 1800;                      // the noise bed's low-pass, Hz
export const CUTOFF_DIRE = 240;

/**
 * What the drone should be doing for this story state. Pure; never mutates.
 *   dire      the filter is closed and the minor second is in
 *   cutoff    the noise bed's low-pass, Hz
 *   minor2    1 while the minor-second partial is in, else 0
 *   glass     the held fragments' partial frequencies, in a fixed order
 *   glassLevel how loud the glass is (dimmer in the dark)
 *   level     the whole bed's level (softer once a story is over)
 */
export function droneTarget(state, endingId = null) {
  const held = FRAGMENT_ORDER.filter(f => state.fragments.includes(f));
  const ended = !!endingId;
  const dire = ended ? DARK_ENDINGS.includes(endingId) : state.align <= DIRE_ALIGN;
  return {
    dire,
    cutoff: dire ? CUTOFF_DIRE : CUTOFF_CALM,
    minor2: dire ? 1 : 0,
    glass: held.map(f => GLASS[f]),
    glassLevel: dire ? 0.55 : 1,
    level: ended ? 0.6 : 1,
    ending: ended ? endingId : null,
  };
}

/** A short name for a target, for logs and for a test to compare. */
export const targetKey = t =>
  `${t.ending ? "ending:" + t.ending : t.dire ? "dire" : "calm"}|glass:${t.glass.length}`;

/** Seconds the drone takes to move from one target to the next (a time constant). */
export function easeSeconds(prev, next) {
  if (!prev) return 0.7;                      // the first fade-in
  if (next.dire && !prev.dire) return 0.7;    // the filter closes quickly
  if (!next.dire && prev.dire) return 2.2;    // and eases back slowly
  return 0.5;
}

/* ---------------- the levels (measured by test/audio-browser.mjs) ---------------- */

export const BED = 0.029;         // the drone bed's gain at its loudest target
export const SHOT_CLICK = 0.30;
export const SHOT_SHIMMER = 0.26;
export const SHOT_BELL = 0.26;

const BODY_LEVEL = 1.0;           // the two sines
const MINOR_LEVEL = 0.85;         // the dire partial
const NOISE_LEVEL = 1.15;         // the filtered noise (before its low-pass)
const GLASS_LEVEL = 0.2;          // each glass partial

/** A seeded white-noise buffer: the same samples on every run, no Math.random. */
export function noiseBuffer(ctx, seconds = 2) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let a = 0x9e3779b9 >>> 0;
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    d[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  }
  return buf;
}

/**
 * The graph. Every gain starts at 0 and moves by setTargetAtTime, so nothing
 * clicks when the drone starts, changes or stops. Returns the parts a driver or
 * a test needs: `apply` moves the drone, the three one-shots play at a time
 * `t` on the context's clock, `stop` fades the drone out and ends it.
 */
export function buildGraph(ctx, { muted = false } = {}) {
  const t0 = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  const bed = ctx.createGain();
  bed.gain.value = 0;
  bed.connect(master);
  const shots = ctx.createGain();
  shots.gain.value = 1;
  shots.connect(master);

  const sources = [];
  const osc = (type, freq) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.start(t0);
    sources.push(o);
    return o;
  };

  // two detuned sines
  const body = ctx.createGain();
  body.gain.value = BODY_LEVEL;
  body.connect(bed);
  [ROOT, ROOT * DETUNE].forEach(f => {
    const g = ctx.createGain();
    g.gain.value = 0.5;
    osc("sine", f).connect(g);
    g.connect(body);
  });

  // the minor second, in only at dire
  const minor = ctx.createGain();
  minor.gain.value = 0;
  osc("sine", MINOR_SECOND).connect(minor);
  minor.connect(bed);

  // filtered noise
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(ctx);
  noise.loop = true;
  noise.start(t0);
  sources.push(noise);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.6;
  filter.frequency.value = CUTOFF_CALM;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = NOISE_LEVEL;
  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(bed);

  // one glassy partial per fragment, each with a slow shimmer of its own
  const glass = {};
  FRAGMENT_ORDER.forEach((frag, i) => {
    const level = ctx.createGain();
    level.gain.value = 0;
    const tremolo = ctx.createGain();
    tremolo.gain.value = 0.7;
    osc("sine", GLASS[frag]).connect(tremolo);
    tremolo.connect(level);
    level.connect(bed);
    const lfo = osc("sine", 0.17 + 0.06 * i);
    const depth = ctx.createGain();
    depth.gain.value = 0.3;
    lfo.connect(depth);
    depth.connect(tremolo.gain);
    glass[GLASS[frag]] = level;
  });

  /** Move the drone to `target`, easing over a time constant of `tc` seconds. */
  function apply(target, when, tc) {
    const t = Math.max(when, ctx.currentTime);
    bed.gain.setTargetAtTime(BED * target.level, t, tc);
    filter.frequency.setTargetAtTime(target.cutoff, t, tc);
    minor.gain.setTargetAtTime(MINOR_LEVEL * target.minor2, t, tc);
    for (const f of Object.keys(glass)) {
      const on = target.glass.includes(Number(f));
      glass[f].gain.setTargetAtTime(on ? GLASS_LEVEL * target.glassLevel : 0, t, tc);
    }
  }

  const noiseBuf = noise.buffer;
  // a decaying partial: starts at `t`, rings for `ring` seconds
  function ping(freq, t, peak, ring, attack = 0.004) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + ring);
    o.connect(g);
    g.connect(shots);
    o.start(t);
    o.stop(t + attack + ring + 0.05);
  }

  /** The choice click: the same for every choice. A soft tick and a short tone. */
  function click(t) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(SHOT_CLICK * 0.5, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    s.connect(hp);
    hp.connect(g);
    g.connect(shots);
    s.start(t, 0.25);
    s.stop(t + 0.05);
    ping(920, t, SHOT_CLICK, 0.06, 0.002);
  }

  /** A fragment arriving: its own partial and two over it, one after another. */
  function shimmer(t, freq = GLASS.radiant) {
    ping(freq, t, SHOT_SHIMMER, 1.5);
    ping(freq * 2, t + 0.06, SHOT_SHIMMER * 0.7, 1.3);
    ping(freq * 3.01, t + 0.12, SHOT_SHIMMER * 0.45, 1.1);
  }

  /** An ending: one low bell, struck once. */
  function bell(t) {
    const f = 220;
    [[1, 1, 3.4], [2, 0.55, 2.6], [2.76, 0.42, 2.0], [5.4, 0.2, 1.1], [8.93, 0.09, 0.6]]
      .forEach(([r, a, ring]) => ping(f * r, t, SHOT_BELL * a, ring, 0.003));
  }

  /** Fade the drone out and end it; no click. */
  function stop(when) {
    const t = Math.max(when, ctx.currentTime);
    bed.gain.setTargetAtTime(0, t, 0.12);
    sources.forEach(s => { try { s.stop(t + 1.2); } catch (e) { /* already stopped */ } });
  }

  return { ctx, master, bed, shots, apply, click, shimmer, bell, stop };
}

/* ---------------- the mute, in storage ---------------- */

const reach = storage => { try { return typeof storage === "function" ? storage() : storage; } catch (e) { return null; } };

/** The mute as the page last left it. Blocked or absent storage reads as "not muted". */
export function readMuted(storage) {
  try { const s = reach(storage); return !!s && s.getItem(MUTE_KEY) === "1"; }
  catch (e) { return false; }
}

/** Remember the mute. Returns whether it was written (false: storage blocked). */
export function writeMuted(storage, muted) {
  try {
    const s = reach(storage);
    if (!s) return false;
    if (muted) s.setItem(MUTE_KEY, "1"); else s.removeItem(MUTE_KEY);
    return true;
  } catch (e) { return false; }
}

/* ---------------- the page's driver ---------------- */

export function createFractureAudio({
  makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  storage = () => globalThis.localStorage,
  muted,
} = {}) {
  let isMuted = muted === undefined ? readMuted(storage) : !!muted;
  let ctx = null, graph = null, unavailable = false, hidden = false;
  let target = null;       // where the story says the drone should be
  let applied = null;      // where the graph has been told to be
  // What the page asked for and what played, for the tests.
  const probe = { cues: [], played: { click: 0, shimmer: 0, bell: 0 }, targets: [], saveFailed: 0 };

  function sync() {
    if (!graph || !target) return;
    const tc = easeSeconds(applied, target);
    graph.apply(target, graph.ctx.currentTime, tc);
    applied = target;
  }

  /** Make the context after a gesture, and resume it. Safe to call on every gesture. */
  function unlock() {
    if (unavailable) return;
    try {
      if (!ctx) {
        ctx = makeContext();
        graph = buildGraph(ctx, { muted: isMuted });
        sync();
      }
      if (!hidden && ctx.state !== "running" && ctx.resume) {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { unavailable = true; ctx = graph = null; }
  }

  /** Follow the story. Called on every draw; plays no one-shot. */
  function follow(state, endingId = null) {
    const next = droneTarget(state, endingId);
    const changed = !target || targetKey(next) !== targetKey(target) || next.glass.join() !== target.glass.join();
    target = next;
    if (changed) probe.targets.push(targetKey(next));
    sync();
  }

  function cue(name, play) {
    probe.cues.push(name);
    if (isMuted || !graph || hidden) return;
    try { play(graph.ctx.currentTime + 0.01); probe.played[name]++; } catch (e) { /* silent */ }
  }
  const click = () => cue("click", t => graph.click(t));
  const shimmer = fragment => cue("shimmer", t => graph.shimmer(t, GLASS[fragment] || GLASS.radiant));
  const bell = () => cue("bell", t => graph.bell(t));

  function setMuted(m) {
    isMuted = !!m;
    if (graph) graph.master.gain.setTargetAtTime(isMuted ? 0 : 1, graph.ctx.currentTime, 0.02);
    if (!writeMuted(storage, isMuted)) probe.saveFailed++;
    return isMuted;
  }

  /** The tab went to the background (true) or came back (false). */
  function visibility(isHidden) {
    hidden = !!isHidden;
    if (!ctx) return;
    try {
      if (hidden) { if (ctx.suspend) { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } }
      else if (ctx.resume) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { /* silent */ }
  }

  return {
    unlock, follow, click, shimmer, bell, setMuted, visibility,
    muted: () => isMuted,
    started: () => !!ctx,
    state: () => (ctx ? ctx.state : "none"),
    masterGain: () => (graph ? graph.master.gain.value : null),
    target: () => target,
    key: () => (target ? targetKey(target) : null),
    probe,
  };
}
