// smoke-sound.mjs — Corner & Kettle's sound module and its one file, under
// plain Node (AU04 of the audio wishlist, #1104).
//
//   node Projects/corner-and-kettle/test/smoke-sound.mjs
//
// No browser and no speakers. js/sound.js is handed a fake AudioContext that
// records every node it makes, every connect() and every automation call, and
// the assertions read that graph: what each cue builds, that nothing sounds
// before the first gesture or while muted, and that no square or sawtooth
// oscillator reaches the speaker without passing a filter. The sim's new
// `arrive` event is checked on a seed. The café loop is checked as a file:
// an MP3, the bytes levels.json describes (by hash), inside the level band,
// and a loop of the length the module loops at. Where ffmpeg is on PATH the
// level is measured again from the file.
//
// Which cue an event in the page fires is drive-save.mjs section 21.
// Exits non-zero on any failure (locked decision #13).

import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const mod = p => import(pathToFileURL(join(here, p)).href);
const { createSound, CUES, MUSIC_LOOP_SECONDS, MUSIC_GAIN, BELL_GAP_SECONDS } = await mod("../js/sound.js");
const CONTENT = await mod("../js/content.js");
const { makeRng, createSim, freshState } = await mod("../js/sim.js");

let passed = 0;
const failures = [];
function ok(cond, label) {
  if (cond) { passed++; return true; }
  failures.push(label);
  process.stdout.write(`  FAIL  ${label}\n`);
  return false;
}
function section(name) { process.stdout.write(`\n${name}\n`); }

/* ---------- a fake AudioContext that records the graph ---------- */

function fakeContext({ state = "running", refuse = 0 } = {}) {
  const nodes = [];
  const ctx = {
    state, currentTime: 10, sampleRate: 8000, resumed: 0,
    // `refuse` resume() calls do nothing, the way iOS Safari ignores one made
    // outside a gesture it accepts.
    resume() { this.resumed++; if (this.resumed > refuse) this.state = "running"; return Promise.resolve(); },
    suspend() { this.state = "suspended"; return Promise.resolve(); },
    nodes,
  };
  function param(owner, name, value) {
    return {
      owner, name, value, calls: [], isParam: true,
      setValueAtTime(v, t) { this.calls.push(["set", v, t]); this.value = v; },
      exponentialRampToValueAtTime(v, t) { this.calls.push(["exp", v, t]); },
      linearRampToValueAtTime(v, t) { this.calls.push(["lin", v, t]); },
      cancelScheduledValues(t) { this.calls.push(["cancel", t]); },
    };
  }
  function node(kind, params = {}) {
    const n = { kind, out: [], starts: [], stops: [] };
    for (const [k, v] of Object.entries(params)) n[k] = param(n, k, v);
    n.connect = t => { n.out.push(t); return t; };
    n.start = (t = ctx.currentTime) => n.starts.push(t);
    n.stop = t => n.stops.push(t);
    nodes.push(n);
    return n;
  }
  ctx.destination = node("destination");
  ctx.createGain = () => node("gain", { gain: 1 });
  ctx.createOscillator = () => { const o = node("oscillator", { frequency: 440, detune: 0 }); o.type = "sine"; return o; };
  ctx.createBiquadFilter = () => { const f = node("biquad", { frequency: 350, Q: 1, gain: 0 }); f.type = "lowpass"; return f; };
  ctx.createBufferSource = () => { const s = node("buffer", { playbackRate: 1 }); s.loop = false; return s; };
  ctx.createBuffer = (ch, len, rate) => {
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: i => data[i] };
  };
  return ctx;
}

const isSource = n => n.kind === "oscillator" || n.kind === "buffer";
/** Every path of nodes from `n` to the destination. A connect into an
 * AudioParam is modulation and ends the path there (it never reaches the
 * speaker as sound). */
function paths(n, dest, seen = []) {
  if (n === dest) return [[...seen, n]];
  if (seen.includes(n)) return [];
  const out = [];
  for (const t of n.out) if (!t.isParam) out.push(...paths(t, dest, [...seen, n]));
  return out;
}
/** Square and sawtooth oscillators whose path to the speaker has no filter. */
function rawHarsh(ctx) {
  const bad = [];
  for (const n of ctx.nodes) {
    if (n.kind !== "oscillator" || !["square", "sawtooth"].includes(n.type)) continue;
    for (const p of paths(n, ctx.destination)) {
      if (!p.some(x => x.kind === "biquad")) bad.push(`${n.type} ${n.frequency.calls[0]?.[1]} Hz`);
    }
  }
  return bad;
}
/** Make a player on a fake context, unlocked, unmuted unless told. */
function player({ muted = false, unlock = true, ctxState = "running", refuse = 0, loadMusic } = {}) {
  const ctx = fakeContext({ state: ctxState, refuse });
  const box = { muted };
  const s = createSound(() => box.muted, {
    makeContext: () => ctx,
    loadMusic: loadMusic || (async () => null),
  });
  if (unlock) s.unlock();
  return { s, ctx, box };
}
const flush = () => new Promise(r => setTimeout(r, 0));

