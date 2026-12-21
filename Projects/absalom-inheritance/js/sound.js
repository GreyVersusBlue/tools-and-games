// sound.js — The Absalom Inheritance's sound (AU12 of the audio wishlist): an
// SFX bank on the engine's events. Everything is synthesized in the browser;
// there is no file to fetch, and no music (that is another row).
//
// A SECOND SUBSCRIBER. main.js hands the engine's own bus to `handle()` beside
// ui.js's `game.on`; nothing in game.js, ui.js or the rules knows this file
// exists. `cueFor(ev)` is the whole mapping, pure, so a test can replay a
// recorded run through it and read off which events make which cue:
//
//   log (a "dice" entry with a degree)  crit / hit / miss / fumble, by degree
//       (initiative and flat checks carry a degree too, and stay silent)
//   turn, actor "pc"          chime        a two-note bell: it is your turn
//   moved                     step         footfalls, at most 6 a second
//   ability                   spell        a creature's ability goes off
//   condition                 cond-on / cond-off   by whether the value is > 0
//   died                      death
//   woke                      woke         something stirs
//   mode, combat              combat-start
//   mode, explore + a reason  combat-end   (the opening explore event of
//                             begin() has no reason and is silent)
//   area                      area         a stairway
//   gate                      gate         the way opens
//   lore                      page         a page turns
//   end                       victory / defeat
//
// Every other event type (hint, slept, acted, reaction, a log line with no
// degree, mode "over", another creature's turn) has no cue, and `cueFor`
// returns null for it: that is asserted, not assumed.
//
// Nothing is made before the first pointer or key press (only unlock() makes
// the context), and that press calls resume(); the listeners stay until the
// context runs. Every cue is a bus with its own trim into ONE master gain;
// the mute takes the master to 0. A cue is fire-and-forget: handle() builds
// some nodes and returns, inside a try/catch, so a sound can never stop or
// delay the engine, and with no context (before the gesture, muted-out, or no
// Web Audio at all) it does nothing.
//
// The mute is a NEW key, `absalom-inheritance-sound`, alone in localStorage
// ("off" while muted, absent otherwise; locked #36: the save and its key are
// untouched). Reading or writing it can throw when storage is blocked: both
// are guarded and the mute is then held for the visit. Sound starts ON (D2).
//
// `createSound()` takes its context, storage and clock from the caller: the
// Node tests hand it a recording fake, tools/render-cues.mjs an
// OfflineAudioContext. Imported RELATIVELY so Node can load it.

export const SOUND_KEY = "absalom-inheritance-sound";
export const MASTER = 0.8;
export const STEP_SPACING = 0.18;   // seconds between footfalls on the audio clock: under 6 a second
export const STEPS_PER_SECOND = 6;  // and under 6 step cues a second at the event
export const CUE_IDS = [
  "crit", "hit", "miss", "fumble", "chime", "step", "spell", "cond-on", "cond-off",
  "death", "woke", "combat-start", "combat-end", "area", "gate", "page", "victory", "defeat",
];
const BY_DEGREE = ["fumble", "miss", "hit", "crit"];   // DEG 0..3 (rules.js)
// Initiative and flat checks are logged as dice with a degree too, and a roll
// for turn order is not a blow. Matched on the line's own words.
const SILENT_DICE = /^Initiative\b|\bflat check\b/;

/** The cue id an engine event makes, or null for an event with no sound. */
export function cueFor(ev) {
  if (!ev || typeof ev !== "object") return null;
  switch (ev.type) {
    case "log": {
      const e = ev.entry;
      if (!e || e.kind !== "dice" || !Number.isInteger(e.deg) || e.deg < 0 || e.deg > 3) return null;
      if (SILENT_DICE.test(String(e.text || ""))) return null;
      return BY_DEGREE[e.deg];
    }
    case "turn": return ev.actor === "pc" ? "chime" : null;
    case "moved": return "step";
    case "ability": return "spell";
    case "condition": return ev.value > 0 ? "cond-on" : "cond-off";
    case "died": return "death";
    case "woke": return "woke";
    case "mode":
      if (ev.mode === "combat") return "combat-start";
      if (ev.mode === "explore" && ev.why) return "combat-end";
      return null;
    case "area": return "area";
    case "gate": return ev.open ? "gate" : null;
    case "lore": return "page";
    case "end": return ev.outcome === "victory" ? "victory" : "defeat";
    default: return null;
  }
}

