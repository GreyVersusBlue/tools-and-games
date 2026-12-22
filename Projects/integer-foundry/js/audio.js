// audio.js — Integer Foundry's sound (AU22). Synthesized, no files, off by default.
//
// Two halves in one module so the page and the tests share one set of numbers:
//
//   renderCue(id, rate, hz)   pure samples, no Web Audio. tools and test/audio.mjs
//                             measure THESE; the page plays them through a buffer.
//   createFoundrySound(opts)  the player: the opt-in switch, the throttle, the
//                             context. Everything it touches (storage, the
//                             context, the clock) is handed in, so Node can fake it.
//
// What this module never does: read or write the game's state, call Math.random
// (the noise is its own fixed-seed generator), or make an AudioContext before
// the player has turned sound on. The game asks for a cue; this decides whether
// to make it.

export const SOUND_KEY = 'integer-foundry-sound-v1';   // '1' = on; anything else = off
export const CUE_IDS = ['place', 'blocked', 'chime', 'purchase', 'prestige'];

/* Peak of each cue after normalisation, dBFS. Rule 2: peaks at or below -3. The
   four one-shot cues share one peak; the chime repeats all day, so it sits 9 dB
   under the stings (the rule asks for 6 or more; by RMS it is 7 under). */
export const PEAK_DBFS = { place: -4, blocked: -4, purchase: -4, prestige: -4, chime: -13 };

/* At most this many chimes in any one real second: a gap of 260 ms fits four in a
   closed second (0, 260, 520, 780) and the fifth would land at 1040. */
export const CHIME_MIN_GAP_MS = 260;

/* ------------------------------------------------------------- the pitch map */

/* Major pentatonic from C4: whatever lands, it sounds consonant with the one
   before it. Twelve steps of log2 cover 0..4095 apart; anything bigger sits on
   the top note rather than climbing out of range. */
const SCALE = [0, 2, 4, 7, 9];
const BASE_HZ = 261.6256;
export const MAX_DEGREE = 12;

/** Step on the scale for a delivered value. Total over every input. */
export function chimeDegree(value) {
  let v = typeof value === 'bigint' ? Number(value) : Number(value);
  if (Number.isNaN(v)) v = 0;
  const mag = Math.abs(v);
  const s = mag === Infinity ? MAX_DEGREE : Math.log2(1 + mag);
  return Math.min(MAX_DEGREE, Math.round(s));
}

/** Pitch for a delivered value: C4 pentatonic, a negative one an octave lower. */
export function chimeHz(value) {
  const d = chimeDegree(value);
  const neg = Number(value) < 0;
  const semis = SCALE[d % SCALE.length] + 12 * Math.floor(d / SCALE.length) - (neg ? 12 : 0);
  return BASE_HZ * Math.pow(2, semis / 12);
}

/* --------------------------------------------------------------- synthesis */

const TAU = Math.PI * 2;
const hz = (semisFromC4) => BASE_HZ * Math.pow(2, semisFromC4 / 12);

/** A fixed-seed noise source: no Math.random, so a render is the same every time. */
function noise(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
}

/** Add one note: sine partials [ratio, amp], attack, exponential decay. */
function note(out, rate, t0, freq, dur, amp, partials, { attack = 0.004, decay = 0.25, glide = 0 } = {}) {
  const i0 = Math.floor(t0 * rate), n = Math.floor(dur * rate);
  for (let k = 0; k < partials.length; k++) {
    const [ratio, pa] = partials[k];
    let ph = 0;
    for (let i = 0; i < n && i0 + i < out.length; i++) {
      const t = i / rate;
      const f = freq * ratio * (1 + glide * Math.exp(-t * 30));
      ph += TAU * f / rate;
      const env = Math.min(1, t / attack) * Math.exp(-t / decay) * Math.min(1, (dur - t) / 0.03);
      out[i0 + i] += amp * pa * env * Math.sin(ph);
    }
  }
}

const BELL = [[1, 1], [2, 0.32], [3, 0.1]];
const SOFT = [[1, 1], [2, 0.18]];

function rawCue(id, rate, freq) {
  const len = s => new Float32Array(Math.ceil(s * rate));
  let out;
  switch (id) {
    case 'place': {                       // a short wooden tock: a quick fall in pitch and a click
      out = len(0.1);
      note(out, rate, 0, 330, 0.09, 1, [[1, 1], [2.4, 0.2]], { attack: 0.0015, decay: 0.022, glide: 0.9 });
      const r = noise(7);
      const nn = Math.floor(0.004 * rate);
      for (let i = 0; i < nn; i++) out[i] += r() * Math.sin(Math.PI * i / nn) * 0.25;   // a click that rises from zero
      return out;
    }
    case 'blocked': {                     // a soft low buzz: two pulses of a lowpassed saw
      out = len(0.26);
      const raw = new Float32Array(out.length);
      for (const [t0, dur] of [[0, 0.1], [0.125, 0.11]]) {
        const i0 = Math.floor(t0 * rate), n = Math.floor(dur * rate);
        for (let i = 0; i < n; i++) {
          const t = i / rate;
          let v = 0;
          for (let h = 1; h <= 8; h++) v += Math.sin(TAU * 98 * h * t) / h;
          raw[i0 + i] += v * Math.min(1, t / 0.006) * Math.exp(-t / 0.04) * Math.min(1, (dur - t) / 0.02);
        }
      }
      let y = 0; const a = 1 - Math.exp(-TAU * 520 / rate);   // one pole at about 520 Hz
      for (let i = 0; i < out.length; i++) { y += a * (raw[i] - y); out[i] = y; }
      return out;
    }
    case 'chime': {                       // one bell strike at the delivered pitch
      out = len(0.9);
      note(out, rate, 0, freq || BASE_HZ, 0.9, 1, BELL, { attack: 0.003, decay: 0.2 });
      return out;
    }
    case 'purchase': {                    // two rising bell notes and a ring: a coin put down
      out = len(0.75);
      note(out, rate, 0, hz(7), 0.3, 0.8, BELL, { decay: 0.1 });       // G4
      note(out, rate, 0.09, hz(16), 0.65, 1, BELL, { decay: 0.17 });   // E5 (+ octave shimmer)
      note(out, rate, 0.09, hz(28), 0.4, 0.35, SOFT, { decay: 0.1 }); // E6
      return out;
    }
    case 'prestige': {                    // a low swell under a rising four-note run, ending on a held bell
      out = len(2.0);
      note(out, rate, 0, hz(-24), 1.5, 0.9, SOFT, { attack: 0.35, decay: 0.7 });          // C2 swell
      [[0, 0.1], [4, 0.28], [7, 0.46], [12, 0.64]].forEach(([s, t]) =>
        note(out, rate, t, hz(s), 0.5, 0.6, BELL, { decay: 0.14 }));
      note(out, rate, 0.9, hz(16), 0.95, 0.75, BELL, { decay: 0.34 });                     // E5
      note(out, rate, 0.9, hz(19), 0.95, 0.5, BELL, { decay: 0.34 });                      // G5
      return out;
    }
    default:
      throw new Error('no such cue: ' + id);
  }
}

