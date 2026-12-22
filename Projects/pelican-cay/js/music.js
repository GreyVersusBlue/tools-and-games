// music.js — Pelican Cay's soundtrack, synthesised with Web Audio. No audio
// files, nothing offsite. Four original tunes in an old-school MIDI-adventure
// style with an island band: ukulele strums, slide steel guitar, marimba, a
// soft flute and a shaker. All melodies here were written for this game.
//
//   music.unlock()          call from a click (browsers block audio until one)
//   music.play("morning")   crossfade to a track: morning, market, night, home
//   music.setEnabled(bool)  mute/unmute; remembers the track
//   music.sfx("rewind")     rewind, right, close, miss, card, tap
//   music.sting("bright")   an ending's sting: bright, warm, gentle; the next
//                           track waits for it to finish
//
// Each tune has two lead lines over the same chords, and they take turns: a
// chorus never repeats the line that chorus before it played, even when the
// player leaves a track and comes back. Every line is written out, with bar
// numbers, in tools/LEADS.md.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function hz(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const semi = NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((semi - 69) / 12);
}
const midi = f => 69 + 12 * Math.log2(f / 440);
const fromMidi = n => 440 * 2 ** ((n - 69) / 12);

const CHORD = { "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10] };
function chordNotes(sym) {
  const m = /^([A-G][#b]?)(m7|m|7)?$/.exec(sym);
  const root = midi(hz(m[1] + "3"));
  return { root, tones: CHORD[m[2] ?? ""].map(i => root + i) };
}

// "B4:2 D5:2 G5:3 F#5:1" -> [{n:"B4", len:2}, ...]; "r" is a rest. Lengths in eighths.
function parseLine(s) {
  return s.trim().split(/\s+/).map(t => {
    const [n, l] = t.split(":");
    return { n, len: Number(l) };
  });
}

// Each track: bpm, swing (0.5 straight), bars of chords (one or two per bar),
// a 16-bar melody, and which voices play. "variation" is the second lead line,
// always in its own voice ("varVoice"), over the same chords and tempo;
// "varLevel" brings it to the original's loudness (tools/render-cues.mjs).
const TRACKS = {
  morning: {
    bpm: 96, swing: 0.6, lead: "steel", answer: "flute", uke: true, bass: true, shaker: true, gain: 0.9,
    chords: ["G", "Em", "C", "D", "G", "B7", "C", "D7", "C", "G", "Am", "D", "G", "Em", "Am D", "G"],
    melody: [
      "B4:2 D5:2 G5:3 F#5:1", "E5:2 D5:2 B4:4", "C5:2 E5:2 G5:2 A5:2", "F#5:4 r:2 D5:2",
      "B4:2 D5:2 G5:3 A5:1", "B5:2 A5:2 F#5:2 D#5:2", "E5:3 G5:1 E5:2 C5:2", "D5:6 r:2",
      "E5:2 G5:2 C6:3 B5:1", "B5:2 G5:2 D5:4", "C5:2 E5:2 A5:2 G5:2", "F#5:2 E5:2 D5:4",
      "B4:2 D5:2 G5:2 B5:2", "A5:2 G5:2 E5:4", "C5:2 E5:2 F#5:2 A5:2", "G5:6 r:2",
    ],
    varVoice: "marimba", varLevel: 1.6,
    variation: [
      "B5:2 r:1 F#5:1 G5:2 D5:2", "E5:1 G5:1 r:1 D5:1 B4:4", "G5:1 r:1 E5:1 C5:1 D5:2 E5:2", "A4:2 D5:3 E5:1 F#5:2",
      "B5:2 r:1 F#5:1 G5:2 A5:2", "F#5:1 r:1 A5:1 B5:1 D#5:4", "E5:2 r:1 D5:1 C5:2 G4:2", "A4:1 C5:1 D5:1 F#5:1 A5:2 r:2",
      "C5:2 r:1 G5:1 E5:2 A5:2", "G5:2 r:1 D5:1 B4:4", "A4:1 B4:1 C5:1 E5:1 A5:2 E5:2", "F#5:2 D5:1 E5:1 A4:4",
      "B5:2 r:1 F#5:1 G5:2 D5:2", "B5:1 r:1 G5:1 E5:1 F#5:2 E5:2", "C5:2 A4:2 F#5:1 E5:1 D5:2", "G5:1 r:1 D5:1 B4:1 G4:4",
    ],
  },
  market: {
    bpm: 112, swing: 0.58, lead: "marimba", answer: "steel", uke: true, bass: true, shaker: true, bongo: true, gain: 0.85,
    chords: ["F", "Bb", "C", "F", "Dm", "Gm", "C", "F", "Bb", "F", "Gm", "C", "F", "Dm", "Gm C", "F"],
    melody: [
      "A4:1 C5:1 F5:2 A5:1 G5:1 F5:2", "D5:1 F5:1 Bb5:2 A5:1 G5:1 F5:2", "E5:1 G5:1 C6:2 Bb5:1 A5:1 G5:2", "A5:2 F5:2 C5:2 r:2",
      "D5:1 F5:1 A5:2 G5:1 F5:1 D5:2", "Bb4:1 D5:1 G5:2 F5:1 E5:1 D5:2", "C5:1 E5:1 G5:1 Bb5:1 A5:2 G5:2", "F5:4 r:4",
      "F5:2 D5:1 F5:1 Bb5:2 A5:2", "A5:1 G5:1 F5:2 C5:4", "G5:2 Bb5:2 A5:1 G5:1 F5:2", "E5:2 G5:2 C5:4",
      "A4:1 C5:1 F5:1 A5:1 C6:2 A5:2", "F5:2 D5:2 A4:4", "Bb4:2 D5:2 E5:2 G5:2", "F5:6 r:2",
    ],
    varVoice: "flute", varLevel: 0.68,
    variation: [
      "C5:3 F5:3 E5:2", "D5:3 F5:3 G5:2", "E5:3 G5:1 Bb5:4", "A5:3 G5:1 F5:2 C5:2",
      "A5:3 F5:3 D5:2", "Bb5:3 G5:3 D5:2", "C5:2 E5:3 D5:1 Bb4:2", "A4:2 C5:2 F5:4",
      "D5:2 r:1 F5:1 D5:2 Bb4:2", "C5:2 r:1 F5:1 A5:4", "G5:3 A5:3 Bb5:2", "C6:3 Bb5:1 G5:2 E5:2",
      "C5:3 F5:3 A5:2", "D6:3 A5:1 F5:4", "Bb5:2 G5:2 E5:2 D5:2", "F5:5 r:3",
    ],
  },
  night: {
    bpm: 66, swing: 0.5, lead: "flute", answer: "flute", pad: true, arp: true, rain: true, gain: 0.8,
    chords: ["Dm", "Bb", "F", "C", "Dm", "Gm", "A", "A7", "Bb", "F", "Gm", "Dm", "Bb", "C", "A", "Dm"],
    melody: [
      "A4:4 D5:2 E5:2", "F5:6 E5:2", "C5:4 F5:2 G5:2", "E5:8",
      "D5:2 F5:2 A5:4", "G5:2 F5:2 D5:4", "C#5:4 E5:4", "A4:8",
      "D5:4 F5:2 Bb5:2", "A5:4 F5:4", "G5:2 Bb5:2 A5:2 G5:2", "F5:8",
      "D5:2 F5:2 G5:4", "E5:2 G5:2 C5:4", "E5:2 C#5:2 A4:4", "D5:8",
    ],
    varVoice: "steel", varLevel: 1,
    variation: [
      "r:2 F5:2 D5:4", "r:2 F5:2 Bb4:4", "A4:3 C5:1 A5:4", "G5:3 E5:1 C5:4",
      "r:2 D5:1 E5:1 F5:4", "D5:3 Bb4:1 G4:4", "A4:2 C#5:2 G5:2 E5:2", "E5:6 r:2",
      "F5:2 D5:2 Bb5:4", "A5:1 C6:3 F5:4", "D5:2 G5:2 Bb5:3 A5:1", "A5:6 r:2",
      "r:2 D5:2 F5:4", "G5:2 E5:4 D5:2", "C#5:3 E5:1 A5:4", "F5:2 E5:2 D5:4",
    ],
  },
  home: {
    bpm: 84, swing: 0.6, lead: "steel", answer: "marimba", uke: true, bass: true, pad: true, shaker: true, gain: 0.85,
    chords: ["C", "Am", "F", "G", "C", "E7", "F", "G7", "F", "C", "Dm", "G", "C", "Am", "F G", "C"],
    melody: [
      "E5:2 G5:2 C6:3 B5:1", "A5:2 G5:2 E5:4", "F5:2 A5:2 C6:2 A5:2", "G5:6 r:2",
      "E5:2 G5:2 C6:2 D6:2", "E6:2 D6:2 B5:2 G#5:2", "A5:3 C6:1 A5:2 F5:2", "G5:6 r:2",
      "A5:2 C6:2 F6:3 E6:1", "E6:2 C6:2 G5:4", "F5:2 A5:2 D6:2 C6:2", "B5:2 A5:2 G5:4",
      "E5:2 G5:2 C6:2 E6:2", "D6:2 C6:2 A5:4", "F5:2 A5:2 B5:2 D6:2", "C6:6 r:2",
    ],
    varVoice: "flute", varLevel: 0.74,
    variation: [
      "D5:1 E5:3 B5:4", "A5:3 G5:1 E5:4", "C5:1 F5:3 C6:2 A5:2", "B5:3 A5:1 D5:4",
      "D5:1 E5:3 B5:2 C6:2", "B5:2 G#5:2 E5:4", "A5:3 F5:1 C5:2 D5:2", "F5:3 D5:1 G5:4",
      "C6:2 A5:4 G5:2", "E5:2 G5:2 C6:4", "D6:3 A5:1 F5:2 A5:2", "G5:2 B5:2 D6:4",
      "E6:3 B5:1 C6:2 G5:2", "A5:3 E5:1 C5:4", "A5:2 F5:2 D5:2 B4:2", "C5:6 r:2",
    ],
  },
};
for (const t of Object.values(TRACKS)) {
  t.lines = [t.melody, t.variation].map(line => line.map(parseLine));
  for (const line of t.lines) {
    if (line.length !== t.chords.length) throw new Error(`music: ${line.length} bars over ${t.chords.length} of chords`);
    line.forEach((bar, i) => {
      const total = bar.reduce((a, b) => a + b.len, 0);
      if (total !== 8) throw new Error(`music: bar ${i + 1} has ${total} eighths`);
    });
  }
}

// Ending stings, by how many of the four Checks were strong (engine.js
// endingTier), never by which systems were picked: no system wins here. All
// three close on C major, the home track's key, and none is a "you lost" sound.
// Lengths in steps of 0.15 s; the last note is held over a chord.
const STING_UNIT = 0.15;
const STINGS = {
  bright: { line: "F5:2 A5:1 C6:1 B5:1 G5:1 D6:2 E6:6", chord: ["C5", "G5", "C6"] },
  warm: { line: "A4:2 D5:1 C5:1 F5:2 D5:2 E5:6", chord: ["C5", "G5"] },
  gentle: { line: "G5:3 F5:1 D5:2 A4:2 C5:6", chord: ["E4", "G4"] },
};
for (const s of Object.values(STINGS)) s.notes = parseLine(s.line);
export const STING_NAMES = Object.keys(STINGS);
export const _STINGS = STINGS; // for the tests
export const TRACK_NAMES = Object.keys(TRACKS);
export const _TRACKS = TRACKS; // for the smoke test

// ------------------------------------------------------------------ engine
export class Music {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.want = null;      // track name requested
    this.playing = null;   // { name, bus, step, next }
    this.timer = null;
    this.choruses = {};    // choruses begun per track, kept when the track changes
    this.holdUntil = 0;    // a sting is sounding until then: the next track waits
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.55 : 0;
    // A small room: a generated impulse response, so no file is needed.
    const len = ctx.sampleRate * 1.8;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    this.verb = ctx.createConvolver();
    this.verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    this.verb.connect(wet).connect(this.master);
    this.master.connect(ctx.destination);
    // Shared noise buffer for shaker and rain.
    const nl = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, nl, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.7;
    this.sfxBus.connect(this.master);
    if (this.want) this.play(this.want, true);
  }

  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.55 : 0, t, 0.15);
    // The page may have moved on while muted: catch up to the track it wants now.
    if (on && this.want && this.playing?.name !== this.want) this.play(this.want, true);
  }

  play(name, force = false) {
    if (!TRACKS[name]) return;
    if (!force && this.want === name && this.playing) return;
    this.want = name;
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const start = Math.max(now, this.holdUntil);
    if (this.playing) {
      const old = this.playing;
      old.bus.gain.cancelScheduledValues(now);
      // With a sting on its way in, keep its fast fade: this one replaces it.
      old.bus.gain.setTargetAtTime(0, now, this.holdUntil > now ? 0.08 : 0.6);
      old.stopAt = now + 3;
      if (old.rain) old.rain.stop(now + 3);
      setTimeout(() => old.bus.disconnect(), 3500);
    }
    const t = TRACKS[name];
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(t.gain, start, 0.8);
    bus.connect(this.master);
    bus.connect(this.verb);
    const p = { name, t, bus, step: 0, next: start + 0.15 };
    if (t.rain) p.rain = this.rainLoop(bus, start);
    this.playing = p;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 30);
  }

  // Lookahead scheduler: queue every eighth that falls in the next 150 ms.
  // (The offline renders in tools/ pass a later time to queue a whole chorus.)
  tick(until = this.ctx ? this.ctx.currentTime + 0.15 : 0) {
    const p = this.playing;
    if (!p || !this.ctx) return;
    const beat = 60 / p.t.bpm;
    while (p.next < until) {
      this.scheduleStep(p, p.step, p.next);
      p.step += 1;
      const pair = p.step % 2;
      // Swing: the odd eighth lands late, the even one on the beat.
      p.next += pair === 1 ? beat * p.t.swing : beat * (1 - p.t.swing);
    }
  }

  scheduleStep(p, step, time) {
    const t = p.t;
    const bars = t.chords.length;
    const bar = Math.floor(step / 8) % bars;
    const slot = step % 8;
    const half = t.chords[bar].split(" ");
    const sym = half.length === 2 && slot >= 4 ? half[1] : half[0];
    const ch = chordNotes(sym);
    const beat = 60 / t.bpm;

    // Melody: the original line and the variation take turns, chorus by chorus.
    // The original keeps its old order of voices, "lead" then "answer". Nothing
    // here is random, so it cannot touch the shuffle.
    if (step % (8 * bars) === 0) {
      const n = this.choruses[p.name] ?? 0;
      this.choruses[p.name] = n + 1;
      p.line = n % 2;
      p.voice = p.line === 1 ? t.varVoice : n % 4 === 0 ? t.lead : t.answer;
    }
    let pos = 0;
    for (const n of t.lines[p.line][bar]) {
      if (pos === slot && n.n !== "r") {
        this[p.voice](p.bus, time, hz(n.n), n.len * beat * 0.5, p.line === 1 ? t.varLevel : 1);
      }
      pos += n.len;
    }

    // Ukulele: the island strum, down on 1, down-up on 2-and, up on 3-and, down-up on 4.
    if (t.uke) {
      const pattern = [1, 0, 0.7, 0.5, 0, 0.6, 0.8, 0.5];
      if (pattern[slot]) this.uke(p.bus, time, ch.tones, pattern[slot], slot % 2 === 1);
    }
    if (t.bass && (slot === 0 || slot === 4)) {
      const n = slot === 0 ? ch.root - 12 : ch.root - 12 + 7;
      this.bass(p.bus, time, fromMidi(n), beat * 1.6);
    }
    if (t.shaker && slot % 2 === 1) this.shaker(p.bus, time, slot === 3 || slot === 7 ? 0.5 : 0.3);
    if (t.bongo && (slot === 6 || slot === 7)) this.bongo(p.bus, time, slot === 6 ? 300 : 220);
    if (t.pad && (slot === 0 || (half.length === 2 && slot === 4))) {
      this.pad(p.bus, time, ch.tones, (half.length === 2 ? 4 : 8) * beat * 0.5);
    }
    if (t.arp) {
      const tones = [...ch.tones, ch.tones[0] + 12];
      const n = tones[[0, 1, 2, 3, 2, 1, 2, 1][slot] % tones.length] + 12;
      this.marimba(p.bus, time, fromMidi(n), beat, 0.25);
    }
  }

  // ---------------------------------------------------------------- voices
  env(g, time, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  }

  uke(bus, time, tones, vel, up) {
    const ctx = this.ctx;
    // Re-entrant ukulele tuning feel: voice the chord between G4 and A5.
    const voiced = tones.slice(0, 4).map(n => { let x = n; while (x < 67) x += 12; while (x > 81) x -= 12; return x; }).sort((a, b) => a - b);
    const order = up ? [...voiced].reverse() : voiced;
    order.forEach((n, i) => {
      const at = time + i * 0.014;
      const o = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = "triangle"; o2.type = "sawtooth";
      o.frequency.value = fromMidi(n); o2.frequency.value = fromMidi(n) * 1.002;
      f.type = "lowpass"; f.frequency.setValueAtTime(3200, at); f.frequency.exponentialRampToValueAtTime(900, at + 0.25);
      const o2g = ctx.createGain(); o2g.gain.value = 0.25;
      o.connect(f); o2.connect(o2g).connect(f); f.connect(g).connect(bus);
      this.env(g, at, 0.06 * vel, 0.004, 0.5);
      o.start(at); o2.start(at); o.stop(at + 0.6); o2.stop(at + 0.6);
    });
  }

  steel(bus, time, freq, dur, vel = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    o.type = "sine"; o2.type = "triangle";
    // The slide: every note glides up from a little below, like a steel bar.
    o.frequency.setValueAtTime(freq * 0.94, time);
    o.frequency.exponentialRampToValueAtTime(freq, time + 0.09);
    o2.frequency.setValueAtTime(freq * 2 * 0.94, time);
    o2.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.09);
    lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(0, time);
    lg.gain.linearRampToValueAtTime(freq * 0.008, time + Math.min(dur, 0.6));
    lfo.connect(lg); lg.connect(o.frequency);
    const o2g = ctx.createGain(); o2g.gain.value = 0.18;
    o.connect(g); o2.connect(o2g).connect(g); g.connect(bus);
    const len = Math.max(0.25, dur * 1.1);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.11 * vel, time + 0.03);
    g.gain.exponentialRampToValueAtTime(0.06 * vel, time + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, time + len + 0.25);
    for (const x of [o, o2, lfo]) { x.start(time); x.stop(time + len + 0.3); }
  }

  flute(bus, time, freq, dur, vel = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    lfo.frequency.value = 4.6;
    lg.gain.setValueAtTime(0, time);
    lg.gain.linearRampToValueAtTime(freq * 0.006, time + 0.4);
    lfo.connect(lg).connect(o.frequency);
    const breath = ctx.createBufferSource();
    breath.buffer = this.noise;
    const bf = ctx.createBiquadFilter(); bf.type = "bandpass"; bf.frequency.value = freq * 2; bf.Q.value = 8;
    const bg = ctx.createGain(); bg.gain.value = 0.02;
    breath.connect(bf).connect(bg).connect(g);
    o.connect(g); g.connect(bus);
    const len = Math.max(0.3, dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.09 * vel, time + 0.07);
    g.gain.setValueAtTime(0.08 * vel, time + len * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, time + len + 0.2);
    for (const x of [o, lfo, breath]) { x.start(time); x.stop(time + len + 0.25); }
  }

  marimba(bus, time, freq, dur, vel = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();
    o.type = "sine"; o2.type = "sine";
    o.frequency.value = freq; o2.frequency.value = freq * 3.9;
    o.connect(g).connect(bus); o2.connect(g2).connect(bus);
    this.env(g, time, 0.14 * vel, 0.003, 0.6);
    this.env(g2, time, 0.04 * vel, 0.002, 0.08);
    o.start(time); o2.start(time); o.stop(time + 0.7); o2.stop(time + 0.2);
  }

  bass(bus, time, freq, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = "triangle"; o.frequency.value = freq;
    f.type = "lowpass"; f.frequency.value = 600;
    o.connect(f).connect(g).connect(bus);
    this.env(g, time, 0.16, 0.01, Math.max(0.3, dur));
    o.start(time); o.stop(time + dur + 0.1);
  }

  pad(bus, time, tones, dur) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    f.type = "lowpass"; f.frequency.value = 900;
    f.connect(g).connect(bus);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.035, time + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.4);
    for (const n of tones.slice(0, 3)) for (const d of [-4, 4]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth"; o.frequency.value = fromMidi(n + 12); o.detune.value = d;
      o.connect(f); o.start(time); o.stop(time + dur + 0.5);
    }
  }

  shaker(bus, time, vel) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 6000;
    const g = ctx.createGain();
    s.connect(f).connect(g).connect(bus);
    this.env(g, time, 0.05 * vel, 0.005, 0.06);
    s.start(time, Math.random()); s.stop(time + 0.1);
  }

  bongo(bus, time, freq) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(freq * 1.5, time);
    o.frequency.exponentialRampToValueAtTime(freq, time + 0.03);
    o.connect(g).connect(bus);
    this.env(g, time, 0.12, 0.002, 0.15);
    o.start(time); o.stop(time + 0.2);
  }

  rainLoop(bus, time) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0.05;
    s.connect(f).connect(g).connect(bus);
    s.start(time);
    return s;
  }

  // ---------------------------------------------------------------- stings
  // Clear the old track quickly, play the sting, and hold the next track back
  // until the last note has died, so the two never talk over each other.
  sting(tier) {
    const s = STINGS[tier];
    if (!s || !this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (this.playing) {
      const g = this.playing.bus.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0, now, 0.08);
    }
    const bus = this.sfxBus;
    let at = now + 0.3;
    s.notes.forEach((n, i) => {
      const last = i === s.notes.length - 1;
      const dur = n.len * STING_UNIT;
      this.marimba(bus, at, hz(n.n), dur, 0.72);
      if (last) {
        this.steel(bus, at, hz(n.n), dur, 0.9);
        s.chord.forEach((c, j) => this.marimba(bus, at + 0.04 * (j + 1), hz(c), dur, 0.35));
      }
      at += dur;
    });
    this.holdUntil = at + 0.35; // the steel's tail: 1.1 x its length, plus 0.25 s
  }

  // ---------------------------------------------------------------- sfx
  sfx(kind) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const bus = this.sfxBus;
    if (kind === "rewind") {
      // A tape running backwards: a falling whoosh and a reversed chime.
      const s = ctx.createBufferSource(); s.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 4;
      f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(300, t + 1.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + 1.3);
      [88, 84, 79, 76, 72].forEach((n, i) => this.marimba(bus, t + 0.12 + i * 0.13, fromMidi(n), 0.3, 0.8));
      if (this.playing) {
        const b = this.playing.bus.gain;
        b.setTargetAtTime(this.playing.t.gain * 0.15, t, 0.1);
        b.setTargetAtTime(this.playing.t.gain, t + 1.2, 0.4);
      }
    } else if (kind === "right") {
      [72, 76, 79, 84].forEach((n, i) => this.marimba(bus, t + i * 0.08, fromMidi(n), 0.3, 0.9));
    } else if (kind === "close") {
      [72, 76, 79].forEach((n, i) => this.marimba(bus, t + i * 0.09, fromMidi(n), 0.3, 0.8));
    } else if (kind === "miss") {
      [67, 64].forEach((n, i) => this.marimba(bus, t + i * 0.14, fromMidi(n), 0.3, 0.7));
    } else if (kind === "card") {
      [79, 83, 86, 91].forEach((n, i) => this.marimba(bus, t + i * 0.05, fromMidi(n), 0.2, 0.5));
    } else if (kind === "tap") {
      // A fingertip on wood, under every choice. It takes no argument and uses
      // no noise, so it is the same sound whichever choice was pressed.
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.03);
      o.connect(g).connect(bus);
      this.env(g, t, 0.125, 0.004, 0.07);
      o.start(t); o.stop(t + 0.09);
    }
  }
}

export const music = new Music();