// Per-cue trims, set from the offline measure (tools/render-cues.mjs): every cue
// peaks within 3 dB of the others and 3 dB or more under full scale (rule 2 of
// the audio wishlist matches PEAKS, not loudness, so a hit's 0.1 s knock reads
// quieter than a victory that rings). Hit and crit are the most frequent cues
// and the quietest by LUFS, so they are lifted about 2.7 dB over the rest (-4.3
// dBFS against -7.0), as far as the 3 dB spread allows.
const TRIM = {
  crit: 0.86,
  hit: 0.86,
  miss: 2.51,
  fumble: 0.64,
  chime: 0.81,
  step: 0.78,
  spell: 1.14,
  "cond-on": 1.15,
  "cond-off": 1.38,
  death: 0.91,
  woke: 1.15,
  "combat-start": 0.79,
  "combat-end": 1.11,
  area: 0.76,
  gate: 0.71,
  page: 2.92,
  victory: 0.94,
  defeat: 0.8,
};

/** The mute as the page last left it. A blocked storage reads as "not muted". */
export function readMuted(storage) {
  try { const s = storage && storage(); return !!s && s.getItem(SOUND_KEY) === "off"; }
  catch (e) { return false; }
}

export function createSound({
  makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
  storage = () => globalThis.localStorage,
  clock = () => Date.now(),
  muted,
} = {}) {
  let ctx = null, master = null, noise = null, unavailable = false;
  let isMuted = muted === undefined ? readMuted(storage) : !!muted;
  let lastStepAt = -Infinity;
  const stepStamps = [];
  // What the page asked for, for the tests: the cue ids in order.
  const probe = { cues: [], dropped: 0, saveFailed: 0 };

  function ensure() {
    if (ctx || unavailable) return ctx;
    try {
      const c = makeContext();
      const m = c.createGain();
      m.gain.value = isMuted ? 0 : MASTER;
      // A soft ceiling after the master: a hit, a spell and a chime landing in
      // the same instant (an enemy's turn) sum, and the sum must not clip. Linear
      // up to 0.5, then a tanh knee that never passes 0.7 (-3.1 dBFS), so no
      // stack of cues can peak above the -3 dBFS the rules allow.
      let tail = c.destination;
      if (c.createWaveShaper) {
        const ws = c.createWaveShaper();
        const curve = new Float32Array(2049);
        for (let i = 0; i < curve.length; i++) {
          const x = (i / (curve.length - 1)) * 2 - 1, a = Math.abs(x);
          curve[i] = Math.sign(x) * (a <= 0.5 ? a : 0.5 + 0.2 * Math.tanh((a - 0.5) / 0.2));
        }
        ws.curve = curve;
        ws.connect(c.destination); tail = ws;
      }
      m.connect(tail);
      // one second of white noise from a fixed seed, shared by every cue
      const n = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = n.getChannelData(0);
      let seed = 4242;
      for (let i = 0; i < d.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 4294967296) * 2 - 1; }
      ctx = c; master = m; noise = n;
    } catch (e) {
      ctx = null; master = null; noise = null; unavailable = true;
      try { console.warn("Absalom: no Web Audio here; the game runs silent", e); } catch (_) {}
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
  function slide(param, hz0, hz1, t0, t1) {
    param.setValueAtTime(hz0, t0);
    param.exponentialRampToValueAtTime(hz1, t1);
  }
  function filter(type, hz, q = 0.7) {
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.value = hz; return f;
  }
  function noiseBurst(t0, secs, offset = 0) {
    const s = ctx.createBufferSource();
    s.buffer = noise; s.loop = false; s.start(t0, offset, secs); s.stop(t0 + secs);
    return s;
  }
  /** A burst of filtered noise with an envelope, into `bus`. Returns the filter. */
  function puff(bus, t, { type = "bandpass", hz = 1000, q = 1, attack = 0.002, decay = 0.1, amp = 1, offset = 0 } = {}) {
    const n = noiseBurst(t, attack + decay + 0.05, offset);
    const f = filter(type, hz, q);
    const g = ctx.createGain(); env(g, t, amp, attack, decay);
    n.connect(f); f.connect(g); g.connect(bus);
    return f;
  }
  /** A falling or rising sine with an envelope, into `bus`. */
  function thump(bus, t, hz0, hz1, decay, amp) {
    const o = osc("sine", hz0, t, t + decay + 0.1);
    slide(o.frequency, hz0, hz1, t, t + decay);
    const g = ctx.createGain(); env(g, t, amp, 0.003, decay);
    o.connect(g); g.connect(bus);
  }
  /** A note: a sine with two inharmonic glass partials, through its own gain. */
  function glass(bus, hz, t, peak, len) {
    const gn = ctx.createGain(); env(gn, t, peak, 0.006, len);
    gn.connect(bus);
    [[1, 1], [2.76, 0.2], [5.4, 0.07]].forEach(([m, a]) => {
      const o = osc("sine", hz * m, t, t + len + 0.1);
      const pg = ctx.createGain(); pg.gain.value = a;
      o.connect(pg); pg.connect(gn);
    });
  }
  /** A plain note: one oscillator through a lowpass and an envelope. */
  function note(bus, type, hz, t, peak, len, lp = 2400, cents = 0) {
    const o = osc(type, hz, t, t + len + 0.1);
    o.detune.value = cents;
    const f = filter("lowpass", lp, 0.5);
    const g = ctx.createGain(); env(g, t, peak, 0.01, len);
    o.connect(f); f.connect(g); g.connect(bus);
  }
  /** A bus with a trim on it, into the master. */
  function busFor(id) { const b = ctx.createGain(); b.gain.value = TRIM[id] ?? 1; b.connect(master); return b; }

  /* ------------------------------------------------------------ the cues */
  function blow(b, t, weight) {   // the body of a hit: a thwack and a thump
    puff(b, t, { hz: 1400, q: 1, decay: 0.07, amp: 0.9 * weight, offset: 0.2 });
    thump(b, t, 170, 60, 0.15, 0.8 * weight);
  }
  const CUES = {
    hit(b, t) { blow(b, t, 1); },
    crit(b, t) {   // a harder blow and a bell on top
      blow(b, t, 1);
      [1318.51, 1975.5].forEach((hz, i) => glass(b, hz, t + 0.03 + i * 0.05, 0.35, 0.7));
    },
    miss(b, t) {   // a whoosh going past
      const f = puff(b, t, { hz: 2400, q: 1.4, attack: 0.06, decay: 0.16, amp: 0.55, offset: 0.4 });
      slide(f.frequency, 2400, 700, t, t + 0.22);
    },
    fumble(b, t) {   // a dull thud and a detuned fall
      thump(b, t, 110, 40, 0.35, 0.9);
      puff(b, t, { type: "lowpass", hz: 500, decay: 0.2, amp: 0.4 });
      const lp = filter("lowpass", 800, 0.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + 0.05); g.gain.linearRampToValueAtTime(0.3, t + 0.1); g.gain.linearRampToValueAtTime(0, t + 0.6);
      lp.connect(g); g.connect(b);
      [-7, 7].forEach(cents => {
        const o = osc("triangle", 246.94, t + 0.05, t + 0.65);
        o.detune.value = cents; slide(o.frequency, 246.94, 164.81, t + 0.05, t + 0.55);
        o.connect(lp);
      });
    },
    chime(b, t) {   // E5 then A5, a rising bell: yours
      glass(b, 659.25, t, 0.5, 0.7);
      glass(b, 880, t + 0.16, 0.5, 0.95);
    },
    spell(b, t) {   // a sine sliding up an octave with sparks on top
      const o = osc("sine", 659.25, t, t + 0.45);
      slide(o.frequency, 659.25, 1318.5, t, t + 0.3);
      const g = ctx.createGain(); env(g, t, 0.5, 0.02, 0.32);
      o.connect(g); g.connect(b);
      glass(b, 1760, t + 0.12, 0.25, 0.35);
      glass(b, 2349.3, t + 0.2, 0.2, 0.3);
    },
    "cond-on"(b, t) {   // two notes down: it has landed on someone
      note(b, "triangle", 523.25, t, 0.5, 0.25, 2000);
      note(b, "triangle", 392, t + 0.13, 0.5, 0.32, 2000);
    },
    "cond-off"(b, t) {   // two notes up, softer: it has lifted
      note(b, "sine", 392, t, 0.4, 0.22, 3000);
      note(b, "sine", 587.33, t + 0.11, 0.4, 0.3, 3000);
    },
    death(b, t) {
      thump(b, t, 300, 70, 0.55, 0.65);
      puff(b, t, { type: "lowpass", hz: 300, decay: 0.3, amp: 0.5 });
    },
    woke(b, t) {   // something stirs: a low growl opening up
      const o = osc("sawtooth", 80, t, t + 0.45);
      slide(o.frequency, 80, 125, t, t + 0.3);
      const f = filter("lowpass", 200, 4);
      slide(f.frequency, 200, 650, t, t + 0.3);
      const g = ctx.createGain(); env(g, t, 0.45, 0.05, 0.32);
      o.connect(f); f.connect(g); g.connect(b);
      puff(b, t, { hz: 600, q: 1, attack: 0.05, decay: 0.2, amp: 0.2 });
    },
    "combat-start"(b, t) {   // two drum hits and a fifth
      [0, 0.16].forEach(d => {
        thump(b, t + d, 140, 55, 0.18, 0.8);
        puff(b, t + d, { hz: 2500, q: 2, decay: 0.012, amp: 0.4 });
      });
      note(b, "triangle", 220, t + 0.32, 0.3, 0.5, 1500);
      note(b, "triangle", 329.63, t + 0.32, 0.3, 0.5, 1500);
    },
    "combat-end"(b, t) {   // a settling rise
      glass(b, 392, t, 0.4, 0.5);
      glass(b, 587.33, t + 0.14, 0.4, 0.7);
    },
    area(b, t) {   // three stone steps going down
      [[0, 600, 100], [0.14, 480, 85], [0.28, 380, 70]].forEach(([d, lp, hz]) => {
        puff(b, t + d, { type: "lowpass", hz: lp, decay: 0.07, amp: 0.8, offset: d });
        thump(b, t + d, hz, hz * 0.7, 0.09, 0.6);
      });
    },
    gate(b, t) {   // stone grinding, then the last block settles
      const f = puff(b, t, { hz: 180, q: 2, attack: 0.1, decay: 0.75, amp: 0.9, offset: 0.1 });
      slide(f.frequency, 180, 90, t, t + 0.85);
      const o = osc("sawtooth", 55, t, t + 0.9);
      slide(o.frequency, 55, 48, t, t + 0.9);
      const lp = filter("lowpass", 160, 0.7);
      const g = ctx.createGain(); env(g, t, 0.5, 0.15, 0.7);
      o.connect(lp); lp.connect(g); g.connect(b);
      thump(b, t + 0.7, 70, 35, 0.3, 0.8);
    },
    page(b, t) {   // a rustle sweeping up and a tick where the leaf lands
      const f = puff(b, t, { hz: 700, q: 1.1, attack: 0.05, decay: 0.12, amp: 0.5, offset: 0.1 });
      slide(f.frequency, 700, 3000, t, t + 0.17);
      puff(b, t + 0.17, { hz: 2200, q: 4, attack: 0.001, decay: 0.012, amp: 0.3, offset: 0.6 });
    },
    victory(b, t) {   // C5 E5 G5 C6, the last left ringing
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => glass(b, hz, t + i * 0.13, 0.45, i === 3 ? 1.3 : 0.6));
    },
    defeat(b, t) {   // A3 F3 D3, slow and low, and a last low thud
      [220, 174.61, 146.83].forEach((hz, i) => {
        note(b, "triangle", hz, t + i * 0.3, 0.35, 0.8, 700, -7);
        note(b, "triangle", hz, t + i * 0.3, 0.35, 0.8, 700, 7);
      });
      thump(b, t + 0.9, 73, 36, 0.5, 0.7);
    },
  };

  /** Footfalls for a walk: one per square moved (at most 4), never closer than
      STEP_SPACING on the audio clock, so a long walk is under 6 a second. */
  function steps(count) {
    const b = busFor("step");
    let at = Math.max(now() + 0.005, lastStepAt + STEP_SPACING);
    for (let i = 0; i < count; i++, at += STEP_SPACING) {
      puff(b, at, { type: "lowpass", hz: i % 2 ? 520 : 420, decay: 0.05, amp: 0.9, offset: i * 0.13 });
      thump(b, at, 95, 60, 0.07, 0.6);
      lastStepAt = at;
    }
  }

  /** Sound a cue by id (and, for a walk, its event). Returns the id, or null
      when the rate limit dropped it. Recorded on the probe either way, so a
      test reads what the page asked for. Never throws. */
  function play(id, ev) {
    if (id === "step") {
      const t = clock();
      while (stepStamps.length && t - stepStamps[0] >= 1000) stepStamps.shift();
      if (stepStamps.length >= STEPS_PER_SECOND) { probe.dropped++; return null; }
      stepStamps.push(t);
    }
    probe.cues.push(id);
    if (isMuted || !ctx) return id;
    try {
      const t = now() + 0.005;
      if (id === "step") {
        const n = ev && Array.isArray(ev.path) ? Math.max(1, Math.min(4, ev.path.length - 1)) : 1;
        steps(n);
      } else if (CUES[id]) CUES[id](busFor(id), t);
    } catch (e) { /* a sound must never stop the game */ }
    return id;
  }

  /** The engine's bus: map the event to its cue and sound it. A fire-and-forget
      call: nothing here is awaited and nothing can throw. */
  const api = {
    handle(ev) {
      try {
        const id = cueFor(ev);
        return id ? api.play(id, ev) : null;
      } catch (e) { return null; }
    },
    play,
  };

  /** Mute or unmute, and remember it. The write is guarded: blocked storage
      leaves the mute for this visit only. */
  function setMuted(m) {
    isMuted = !!m;
    if (ctx) { try { master.gain.setTargetAtTime(isMuted ? 0 : MASTER, now(), 0.02); } catch (e) { /* silent */ } }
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

  return Object.assign(api, {
    setMuted, unlock, prepare, wireGesture,
    muted: () => isMuted, available: () => !unavailable, started: () => !!ctx,
    context: () => ctx, probe,
  });
}

/** The mute button, in the command column under End Turn. Built here rather
    than in the page shell so the shell carries nothing for a game with no
    sound. `aria-pressed` is true while muted. */
export function mountMuteButton(parent, sound, doc = globalThis.document) {
  const b = doc.createElement("button");
  b.type = "button";
  b.id = "btn-sound";
  const paint = () => {
    const off = sound.muted();
    b.setAttribute("aria-pressed", String(off));
    b.innerHTML = `<span>Sound: ${off ? "off" : "on"}</span><span class="cost">♪</span>`;
    b.title = sound.available() ? "Mute or unmute the game's sounds (remembered)" : "This browser has no Web Audio; the game runs silent";
  };
  b.addEventListener("click", () => { sound.setMuted(!sound.muted()); paint(); });
  paint();
  parent.appendChild(b);
  return b;
}