/* ---------- 1. nothing before the first gesture, nothing while muted ---------- */
section("1. silent before the first gesture and while muted");
{
  const { s, ctx } = player({ unlock: false });
  for (const c of CUES) s[c](true);
  ok(ctx.nodes.filter(isSource).length === 0, `before unlock() no cue makes a source (made ${ctx.nodes.filter(isSource).length})`);
  ok(s.context === null, "and no context exists yet, so none is left suspended to burst later");
}
{
  const { s, ctx } = player({ muted: true });
  await flush();
  for (const c of CUES) s[c](true);
  ok(ctx.nodes.filter(isSource).length === 0, `muted, no cue makes a source (made ${ctx.nodes.filter(isSource).length})`);
  ok(s.musicGain === 0, `muted, the music bus is at 0 (${s.musicGain})`);
  ok(!s.musicPlaying, "and the loop is not started");
}

/* ---------- 2. every cue reaches the speaker, filtered where harsh ---------- */
section("2. every cue sounds, and no square or sawtooth reaches the speaker unfiltered");
for (const c of CUES) {
  const { s, ctx } = player();
  s[c](true);
  const sources = ctx.nodes.filter(isSource);
  const heard = sources.filter(n => paths(n, ctx.destination).length > 0);
  ok(heard.length > 0, `${c}: at least one source reaches the destination (${heard.length} of ${sources.length})`);
  ok(sources.every(n => n.starts.length === 1 && n.stops.length === 1), `${c}: every source is started and stopped once`);
  const bad = rawHarsh(ctx);
  ok(bad.length === 0, `${c}: no square or sawtooth oscillator reaches the destination without a filter${bad.length ? ` (${bad.join(", ")})` : ""}`);
}
{
  // Not vacuous: the shot is still two square tones, and they are filtered.
  const { s, ctx } = player();
  s.shot();
  const sq = ctx.nodes.filter(n => n.kind === "oscillator" && n.type === "square");
  ok(sq.length === 2, `the shot is two square oscillators (${sq.length}), so the filter rule has something to hold`);
}

/* ---------- 3. what each new cue is ---------- */
section("3. steam, blend, door bell, coin, day end");
{
  const { s, ctx } = player();
  s.steam();
  const bp = ctx.nodes.find(n => n.kind === "biquad" && n.type === "bandpass");
  const f = bp && bp.frequency.calls;
  ok(!!bp, "steam goes through a band-pass filter");
  ok(f && f.some(c => c[0] === "set" && c[1] === 2000 && c[2] === 10) && f.some(c => c[0] === "exp" && c[1] === 6000 && Math.abs(c[2] - 11.2) < 1e-9),
    `steam's band sweeps 2 kHz to 6 kHz over 1.2 s (${JSON.stringify(f)})`);
  const src = ctx.nodes.find(n => n.kind === "buffer");
  ok(src && src.out.includes(bp), "and what it filters is the noise buffer");
  ok(ctx.nodes.filter(n => n.kind === "oscillator").length === 0, "steam has no oscillator at all");
}
{
  const { s, ctx } = player();
  s.blend();
  const lp = ctx.nodes.find(n => n.kind === "biquad" && n.type === "lowpass");
  const noise = ctx.nodes.find(n => n.kind === "buffer");
  ok(lp && noise && noise.out.includes(lp), "blend's noise goes through a low-pass filter");
  const oscs = ctx.nodes.filter(n => n.kind === "oscillator");
  const motor = oscs.find(o => paths(o, ctx.destination).length > 0);
  const fc = motor ? motor.frequency.calls.map(c => c[1]) : [];
  ok(motor && motor.type === "sine" && Math.min(...fc) === 90 && Math.max(...fc) === 120, `the motor is a sine from 90 to 120 Hz (${fc})`);
  const wob = oscs.find(o => o !== motor);
  ok(wob && wob.out.some(g => g.out.includes(motor.frequency)), "a second oscillator wobbles the motor's frequency");
  ok(motor && Math.abs(motor.stops[0] - 10 - 1.52) < 1e-9, `blend lasts 1.5 s (${motor && motor.stops[0] - 10})`);
}
{
  const { s, ctx } = player();
  s.doorBell();
  const oscs = ctx.nodes.filter(n => n.kind === "oscillator");
  const fs = oscs.map(o => o.frequency.calls[0][1]).sort((a, b) => a - b);
  ok(oscs.length === 2 && oscs.every(o => o.type === "sine"), `the door bell is two sine partials (${oscs.length})`);
  ok(fs[0] === 1300 && fs[1] === 2600, `at 1.3 and 2.6 kHz (${fs})`);
  const longest = Math.max(...oscs.map(o => o.stops[0] - 10));
  ok(Math.abs(longest - 0.82) < 1e-9, `and it rings 0.8 s (${longest})`);
}
{
  // Five customers in one frame (a tab back from the background) ring once;
  // the next ring is allowed once the gap has passed.
  const { s, ctx } = player();
  const rings = () => ctx.nodes.filter(n => n.kind === "oscillator").length / 2;
  for (let i = 0; i < 5; i++) s.doorBell();
  ok(rings() === 1, `five arrivals at one instant ring the bell once (${rings()})`);
  ctx.currentTime += BELL_GAP_SECONDS - 0.01;
  s.doorBell();
  ok(rings() === 1, `and not again ${BELL_GAP_SECONDS - 0.01} s later (${rings()})`);
  ctx.currentTime += 0.02;
  s.doorBell();
  ok(rings() === 2, `but again once ${BELL_GAP_SECONDS} s have passed (${rings()})`);
  ok(BELL_GAP_SECONDS === 0.5, `the gap is 0.5 s (${BELL_GAP_SECONDS})`);
}
{
  const { s, ctx } = player();
  s.coin();
  const oscs = ctx.nodes.filter(n => n.kind === "oscillator");
  ok(oscs.length >= 2 && oscs.every(o => o.frequency.calls[0][1] >= 2000), `the coin is bright sine strikes (${oscs.map(o => o.frequency.calls[0][1])})`);
  const starts = [...new Set(oscs.map(o => o.starts[0]))];
  ok(starts.length === 2, `struck twice (${starts.length} start times)`);
}
{
  const { s, ctx } = player();
  s.dayEnd();
  const oscs = ctx.nodes.filter(n => n.kind === "oscillator").sort((a, b) => a.starts[0] - b.starts[0]);
  const fs = oscs.map(o => o.frequency.calls[0][1]);
  ok(oscs.length === 3 && fs[0] > fs[1] && fs[1] > fs[2], `day end is three falling notes (${fs})`);
  ok(oscs.every(o => o.type === "sine" || o.type === "triangle"), "soft waves, not square or sawtooth");
}

