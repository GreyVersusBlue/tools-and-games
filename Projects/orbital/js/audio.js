/* Orbital: sound (AU10 of the audio wishlist). Everything here is synthesized
   in the browser; there is no file to fetch.

     launch   a rising whoosh: band-passed noise sweeping up under a short
              rising sine
     win      a four-note chime (C E G C), each a sine with two glass partials
     crash    a thud: a falling sine and a dull burst of lowpassed noise
     lost     "lost to space": a long falling sine pair that fades out
     tick     the aim tick: a 25 ms sine pip, higher the harder the pull,
              capped at 16 a second
     gravity  while the probe flies, a quiet tone: a sine and its fifth, through
              a lowpass, at -30 dB, pitched by how far the probe is from the
              nearest well (surface distance, closer is higher)
     pad      a beatless C Lydian bed (high-passed at 300 Hz, and ducked 6 dB
              while the gravity tone sounds): six sines with glass partials, each on
              its own slow gain LFO (periods 19 to 47 s), nothing in time

   Nothing is made before the first pointer or key press (only unlock() makes the
   context), and that press calls resume(); the listeners stay until the context is running, so a resume()
   that iOS refused is asked again on the next tap. Every sound goes through
   one master gain. The mute takes it to 0 and is kept by the caller (game.js
   writes it into the save as a `muted` field), so this file touches no
   storage and cannot be stopped by a blocked one. A browser with no Web Audio,
   or one that refuses a context, leaves every call a silent no-op.

   Like physics.js this is a plain script that attaches to globalThis, so the
   Node tests and tools/render-cues.mjs load it the way the page does.
   `create()` takes its context from the caller: the tests hand it a recording
   fake and the render tool an OfflineAudioContext. */
