// audio.js — Closing Time's sound (AU17 of the audio wishlist). Everything is
// synthesized; there is no file to fetch.
//
// The game's log() already sorts news into classes, and a class is a cue:
//
//   milestone  a rising four-note chime (C5 E5 G5 C6, each with a bell partial)
//   bad        a thud: a sine falling from 120 to 45 Hz and a dull noise puff
//   rep        a single glass tick (E6 and an inharmonic partial)
//   xp         a small two-note blip (A5 then D6, triangles)
//   deal       keys and a stamp: a shake of metallic jingles, then a low thump
//   day        a page turn: a band-passed noise sweep and a small tick where it lands
//
// A class with no cue (money, the empty class, anything new) makes none.
//
// The cues are DSP written as plain functions of the sample rate (renderCue),
// so Node can render and measure the very samples the browser plays: the test
// measures peaks without a browser or ffmpeg. In the page each is rendered once,
// when the context first exists, into an AudioBuffer.
//
// The engine knows nothing about this module. state.js keeps an optional hook
// (setSfxHook) that log(), acceptDeal() and endDay() call with (kind, cls);
// main.js points it at event() below. With no hook, which is every node suite
// and every simulator, those calls do nothing, and this module touches no game
// state and no random number (its noise is its own seeded generator).
//
// A burst must not stack. Everything asked for in one tick (the lines a day's
// end writes, the lines a deal writes) is collected, and a microtask later ONE
// log cue plays, the most important of the batch (milestone, then deal, bad,
// rep, xp), after the page turn when the day ended in the same tick. Two
// batches closer than 120 ms of the audio clock count as one and the second is
// dropped. Loading a save writes no log lines, so nothing replays.
//
// Nothing is made before the first pointer or key press (unlock() makes the
// context), and that press calls resume(); the listeners stay until the context
// is running, so a resume() that iOS refused is asked again on the next tap.
// Everything goes through one master gain; the mute takes it to 0.
//
// The mute is a NEW key, `closingTime.sound` ("off" when muted, absent
// otherwise). The save key and the hall key are untouched (#36). Reading or
// writing it can throw in a browser set to block storage: both are guarded and
// the mute is then held in memory for the visit. Default on (D2).
//
// createSound() takes its context, storage and scheduler from the caller, so the
// Node tests hand it a recording fake. Imported RELATIVELY so Node can load it.

export const SOUND_KEY = "closingTime.sound";
export const CUE_IDS = ["milestone", "bad", "rep", "xp", "deal", "day"];
/** log() classes that have a cue; every other class is silent. */
export const CLASS_CUES = { milestone: "milestone", bad: "bad", rep: "rep", xp: "xp" };
/** Most important first: what plays when several log cues are asked for at once. */
export const PRIORITY = ["milestone", "deal", "bad", "rep", "xp"];
export const MIN_GAP_SECS = 0.12;
export const DAY_LEAD_SECS = 0.3;       // the log cue follows the page turn by this much
export const PEAK = 0.5;                // every cue is scaled to -6 dBFS before it plays

/** The cue for an event the engine reports: ("log", cls), ("deal"), ("day"). */
export function cueFor(kind, cls) {
  if (kind === "deal") return "deal";
  if (kind === "day") return "day";
  if (kind === "log") return Object.prototype.hasOwnProperty.call(CLASS_CUES, cls) ? CLASS_CUES[cls] : null;
  return null;
}

/* ------------------------------------------------------------------ DSP */
function noiser(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1103515245 + 12345) >>> 0; return (s / 4294967296) * 2 - 1; };
}
const TAU = Math.PI * 2;

/** Add a sine (optionally sliding hz0 -> hz1 over `slide` seconds) with a linear
    attack and an exponential decay into `buf` at time t. */
function tone(buf, rate, { t = 0, hz, hz1 = hz, slide = 0.1, amp = 1, attack = 0.004, decay = 0.2, len, shape = "sine" }) {
  const n0 = Math.round(t * rate), n = Math.round((len ?? attack + decay * 6) * rate);
  let ph = 0;
  for (let i = 0; i < n && n0 + i < buf.length; i++) {
    const x = i / rate;
    const f = slide > 0 && hz1 !== hz ? hz * Math.pow(hz1 / hz, Math.min(1, x / slide)) : hz;
    ph += TAU * f / rate;
    const e = (x < attack ? x / attack : Math.exp(-(x - attack) / decay));
    const w = shape === "triangle" ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : Math.sin(ph);
    buf[n0 + i] += amp * e * w;
  }
}
/** Add `secs` of noise through a one-pole lowpass at `cut` Hz (0 = unfiltered),
    shaped by an exponential decay. */