/* ---------- 4. the first gesture: resume() and the loop ---------- */
section("4. the first gesture resumes the context and starts the loop; the mute follows");
{
  const buf = { duration: MUSIC_LOOP_SECONDS + 0.05 };
  let loads = 0;
  const { s, ctx, box } = player({ ctxState: "suspended", unlock: false, loadMusic: async () => { loads++; return buf; } });
  ok(!s.musicPlaying, "nothing plays before the gesture");
  await s.unlock();
  ok(ctx.resumed === 1 && ctx.state === "running", `unlock() calls resume() on a suspended context (${ctx.resumed})`);
  const src = ctx.nodes.find(n => n.kind === "buffer" && n.buffer === buf);
  ok(!!src && s.musicPlaying, "and starts the loop");
  ok(src && src.loop === true && src.loopStart === 0 && Math.abs(src.loopEnd - MUSIC_LOOP_SECONDS) < 1e-9,
    `looping at 32 bars of 76 bpm, not at the file's padded end (${src && src.loopEnd})`);
  ok(src && paths(src, ctx.destination).length === 1 && s.musicGain === MUSIC_GAIN, `through the music bus at ${MUSIC_GAIN}`);
  ok(MUSIC_GAIN === 0.4, `the loop plays at 0.4, about -30 LUFS from a -22 LUFS file, under the cues (${MUSIC_GAIN})`);
  box.muted = true; s.refresh();
  ok(s.musicGain === 0, `mute takes the music to 0 (${s.musicGain})`);
  s.doorBell();
  ok(ctx.nodes.filter(n => n.kind === "oscillator").length === 0, "and the cues with it");
  box.muted = false; s.refresh();
  await flush();
  ok(s.musicGain === MUSIC_GAIN && loads === 1, `unmute brings it back without a second load (${s.musicGain}, ${loads} load)`);
}
{
  // Muted at the first gesture: the file is not even fetched until unmute.
  let loads = 0;
  const { s, box } = player({ muted: true, unlock: false, loadMusic: async () => { loads++; return { duration: 101 }; } });
  s.unlock();
  await flush();
  ok(loads === 0, `a muted shop does not fetch the loop (${loads})`);
  box.muted = false; s.refresh();
  await flush(); await flush();
  ok(loads === 1 && s.musicPlaying, `unmuting fetches and starts it (${loads})`);
}
{
  // A failed load is quiet, not an error, and not retried every render.
  let loads = 0;
  const { s } = player({ unlock: false, loadMusic: async () => { loads++; throw new Error("404"); } });
  s.unlock(); await flush(); await flush();
  s.refresh(); s.refresh(); await flush();
  ok(loads === 1 && !s.musicPlaying, `a failed load is tried once (${loads})`);
}