/** The samples of a cue, mono Float32, scaled so its peak is PEAK_DBFS[id]. */
export function renderCue(id, rate = 44100, freq) {
  const out = rawCue(id, rate, freq);
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  const g = peak > 0 ? Math.pow(10, PEAK_DBFS[id] / 20) / peak : 0;
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

/* ----------------------------------------------------------------- player */

/**
 * opts.storage      an object with getItem/setItem (or a function returning one)
 * opts.makeContext  () => AudioContext; called only once sound is on AND a gesture happened
 * opts.now          () => ms, a monotonic real-time clock (performance.now)
 * opts.visible      () => bool; false while the tab is hidden (chimes are dropped)
 */
export function createFoundrySound({ storage, makeContext, now, visible = () => true } = {}) {
  const store = () => { try { return typeof storage === 'function' ? storage() : storage; } catch (e) { return null; } };
  const read = () => { try { return store()?.getItem(SOUND_KEY) === '1'; } catch (e) { return false; } };
  const write = on => { try { store()?.setItem(SOUND_KEY, on ? '1' : '0'); } catch (e) { /* private mode, quota: the switch still works for this visit */ } };
  const clock = now || (() => Date.now());

  let enabled = read();
  let ctx = null, master = null;
  let lastChime = -Infinity;
  const buffers = new Map();
  /* The last 200 asks and plays, for tests. Pushed only while sound is on. */
  const probe = { requests: [], played: [], asks: 0, plays: 0, dropped: 0, made: 0 };
  const note1 = (arr, v) => { arr.push(v); if (arr.length > 200) arr.shift(); };

  function unlock() {
    if (!enabled || !makeContext) return false;
    if (!ctx) {
      try {
        ctx = makeContext();
        if (!ctx) return false;
        probe.made++;
        master = ctx.createGain();
        master.gain.value = 1;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; return false; }
    }
    try { if (ctx.state !== 'running') { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* stays suspended */ }
    return true;
  }

  function start(key, id, f) {
    if (!ctx) return false;
    let buf = buffers.get(key);
    if (!buf) {
      const d = renderCue(id, ctx.sampleRate, f);
      buf = ctx.createBuffer(1, d.length, ctx.sampleRate);
      if (buf.copyToChannel) buf.copyToChannel(d, 0); else buf.getChannelData(0).set(d);
      buffers.set(key, buf);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(master);
    src.start(0);
    return true;
  }

  const api = {
    probe,
    get enabled() { return enabled; },
    get running() { return !!ctx && ctx.state === 'running'; },
    /** The switch. Turning on is called from the click, which is the gesture. */
    set(on) {
      enabled = !!on;
      write(enabled);
      if (enabled) unlock();
      return enabled;
    },
    /** For a persisted "on": make the context at the first gesture instead. */
    unlock,
    /** A one-shot cue: place, blocked, purchase, prestige. */
    cue(id) {
      if (!enabled) return false;
      note1(probe.requests, id); probe.asks++;
      if (!ctx || !start(id, id)) return false;
      note1(probe.played, id); probe.plays++;
      return true;
    },
    /** A delivery, with its value. At most four chimes a real second, extras dropped. */
    deliver(value) {
      if (!enabled) return false;
      note1(probe.requests, 'chime'); probe.asks++;
      const t = clock();
      const gap = t - lastChime;
      if (!visible() || gap < CHIME_MIN_GAP_MS) { if (t < lastChime) lastChime = t; probe.dropped++; return false; }
      lastChime = t;
      const d = chimeDegree(value), neg = Number(value) < 0;
      if (!ctx || !start('chime:' + d + (neg ? 'n' : 'p'), 'chime', chimeHz(value))) return false;
      note1(probe.played, 'chime'); probe.plays++;
      return true;
    },
  };
  return api;
}

/** The page's one player, made on first use so importing this does nothing. */
let shared = null;
export function getSound() {
  if (!shared) {
    shared = createFoundrySound({
      storage: () => globalThis.localStorage,
      makeContext: () => { const C = globalThis.AudioContext || globalThis.webkitAudioContext; return C ? new C() : null; },
      now: () => globalThis.performance.now(),
      visible: () => !globalThis.document || !globalThis.document.hidden,
    });
  }
  return shared;
}