function puff(buf, rate, rnd, { t = 0, secs, cut = 0, amp = 1, attack = 0.002, decay = 0.05 }) {
  const n0 = Math.round(t * rate), n = Math.round(secs * rate);
  const a = cut ? 1 - Math.exp(-TAU * cut / rate) : 1;
  let y = 0;
  for (let i = 0; i < n && n0 + i < buf.length; i++) {
    y += a * (rnd() - y);
    const x = i / rate;
    buf[n0 + i] += amp * y * (x < attack ? x / attack : Math.exp(-(x - attack) / decay));
  }
}

const RENDER = {
  milestone(buf, rate) {
    [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
      const t = i * 0.09;
      tone(buf, rate, { t, hz, amp: 1, decay: 0.2, len: 1.2 });
      tone(buf, rate, { t, hz: hz * 2.0, amp: 0.3, decay: 0.2, len: 0.7 });
    });
  },
  bad(buf, rate) {
    tone(buf, rate, { hz: 120, hz1: 45, slide: 0.3, amp: 1, attack: 0.004, decay: 0.13, len: 0.55 });
    puff(buf, rate, noiser(7), { secs: 0.2, cut: 500, amp: 1.4, decay: 0.05 });
  },
  rep(buf, rate) {
    tone(buf, rate, { hz: 1318.5, amp: 1, attack: 0.002, decay: 0.07, len: 0.4 });
    tone(buf, rate, { hz: 1318.5 * 2.76, amp: 0.3, attack: 0.002, decay: 0.03, len: 0.2 });
  },
  xp(buf, rate) {
    tone(buf, rate, { t: 0, hz: 880, amp: 1, shape: "triangle", attack: 0.003, decay: 0.05, len: 0.25 });
    tone(buf, rate, { t: 0.07, hz: 1174.7, amp: 1, shape: "triangle", attack: 0.003, decay: 0.06, len: 0.3 });
  },
  deal(buf, rate) {
    // the keys: nine short metallic shakes in the first third of a second
    const rnd = noiser(31);
    for (let i = 0; i < 9; i++) {
      const t = i * 0.035 + (rnd() + 1) * 0.008;
      const base = 3000 + (rnd() + 1) * 1100;
      tone(buf, rate, { t, hz: base, amp: 0.55 + (rnd() + 1) * 0.2, attack: 0.001, decay: 0.045, len: 0.25 });
      tone(buf, rate, { t, hz: base * 1.47, amp: 0.3, attack: 0.001, decay: 0.03, len: 0.15 });
    }
    // the stamp: a low thump and a short dull knock
    tone(buf, rate, { t: 0.46, hz: 95, hz1: 52, slide: 0.12, amp: 1.6, attack: 0.002, decay: 0.07, len: 0.4 });
    puff(buf, rate, noiser(5), { t: 0.46, secs: 0.12, cut: 1800, amp: 1.2, attack: 0.001, decay: 0.02 });
  },
  day(buf, rate) {
    // a rustle sweeping up (a state-variable bandpass, 700 -> 3000 Hz) and a tick where the leaf lands
    const rnd = noiser(11), n = Math.round(0.26 * rate);
    let low = 0, band = 0;
    for (let i = 0; i < n; i++) {
      const x = i / rate;
      const fc = 700 * Math.pow(3000 / 700, Math.min(1, x / 0.2));
      const f = 2 * Math.sin(Math.PI * fc / rate), q = 1 / 1.1;
      const hi = rnd() - low - q * band;
      band += f * hi; low += f * band;
      buf[i] += band * Math.min(1, x / 0.06) * Math.exp(-Math.max(0, x - 0.06) / 0.09);
    }
    const t = 0.2, tr = noiser(3), n2 = Math.round(0.02 * rate), n0 = Math.round(t * rate);
    let l2 = 0, b2 = 0;
    for (let i = 0; i < n2; i++) {
      const f = 2 * Math.sin(Math.PI * 2200 / rate), q = 0.25;
      const hi = tr() - l2 - q * b2; b2 += f * hi; l2 += f * b2;
      buf[n0 + i] += 0.6 * b2 * Math.exp(-(i / rate) / 0.008);
    }
  },
};
const LENGTH = { milestone: 1.5, bad: 0.6, rep: 0.45, xp: 0.4, deal: 1.0, day: 0.45 };

/** One cue as samples, scaled so its peak is PEAK (-6 dBFS). Pure: the same
    rate always gives the same samples. */