{
  // The gesture listeners stay until the context is running: a resume() that
  // was refused (iOS) is asked again on the next tap, and once it runs they go.
  const target = {
    on: new Map(),
    addEventListener(t, f, c) { this.on.set(t, f); },
    removeEventListener(t, f, c) { if (this.on.get(t) === f) this.on.delete(t); },
    fire(t) { const f = this.on.get(t); if (f) f(); },
  };
  const { s, ctx } = player({ ctxState: "suspended", unlock: false, refuse: 1 });
  s.attachUnlock(target);
  ok(target.on.size === 3, `listening for pointerdown, keydown and touchend (${[...target.on.keys()]})`);
  target.fire("pointerdown");
  await flush(); await flush();
  ok(ctx.resumed === 1 && ctx.state === "suspended" && target.on.size === 3,
    `a refused resume() leaves the listeners in place (${ctx.resumed} resume, ${ctx.state}, ${target.on.size} listeners)`);
  target.fire("touchend");
  await flush(); await flush();
  ok(ctx.resumed === 2 && ctx.state === "running" && target.on.size === 0,
    `the next tap asks again, and once running the listeners are gone (${ctx.resumed} resumes, ${ctx.state}, ${target.on.size} listeners)`);
}

/* ---------- 5. the sim says when someone comes in ---------- */
section("5. the sim's arrive event");
{
  const state = freshState(CONTENT);
  const events = [];
  const sim = createSim({ content: CONTENT, rng: makeRng(7), state, notify: e => events.push(e) });
  let pushes = 0;
  const push = state.queue.push.bind(state.queue);
  state.queue.push = (...a) => { pushes++; return push(...a); };
  sim.advance(40000);
  const arrive = events.filter(e => e.type === "arrive").length;
  ok(arrive > 0 && arrive === pushes, `one arrive per customer at the door in 40 s (${arrive} arrive, ${pushes} joined the line)`);
  state.shiftRunning = false;
  const before = events.length;
  sim.advance(20000);
  ok(events.slice(before).every(e => e.type !== "arrive"), "and none while the shop is closed");
}

/* ---------- 6. the café loop as a file ---------- */
section("6. audio/music/cafe-loop.mp3");
{
  const dir = join(here, "..", "audio", "music");
  const file = join(dir, "cafe-loop.mp3");
  ok(existsSync(file), "the loop exists");
  const bytes = existsSync(file) ? readFileSync(file) : Buffer.alloc(0);
  const id3 = bytes.slice(0, 3).toString("latin1") === "ID3";
  const sync = bytes.length > 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  ok(id3 || sync, "and is an MP3 (an ID3 tag or a frame sync first)");
  const levels = JSON.parse(readFileSync(join(dir, "levels.json"), "utf8"))["cafe-loop.mp3"];
  const sha = createHash("sha256").update(bytes).digest("hex");
  ok(levels.mp3_sha256 === sha, `levels.json describes these bytes (hash ${sha.slice(0, 12)} against ${String(levels.mp3_sha256).slice(0, 12)})`);
  ok(levels.mp3_lufs >= -23 && levels.mp3_lufs <= -21, `-22 ± 1 LUFS integrated (${levels.mp3_lufs})`);
  ok(levels.mp3_true_peak_dbtp <= -1, `true peak at or below -1 dBTP (${levels.mp3_true_peak_dbtp})`);
  ok(Math.abs(levels.seconds - MUSIC_LOOP_SECONDS) < 0.001, `the loop is 32 bars at 76 bpm to the millisecond (${levels.seconds} s)`);
  ok(levels.join_step <= levels.step_p99, `the join is a step no bigger than the music's own (${levels.join_step} against p99 ${levels.step_p99})`);
  const ff = spawnSync("ffmpeg", ["-nostats", "-hide_banner", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  if (ff.error) {
    process.stdout.write("  (no ffmpeg on PATH: the level is levels.json's, held to the file by its hash)\n");
  } else {
    const tail = ff.stderr.slice(ff.stderr.lastIndexOf("Summary:"));
    const I = Number((tail.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1]);
    const TP = Number((tail.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1]);
    ok(Math.abs(I - levels.mp3_lufs) <= 0.2 && I >= -23 && I <= -21, `ffmpeg measures the file at ${I} LUFS`);
    ok(TP <= -1, `and its true peak at ${TP} dBTP`);
  }
}

process.stdout.write(`\n${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  for (const f of failures) process.stdout.write(`  FAIL  ${f}\n`);
  process.exit(1);
}
