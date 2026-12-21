// sound.mjs: The Absalom Inheritance's sound (AU12), plain Node, no browser.
//
//   node Projects/absalom-inheritance/test/sound.mjs
//
// Exits non-zero on any failure (#13). Three halves:
//   1. cueFor(): the event-to-cue table, one assertion per event type, and a
//      null for every type with no sound;
//   2. a RECORDED RUN: a real playthrough of the adventure is recorded off the
//      engine's own bus and replayed through the module, with a spy on the
//      cue call. Every event type the run produced that has a cue called it,
//      and nothing else did (the spy count equals the number of mapped events);
//   3. the graph: js/sound.js is handed a fake AudioContext that records every
//      node, so the cue, the rate limit, the mute and the failure modes are
//      read off what the module built and not off a copy of its maths (#34).
// The page half is test/sound-browser.mjs; levels (peaks) are
// tools/render-cues.mjs's.
//
// Each assertion added with the module was broken once on purpose and watched
// failing (#34); the comment above each says what was broken.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { loadPack, selectPc } from "../js/content.js";
import { createGame } from "../js/game.js";
import { makeRng, DEG } from "../js/rules.js";
import { playThrough } from "./autopilot.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const S = await import(pathToFileURL(path.join(HERE, "..", "js", "sound.js")).href);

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
    createWaveShaper: () => node("shaper", { curve: null }),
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
const throwing = () => ({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } });
function made(opts = {}, ctxOpts = {}) {
  const log = { ctx: null, made: 0 };
  const s = S.createSound({ makeContext: () => { log.made++; log.ctx = fakeContext(ctxOpts); return log.ctx; }, storage: () => null, ...opts });
  return { s, log };
}
const oscs = nodes => nodes.filter(n => n.kind === "osc");
const sources = nodes => nodes.filter(n => n.kind === "source");

