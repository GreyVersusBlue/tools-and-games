// audio.mjs: Orbital's sound (AU10), plain Node, no browser.
//
//   node Projects/orbital/test/audio.mjs
//
// Exits non-zero on any failure (#13). js/audio.js is handed a fake
// AudioContext that records every node it makes and every value it sets, so
// these assertions read the graph the module built and not a copy of its maths
// (#34). The page half is in test/browser.mjs: the real flights that call the
// win, crash and lost-to-space cues, the mute surviving a reload, and the game
// starting with no Web Audio or no storage. Levels (peaks and loudness) are
// tools/render-cues.mjs's.

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const JS = path.join(HERE, "..", "js");
const require = createRequire(import.meta.url);
require(path.join(JS, "physics.js"));
require(path.join(JS, "audio.js"));
const P = globalThis.OrbitalPhysics, S = globalThis.OrbitalSound;
const { repair, makeSlot, loadProgress } = await import(pathToFileURL(path.join(JS, "save.js")).href);

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => {
  if (cond) { pass++; console.log("  ok   " + what); }
  else { fail++; console.error("  FAIL " + what + (detail ? "  " + detail : "")); }
};

/* ------------------------------------------------------------ the fake */
function param(v = 0) {
  const p = { value: v, calls: [] };
  for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime", "cancelScheduledValues"])
    p[m] = (...args) => { p.calls.push([m, ...args]); if (m !== "cancelScheduledValues") p.value = args[0]; return p; };
  return p;
}
function fakeContext({ refuseResume = false } = {}) {
  const nodes = [];
  const node = (kind, extra = {}) => {
    const n = { kind, out: [], connect(d) { n.out.push(d); return d; }, ...extra };
    nodes.push(n); return n;
  };
  const ctx = {
    state: "suspended", currentTime: 0, sampleRate: 8000, resumed: 0, nodes,
    destination: { kind: "destination" },
    resume() { ctx.resumed++; if (!refuseResume) ctx.state = "running"; return Promise.resolve(); },
    createGain: () => node("gain", { gain: param(1) }),
    createBiquadFilter: () => node("filter", { type: "lowpass", frequency: param(350), Q: param(1) }),
    createOscillator: () => node("osc", { type: "sine", frequency: param(440), started: null, stopped: null,
      start(t = 0) { this.started = t; }, stop(t = 0) { this.stopped = t; } }),
    createBufferSource: () => node("source", { buffer: null, loop: false, started: null, stopped: null,
      start(t = 0) { this.started = t; }, stop(t = 0) { this.stopped = t; } }),
    createBuffer: (ch, len, rate) => ({ duration: len / rate, getChannelData: () => new Float32Array(len) }),
  };
  return ctx;
}
// The sound the page would make: a fake context, made when (and only when) asked.
function made(opts = {}, ctxOpts = {}) {
  const log = { ctx: null, made: 0 };
  const a = S.create({ ...opts, makeContext: () => { log.made++; log.ctx = fakeContext(ctxOpts); return log.ctx; } });
  return { a, log };
}
const master = ctx => ctx.nodes.find(n => n.kind === "gain" && n.out.includes(ctx.destination));
// What a cue built, as a comparable string: the node kinds, types and the
// frequencies and gains it set, in order.
const shape = (ctx, from) => ctx.nodes.slice(from).map(n => {
  const bits = [n.kind, n.type || ""];
  for (const k of ["frequency", "gain"]) if (n[k] && n[k].calls) bits.push(k + ":" + n[k].calls.map(c => c.slice(0, 3).join("/")).join(","));
  if (n.started != null) bits.push("t" + n.started.toFixed(3) + "-" + (n.stopped == null ? "" : n.stopped.toFixed(3)));
  return bits.join(" ");
}).join("|");