export function renderCue(id, rate = 44100) {
  const draw = RENDER[id];
  if (!draw) return null;
  const buf = new Float32Array(Math.ceil(LENGTH[id] * rate));
  draw(buf, rate);
  let peak = 0;
  for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > peak) peak = v; }
  if (peak > 0) { const k = PEAK / peak; for (let i = 0; i < buf.length; i++) buf[i] *= k; }
  return buf;
}

/** The mute as the page last left it. A blocked storage reads as "not muted". */
export function readMuted(storage) {
  try { const s = storage && storage(); return !!s && s.getItem(SOUND_KEY) === "off"; }
  catch (e) { return false; }
}

export function createSound({
  makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  storage = () => globalThis.localStorage,
  schedule = fn => Promise.resolve().then(fn),
  muted,
} = {}) {
  let ctx = null, master = null, unavailable = false;
  const buffers = {};
  let isMuted = muted === undefined ? readMuted(storage) : !!muted;
  let pending = [], scheduled = false, lastBatchAt = -Infinity;
  // What the page asked for and what played, for the tests.
  const probe = { cues: [], played: [], throttled: 0, saveFailed: 0 };

  function ensure() {
    if (ctx || unavailable) return ctx;
    try {
      const c = makeContext();
      const m = c.createGain();
      m.gain.value = isMuted ? 0 : 1;
      m.connect(c.destination);
      for (const id of CUE_IDS) {
        const data = renderCue(id, c.sampleRate);
        const b = c.createBuffer(1, data.length, c.sampleRate);
        if (b.copyToChannel) b.copyToChannel(data, 0); else b.getChannelData(0).set(data);
        buffers[id] = b;
      }
      ctx = c; master = m;
    } catch (e) {
      ctx = null; master = null; unavailable = true;
      try { console.warn("Closing Time: no Web Audio here; the game runs silent", e); } catch (_) {}
    }
    return ctx;
  }
  /** The first gesture: make the context and ask it to run. */
  function unlock() {
    try {
      if (!ensure()) return;
      if (ctx.resume) {   // always asked: a no-op on a running context, and the cure on a suspended one
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* silent */ }
  }
  function prepare() { try { return !!ensure(); } catch (e) { return false; } }

  function start(id, at) {
    const src = ctx.createBufferSource();
    src.buffer = buffers[id];
    src.connect(master);
    src.start(at);
  }

  function flush() {
    scheduled = false;
    const ids = pending; pending = [];
    if (!ids.length) return;
    const day = ids.includes("day");
    const best = PRIORITY.find(p => ids.includes(p)) || null;
    const t = ctx ? ctx.currentTime : 0;
    // a context that is not running has a clock that stands still: never throttle on it
    if (ctx && ctx.state === "running" && t - lastBatchAt < MIN_GAP_SECS) { probe.throttled++; return; }
    if (ctx && ctx.state === "running") lastBatchAt = t;
    const plays = [];
    if (day) plays.push(["day", 0]);
    if (best) plays.push([best, day ? DAY_LEAD_SECS : 0]);
    for (const [id, off] of plays) {
      probe.played.push(id);
      if (isMuted || !ctx) continue;
      try { start(id, t + 0.005 + off); } catch (e) { /* a sound must never stop the game */ }
    }
  }

  /** The engine reported ("log", cls), ("deal") or ("day"). Returns the cue id
      it maps to, or null for a class with none. */
  function event(kind, cls) {
    const id = cueFor(kind, cls);
    if (!id) return null;
    probe.cues.push(id);
    pending.push(id);
    if (!scheduled) { scheduled = true; try { schedule(flush); } catch (e) { scheduled = false; pending = []; } }
    return id;
  }

  function setMuted(m) {
    isMuted = !!m;
    if (ctx) { try { master.gain.setTargetAtTime(isMuted ? 0 : 1, ctx.currentTime, 0.02); } catch (e) { /* silent */ } }
    try {
      const s = storage && storage();
      if (!s) throw new Error("no storage");
      if (isMuted) s.setItem(SOUND_KEY, "off"); else s.removeItem(SOUND_KEY);
    } catch (e) { probe.saveFailed++; }
    return isMuted;
  }

  function wireGesture(target) {
    const evs = ["pointerdown", "keydown", "touchend"];
    const handler = () => {
      unlock();
      if (unavailable || (ctx && ctx.state === "running")) evs.forEach(e => target.removeEventListener(e, handler, true));
    };
    evs.forEach(e => target.addEventListener(e, handler, true));
  }

  return {
    event, setMuted, unlock, prepare, wireGesture, flush,
    muted: () => isMuted, available: () => !unavailable, started: () => !!ctx,
    context: () => ctx, probe,
  };
}