/* ------------------------------------------------------------ the table */
console.log("cueFor: the event-to-cue table");
{
  const dice = (deg, text = "Cast vs Sentinel (AC 15)") => ({ type: "log", entry: { kind: "dice", text, math: "1d20", deg } });
  // broken on purpose: BY_DEGREE reversed -> the degree rows failed
  eq(S.cueFor(dice(DEG.CRIT_SUCC)), "crit", "a critical hit is crit");
  eq(S.cueFor(dice(DEG.SUCC)), "hit", "a hit is hit");
  eq(S.cueFor(dice(DEG.FAIL)), "miss", "a miss is miss");
  eq(S.cueFor(dice(DEG.CRIT_FAIL)), "fumble", "a critical miss is fumble");
  eq(S.cueFor({ type: "turn", actor: "pc" }), "chime", "your turn is the chime");
  eq(S.cueFor({ type: "moved", path: [{ x: 1, y: 1 }, { x: 2, y: 1 }], stoppedBy: null }), "step", "moved is a step");
  eq(S.cueFor({ type: "ability", actor: "vault-keeper@11,1", command: "x" }), "spell", "a creature's ability is a spell");
  eq(S.cueFor({ type: "condition", actor: "pc", condition: "frightened", value: 2 }), "cond-on", "a condition going on");
  eq(S.cueFor({ type: "condition", actor: "pc", condition: "frightened", value: 0 }), "cond-off", "a condition coming off");
  eq(S.cueFor({ type: "died", key: "a" }), "death", "died is death");
  eq(S.cueFor({ type: "woke", key: "a" }), "woke", "woke is woke");
  eq(S.cueFor({ type: "mode", mode: "combat" }), "combat-start", "combat opening");
  eq(S.cueFor({ type: "mode", mode: "explore", why: "cleared" }), "combat-end", "combat ending, with its reason");
  eq(S.cueFor({ type: "area", areaId: "undercroft" }), "area", "a stairway");
  eq(S.cueFor({ type: "gate", open: true }), "gate", "the gate opening");
  eq(S.cueFor({ type: "lore", lore: { title: "t", body: [] } }), "page", "lore is a page turn");
  eq(S.cueFor({ type: "end", outcome: "victory" }), "victory", "a victory");
  eq(S.cueFor({ type: "end", outcome: "defeat" }), "defeat", "a defeat");
}
console.log("cueFor: events with no sound");
{
  const none = [
    ["a hint", { type: "hint", text: "x" }],
    ["slept", { type: "slept", key: "a" }],
    ["acted", { type: "acted", command: "x" }],
    ["a reaction", { type: "reaction", actor: "pc", command: "x", event: {} }],
    ["a log line with no degree", { type: "log", entry: { kind: "info", text: "x" } }],
    ["a narrative line", { type: "log", entry: { kind: "narrative", text: "x" } }],
    ["a damage line", { type: "log", entry: { kind: "damage", text: "→ takes 4", deg: DEG.SUCC } }],
    ["initiative", { type: "log", entry: { kind: "dice", text: "Initiative — Sentinel", deg: DEG.SUCC } }],
    ["a flat check", { type: "log", entry: { kind: "dice", text: "Sentinel — flat check to end persistent fire", deg: DEG.FAIL } }],
    ["a degree out of range", { type: "log", entry: { kind: "dice", text: "x", deg: 9 } }],
    ["another creature's turn", { type: "turn", actor: "sentinel@3,4" }],
    ["the run ending its mode", { type: "mode", mode: "over" }],
    ["begin()'s opening explore (no reason)", { type: "mode", mode: "explore" }],
    ["a gate that is not opening", { type: "gate", open: false }],
    ["a type nobody has heard of", { type: "teleport" }],
    ["no event at all", null],
    ["not an object", "log"],
  ];
  // broken on purpose: dropping the SILENT_DICE test made initiative a hit; making
  // turn ignore its actor made another creature's turn chime
  for (const [what, ev] of none) eq(S.cueFor(ev), null, `${what} has no cue`);
}
console.log("cue ids");
{
  const events = [
    { type: "log", entry: { kind: "dice", text: "x", deg: 3 } }, { type: "log", entry: { kind: "dice", text: "x", deg: 2 } },
    { type: "log", entry: { kind: "dice", text: "x", deg: 1 } }, { type: "log", entry: { kind: "dice", text: "x", deg: 0 } },
    { type: "turn", actor: "pc" }, { type: "moved", path: [] }, { type: "ability" },
    { type: "condition", value: 1 }, { type: "condition", value: 0 }, { type: "died" }, { type: "woke" },
    { type: "mode", mode: "combat" }, { type: "mode", mode: "explore", why: "x" }, { type: "area" },
    { type: "gate", open: true }, { type: "lore" }, { type: "end", outcome: "victory" }, { type: "end", outcome: "defeat" },
  ];
  const ids = events.map(S.cueFor);
  eq(new Set(ids).size, ids.length, "eighteen events, eighteen distinct cue ids");
  eq([...ids].sort(), [...S.CUE_IDS].sort(), "CUE_IDS is exactly the set the table can return");
  // broken on purpose: renaming one id in the module's CUES table -> the graph test below failed
  const { s, log } = made(); s.unlock();
  for (const id of S.CUE_IDS) {
    const n0 = log.ctx.nodes.length;
    s.play(id, id === "step" ? { path: [1, 2, 3] } : undefined);
    const ns = log.ctx.nodes.slice(n0);
    ok(oscs(ns).length + sources(ns).length > 0, `${id} builds sound sources`);
    ok(ns.some(n => n.kind === "gain" && n.out.some(d => d.kind === "gain" && d.out.some(x => x.kind === "shaper"))) || ns.some(n => n.kind === "gain" && n.out.length),
      `${id} runs through a trim bus`);
  }
}