/* ------------------------------------------------ the pitch of the tone */
console.log("The tone's pitch");
{
  const hz = d => S.toneHzFor(d);
  ok(Math.abs(hz(0) - 440) < 1e-9, "at the surface it is 440 Hz", String(hz(0)));
  ok(Math.abs(hz(360) - 110) < 1e-9 && hz(5000) === hz(360), "from 360 px out it stays at 110 Hz", `${hz(360)} ${hz(5000)}`);
  let mono = true;
  for (let d = 0; d < 360; d += 3) if (!(hz(d) > hz(d + 3))) mono = false;
  ok(mono, "and falls with every step further out: closer is higher");
  ok(Math.abs(Math.log2(hz(180) / hz(360)) - 1) < 1e-9, "a straight line in octaves (halfway is 220 Hz)", String(hz(180)));
}

/* -------------------------------------- the tone follows the flight */
console.log("Two wells, sampled every step");
{
  // Corridor's two planets, and a shot that threads between them without a crash
  const level = {
    start: { x: 110, y: 320 }, goal: { x: 890, y: 320, r: 40 },
    bodies: [{ type: "planet", x: 500, y: 150, r: 60, mass: 70 }, { type: "planet", x: 500, y: 500, r: 60, mass: 70 }],
  };
  const { a, log } = made();
  a.unlock();
  const t0 = log.ctx.nodes.length;
  // a launch that bends: low and off-axis, past the first well and across the field
  const st = { x: 110, y: 320, vx: 300, vy: -70, t: 0, lock: 0 };
  const samples = [];
  let outcome = null;
  for (let step = 0; step < 900 && !outcome; step++) {
    for (let s = 0; s < P.SUBSTEPS && !outcome; s++) outcome = P.substep(st, level);
    a.gravity(level, st);
    const tone = log.ctx.nodes.slice(t0).find(n => n.kind === "osc" && n.frequency.calls.some(c => c[0] === "setTargetAtTime"));
    const d = Math.min(...level.bodies.map(b => Math.max(Math.hypot(b.x - st.x, b.y - st.y) - b.r, 0)));
    const lastHz = tone.frequency.calls.filter(c => c[0] === "setTargetAtTime").pop()[1];
    samples.push({ d, hz: lastHz });
  }
  ok(samples.length > 60, "the flight gave a run of samples", `${samples.length}, ${outcome}`);
  ok(samples.every(s => Math.abs(s.hz - S.toneHzFor(s.d)) < 1e-9), "each step's tone is toneHzFor(the distance to the nearest well)");
  const byDist = samples.slice().sort((p, q) => p.d - q.d);
  let order = true;
  for (let i = 1; i < byDist.length; i++) if (byDist[i].hz > byDist[i - 1].hz + 1e-9) order = false;
  ok(order, "so over the flight, the nearer the well the higher the pitch");
  const spread = new Set(samples.map(s => s.hz.toFixed(2))).size;
  const lo = Math.min(...samples.map(s => s.d)), hi = Math.max(...samples.map(s => s.d));
  ok(spread > 40 && hi - lo > 150, "and it moves: many different pitches over a range of distances", `${spread} pitches, ${lo.toFixed(0)} to ${hi.toFixed(0)} px`);
  // it is the nearer of the two wells that counts: past the midline the other one does
  const nearTop = S.wellDistance(level, { x: 500, y: 260, t: 0 });   // 110 from one centre, 240 from the other
  const nearBot = S.wellDistance(level, { x: 500, y: 420, t: 0 });   // 270 and 80
  ok(Math.abs(nearTop - 50) < 1e-9, "wellDistance takes the nearer well, and measures to its surface (top)", String(nearTop));
  ok(Math.abs(nearBot - 20) < 1e-9, "and the other one when that is nearer (bottom)", String(nearBot));
  // the graph: a sine and a fifth, through a lowpass, at -30 dB
  const oscs = log.ctx.nodes.slice(t0).filter(n => n.kind === "osc" && n.frequency.calls.some(c => c[0] === "setTargetAtTime"));
  ok(oscs.length === 2 && oscs.every(o => o.type === "sine"), "the tone is two sines");
  const [fa, fb] = oscs.map(o => o.frequency.calls.filter(c => c[0] === "setTargetAtTime").pop()[1]);
  ok(Math.abs(fb / fa - 1.5) < 1e-9, "a fifth apart", `${fa} ${fb}`);
  let gn = null;
  for (const o of oscs) { // follow the chain osc -> gain -> lowpass -> gain -> master
    let n = o.out[0]; n = n.out[0];
    ok(n.kind === "filter" && n.type === "lowpass", "each goes through a lowpass");
    gn = n.out[0];
  }
  const target = gn.gain.calls.filter(c => c[0] === "setTargetAtTime").pop()[1];
  ok(Math.abs(20 * Math.log10(target) - -30) < 1e-9, "whose gain is -30 dB", String(target));
  ok(gn.out.includes(master(log.ctx)), "into the one master gain");
  a.gravityEnd();
  ok(gn.gain.calls.filter(c => c[0] === "setTargetAtTime").pop()[1] === 0, "and it fades to nothing when the flight ends");
  // a level with no well is silent
  const { a: b, log: l2 } = made(); b.unlock();
  b.gravity({ bodies: [{ type: "repulse", x: 500, y: 300, r: 30, mass: -48 }] }, { x: 400, y: 300, t: 0 });
  ok(!b.probe.toneOn, "a level with only a repulsor has no tone");
}

