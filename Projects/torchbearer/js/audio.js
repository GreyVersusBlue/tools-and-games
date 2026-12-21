// audio.js — Torchbearer's sound (AU11 of the audio wishlist). Everything is
// synthesized in the browser; there is no file to fetch.
//
//   roll     every d20 the game rolls: a 400 ms rattle of noise clicks (they
//            slow as the die settles), then a sting for the degree
//   crit     a bright rising triad (C6 E6 G6, each a sine with glass partials)
//   success  a two-note rise (G5 then C6)
//   failure  a soft fall (E5 sliding down to C5, quiet)
//   fumble   a low thud (a falling sine and a dull noise burst) and a detuned
//            fall (two triangles 14 cents apart, sliding an octave down)
//   nat 20   the sting for its degree plus a bell (E6 with four inharmonic partials)
//   nat 1    the sting for its degree plus a crack (a 25 ms highpassed noise snap)
//   page     a scene turns: a 220 ms band-passed noise rustle sweeping up, and a
//            small tick where the leaf lands
//
// The six cue ids a roll can make are crit, success, failure, fumble, nat20
// and nat1 (rollCueId); a natural 20 or 1 gets its own id and plays its
// degree's sting underneath.
//
// Nothing is made before the first pointer or key press (only unlock() makes
// the context), and that press calls resume(); the listeners stay until the
// context is running, so a resume() that iOS refused is asked again on the next
// tap. Every sound goes through one master gain; the mute takes it to 0.
//
// The mute is a NEW key, `torchbearer-sound`, alone in localStorage ("off" when
// muted, absent otherwise; locked #36, no existing key is touched, and it is not
// in the hero's save because the title screen has no hero). Reading or writing
// it can throw in a browser set to block storage: both are guarded, and the game
// carries on with the mute held in memory. A browser with no Web Audio, or one
// that refuses a context, leaves every call a silent no-op.
//
// `createSound()` takes its context and its storage from the caller: the Node
// tests hand it a recording fake and a throwing one, tools/render-cues.mjs an
// OfflineAudioContext. Imported RELATIVELY so Node can load it (v7 §7).

export const SOUND_KEY = "torchbearer-sound";
export const CUE_IDS = ["crit", "success", "failure", "fumble", "nat20", "nat1"];
const DEGREE_IDS = ["fumble", "failure", "success", "crit"];   // by degree 0..3
export const RATTLE_SECS = 0.4;

/** The cue id for a roll: a natural 20 or 1 is its own cue, everything else is
    its degree (0 critical failure .. 3 critical success). Null for no degree. */
export function rollCueId(d20, deg) {
  if (d20 === 20) return "nat20";
  if (d20 === 1) return "nat1";
  return DEGREE_IDS[deg] || null;
}

// Per-cue trims, set from the offline measure (tools/render-cues.mjs): each
// whole roll (rattle and sting) peaks between -7.5 and -5 dBFS, so they sit
// within 3 dB of each other and 3 dB or more under full scale (measured: -7.5 to -5).
const TRIM = { rattle: 0.5, crit: 0.75, success: 0.94, failure: 1.25, fumble: 0.67, bell: 0.15, crack: 0.35, page: 1.7 };

/** The mute as the page last left it. A blocked storage reads as "not muted". */
export function readMuted(storage) {
  try { const s = storage && storage(); return !!s && s.getItem(SOUND_KEY) === "off"; }
  catch (e) { return false; }
}