/* ------------------------------------------------- a recorded run, replayed */
console.log("a recorded run");
{
  const raw = JSON.parse(fs.readFileSync(path.join(HERE, "..", "content", "vault.json"), "utf8"));
  const resolved = selectPc(loadPack(raw), "wizard");
  // find a seed whose playthrough is a victory: the full run, every area, the gate and the end
  let events = null, seed = 0;
  for (seed = 1000; seed < 1040 && !events; seed++) {
    const g = createGame({ content: resolved, rng: makeRng(seed) });
    const rec = [];
    g.on(ev => rec.push(ev));
    const r = playThrough(g);
    if (r.outcome === "victory") events = rec;
  }
  ok(!!events && events.length > 100, `a recorded victory (seed ${seed - 1}, ${events ? events.length : 0} events)`);
  const types = new Set(events.map(e => e.type));
  for (const t of ["log", "turn", "moved", "ability", "condition", "died", "woke", "mode", "area", "gate", "lore", "end"])
    ok(types.has(t), `the recorded run contains a "${t}" event`);

  // The spy: replace play() on the module's own object and replay the recording.
  const { s } = made();
  const called = [];
  s.play = (id, ev) => { called.push([id, ev]); return id; };
  for (const ev of events) s.handle(ev);
  // broken on purpose: handle() ignoring cueFor and playing "hit" for every log event -> the count failed
  const mapped = events.filter(e => S.cueFor(e) !== null);
  eq(called.length, mapped.length, "the cue was called once for every mapped event and for no other");
  ok(called.every(([id, ev]) => id === S.cueFor(ev)), "each call carried the cue its event maps to");
  for (const t of ["turn", "moved", "ability", "condition", "died", "woke", "mode", "area", "gate", "lore", "end"])
    ok(called.some(([, ev]) => ev.type === t), `a "${t}" event in the run called its cue`);
  ok(called.some(([, ev]) => ev.type === "log"), "a log event with a degree called its cue");
  const ids = new Set(called.map(([id]) => id));
  for (const id of ["crit", "hit", "miss", "chime", "step", "spell", "cond-on", "death", "woke", "combat-start", "combat-end", "area", "gate", "page", "victory"])
    ok(ids.has(id), `the run made the "${id}" cue`);
  const unmapped = events.filter(e => S.cueFor(e) === null);
  ok(unmapped.length > 0 && unmapped.some(e => e.type === "hint") && unmapped.some(e => e.type === "log"), `${unmapped.length} unmapped events (hints, plain log lines, initiative) made no cue`);
  ok(!called.some(([, ev]) => ev.type === "hint" || ev.type === "acted" || ev.type === "slept"), "no cue for hint, acted or slept");
  ok(!called.some(([id, ev]) => id === "chime" && ev.actor !== "pc"), "the chime is for the PC's turn only");
  // The other ending: a recorded DEFEAT, replayed the same way.
  let lost = null, lostSeed = 0;
  for (lostSeed = 1000; lostSeed < 1060 && !lost; lostSeed++) {
    const g = createGame({ content: resolved, rng: makeRng(lostSeed) });
    const rec = [];
    g.on(ev => rec.push(ev));
    if (playThrough(g).outcome === "defeat") lost = rec;
  }
  ok(!!lost, `a recorded defeat (seed ${lostSeed - 1})`);
  const { s: sl } = made();
  const calledL = [];
  sl.play = (id, ev) => { calledL.push([id, ev]); return id; };
  for (const ev of lost) sl.handle(ev);
  eq(calledL.length, lost.filter(e => S.cueFor(e) !== null).length, "the defeat run: one cue call per mapped event, none for the rest");
  const endsL = calledL.filter(([, ev]) => ev.type === "end");
  // broken on purpose: mapping every end to "victory" -> this and the table row failed
  eq(endsL.map(([id]) => id), ["defeat"], "its end event called the defeat cue, once");
  ok(!calledL.some(([id]) => id === "victory"), "and no victory");
  const everyId = new Set([...called, ...calledL].map(([id]) => id));
  eq([...S.CUE_IDS].filter(id => !everyId.has(id)), [], "between the two recorded runs, every one of the 18 cues was called (fumble and cond-off included)");
  // handle() is fire-and-forget: it returns without throwing even when the cue does
  const { s: s2 } = made();
  s2.play = () => { throw new Error("boom"); };
  let threw = false;
  try { for (const ev of events.slice(0, 200)) s2.handle(ev); } catch (e) { threw = true; }
  ok(!threw, "a cue that throws never reaches the engine");
}