/* ---------------------------------- the pad makes room for the tone */
console.log("The pad and the tone");
{
  const { a, log } = made(); a.unlock();
  const bus = log.ctx.nodes.find(n => n.kind === "gain" && n.gain.calls.some(c => c[0] === "linearRampToValueAtTime"));
  const hp = log.ctx.nodes.find(n => n.kind === "filter" && n.out.includes(bus));
  ok(hp && hp.type === "highpass" && hp.frequency.value >= 250 && hp.frequency.value <= 320,
    "the pad is high-passed at 250 to 320 Hz, clear of the tone's low octave", hp && `${hp.type} ${hp.frequency.value}`);
  const last = () => bus.gain.calls.filter(c => c[0] === "setTargetAtTime").pop();
  ok(!last(), "the pad is at its level with no tone");
  a.setTone(220); a.setTone(230); a.setTone(240);
  ok(last() && Math.abs(last()[1] - S.PAD_GAIN * 0.5) < 1e-9, "while the tone sounds the pad ducks 6 dB", String(last() && last()[1]));
  ok(bus.gain.calls.filter(c => c[0] === "setTargetAtTime").length === 1, "once, not on every frame");
  a.gravityEnd();
  ok(Math.abs(last()[1] - S.PAD_GAIN) < 1e-9, "and is restored when the flight ends", String(last()[1]));
}

/* ---------------------------------------------- the cues are different */
console.log("The cues");
{
  const sig = {};
  for (const id of ["launch", "win", "crash", "lost"]) {
    const { a, log } = made(); a.unlock();
    const from = log.ctx.nodes.length;
    a.cue(id);
    sig[id] = shape(log.ctx, from);
    ok(log.ctx.nodes.length > from, `the ${id} cue builds a sound`);
    ok(log.ctx.nodes.slice(from).some(n => n.out.includes(master(log.ctx))), `and plays it through the master gain (${id})`);
  }
  ok(new Set(Object.values(sig)).size === 4, "launch, win, crash and lost are four different graphs");
  const lens = Object.fromEntries(Object.entries(sig).map(([k, v]) => [k, v]));
  ok(lens.win !== lens.crash && lens.crash !== lens.lost && lens.win !== lens.lost, "win, crash and lost-to-space are three different graphs");
  const { a, log } = made(); a.unlock();
  const n0 = log.ctx.nodes.length;
  a.cue("nonsense");
  ok(log.ctx.nodes.length === n0 && a.probe.cues.at(-1) === "nonsense", "an unknown cue id plays nothing");
}