;(function (g) {
  "use strict";

  const TONE_DB = -30;                          // the gravity tone, at the master
  const TONE_GAIN = Math.pow(10, TONE_DB / 20); // 0.0316
  const TONE_MIN_HZ = 110, TONE_OCTAVES = 2;    // 110 Hz far off, 440 Hz at the surface
  const TONE_REACH = 360;                       // logical px of surface distance that count
  const TICK_GAP = 1 / 16;                      // seconds between aim ticks, at most
  const PAD_GAIN = 0.172;                        // set from the offline measure: -22 LUFS after the high-pass
  // The pad shares 110 to 500 Hz with the gravity tone, which is 14 dB under it
  // there. So the pad has no body under PAD_HP_HZ (its low voices still
  // contribute their partials), and while the tone sounds the pad ducks 6 dB.
  const PAD_HP_HZ = 300, PAD_DUCK = 0.5;
  // C Lydian: C D E F# G A B. The bed holds C G D E F# B, the scale's colour
  // note (F#) on top of a C-G fifth. [Hz, gain, LFO period in s]
  const PAD_NOTES = [
    [65.41, 1.00, 41], [130.81, 0.80, 29], [196.00, 0.60, 37],
    [293.66, 0.50, 23], [329.63, 0.42, 47], [369.99, 0.34, 19], [493.88, 0.22, 31],
  ];

  /** The tone's pitch for a surface distance in logical px: 110 Hz at TONE_REACH
      or more, 440 Hz at the surface, a straight line in octaves between. */
  function toneHzFor(dist) {
    const c = Math.min(Math.max(1 - dist / TONE_REACH, 0), 1);
    return TONE_MIN_HZ * Math.pow(2, TONE_OCTAVES * c);
  }

  /** Distance from the probe to the surface of the nearest attracting body (a
      positive mass), at the flight's own clock, or Infinity when there is none.
      Orbiting bodies are placed where they are at that moment. */
  function wellDistance(level, st) {
    const P = g.OrbitalPhysics;
    const posed = P ? P.posBodies(level.bodies, st.t || 0) : level.bodies;
    let best = Infinity;
    for (const b of posed) {
      if (!(b.mass > 0)) continue;
      const d = Math.max(Math.hypot(b.x - st.x, b.y - st.y) - (b.r || 0), 0);
      if (d < best) best = d;
    }
    return best;
  }

  function create({
    makeContext = () => new (g.AudioContext || g.webkitAudioContext)(),
    muted = false,
  } = {}) {
    let ctx = null, master = null, noise = null, unavailable = false;
    let isMuted = !!muted, lastTick = -1;
    let tone = null, padStarted = false, padBus = null, ducked = false;
    // What the page asked for last, for the tests: the cue ids in order, the
    // tone pitch and whether it is sounding.
    const probe = { cues: [], toneHz: 0, toneOn: false, ticks: 0, blocked: 0 };

    function ensure() {
      if (ctx || unavailable) return ctx;
      try {
        const c = makeContext();
        const m = c.createGain();
        m.gain.value = isMuted ? 0 : 1;
        m.connect(c.destination);
        // one second of white noise, shared by the whoosh and the thud
        const n = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const d = n.getChannelData(0);
        let seed = 12345;
        for (let i = 0; i < d.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 4294967296) * 2 - 1; }
        ctx = c; master = m; noise = n;
      } catch (e) {
        ctx = null; master = null; noise = null; unavailable = true;
        try { console.warn("Orbital: no Web Audio here; the game runs silent", e); } catch (_) {}
      }
      return ctx;
    }
    const now = () => ctx.currentTime;
    const safely = fn => (...a) => { try { return fn(...a); } catch (e) { return undefined; } };

    /** The first gesture: make the context, ask it to run, start the pad. */
    const unlock = safely(function () {
      if (!ensure()) return;
      if (ctx.state === "suspended" && ctx.resume) {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      startPad();
    });
    /** Make the context without the gesture dance (the offline render uses this). */
    const prepare = safely(function () { return !!ensure(); });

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
    function noiseBurst(t0, secs) {
      const s = ctx.createBufferSource();
      s.buffer = noise; s.loop = false; s.start(t0, 0, secs); s.stop(t0 + secs);
      return s;
    }

    /* ------------------------------------------------------------ cues */
    const VOICES = {
      launch(t) {
        const n = noiseBurst(t, 0.8);
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.4;
        bp.frequency.setValueAtTime(250, t);
        bp.frequency.exponentialRampToValueAtTime(3200, t + 0.6);
        const ng = ctx.createGain(); env(ng, t, 1.5, 0.12, 0.6);
        n.connect(bp); bp.connect(ng); ng.connect(master);
        const o = osc("sine", 180, t, t + 0.7);
        o.frequency.setValueAtTime(180, t);
        o.frequency.exponentialRampToValueAtTime(760, t + 0.55);
        const og = ctx.createGain(); env(og, t, 0.37, 0.08, 0.55);
        o.connect(og); og.connect(master);
      },
      win(t) {
        // C5 E5 G5 C6; each note a sine with two inharmonic glass partials
        [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
          const at = t + i * 0.13, len = 1.5 - i * 0.1;
          const gn = ctx.createGain(); env(gn, at, 0.27, 0.006, len);
          gn.connect(master);
          [[1, 1], [2.76, 0.22], [5.4, 0.08]].forEach(([m, a]) => {
            const o = osc("sine", hz * m, at, at + len + 0.1);
            const pg = ctx.createGain(); pg.gain.value = a;
            o.connect(pg); pg.connect(gn);
          });
        });
      },
      crash(t) {
        const o = osc("sine", 120, t, t + 0.6);
        o.frequency.setValueAtTime(120, t);
        o.frequency.exponentialRampToValueAtTime(32, t + 0.45);
        const og = ctx.createGain(); env(og, t, 0.55, 0.004, 0.5);
        o.connect(og); og.connect(master);
        const n = noiseBurst(t, 0.45);
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.7;
        lp.frequency.setValueAtTime(1100, t);
        lp.frequency.exponentialRampToValueAtTime(160, t + 0.4);
        const ng = ctx.createGain(); env(ng, t, 0.33, 0.003, 0.38);
        n.connect(lp); lp.connect(ng); ng.connect(master);
      },
      lost(t) {
        // two sines a fifth apart sliding down and fading over 2 s, with a
        // little air under them
        [[392, 1], [261.63, 0.7]].forEach(([hz, a]) => {
          const o = osc("sine", hz, t, t + 2.1);
          o.frequency.setValueAtTime(hz, t);
          o.frequency.exponentialRampToValueAtTime(hz / 4, t + 2.0);
          const gn = ctx.createGain();
          gn.gain.setValueAtTime(0, t);
          gn.gain.linearRampToValueAtTime(0.29 * a, t + 0.08);
          gn.gain.linearRampToValueAtTime(0, t + 2.0);
          o.connect(gn); gn.connect(master);
        });
        const n = noiseBurst(t, 0.9);
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 2;
        bp.frequency.setValueAtTime(1400, t);
        bp.frequency.exponentialRampToValueAtTime(240, t + 0.9);
        const ng = ctx.createGain(); env(ng, t, 0.145, 0.1, 0.8);
        n.connect(bp); bp.connect(ng); ng.connect(master);
      },
    };

    /** A one-shot cue by id. Unknown ids and a muted game do nothing. */
    function cue(id, arg) {
      probe.cues.push(id);
      if (isMuted || !VOICES[id] || !ctx) return;
      try { VOICES[id](now() + 0.005, arg); } catch (e) { /* a sound must never stop a flight */ }
    }

    /** The aim tick: `power` is the pull from 0 to 1. At most TICK_GAP apart. */
    function tick(power) {
      probe.ticks++;
      if (isMuted || !ctx) return;
      try {
        const t = now();
        if (lastTick >= 0 && t - lastTick < TICK_GAP && t >= lastTick) { probe.blocked++; return; }
        lastTick = t;
        const hz = 1100 + 900 * Math.min(Math.max(power || 0, 0), 1);
        const o = osc("sine", hz, t, t + 0.04);
        const gn = ctx.createGain(); env(gn, t, 0.45, 0.002, 0.022);
        o.connect(gn); gn.connect(master);
      } catch (e) { /* silent */ }
    }

    /* --------------------------------------------------- gravity tone */
    function makeTone() {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 0.5;
      const gn = ctx.createGain(); gn.gain.value = 0;
      const a = osc("sine", TONE_MIN_HZ, 0, 1e6), b = osc("sine", TONE_MIN_HZ * 1.5, 0, 1e6);
      const ag = ctx.createGain(); ag.gain.value = 2 / 3;   // the fifth sits 6 dB under
      const bg = ctx.createGain(); bg.gain.value = 1 / 3;
      a.connect(ag); b.connect(bg); ag.connect(lp); bg.connect(lp); lp.connect(gn); gn.connect(master);
      return { a, b, gn };
    }
    /** Set the tone: a pitch in Hz sounds it at -30 dB, null fades it out. */
    function setTone(hz) {
      probe.toneHz = hz || 0; probe.toneOn = hz != null;
      if (!ctx) return;
      try {
        if (padBus && (hz != null) !== ducked) {   // duck the pad under the tone, restore it after
          ducked = hz != null;
          padBus.gain.setTargetAtTime(ducked ? PAD_GAIN * PAD_DUCK : PAD_GAIN, now(), ducked ? 0.25 : 0.8);
        }
        if (!tone) { if (hz == null) return; tone = makeTone(); }
        const t = now();
        if (hz == null) { tone.gn.gain.setTargetAtTime(0, t, 0.08); return; }
        tone.a.frequency.setTargetAtTime(hz, t, 0.03);
        tone.b.frequency.setTargetAtTime(hz * 1.5, t, 0.03);
        tone.gn.gain.setTargetAtTime(TONE_GAIN, t, 0.1);
      } catch (e) { /* silent */ }
    }
    /** Called once per frame of a flight: pitch from the distance to the nearest well. */
    function gravity(level, st) {
      let d;
      try { d = wellDistance(level, st); } catch (e) { d = Infinity; }
      setTone(d === Infinity ? null : toneHzFor(d));
    }
    const gravityEnd = () => setTone(null);

    /* ------------------------------------------------------------- pad */
    function startPad() {
      if (padStarted || !ctx) return;
      padStarted = true;
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0, now());
      bus.gain.linearRampToValueAtTime(ducked ? PAD_GAIN * PAD_DUCK : PAD_GAIN, now() + 6);
      padBus = bus;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3000; lp.Q.value = 0.4;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = PAD_HP_HZ; hp.Q.value = 0.7;
      lp.connect(hp); hp.connect(bus); bus.connect(master);
      PAD_NOTES.forEach(([hz, amp, period]) => {
        const v = ctx.createGain(); v.gain.value = amp * 0.6;
        v.connect(lp);
        // the sine and its glass partials (an octave, and a twelfth a touch sharp)
        [[1, 1], [2, 0.3], [3.01, 0.12]].forEach(([m, a]) => {
          const o = osc("sine", hz * m, 0, 1e6);
          const pg = ctx.createGain(); pg.gain.value = a;
          o.connect(pg); pg.connect(v);
        });
        // a slow swell on the voice: its own period, never in step with another
        const l = osc("sine", 1 / period, 0, 1e6);
        const lg = ctx.createGain(); lg.gain.value = amp * 0.4;
        l.connect(lg); lg.connect(v.gain);
      });
    }

    function setMuted(m) {
      isMuted = !!m;
      if (!ctx) return;
      try { master.gain.setTargetAtTime(isMuted ? 0 : 1, now(), 0.02); } catch (e) { /* silent */ }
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
      cue, tick, gravity, gravityEnd, setTone, setMuted, unlock, prepare, wireGesture,
      muted: () => isMuted, available: () => !unavailable, started: () => !!ctx,
      context: () => ctx, probe,
    };
  }

  g.OrbitalSound = { create, toneHzFor, wellDistance, TONE_GAIN, TONE_DB, TICK_GAP, PAD_GAIN, PAD_HP_HZ, PAD_DUCK, PAD_NOTES,
    CUES: ["launch", "win", "crash", "lost"] };
})(typeof globalThis !== "undefined" ? globalThis : this);
