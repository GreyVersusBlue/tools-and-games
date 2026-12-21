/* =====================================================================
   BRUISER'S BONE HUNT: the sounds, as pure sample functions.
   Nothing here touches the page, the game state or any random numbers: every
   function takes a sample rate and returns a Float32Array, the same
   numbers every time. game.js turns them into AudioBuffers; test/audio.mjs
   (plain Node, no ffmpeg) renders and measures the very same samples.

   Levels (HISTORY #1121): the old cues are `bell` (square, gain .05) and
   `blip` (square, gain .04), so peaks sit near 0.05 and 0.04 (-26 and -28
   dBFS). Everything new is held within 3 dB of those.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BBSound = factory();
})(typeof self !== "undefined" ? self : this, function () {
"use strict";
const TAU = Math.PI * 2;

/* ---------- helpers ---------- */
const peakOf = a => { let m = 0; for (let i = 0; i < a.length; i++) { const x = Math.abs(a[i]); if (x > m) m = x; } return m; };
const peakDb = a => 20 * Math.log10(peakOf(a) || 1e-9);
function normalise(a, target) {
  const m = peakOf(a); if (m > 0) { const g = target / m; for (let i = 0; i < a.length; i++) a[i] *= g; }
  return a;
}
// RBJ low-pass, two poles, in place.
function lowpass(a, fc, rate, q = Math.SQRT1_2) {
  const w = TAU * fc / rate, al = Math.sin(w) / (2 * q), c = Math.cos(w);
  const b0 = (1 - c) / 2, b1 = 1 - c, b2 = b0, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; a[i] = y;
  }
  return a;
}
// What game.js's tone() does to gain: .0001 up to vol in `att`, back down to .0001 at `dur`.
function expEnv(t, att, dur, vol) {
  if (t < 0) return 0.0001;
  if (t < att) return 0.0001 * Math.pow(vol / 0.0001, t / att);
  if (t < dur) return vol * Math.pow(0.0001 / vol, (t - att) / (dur - att));
  return 0.0001;
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

/* ---------- the old cues, as game.js's tone() makes them (reference levels) ---------- */
function osc(type, ph) {
  if (type === "square") return ph < 0.5 ? 1 : -1;
  if (type === "triangle") return 4 * Math.abs(ph - 0.5) - 1;
  if (type === "sawtooth") return 2 * ph - 1;
  return Math.sin(TAU * ph);
}
function addTone(out, rate, f, dur, type, vol, when) {
  const i0 = Math.round(when * rate), len = Math.ceil((dur + 0.05) * rate);
  for (let k = 0; k < len && i0 + k < out.length; k++) {
    const t = k / rate;
    out[i0 + k] += osc(type, (f * t) % 1) * expEnv(t, 0.012, dur, vol);
  }
}
function renderBell(rate) { // bell(): ten squares, 1320/1180 alternating, .11 s, gain .05, every .085 s
  const out = new Float32Array(Math.ceil(1.1 * rate));
  for (let i = 0; i < 10; i++) addTone(out, rate, i % 2 ? 1180 : 1320, 0.11, "square", 0.05, i * 0.085);
  return out;
}
function renderBlip(rate) { // blip(): one square at 880 Hz, .08 s, gain .04
  const out = new Float32Array(Math.ceil(0.2 * rate));
  addTone(out, rate, 880, 0.08, "square", 0.04, 0);
  return out;
}

/* ---------- the bark: two saw sweeps through a low-pass, with a sine body ---------- */
const BARK_CUTOFF = 1800;
const PEAK = { bark: 0.045, talk: 0.04, fanfare: 0.063, bed: 0.01 };
function renderBark(rate) {
  const n = Math.ceil(0.42 * rate), saw = new Float32Array(n), body = new Float32Array(n);
  for (const w of [0, 0.2]) {
    const i0 = Math.round(w * rate), len = Math.ceil(0.2 * rate);
    let ph = 0, pb = 0;
    for (let k = 0; k < len && i0 + k < n; k++) {
      const t = k / rate, e = expEnv(t, 0.012, 0.17, 1);
      const f = t < 0.15 ? 560 * Math.pow(170 / 560, t / 0.15) : 170;   // the old sweep
      const fb = t < 0.15 ? 190 * Math.pow(105 / 190, t / 0.15) : 105;  // the body under it
      ph = (ph + f / rate) % 1; pb = (pb + fb / rate) % 1;
      saw[i0 + k] += (2 * ph - 1) * e;
      body[i0 + k] += Math.sin(TAU * pb) * e;
    }
  }
  lowpass(saw, BARK_CUTOFF, rate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = saw[i] * 0.6 + body[i] * 0.75;
  return normalise(out, PEAK.bark);
}

/* ---------- talk blips: one short voice per speaker ---------- */
// f is the base pitch in Hz, shape picks the voice. "" (narration) and unknown speakers make none.
const TALK = {
  bruiser:   { f: 150,  shape: "tri" },    // low and round
  dottie:    { f: 330,  shape: "warm" },   // warm: a sine with soft overtones
  gus:       { f: 118,  shape: "tri" },
  pruitt:    { f: 440,  shape: "sine" },
  hollis:    { f: 205,  shape: "warm" },
  vega:      { f: 296,  shape: "sine" },
  rizzo:     { f: 132,  shape: "saw" },
  kay:       { f: 372,  shape: "warm" },
  pell:      { f: 248,  shape: "sine" },
  squirrel:  { f: 1450, shape: "chirp" },
  nutz:      { f: 1210, shape: "chirp" },
  principal: { f: 98,   shape: "tri" },    // the voicemail
  pa:        { f: 520,  shape: "square" }  // the PA system
};
const TALK_STEPS = [1, 1.122, 0.891];      // three pitches per voice so a line is not one note
const TALK_LEN = 0.05, TALK_EVERY = 5;     // seconds per blip; one blip per this many typed characters
function renderTalk(who, step, rate) {
  const v = TALK[who]; if (!v) return null;
  const n = Math.ceil((TALK_LEN + 0.03) * rate), out = new Float32Array(n);
  const f0 = v.f * (TALK_STEPS[step] || 1);
  let ph = 0;
  for (let k = 0; k < n; k++) {
    const t = k / rate, f = v.shape === "chirp" ? f0 * (1 + 0.25 * Math.min(1, t / TALK_LEN)) : f0;
    ph = (ph + f / rate) % 1;
    let s;
    if (v.shape === "tri") s = osc("triangle", ph);
    else if (v.shape === "warm") s = Math.sin(TAU * ph) + 0.3 * Math.sin(TAU * 2 * ph) + 0.1 * Math.sin(TAU * 3 * ph);
    else if (v.shape === "saw") s = osc("sawtooth", ph);
    else if (v.shape === "square") s = osc("square", ph);
    else s = Math.sin(TAU * ph);
    out[k] = s * expEnv(t, 0.004, TALK_LEN, 1);
  }
  if (v.shape === "saw" || v.shape === "square") lowpass(out, 1500, rate);
  return normalise(out, PEAK.talk);
}
// Which blip (a step index) goes with the characters typed between `prev` and `now`, or -1 for none.
// One per TALK_EVERY characters, only when the last character typed is a letter or digit, so a line of
// spaces and dots stays quiet and the blips follow the typing and nothing else.
function talkStep(text, prev, now) {
  if (now <= prev || now > text.length) return -1;
  if (Math.floor(now / TALK_EVERY) === Math.floor(prev / TALK_EVERY)) return -1;
  const ch = text.charAt(now - 1);
  if (!/[A-Za-z0-9]/.test(ch)) return -1;
  return ch.charCodeAt(0) % TALK_STEPS.length;
}

/* ---------- the found-it fanfare: 8 bars, an original tune ---------- */
// 4/4 at 152 bpm, in F major. Slots are eighth notes (8 per bar). Clarinet carries the tune, the tuba
// plays the root on beats 1 and 3, the woodblock knocks on beats 2 and 4.
const FANFARE_BPM = 152, FANFARE_BARS = 8, SLOT = 60 / FANFARE_BPM / 2;
const CLARINET = [ // [bar, slot, length in slots, MIDI note]
  [1, 0, 2, 69], [1, 2, 2, 72], [1, 4, 1, 74], [1, 5, 1, 72], [1, 6, 2, 69],
  [2, 0, 3, 67], [2, 3, 1, 70], [2, 4, 2, 69], [2, 6, 2, 65],
  [3, 0, 2, 74], [3, 2, 1, 70], [3, 3, 1, 74], [3, 4, 3, 77],
  [4, 0, 1, 76], [4, 1, 1, 74], [4, 2, 2, 72], [4, 4, 2, 76], [4, 6, 2, 72],
  [5, 0, 2, 74], [5, 2, 2, 77], [5, 4, 1, 76], [5, 5, 1, 74], [5, 6, 2, 69],
  [6, 0, 1, 70], [6, 1, 1, 72], [6, 2, 2, 74], [6, 4, 2, 77], [6, 6, 2, 74],
  [7, 0, 2, 76], [7, 2, 1, 79], [7, 3, 1, 77], [7, 4, 2, 76], [7, 6, 2, 72],
  [8, 0, 6, 77]
];
const TUBA_ROOTS = { 1: [41, 48], 2: [41, 48], 3: [46, 41], 4: [48, 43], 5: [50, 45], 6: [46, 41], 7: [48, 43] };
const FANFARE_NOTES = []; // { voice, bar, slot, len, midi }
CLARINET.forEach(([bar, slot, len, midi]) => FANFARE_NOTES.push({ voice: "clarinet", bar, slot, len, midi }));
for (let bar = 1; bar <= 7; bar++) {
  FANFARE_NOTES.push({ voice: "tuba", bar, slot: 0, len: 2, midi: TUBA_ROOTS[bar][0] });
  FANFARE_NOTES.push({ voice: "tuba", bar, slot: 4, len: 2, midi: TUBA_ROOTS[bar][1] });
  FANFARE_NOTES.push({ voice: "woodblock", bar, slot: 2, len: 1, midi: 0 });
  FANFARE_NOTES.push({ voice: "woodblock", bar, slot: 6, len: 1, midi: 0 });
}
FANFARE_NOTES.push({ voice: "tuba", bar: 8, slot: 0, len: 5, midi: 41 });
FANFARE_NOTES.push({ voice: "woodblock", bar: 8, slot: 6, len: 1, midi: 0 });
const FANFARE_SECONDS = FANFARE_BARS * 8 * SLOT + 0.6;
const startOf = n => ((n.bar - 1) * 8 + n.slot) * SLOT;

function voiceTone(track, rate, start, dur, rel, midi, harmonics, att, vib) {
  const i0 = Math.round(start * rate), len = Math.ceil((dur + rel) * rate), f = hz(midi);
  let ph = 0;
  for (let k = 0; k < len && i0 + k < track.length; k++) {
    const t = k / rate;
    const fv = vib && t > 0.25 ? f * (1 + 0.004 * Math.sin(TAU * 5.2 * t) * Math.min(1, (t - 0.25) / 0.3)) : f;
    ph = (ph + fv / rate) % 1;
    let s = 0;
    for (let h = 0; h < harmonics.length; h++) if (harmonics[h]) s += harmonics[h] * Math.sin(TAU * (h + 1) * ph);
    const e = Math.min(1, t / att) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / rel));
    track[i0 + k] += s * e;
  }
}
const TUBA_H = [1, 0.7, 0.45, 0.3, 0.18, 0.1, 0.06];
const CLAR_H = [1, 0.03, 0.55, 0, 0.3, 0, 0.15, 0, 0.07];
function renderFanfare(rate) {
  const n = Math.ceil(FANFARE_SECONDS * rate);
  const tuba = new Float32Array(n), clar = new Float32Array(n), wood = new Float32Array(n);
  for (const note of FANFARE_NOTES) {
    const t0 = startOf(note);
    if (note.voice === "tuba") voiceTone(tuba, rate, t0, note.len * SLOT * 0.8, 0.08, note.midi, TUBA_H, 0.02, false);
    else if (note.voice === "clarinet") voiceTone(clar, rate, t0, note.len * SLOT * 0.94, 0.06, note.midi, CLAR_H, 0.03, note.len >= 3);
    else { // woodblock
      const i0 = Math.round(t0 * rate), len = Math.ceil(0.15 * rate);
      for (let k = 0; k < len && i0 + k < n; k++) {
        const t = k / rate;
        wood[i0 + k] += Math.sin(TAU * 1180 * t) * Math.exp(-t / 0.014) + 0.5 * Math.sin(TAU * 1770 * t) * Math.exp(-t / 0.009);
      }
    }
  }
  lowpass(tuba, 900, rate); lowpass(clar, 3200, rate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = tuba[i] * 0.6 + clar[i] * 0.5 + wood[i] * 0.35;
  return normalise(out, PEAK.fanfare);
}

/* ---------- the hallway bed: a distant hum and a clock, a seamless 8 s loop ---------- */
const BED_SECONDS = 8;
function renderBed(rate) {
  const n = BED_SECONDS * rate, out = new Float32Array(n), tick = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate, breath = 1 + 0.15 * Math.sin(TAU * t / BED_SECONDS); // 55 and 110 Hz are whole cycles in 8 s
    out[i] = breath * (0.6 * Math.sin(TAU * 55 * t) + 0.3 * Math.sin(TAU * 110 * t + 0.7) + 0.12 * Math.sin(TAU * 165 * t + 1.9));
  }
  for (let s = 0; s < BED_SECONDS; s++) { // tick on even seconds, a duller tock on odd ones
    const f = s % 2 ? 1500 : 2000, g = s % 2 ? 0.35 : 0.5, i0 = s * rate, len = Math.ceil(0.06 * rate);
    for (let k = 0; k < len; k++) { const t = k / rate; tick[i0 + k] += g * Math.sin(TAU * f * t) * Math.exp(-t / 0.006); }
  }
  lowpass(tick, 2600, rate);
  for (let i = 0; i < n; i++) out[i] += tick[i];
  return normalise(out, PEAK.bed);
}

return { TALK, TALK_STEPS, TALK_LEN, TALK_EVERY, PEAK, BARK_CUTOFF, FANFARE_BPM, FANFARE_BARS, FANFARE_NOTES, FANFARE_SECONDS, BED_SECONDS,
  renderBark, renderTalk, talkStep, renderFanfare, renderBed, renderBell, renderBlip, peakOf, peakDb, lowpass };
});