/* ---------------------------------------------------- lazy, first gesture */
console.log("the first gesture");
{
  const { s, log } = made();
  eq(log.made, 0, "creating the module makes no AudioContext");
  s.handle({ type: "turn", actor: "pc" });
  eq(log.made, 0, "a cue before any gesture makes none either");
  eq(s.probe.cues, ["chime"], "...but it is still asked for");
  s.unlock();
  eq(log.made, 1, "unlock makes the context");
  eq(log.ctx.resumed, 1, "and calls resume() on it");
  s.unlock();
  eq(log.made, 1, "a second unlock makes no second context");
  eq(log.ctx.nodes.filter(n => n.kind === "gain" && n.out.some(d => d.kind === "shaper" || d === log.ctx.destination)).length, 1, "one master gain, into the ceiling");
  const shaper = log.ctx.nodes.find(n => n.kind === "shaper");
  ok(shaper && shaper.out.includes(log.ctx.destination), "the soft ceiling feeds the destination");
  const peak = Math.max(...shaper.curve);
  ok(peak <= 0.7 + 1e-6 && peak > 0.65, "...and its curve never passes 0.7 (-3.1 dBFS)", `peak ${peak}`);
  eq(Math.round(shaper.curve[1536] * 1e4) / 1e4, Math.round((0.5) * 1e4) / 1e4, "...and is linear up to 0.5");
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

/* -------------------------------------------------------------- footsteps */
console.log("footsteps");
{
  // The event-level limit: 6 step cues in any second.
  let t = 0;
  const { s } = made({ clock: () => t }); s.unlock();
  const out = [];
  for (let i = 0; i < 10; i++) { t = i * 50; out.push(s.play("step", { path: [1, 2] })); }
  // broken on purpose: STEPS_PER_SECOND 6 -> 60 let all ten through
  eq(out.filter(Boolean).length, 6, "ten walks in half a second: six steps sound");
  eq(s.probe.dropped, 4, "...and four are dropped, and counted");
  t = 1100; ok(s.play("step", { path: [1, 2] }) === "step", "a second later the limit has cleared");
  t = 1150; s.play("hit"); ok(s.probe.dropped === 4, "a non-step cue is never limited");
}
{
  // The audio-clock spacing: the footfalls of one walk and of walks after it are 0.18 s apart at least.
  let t = 0;
  const { s, log } = made({ clock: () => t }); s.unlock();
  const n0 = log.ctx.nodes.length;
  s.play("step", { path: [1, 2, 3, 4, 5, 6, 7] });   // 6 squares: capped at 4 footfalls
  t = 100; s.play("step", { path: [1, 2, 3] });        // 2 more, queued behind
  const thumps = oscs(log.ctx.nodes.slice(n0)).map(o => o.started).sort((a, b) => a - b);
  eq(thumps.length, 6, "a walk of six squares sounds four footfalls, then two more for the next walk");
  const gaps = thumps.slice(1).map((v, i) => v - thumps[i]);
  ok(gaps.every(g => g >= S.STEP_SPACING - 1e-9), "no two footfalls are closer than 0.18 s", JSON.stringify(gaps));
  ok(1 / Math.min(...gaps) < 6, "so never six in a second on the audio clock", `${1 / Math.min(...gaps)} per second`);
}

/* ------------------------------------------------------------------ mute */
console.log("the mute");
{
  const st = memStorage();
  const { s, log } = made({ storage: () => st }); s.unlock();
  const master = log.ctx.nodes.find(n => n.kind === "gain" && n.out.some(d => d.kind === "shaper"));
  eq(s.muted(), false, "sound starts on (D2)");
  eq(master.gain.value, S.MASTER, "the master gain is at its level");
  s.setMuted(true);
  eq(st.m, { [S.SOUND_KEY]: "off" }, "muting writes the new key, and only it");
  ok(master.gain.calls.some(c => c[0] === "setTargetAtTime" && c[1] === 0), "and takes the master to 0");
  const n0 = log.ctx.nodes.length;
  s.handle({ type: "died", key: "a" });
  eq(log.ctx.nodes.length, n0, "a muted cue builds nothing");
  eq(s.probe.cues, ["death"], "...but is still asked for, so a test sees the wiring muted too");
  s.setMuted(false);
  eq(st.m, {}, "unmuting removes the key");
  s.handle({ type: "died", key: "a" });
  ok(log.ctx.nodes.length > n0, "an unmuted cue builds again");
  eq(S.SOUND_KEY, "absalom-inheritance-sound", "the key is the new one");
  ok(S.SOUND_KEY !== "absalom-inheritance-save-v1", "and is not the save's");
}
{
  const st = memStorage({ [S.SOUND_KEY]: "off" });
  const { s, log } = made({ storage: () => st }); s.unlock();
  eq(s.muted(), true, "a new module reads a remembered mute");
  const master = log.ctx.nodes.find(n => n.kind === "gain" && n.out.some(d => d.kind === "shaper"));
  eq(master.gain.value, 0, "and starts its master at 0");
  eq(S.readMuted(() => memStorage({ [S.SOUND_KEY]: "on" })), false, "anything but 'off' is not muted");
  eq(S.readMuted(() => null), false, "no storage reads as on");
  eq(S.readMuted(throwing), false, "storage that throws on read reads as on");
}
console.log("failure modes");
{
  const { s } = made({ storage: throwing });
  let threw = false;
  try { s.setMuted(true); s.setMuted(false); s.handle({ type: "end", outcome: "victory" }); } catch (e) { threw = true; }
  ok(!threw, "blocked storage never throws");
  eq(s.probe.saveFailed, 2, "...and each failed save is counted");
  const { s: s2 } = made({ storage: throwing });
  s2.setMuted(true);
  eq(s2.muted(), true, "the mute holds for the visit with storage blocked");
}
{
  const s = S.createSound({ makeContext: () => { throw new Error("no audio"); }, storage: () => null });
  const warn = console.warn; let warned = 0; console.warn = () => { warned++; };
  let threw = false;
  try { s.unlock(); s.handle({ type: "turn", actor: "pc" }); s.handle({ type: "moved", path: [1, 2] }); s.setMuted(true); } catch (e) { threw = true; }
  console.warn = warn;
  ok(!threw, "a context that will not be made never throws");
  eq([s.available(), s.started(), warned], [false, false, 1], "the module says it is unavailable, and said so once");
  eq(s.probe.cues, ["chime", "step"], "the cues are still asked for, silently");
}
{
  const s = S.createSound({ makeContext: () => { throw new Error("x"); }, storage: () => { throw new Error("y"); } });
  let threw = false;
  const warn = console.warn; console.warn = () => {};
  try { s.unlock(); s.handle({ type: "gate", open: true }); } catch (e) { threw = true; }
  console.warn = warn;
  ok(!threw, "no Web Audio and blocked storage together: still never throws");
}
{
  // A context that is made but whose node calls throw (a half-working browser): the engine never sees it.
  const bad = fakeContext(); bad.createOscillator = () => { throw new Error("nope"); };
  const s = S.createSound({ makeContext: () => bad, storage: () => null }); s.unlock();
  let threw = false;
  try { s.handle({ type: "gate", open: true }); } catch (e) { threw = true; }
  ok(!threw, "a cue whose nodes throw never reaches the engine");
}

/* ----------------------------------------------------- the mute button */
console.log("the mute button");
{
  const el = () => {
    const e = { attrs: {}, children: [], listeners: {}, innerHTML: "",
      setAttribute(k, v) { e.attrs[k] = v; }, getAttribute: k => e.attrs[k],
      addEventListener(k, f) { e.listeners[k] = f; }, appendChild(c) { e.children.push(c); } };
    return e;
  };
  const doc = { createElement: () => el() };
  const parent = el();
  const st = memStorage();
  const { s } = made({ storage: () => st });
  const b = S.mountMuteButton(parent, s, doc);
  eq(parent.children, [b], "the button goes into the command column");
  eq([b.id, b.type], ["btn-sound", "button"], "its id and type");
  eq(b.getAttribute("aria-pressed"), "false", "it starts unpressed (sound on)");
  ok(/Sound: on/.test(b.innerHTML), "and says so");
  b.listeners.click();
  eq([b.getAttribute("aria-pressed"), s.muted(), st.m[S.SOUND_KEY]], ["true", true, "off"], "a click mutes, and remembers it");
  ok(/Sound: off/.test(b.innerHTML), "and says so");
  b.listeners.click();
  eq([b.getAttribute("aria-pressed"), s.muted()], ["false", false], "a second click unmutes");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
console.log("SOUND OK");