/* ------------------------------------------------------- the aim tick */
console.log("The aim tick");
{
  const { a, log } = made(); a.unlock();
  const count = () => log.ctx.nodes.filter(n => n.kind === "osc" && n.type === "sine" && n.stopped != null && n.stopped - n.started < 0.05).length;
  let n = 0;
  for (let i = 0; i < 100; i++) { log.ctx.currentTime = i * 0.01; a.tick(0.5); }   // 100 requests over 1 s
  n = count();
  ok(n >= 8 && n <= 17, "a hundred requests in a second make at most 16 ticks", String(n));
  ok(a.probe.ticks === 100 && a.probe.blocked === 100 - n, "and the rest are counted as capped", `${a.probe.ticks} ${a.probe.blocked}`);
  const f = p => { const { a: x, log: l } = made(); x.unlock(); x.tick(p); return l.ctx.nodes.find(q => q.kind === "osc" && q.stopped - q.started < 0.05).frequency.value; };
  ok(f(1) > f(0), "a harder pull ticks higher", `${f(0)} ${f(1)}`);
}

/* ---------------------------------------------- gesture, mute, failure */
console.log("The first gesture, the mute, and what is missing");
{
  const { a, log } = made();
  a.cue("win"); a.tick(1); a.gravity({ bodies: [{ type: "planet", x: 1, y: 1, r: 1, mass: 5 }] }, { x: 9, y: 9, t: 0 }); a.setMuted(false);
  ok(log.made === 0, "no context is made by a cue, a tick or the tone before a gesture");
  const handlers = {};
  const target = { addEventListener: (e, h) => { handlers[e] = h; }, removeEventListener: (e, h) => { if (handlers[e] === h) delete handlers[e]; } };
  a.wireGesture(target);
  ok(["pointerdown", "keydown", "touchend"].every(e => handlers[e]), "pointer, key and touch listeners are wired");
  handlers.pointerdown();
  ok(log.made === 1 && log.ctx.resumed === 1, "the first press makes the context and resumes it", `${log.made} ${log.ctx.resumed}`);
  ok(Object.keys(handlers).length === 0, "and once it runs the listeners come off");
  const pad = log.ctx.nodes.filter(n => n.kind === "osc");
  ok(pad.length === 4 * S.PAD_NOTES.length, "the pad starts with it: per voice a sine, two glass partials and a slow LFO", String(pad.length));
  // C Lydian: C D E F# G A B. Pitch class of each pad note, from its frequency.
  const LYD = new Set([0, 2, 4, 6, 7, 9, 11]);
  const pcs = S.PAD_NOTES.map(([hz]) => Math.round(12 * Math.log2(hz / 261.6256) ) % 12).map(n => (n + 12) % 12);
  ok(pcs.every(n => LYD.has(n)) && pcs.includes(6), "every note of the pad is in C Lydian, with the raised fourth (F#) in it", pcs.join(" "));
  ok([...new Set(pcs)].sort((x, y) => x - y).join(" ") === "0 2 4 6 7 11", "the bed is C, D, E, F#, G and B (a Lydian bed with the fifth and the colour note)", pcs.join(" "));
  ok(S.PAD_NOTES.every(([, , per]) => per >= 15) && new Set(S.PAD_NOTES.map(n => n[2])).size === S.PAD_NOTES.length,
    "and each swells on its own period of 15 s or more: nothing in time, nothing beating");
  const lfos = pad.filter(o => o.frequency.value < 0.1);
  ok(lfos.length === S.PAD_NOTES.length && lfos.every(o => 1 / o.frequency.value >= 15), "the LFOs in the graph are those slow ones", lfos.map(o => (1 / o.frequency.value).toFixed(0)).join(" "));
  ok(pad.filter(o => o.frequency.value >= 20).every(o => o.type === "sine"), "all of it sines");
}
{
  const { a, log } = made({}, { refuseResume: true });
  const handlers = {};
  const target = { addEventListener: (e, h) => { handlers[e] = h; }, removeEventListener: (e, h) => { if (handlers[e] === h) delete handlers[e]; } };
  a.wireGesture(target); handlers.keydown(); handlers.keydown();
  ok(log.ctx.resumed === 2 && Object.keys(handlers).length === 3, "a resume() the browser refused is asked again on the next press");
}
{
  const { a, log } = made({ muted: true }); a.unlock();
  ok(master(log.ctx).gain.value === 0, "a game that starts muted has the master at 0");
  const n0 = log.ctx.nodes.length;
  a.cue("win"); a.tick(1);
  ok(log.ctx.nodes.length === n0, "and a muted cue builds nothing");
  a.setMuted(false);
  ok(master(log.ctx).gain.calls.at(-1)[1] === 1, "unmuting takes the master back to 1");
  a.setMuted(true);
  ok(master(log.ctx).gain.calls.at(-1)[1] === 0 && a.muted(), "and muting takes it to 0");
}
{
  let threw = false;
  const a = S.create({ makeContext: () => { throw new Error("no AudioContext"); } });
  const old = console.warn; console.warn = () => {};
  try {
    a.unlock(); a.cue("win"); a.cue("crash"); a.tick(1); a.gravity({ bodies: [] }, { x: 0, y: 0, t: 0 }); a.gravityEnd(); a.setMuted(true); a.setMuted(false);
  } catch (e) { threw = true; }
  console.warn = old;
  ok(!threw && !a.available(), "with no Web Audio nothing throws and the game is silent");
  const handlers = { pointerdown: 1 };
  a.wireGesture({ addEventListener() {}, removeEventListener(e) { delete handlers[e]; } });
  let threw2 = false;
  const w = console.warn; console.warn = () => {};
  try { S.create({ makeContext: () => ({ createGain() { throw new Error("broken"); } }) }).unlock(); } catch (e) { threw2 = true; }
  console.warn = w;
  ok(!threw2, "and a context that breaks half way does not throw either");
  // an audio node that throws mid-cue must not reach the flight
  const { a: c, log } = made(); c.unlock();
  log.ctx.createOscillator = () => { throw new Error("out of nodes"); };
  let threw3 = false;
  try { c.cue("win"); c.tick(1); c.setTone(300); } catch (e) { threw3 = true; }
  ok(!threw3, "a node that throws inside a cue does not reach the caller");
}

