// audio.mjs — Pelican Cay's sound rules, in plain Node with a stand-in
// AudioContext: which line each chorus plays, that a sting holds the next track
// back, that mute silences everything, and that tools/LEADS.md is the code.
//   node test/audio.mjs
// Levels and the page's own wiring are in audio-browser.mjs.

import { readFileSync } from "node:fs";
import { Music, TRACK_NAMES, STING_NAMES, _TRACKS, _STINGS } from "../js/music.js";
import { endingTier } from "../js/engine.js";
import { TIERS } from "../js/story.js";

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) pass++;
  else { fail++; console.error("FAIL:", msg); }
}

// A context that accepts every call and records when each source starts.
let ctx;
class FakeContext {
  constructor() { this.currentTime = 0; this.sampleRate = 100; this.state = "running"; this.starts = []; ctx = this; }
  createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
}
const param = () => ({ value: 0, calls: [], setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(v, t) { this.calls.push([v, t]); } });
for (const kind of ["Gain", "Oscillator", "BiquadFilter", "BufferSource", "Convolver"]) {
  FakeContext.prototype[`create${kind}`] = function () {
    const c = this;
    return { gain: param(), frequency: param(), detune: param(), Q: param(), connect: x => x, disconnect() {}, start(t) { c.starts.push(t); }, stop() {} };
  };
}
globalThis.AudioContext = FakeContext;

// A Music whose melody notes are written down as { hz, time }.
function player() {
  const m = new Music();
  m.unlock();
  clearInterval(m.timer);
  const heard = [];
  const step = m.scheduleStep;
  m.scheduleStep = function (p, n, time) {
    for (const v of ["steel", "flute", "marimba"]) {
      // The night arp is a marimba too, at level 0.25: not a lead.
      this[v] = (bus, at, hz, dur, vel = 1) => { if (vel !== 0.25) heard.push({ track: p.name, step: n, voice: v, hz, at, chorus: Math.floor(n / 128), run: p }); };
    }
    step.call(this, p, n, time);
    for (const v of ["steel", "flute", "marimba"]) delete this[v];
  };
  const play = name => { m.play(name); clearInterval(m.timer); m.timer = 1; };
  const run = seconds => { const end = ctx.currentTime + seconds; m.tick(end); ctx.currentTime = end; };
  return { m, heard, play, run };
}
const chorusSeconds = t => (16 * 4 * 60) / _TRACKS[t].bpm;
// Which line a chorus played, told from the notes that came out.
const NOTES = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, Bb: 10, B: 11 };
const freq = n => { const [, p, o] = /^(\D+)(\d)$/.exec(n); return 440 * 2 ** ((NOTES[p] + (Number(o) + 1) * 12 - 69) / 12); };
const tune = bars => bars.flatMap((bar, b) => { let at = b * 8; return bar.split(" ").flatMap(x => { const [n, l] = x.split(":"); const s = at; at += Number(l); return n === "r" ? [] : [`${s}@${freq(n).toFixed(1)}`]; }); });
function lineOf(track, notes) {
  const got = notes.map(n => `${n.step % 128}@${n.hz.toFixed(1)}`);
  const same = full => got.length > 0 && got.every((x, i) => x === full[i]);
  const a = same(tune(_TRACKS[track].melody)), b = same(tune(_TRACKS[track].variation));
  return a && !b ? "original" : b && !a ? "variation" : "?";
}
const choruses = heard => {
  const out = [];
  for (const n of heard) {
    const last = out[out.length - 1];
    if (last && last.run === n.run && last.chorus === n.chorus) last.notes.push(n);
    else out.push({ run: n.run, chorus: n.chorus, track: n.track, notes: [n] });
  }
  return out.map(c => ({ ...c, line: lineOf(c.track, c.notes), voice: c.notes[0].voice }));
};