export function createSound({
  makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  storage = () => globalThis.localStorage,
  muted,
} = {}) {
  let ctx = null, master = null, noise = null, unavailable = false;
  let isMuted = muted === undefined ? readMuted(storage) : !!muted;
  let lastRollAt = -Infinity;
  // What the page asked for, for the tests: the cue ids in order.
  const probe = { cues: [], pages: 0, rolls: 0, dropped: 0, saveFailed: 0 };

  function ensure() {
    if (ctx || unavailable) return ctx;
    try {
      const c = makeContext();
      const m = c.createGain();
      m.gain.value = isMuted ? 0 : 1;
      m.connect(c.destination);
      // one second of white noise, shared by the clicks, the thud, the crack and the page
      const n = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = n.getChannelData(0);
      let seed = 4242;
      for (let i = 0; i < d.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 4294967296) * 2 - 1; }
      ctx = c; master = m; noise = n;
    } catch (e) {
      ctx = null; master = null; noise = null; unavailable = true;
      try { console.warn("Torchbearer: no Web Audio here; the game runs silent", e); } catch (_) {}
    }
    return ctx;
  }
  const now = () => ctx.currentTime;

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
  /** Make the context without the gesture dance (the offline render uses this). */
  function prepare() { try { return !!ensure(); } catch (e) { return false; } }

  /* ------------------------------------------------------ the pieces */
  function env(gn, t, peak, attack, decay) {
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(peak, t + attack);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function osc(type, hz, t0, t1) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = hz; o.start(t0); o.stop(t1);
    return o;
  }
  function noiseBurst(t0, secs, offset = 0) {
    const s = ctx.createBufferSource();
    s.buffer = noise; s.loop = false; s.start(t0, offset, secs); s.stop(t0 + secs);
    return s;
  }
  /** A note: a sine with two inharmonic glass partials, through its own gain. */
  function glass(hz, t, peak, len, bus) {
    const gn = ctx.createGain(); env(gn, t, peak, 0.006, len);
    gn.connect(bus);
    [[1, 1], [2.76, 0.2], [5.4, 0.07]].forEach(([m, a]) => {
      const o = osc("sine", hz * m, t, t + len + 0.1);
      const pg = ctx.createGain(); pg.gain.value = a;
      o.connect(pg); pg.connect(gn);
    });
  }
  /** A bus with a trim on it, into the master. */
  function bus(trim) { const b = ctx.createGain(); b.gain.value = trim; b.connect(master); return b; }

  /** The rattle: 14 clicks in 0.36 s, each a few ms of band-passed noise, the
      gaps growing as the die settles (a power curve), pitch and loudness
      jittered from a fixed seed so every roll rattles the same way. */
  function rattle(t) {
    const out = bus(TRIM.rattle);
    const N = 14;
    let seed = 99;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < N; i++) {
      const at = t + (RATTLE_SECS - 0.04) * Math.pow(i / (N - 1), 1.6);
      const hz = 1500 + rnd() * 3000, amp = (0.45 + rnd() * 0.55) * (1 - i / (N * 1.6));
      const n = noiseBurst(at, 0.03, rnd() * 0.5);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 3; bp.frequency.value = hz;
      const g = ctx.createGain(); env(g, at, amp, 0.0008, 0.012);
      n.connect(bp); bp.connect(g); g.connect(out);
    }
  }

  const STINGS = {
    crit(t) {
      const out = bus(TRIM.crit);
      [1046.5, 1318.51, 1567.98].forEach((hz, i) => glass(hz, t + i * 0.085, 0.45, 0.9 - i * 0.1, out));
    },
    success(t) {
      const out = bus(TRIM.success);
      [783.99, 1046.5].forEach((hz, i) => glass(hz, t + i * 0.12, 0.5, 0.55, out));
    },
    failure(t) {
      // E5 sliding down to C5, soft: one sine with a little air under it
      const out = bus(TRIM.failure);
      const o = osc("sine", 659.25, t, t + 0.6);
      o.frequency.setValueAtTime(659.25, t);
      o.frequency.exponentialRampToValueAtTime(523.25, t + 0.45);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.03); g.gain.linearRampToValueAtTime(0, t + 0.55);
      o.connect(g); g.connect(out);
    },
    fumble(t) {
      const out = bus(TRIM.fumble);
      // the thud
      const th = osc("sine", 110, t, t + 0.5);
      th.frequency.setValueAtTime(110, t);
      th.frequency.exponentialRampToValueAtTime(34, t + 0.35);
      const thg = ctx.createGain(); env(thg, t, 0.9, 0.004, 0.4);
      th.connect(thg); thg.connect(out);
      const n = noiseBurst(t, 0.3);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7; lp.frequency.value = 500;
      const ng = ctx.createGain(); env(ng, t, 0.5, 0.003, 0.22);
      n.connect(lp); lp.connect(ng); ng.connect(out);
      // the detuned fall, an octave down over 0.7 s, two triangles 14 cents apart
      const flp = ctx.createBiquadFilter(); flp.type = "lowpass"; flp.Q.value = 0.5; flp.frequency.value = 900;
      const fg = ctx.createGain();
      fg.gain.setValueAtTime(0, t + 0.05); fg.gain.linearRampToValueAtTime(0.28, t + 0.1); fg.gain.linearRampToValueAtTime(0, t + 0.8);
      flp.connect(fg); fg.connect(out);
      [-7, 7].forEach(cents => {
        const o = osc("triangle", 311.13, t + 0.05, t + 0.85);
        o.detune.value = cents;
        o.frequency.setValueAtTime(311.13, t + 0.05);
        o.frequency.exponentialRampToValueAtTime(155.56, t + 0.75);
        o.connect(flp);
      });
    },
  };
  /** A natural 20 adds a bell: E6 and four inharmonic partials, ringing 1.4 s. */
  function bell(t) {
    const out = bus(TRIM.bell);
    const gn = ctx.createGain(); env(gn, t, 1, 0.003, 1.4);
    gn.connect(out);
    [[1, 1], [2.0, 0.6], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]].forEach(([m, a]) => {
      const o = osc("sine", 1318.51 * m, t, t + 1.5);
      const pg = ctx.createGain(); pg.gain.value = a;
      o.connect(pg); pg.connect(gn);
    });
  }
  /** A natural 1 adds a crack: a 25 ms snap of highpassed noise. */
  function crack(t) {
    const out = bus(TRIM.crack);
    const n = noiseBurst(t, 0.05, 0.3);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.Q.value = 0.7; hp.frequency.value = 1800;
    const g = ctx.createGain(); env(g, t, 1, 0.0005, 0.025);
    n.connect(hp); hp.connect(g); g.connect(out);
  }
  /** A scene turns: a rustle sweeping up over 220 ms and a small tick as it lands. */
  function pageTurn(t) {
    const out = bus(TRIM.page);
    const n = noiseBurst(t, 0.25, 0.1);
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(700, t);
    bp.frequency.exponentialRampToValueAtTime(3000, t + 0.2);
    const g = ctx.createGain(); env(g, t, 0.5, 0.06, 0.16);
    n.connect(bp); bp.connect(g); g.connect(out);
    const k = noiseBurst(t + 0.2, 0.02, 0.6);
    const kb = ctx.createBiquadFilter(); kb.type = "bandpass"; kb.Q.value = 4; kb.frequency.value = 2200;
    const kg = ctx.createGain(); env(kg, t + 0.2, 0.3, 0.001, 0.012);
    k.connect(kb); kb.connect(kg); kg.connect(out);
  }

  /* ------------------------------------------------------------ cues */
  /** A d20 rolled: the rattle, then the sting. Returns the cue id. Rolls that
      arrive in a burst (an enemy's whole turn) are spaced 0.45 s apart, and any
      that would wait more than 1.5 s are not sounded, so the audio never runs
      far behind the Chronicle. */
  function roll(d20, deg) {
    const id = rollCueId(d20, deg);
    probe.cues.push(id);
    probe.rolls++;
    if (isMuted || !ctx) return id;
    try {
      const t = now();
      // A context that is not running (suspended, or the tab in the background) has a
      // clock that stands still, so the spacing would climb with every roll and
      // everything after would be dropped. Start the burst clock again instead.
      if (ctx.state !== "running" || lastRollAt > t + 1.5) lastRollAt = -Infinity;
      const at = Math.max(t + 0.005, lastRollAt + 0.45);
      if (at - t > 1.5) { probe.dropped++; return id; }
      lastRollAt = at;
      rattle(at);
      if (id) {
        const st = at + RATTLE_SECS;
        STINGS[DEGREE_IDS[deg] || "success"](st);
        if (id === "nat20") bell(st + 0.02);
        if (id === "nat1") crack(st);
      }
    } catch (e) { /* a sound must never stop a roll */ }
    return id;
  }
  /** A scene turned. */
  function page() {
    probe.cues.push("page");
    probe.pages++;
    if (isMuted || !ctx) return;
    try { pageTurn(now() + 0.005); } catch (e) { /* silent */ }
  }

  /** Mute or unmute, and remember it. The write is guarded: blocked storage
      leaves the mute for this visit only. */
  function setMuted(m) {
    isMuted = !!m;
    if (ctx) { try { master.gain.setTargetAtTime(isMuted ? 0 : 1, now(), 0.02); } catch (e) { /* silent */ } }
    try {
      const s = storage && storage();
      if (!s) throw new Error("no storage");
      if (isMuted) s.setItem(SOUND_KEY, "off"); else s.removeItem(SOUND_KEY);
    } catch (e) { probe.saveFailed++; }
    return isMuted;
  }

  /** Wire the first-gesture listeners; they come off once the context runs. */
  function wireGesture(target) {
    const evs = ["pointerdown", "keydown", "touchend"];
    const handler = () => {
      unlock();
      if (unavailable || (ctx && ctx.state === "running")) evs.forEach(e => target.removeEventListener(e, handler, true));
    };
    evs.forEach(e => target.addEventListener(e, handler, true));
  }

  return {
    roll, page, setMuted, unlock, prepare, wireGesture,
    muted: () => isMuted, available: () => !unavailable, started: () => !!ctx,
    context: () => ctx, probe,
  };
}