/* ------------------------------------------------ the mute in the save */
console.log("The mute is a field in the save");
{
  const st = () => { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
  ok(JSON.stringify(repair({ "basics#0": 2, muted: true })) === '{"basics#0":2,"muted":true}', "repair keeps muted: true beside the levels");
  ok(JSON.stringify(repair({ "basics#0": 2, muted: false })) === '{"basics#0":2}', "and drops false (sound on is the default)");
  ok(JSON.stringify(repair({ muted: "true" })) === "{}" && JSON.stringify(repair({ muted: 1 })) === "{}", "and anything that is not the boolean true");
  ok(JSON.stringify(repair({ "basics#0": 2 })) === '{"basics#0":2}', "a save from before the switch comes out as it went in");
  ok(JSON.stringify(repair({ "basics#0": 0, "x": "y", "basics#1": 2.7, muted: true })) === '{"basics#1":2,"muted":true}', "the level keys are repaired as before");
  const s = st(), slot = makeSlot({ storage: s });
  slot.save({ "basics#0": 1, muted: true });
  ok(s.m.get("orbital_progress_v2") === '{"basics#0":1,"muted":true,"__v":2}', "it is written into the existing key, never a new one", s.m.get("orbital_progress_v2"));
  ok(JSON.stringify(loadProgress(makeSlot({ storage: s }), s)) === '{"basics#0":1,"muted":true}', "and read back by the next load");
  slot.save({ muted: true });
  ok(JSON.stringify(loadProgress(makeSlot({ storage: s }), s)) === '{"muted":true}', "a save with nothing but the switch loads");
}

console.log(`\n${pass} ok, ${fail} failed`);
process.exit(fail ? 1 : 0);
