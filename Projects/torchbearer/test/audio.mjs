// audio.mjs: Torchbearer's sound (AU11), plain Node, no browser.
//
//   node Projects/torchbearer/test/audio.mjs
//
// Exits non-zero on any failure (#13). js/audio.js is handed a fake AudioContext
// that records every node it makes and every value it sets, so these assertions
// read the graph the module built and not a copy of its maths (#34). The page
// half is test/sound-browser.mjs: the real rollSeal and gotoScene calling the
// module, the mute button surviving a reload, and the game starting with no Web
// Audio or no storage. Levels (peaks) are tools/render-cues.mjs's.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const JS = path.join(HERE, "..", "js");
const A = await import(pathToFileURL(path.join(JS, "audio.js")).href);
const { SAVE_KEY } = await import(pathToFileURL(path.join(JS, "save.js")).href);
const html = fs.readFileSync(path.join(HERE, "..", "..", "torchbearer.html"), "utf8");

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => {
  if (cond) { pass++; console.log("  ok   " + what); }
  else { fail++; console.error("  FAIL " + what + (detail ? "  " + detail : "")); }
};
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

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
    createOscillator: () => node("osc", { type: "sine", frequency: param(440), detune: param(0), started: null, stopped: null,
      start(t = 0) { this.started = t; }, stop(t = 0) { this.stopped = t; } }),
    createBufferSource: () => node("source", { buffer: null, loop: false, started: null, stopped: null, offset: 0,
      start(t = 0, off = 0) { this.started = t; this.offset = off; }, stop(t = 0) { this.stopped = t; } }),
    createBuffer: (ch, len, rate) => ({ duration: len / rate, getChannelData: () => new Float32Array(len) }),
  };
  return ctx;
}
const memStorage = (seed = {}) => { const m = { ...seed }; return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
/** A sound over a fake context made only when asked; `log.made` counts the makes. */
function made(opts = {}, ctxOpts = {}) {
  const log = { ctx: null, made: 0 };
  const s = A.createSound({ makeContext: () => { log.made++; log.ctx = fakeContext(ctxOpts); return log.ctx; }, storage: () => null, ...opts });
  return { s, log };
}
const since = (ctx, n) => ctx.nodes.slice(n);
const oscs = nodes => nodes.filter(n => n.kind === "osc");
const sources = nodes => nodes.filter(n => n.kind === "source");
const hz = o => o.frequency.value;

/* ---------------------------------------------------------- the cue ids */
console.log("cue ids");
{
  const ids = [[12, 3], [12, 2], [12, 1], [12, 0], [20, 3], [1, 0]].map(([d, g]) => A.rollCueId(d, g));
  eq(ids, ["crit", "success", "failure", "fumble", "nat20", "nat1"], "each degree and both naturals have their own id");
  eq(new Set(ids).size, 6, "six distinct cue ids");
  eq([...A.CUE_IDS].sort(), [...ids].sort(), "CUE_IDS lists exactly those six");
  eq(A.rollCueId(20, 1), "nat20", "a natural 20 is nat20 whatever its degree");
  eq(A.rollCueId(1, 2), "nat1", "a natural 1 is nat1 whatever its degree");
  eq(A.rollCueId(10, undefined), null, "no degree and no natural is no cue");
  eq(A.rollCueId(10, 7), null, "a degree out of range is no cue");
}

/* -------------------------------------------- lazy, and the first gesture */
console.log("the first gesture");
{
  const { s, log } = made();
  eq(log.made, 0, "creating the module makes no AudioContext");
  s.roll(12, 2); s.page();
  eq(log.made, 0, "a roll or a page turn before any gesture makes none either");
  eq(s.probe.cues, ["success", "page"], "...but the cues are still asked for, in order");
  s.unlock();
  eq(log.made, 1, "unlock makes the context");
  eq(log.ctx.resumed, 1, "and calls resume() on it");
  s.unlock();
  eq(log.made, 1, "a second unlock makes no second context");
  eq(log.ctx.nodes.filter(n => n.kind === "gain" && n.out.includes(log.ctx.destination)).length, 1, "one master gain goes to the destination");
}
{
  const listeners = {};
  const target = { addEventListener: (e, f) => { (listeners[e] ||= new Set()).add(f); }, removeEventListener: (e, f) => listeners[e] && listeners[e].delete(f) };
  const { s, log } = made({}, { refuseResume: true });
  s.wireGesture(target);
  eq(Object.keys(listeners).sort(), ["keydown", "pointerdown", "touchend"], "wireGesture listens for a press, a key and a touch");
  eq(log.made, 0, "...and makes nothing yet");
  [...listeners.pointerdown][0]();
  ok(log.made === 1 && log.ctx.resumed === 1, "a press makes the context and resumes it");
  ok(listeners.pointerdown.size === 1, "a context that stayed suspended keeps the listeners, so the next tap asks again");
  log.ctx.state = "running";
  [...listeners.pointerdown][0]();
  ok(listeners.pointerdown.size === 0 && listeners.keydown.size === 0 && listeners.touchend.size === 0, "once it runs the listeners come off");
}

/* ------------------------------------------------------- a roll's sound */
console.log("a roll, by the graph");
function rollGraph(d20, deg) {
  const { s, log } = made(); s.unlock();
  const n0 = log.ctx.nodes.length;
  const id = s.roll(d20, deg);
  const ns = since(log.ctx, n0);
  return { id, ns, ctx: log.ctx, s };
}
{
  const g = rollGraph(12, 2);
  const clicks = sources(g.ns).filter(n => n.stopped - n.started <= 0.04);
  eq(clicks.length, 14, "the rattle is 14 noise clicks");
  const t0 = Math.min(...clicks.map(n => n.started)), t1 = Math.max(...clicks.map(n => n.started));
  ok(t1 - t0 <= 0.4 && t1 - t0 > 0.25, "...spread over the 400 ms", `from ${t0} to ${t1}`);
  const gaps = clicks.map(n => n.started).sort((a, b) => a - b).map((t, i, a) => a[i + 1] - t).slice(0, -1);
  ok(gaps[0] < gaps[gaps.length - 1], "...with the gaps growing as the die settles", `${gaps[0]} then ${gaps[gaps.length - 1]}`);
  ok(oscs(g.ns).every(o => o.started >= t0 + A.RATTLE_SECS - 1e-9), "no tone starts before the rattle ends: the sting follows it");
}
{
  const first = (d, dg) => { const ns = oscs(rollGraph(d, dg).ns).sort((a, b) => a.started - b.started); return ns; };
  // crit: three rising notes, one every 85 ms
  const crit = first(12, 3).filter(o => o.type === "sine" && [1046.5, 1318.51, 1567.98].includes(+hz(o).toFixed(2)));
  eq(crit.map(o => +hz(o).toFixed(2)), [1046.5, 1318.51, 1567.98], "crit sounds a rising triad (C6 E6 G6)");
  ok(crit[1].started > crit[0].started && crit[2].started > crit[1].started, "...one note after another");
  const succ = first(12, 2).filter(o => [783.99, 1046.5].includes(+hz(o).toFixed(2)));
  eq(succ.map(o => +hz(o).toFixed(2)), [783.99, 1046.5], "success sounds two notes, the second higher (G5 C6)");
  const fail = oscs(rollGraph(12, 1).ns).filter(o => hz(o) > 500 && hz(o) < 700);
  eq(fail.length, 1, "failure is one soft note...");
  // (the fake's .value follows the last call, so the start is read from the first call)
  const slides = o => { const a = o.frequency.calls.find(c => c[0] === "setValueAtTime"), b = o.frequency.calls.find(c => c[0] === "exponentialRampToValueAtTime"); return !!(a && b && b[1] < a[1]); };
  ok(slides(fail[0]), "...sliding down");
  const fum = rollGraph(12, 0).ns;
  const thud = oscs(fum).find(o => hz(o) <= 120 && o.frequency.calls.some(c => c[0] === "exponentialRampToValueAtTime" && c[1] < 40));
  ok(!!thud, "fumble has a low thud (a sine falling below 40 Hz)");
  const tri = oscs(fum).filter(o => o.type === "triangle");
  eq(tri.length, 2, "...and a fall on two triangles");
  ok(tri[0].detune.value !== tri[1].detune.value, "...detuned from each other", `${tri[0].detune.value} vs ${tri[1].detune.value}`);
  ok(tri.every(slides), "...both sliding down");
  // the six differ
  const sig = (d, dg) => JSON.stringify(rollGraph(d, dg).ns.map(o => [o.kind, o.type, o.kind === "osc" ? +hz(o).toFixed(1) : 0, o.detune ? o.detune.value : 0]));
  eq(new Set([sig(12, 3), sig(12, 2), sig(12, 1), sig(12, 0), sig(20, 3), sig(1, 0)]).size, 6, "the six cues build six different graphs");
  // naturals add to their degree's sting
  const n20 = rollGraph(20, 3).ns, c20 = rollGraph(12, 3).ns;
  ok(oscs(n20).length > oscs(c20).length, "a natural 20 adds a bell to the crit sting");
  ok(oscs(n20).some(o => Math.abs(hz(o) - 1318.51 * 2.76) < 0.5), "...a bell's inharmonic partial (2.76 times E6) is in it");
  ok(!oscs(c20).some(o => Math.abs(hz(o) - 1318.51 * 8.93) < 1), "...and a plain crit has no bell partial");
  const n1 = rollGraph(1, 0).ns, f0 = rollGraph(12, 0).ns;
  const hp = ns => ns.filter(n => n.kind === "filter" && n.type === "highpass");
  eq(hp(n1).length, 1, "a natural 1 adds a crack (a highpassed noise snap)");
  eq(hp(f0).length, 0, "...a plain fumble has none");
  eq(sources(n1).length, sources(f0).length + 1, "...one more noise source than the fumble");
}

/* -------------------------------------------------- bursts, and the mute */
console.log("a burst of rolls");
{
  const { s, log } = made(); s.unlock();
  const starts = [];
  for (let i = 0; i < 6; i++) { const n0 = log.ctx.nodes.length; s.roll(12, 2); const cl = sources(since(log.ctx, n0)); starts.push(cl.length ? Math.min(...cl.map(n => n.started)) : null); }
  const heard = starts.filter(x => x !== null);
  ok(heard.length >= 3 && heard.length < 6, "six rolls at once: some sounded, the tail dropped", JSON.stringify(starts));
  ok(heard.every((t, i) => i === 0 || t - heard[i - 1] >= 0.449), "...the sounded ones at least 0.45 s apart");
  ok(s.probe.dropped === 6 - heard.length, "...and the drops are counted");
  eq(s.probe.cues.length, 6, "all six were still asked for");
  log.ctx.currentTime = 10;
  const n0 = log.ctx.nodes.length; s.roll(12, 2);
  ok(sources(since(log.ctx, n0)).length > 0, "a roll after the queue has drained sounds again");
}
console.log("a context that is not running");
{
  const { s, log } = made(); s.unlock();
  log.ctx.state = "suspended"; log.ctx.currentTime = 0;
  const starts = [];
  for (let i = 0; i < 6; i++) { const n0 = log.ctx.nodes.length; s.roll(12, 2); const cl = sources(since(log.ctx, n0)); starts.push(cl.length ? Math.min(...cl.map(n => n.started)) : null); }
  ok(starts.every(t => t === starts[0] && t !== null), "on a suspended context every roll is placed at the clock, none pushed out or dropped", JSON.stringify(starts));
  eq(s.probe.dropped, 0, "...and none counted as dropped");
  log.ctx.state = "running";
  const n0 = log.ctx.nodes.length; s.roll(12, 2);
  ok(Math.min(...sources(since(log.ctx, n0)).map(n => n.started)) < 0.5, "when it runs again the first roll is held at most one gap (0.45 s) behind the last, not six");
  log.ctx.currentTime = 0;
  s.roll(12, 2); s.roll(12, 2); log.ctx.currentTime = -5;   // a clock that jumped back
  const n1 = log.ctx.nodes.length; s.roll(12, 2);
  ok(Math.min(...sources(since(log.ctx, n1)).map(n => n.started)) < -4.9, "a clock that jumps back starts the spacing again");
}
console.log("the mute");
{
  const st = memStorage();
  const { s, log } = made({ storage: () => st }); s.unlock();
  eq(s.muted(), false, "sound starts on (D2)");
  s.setMuted(true);
  eq(st.m[A.SOUND_KEY], "off", "muting writes the new key");
  eq(Object.keys(st.m), ["torchbearer-sound"], "...and nothing else");
  const master = log.ctx.nodes.find(n => n.kind === "gain" && n.out.includes(log.ctx.destination));
  ok(master.gain.calls.some(c => c[0] === "setTargetAtTime" && c[1] === 0), "the master gain goes to 0");
  const n0 = log.ctx.nodes.length;
  s.roll(20, 3); s.page();
  eq(log.ctx.nodes.length, n0, "a muted roll and page turn make no nodes");
  eq(s.probe.cues.slice(-2), ["nat20", "page"], "...though the cues are still asked for");
  const again = A.createSound({ makeContext: () => fakeContext(), storage: () => st });
  eq(again.muted(), true, "a new module over the same storage starts muted");
  const again2 = made({ storage: () => st }); again2.s.unlock();
  const m2 = again2.log.ctx.nodes.find(n => n.kind === "gain" && n.out.includes(again2.log.ctx.destination));
  eq(m2.gain.value, 0, "...and its master gain starts at 0");
  s.setMuted(false);
  eq(st.m, {}, "unmuting removes the key");
  eq(master.gain.calls.at(-1).slice(0, 2), ["setTargetAtTime", 1], "...and the master gain goes back to 1");
  s.roll(12, 2);
  ok(log.ctx.nodes.length > n0, "an unmuted roll sounds again");
  eq(A.SOUND_KEY, "torchbearer-sound", "the key is torchbearer-sound");
  ok(A.SOUND_KEY !== SAVE_KEY && SAVE_KEY === "torchbearer-save", "...and the save's key is untouched (#36)");
}

/* ---------------------------------------- blocked storage, no Web Audio */
console.log("blocked storage and no Web Audio");
{
  const boom = () => { throw new Error("SecurityError"); };
  let s;
  try { s = A.createSound({ makeContext: () => fakeContext(), storage: boom }); ok(true, "storage that throws on access does not stop createSound"); }
  catch (e) { ok(false, "storage that throws on access does not stop createSound", String(e)); }
  eq(s.muted(), false, "...and reads as not muted");
  let threw = false;
  try { s.setMuted(true); } catch (e) { threw = true; }
  ok(!threw && s.muted() === true, "muting with blocked storage still mutes, for this visit");
  eq(s.probe.saveFailed, 1, "...and counts the write that failed");
  const blocked = { getItem: boom, setItem: boom, removeItem: boom };
  const t = A.createSound({ makeContext: () => fakeContext(), storage: () => blocked });
  eq(t.muted(), false, "getItem that throws reads as not muted");
  threw = false; try { t.setMuted(true); t.setMuted(false); } catch (e) { threw = true; }
  ok(!threw, "setItem and removeItem that throw are swallowed");
  eq(A.readMuted(() => ({ getItem: () => "off" })), true, "readMuted sees the key");
  eq(A.readMuted(() => ({ getItem: () => null })), false, "...and its absence");
  eq(A.readMuted(undefined), false, "...and no storage at all");
}
{
  const warn = console.warn; console.warn = () => {};
  try {
    const none = A.createSound({ makeContext: () => { throw new Error("no AudioContext"); }, storage: () => memStorage() });
    let threw = false;
    try { none.unlock(); none.roll(20, 3); none.roll(1, 0); none.page(); none.setMuted(true); none.setMuted(false); } catch (e) { threw = true; }
    ok(!threw, "a browser with no Web Audio: every call is a quiet no-op");
    eq(none.available(), false, "...and says it is unavailable");
    eq(none.probe.cues, ["nat20", "nat1", "page"], "...while the cues are still asked for");
    const lone = A.createSound({ storage: () => null });   // the default makeContext, with no AudioContext in Node
    threw = false; try { lone.unlock(); lone.roll(12, 1); } catch (e) { threw = true; }
    ok(!threw && !lone.started(), "the default makeContext in a place with no AudioContext is survived too");
    const partial = A.createSound({ makeContext: () => ({ ...fakeContext(), createGain: () => { throw new Error("nope"); } }), storage: () => null });
    threw = false; try { partial.unlock(); partial.roll(12, 3); } catch (e) { threw = true; }
    ok(!threw, "a context that fails halfway is survived");
  } finally { console.warn = warn; }
}

/* ---------------------------------------------- a cue never stops a roll */
console.log("a failing voice");
{
  const { s, log } = made(); s.unlock();
  log.ctx.createOscillator = () => { throw new Error("boom"); };
  let threw = false; try { s.roll(12, 3); s.page(); } catch (e) { threw = true; }
  ok(!threw, "an oscillator that throws mid-cue does not escape roll() or page()");
}

/* ------------------------------------------------------ the page's seams */
console.log("the page's seams");
ok(/import \{ createSound \} from "\.\/torchbearer\/js\/audio\.js"/.test(html), "torchbearer.html imports the module relatively");
ok(/rollSeal\(title,d20,math,deg\)\{\s*if\(this\.sound\) this\.sound\.roll\(d20,deg\);/.test(html), "rollSeal calls the sound first, before it draws anything");
ok(/if\(this\.sound&&id!==this\.sceneId\) this\.sound\.page\(\);[^\n]*\n\s*this\.sceneId=id;/.test(html), "gotoScene turns the page when the scene changes, before it records the new one");
ok(/<button[^>]*id="btn-sound"[^>]*aria-pressed="false"[^>]*>Mute</.test(html), "the topbar has a native Mute button, aria-pressed false to begin with");
ok(/<div id="topbar">[\s\S]*id="btn-sound"[\s\S]*<div class="screen active" id="screen-title">/.test(html), "...in the topbar, which every screen shows, not in the title screen");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