// ---------------------------------------------------------------- variations
for (const t of TRACK_NAMES) {
  const { heard, play, run } = player();
  play(t);
  run(chorusSeconds(t) * 8);
  const c = choruses(heard).slice(0, 8);
  ok(c.length === 8 && c.every((x, i) => x.line === (i % 2 ? "variation" : "original")), `${t}: eight choruses alternate the two lines (${c.map(x => x.line)})`);
  ok(new Set(c.map(x => x.voice)).size >= 2, `${t}: the variation has its own voice (${c.map(x => x.voice)})`);
  ok(c[0].notes.length === tune(_TRACKS[t].melody).length, `${t}: a whole chorus plays every note`);
}
{
  // Leave and come back at awkward moments: the line heard last is never first.
  const { m, heard, play, run } = player();
  for (const [t, seconds] of [["morning", 9], ["market", 50], ["morning", 60], ["night", 12], ["home", 10], ["morning", 8], ["market", 12], ["night", 80], ["home", 8], ["morning", 8]]) { play(t); run(seconds); }
  const by = {};
  for (const c of choruses(heard)) (by[c.track] ??= []).push(c.line);
  for (const t of TRACK_NAMES) {
    ok(by[t].length >= 2 && !by[t].includes("?") && by[t].every((x, i) => i === 0 || x !== by[t][i - 1]), `${t}: no line twice running across visits (${by[t]})`);
  }
  ok(m.choruses.morning >= 5, "morning came back four times");
}
{
  const real = Math.random;
  const { m, play, run } = player();
  let drawn = 0;
  play("home");
  m.shaker = () => {}; // its noise offset was random before this change
  Math.random = () => { drawn++; return real(); };
  run(100);
  m.sting("warm"); m.sfx("tap");
  Math.random = real;
  ok(drawn === 0, `picking lines, stings and taps draws no random numbers (${drawn})`);
}

// ---------------------------------------------------------------- stings
const path = tiers => tiers.map(tier => ({ pick: "shared", check: { tier } }));
const strong = Object.keys(TIERS).filter(t => TIERS[t].strong), weak = Object.keys(TIERS).filter(t => !TIERS[t].strong);
for (const [n, want] of [[4, "bright"], [3, "warm"], [2, "warm"], [1, "gentle"], [0, "gentle"]]) {
  const p = [0, 1, 2, 3].map(i => (i < n ? strong[i % strong.length] : weak[i % weak.length]));
  ok(endingTier(path(p)) === want, `${n} strong Checks end ${want}`);
}
ok(STING_NAMES.join() === "bright,warm,gentle", "there is a sting for every tier");
for (const s of STING_NAMES) {
  const { m, play, run } = player();
  play("night"); run(5);
  const before = ctx.starts.length, now = ctx.currentTime;
  m.sting(s);
  const lead = ctx.starts.slice(before);
  ok(lead.length > 0 && Math.min(...lead) >= now + 0.2, `${s}: the night track gets a moment to clear first`);
  play("home");
  const bus = m.playing.bus.gain.calls[0];
  const count = ctx.starts.length;
  run(6);
  const lastSting = Math.max(...lead), end = lastSting + _STINGS[s].notes.at(-1).len * 0.15;
  ok(Math.min(...ctx.starts.slice(count)) >= end, `${s}: the home track's first note waits for the sting's last (${Math.min(...ctx.starts.slice(count)).toFixed(2)} after ${end.toFixed(2)})`);
  ok(bus[1] >= end && bus[1] < now + 4, `${s}: the home track fades in after the sting, within 4 s`);
}

// ---------------------------------------------------------------- mute
{
  const { m, play, run } = player();
  play("morning"); run(5);
  m.setEnabled(false);
  ok(m.master.gain.calls.at(-1)[0] === 0, "mute takes the master to 0");
  const n = ctx.starts.length;
  for (const s of STING_NAMES) m.sting(s);
  for (const s of ["tap", "card", "right", "close", "miss", "rewind"]) m.sfx(s);
  ok(ctx.starts.length === n, "muted: no sting, tap or effect starts");
  ok(m.holdUntil === 0, "a muted sting holds nothing back");
  play("home");
  m.setEnabled(true); clearInterval(m.timer);
  ok(m.playing.name === "home", `unmuting plays the track the page is on now (${m.playing.name})`);
}

// ---------------------------------------------------------------- LEADS.md
{
  const md = readFileSync(new URL("../tools/LEADS.md", import.meta.url), "utf8").replace(/\r/g, "");
  for (const [k, t] of Object.entries(_TRACKS)) {
    const sec = md.split(`\n## ${k}: `)[1]?.split("\n## ")[0] ?? "";
    ok(t.chords.every((c, i) => sec.includes(`\n| ${i + 1} | ${c} | ${t.melody[i]} | ${t.variation[i]} |`)), `LEADS.md writes out ${k} as the code plays it`);
  }
  for (const [k, s] of Object.entries(_STINGS)) ok(md.includes(` | ${s.line} | ${s.chord.join(" ")} |`), `LEADS.md writes out the ${k} sting`);
}

console.log(`pelican-cay audio: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
