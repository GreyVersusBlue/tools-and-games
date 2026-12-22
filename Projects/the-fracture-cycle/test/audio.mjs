// test/audio.mjs — The Fracture Cycle's sound, in plain Node (AU21, #1123).
//
//   node Projects/the-fracture-cycle/test/audio.mjs
//
// audio.js's droneTarget() is a pure function of the story state, so this file
// steps the real story's real paths through it and watches the drone change on
// the dire step. The driver (createFractureAudio) is run against a fake
// AudioContext that logs every node and every parameter move, which is enough
// to check what the page asked of it: no context before a gesture, resume() on
// the first one, a click that is the same every time, silence under the mute,
// a suspended drone while the tab is hidden, and guarded storage. The levels
// and the click-free changes are measured in Chromium by test/audio-browser.mjs.
//
// Audio touches no story state and no random number. The 519 path hashes are
// smoke.mjs's to assert; here is the part only audio can break: that nothing in
// audio.js writes to the state it is handed or calls Math.random, and that the
// page never changes what a path does because of a sound.

import fs from "node:fs";
import path from "node:path";
import { loadStory, PAGE, GAME_DIR } from "./story.mjs";
import * as A from "../audio.js";
import { SAVE_KEY } from "../save-config.js";

let pass = 0, fail = 0;
const ok = (cond, label, detail = "") => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? "  " + detail : ""}`); }
};
const eq = (label, a, b) => ok(JSON.stringify(a) === JSON.stringify(b), label, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const group = t => console.log(`\n${t}`);

const story = loadStory();
const { paths } = story.enumerate();
const pageSrc = fs.readFileSync(PAGE, "utf8");
// audio.js with its comments taken out: a comment that says "no Math.random" is not a call to it
const audioSrc = fs.readFileSync(path.join(GAME_DIR, "audio.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");

/** The state a player is looking at on each step of a path (step 0 is a fresh game). */
const shownStates = p => p.steps.map((st, i) => (i === 0 ? story.initialState() : JSON.parse(p.steps[i - 1].after)));

/* ---------------- the drone is a pure function of the state ---------------- */
group("droneTarget: a pure function of align, fragments and ending");

const fresh = story.initialState();
const frozen = s => { Object.freeze(s.fragments); Object.freeze(s.favor); Object.freeze(s.visited); return Object.freeze(s); };
{
  const s = frozen({ align: -3, favor: { radiant: 0, dire: 0, invoker: 0 }, fragments: ["dire"], visited: { radiant: false, dire: true, invoker: false }, mainPath: "dire" });
  let threw = false, t;
  try { t = A.droneTarget(s, null); } catch (e) { threw = true; }
  ok(!threw && t.dire, "a frozen state is read, never written");
  eq("the same state gives the same answer twice", A.droneTarget(s), A.droneTarget(s));
}
eq("a fresh game is calm with no glass", [A.targetKey(A.droneTarget(fresh))], ["calm|glass:0"]);
ok(A.DIRE_ALIGN === -2 && /state\.align\s*<=\s*-2/.test(pageSrc), "the drone's dire line is the page's own: state.align <= -2");
{
  const at = a => A.droneTarget({ ...fresh, align: a }).dire;
  ok(!at(-1) && at(-2) && at(-5) && !at(0) && !at(5), "dire from align -2 down, calm above");
}
{
  const a = A.droneTarget({ ...fresh, fragments: ["invoker", "radiant"] });
  const b = A.droneTarget({ ...fresh, fragments: ["radiant", "invoker"] });
  eq("the order fragments were picked up in does not matter", a, b);
  eq("one glassy partial per fragment held", [0, 1, 2, 3].map(n => A.droneTarget({ ...fresh, fragments: ["radiant", "dire", "invoker"].slice(0, n) }).glass.length), [0, 1, 2, 3]);
  ok(new Set(Object.values(A.GLASS)).size === 3, "each fragment has its own partial");
}
{
  const calm = A.droneTarget(fresh), dire = A.droneTarget({ ...fresh, align: -3 });
  ok(dire.cutoff < calm.cutoff / 4, "at dire the filter closes", `${calm.cutoff} -> ${dire.cutoff}`);
  ok(calm.minor2 === 0 && dire.minor2 === 1, "the minor-second partial is in only at dire");
  ok(Math.abs(A.MINOR_SECOND / A.ROOT - Math.pow(2, 1 / 12)) < 1e-9, "and it is a semitone over the root");
  ok(A.easeSeconds(calm, dire) < A.easeSeconds(dire, calm), "it closes quickly and eases back slowly");
  eq("alignment recovering puts the drone back where a fresh game has it", A.droneTarget({ ...fresh, align: 0 }), calm);
  const ending = id => A.targetKey(A.droneTarget({ ...fresh, align: 4 }, id));
  ok(["end_radiant", "end_convergence", "end_ascension", "end_witness", "end_named"].every(id => !A.droneTarget({ ...fresh, align: -4 }, id).dire),
    "every ending but the two dark ones resolves the drone, whatever the alignment");
  ok(["end_dire", "end_corruption"].every(id => A.droneTarget(fresh, id).dire), "the two dark endings stay dark");
  ok(ending("end_witness") !== ending("end_radiant"), "an ending is its own state");
}

/* ---------------- a real dire path ---------------- */
group("a real dire path: the drone changes on the dire step");

const isDire = s => s.align <= -2;
const direPaths = paths.filter(p => shownStates(p).some(isDire));
ok(direPaths.length > 0, `${direPaths.length} of ${paths.length} paths go dire`);
const shortest = [...direPaths].sort((a, b) => a.steps.length - b.steps.length)[0];
{
  const states = shownStates(shortest);
  const keys = states.map((s, i) => A.targetKey(A.droneTarget(s, story.nodes[shortest.steps[i].id].ending ? shortest.steps[i].id : null)));
  const first = states.findIndex(isDire);
  ok(first > 0, `the shortest dire path goes dire at step ${first} (${shortest.steps[first].id}), not at the start`);
  ok(keys.slice(0, first).every(k => k.startsWith("calm")), "every step before it is calm");
  ok(keys[first].startsWith("dire") && keys[first] !== keys[first - 1], `the drone changes on the dire step: ${keys[first - 1]} -> ${keys[first]}`);
  ok(keys.slice(first, -1).every(k => k.startsWith("dire")), "and stays dire to the end of the path");
  ok(keys.at(-1) === "ending:end_dire|glass:" + states.at(-1).fragments.length, `the last step is the ending: ${keys.at(-1)}`);
}
{
  // across every path: the drone is dire exactly when the page's own check says so
  let wrong = 0, changesOnDire = 0, flipsBack = 0;
  for (const p of paths) {
    const states = shownStates(p);
    let was = null;
    states.forEach((s, i) => {
      const id = p.steps[i].id, ending = story.nodes[id].ending ? id : null;
      const t = A.droneTarget(s, ending);
      if (!ending && t.dire !== isDire(s)) wrong++;
      if (was && !was.dire && t.dire && !ending) changesOnDire++;
      if (was && was.dire && !t.dire && !ending) flipsBack++;
      was = t;
    });
  }
  ok(wrong === 0, `all ${paths.length} paths: dire exactly when state.align <= -2`, `${wrong} wrong`);
  ok(changesOnDire === direPaths.filter(p => shownStates(p).findIndex(isDire) < p.steps.length - 1).length, "the drone turns once on each path that goes dire before its ending");
  ok(flipsBack === 0, "no walked path recovers from dire (so recovery is checked on states, below)");
}
{
  // alignment recovering, stepped by hand: calm, dire, calm again
  const seq = [0, -1, -2, -3, -1, 0].map(a => A.droneTarget({ ...fresh, align: a }));
  eq("a recovering alignment steps the drone calm, dire and back", seq.map(t => t.dire), [false, false, true, true, false, false]);
}

/* ---------------- a restart or a load: the right state, no replay ---------------- */
group("a restart or a loaded save: right state, no one-shot replayed");

/** A fake AudioContext that logs every node and every parameter move. */
function fakeContext() {
  const log = [];
  const calls = { resume: 0, suspend: 0, made: 0 };
  let id = 0;
  const param = (node, name, value = 0) => ({
    get value() { return value; },
    set value(v) { value = v; log.push([node, name, "value", v]); },
    setValueAtTime(v, t) { log.push([node, name, "set", v, t]); return this; },
    linearRampToValueAtTime(v, t) { log.push([node, name, "lin", v, t]); return this; },
    exponentialRampToValueAtTime(v, t) { log.push([node, name, "exp", v, t]); return this; },
    setTargetAtTime(v, t, tc) { log.push([node, name, "target", v, t, tc]); return this; },
  });
  const ctx = {
    sampleRate: 48000, currentTime: 0, state: "suspended", destination: { kind: "destination" },
    created: [],
    resume() { calls.resume++; ctx.state = "running"; return Promise.resolve(); },
    suspend() { calls.suspend++; ctx.state = "suspended"; return Promise.resolve(); },
    createBuffer(ch, n) { const d = new Float32Array(n); return { getChannelData: () => d, length: n }; },
    createGain() { const n = { kind: "gain", id: ++id, connect() {} }; n.gain = param(n.id, "gain", 1); ctx.created.push(n); return n; },
    createOscillator() {
      const n = { kind: "osc", id: ++id, connect() {}, start(t) { log.push([n.id, "start", t]); }, stop(t) { log.push([n.id, "stop", t]); } };
      n.frequency = param(n.id, "freq", 440); ctx.created.push(n); return n;
    },
    createBiquadFilter() { const n = { kind: "filter", id: ++id, connect() {} }; n.frequency = param(n.id, "freq", 350); n.Q = param(n.id, "Q", 1); ctx.created.push(n); return n; },
    createBufferSource() { const n = { kind: "source", id: ++id, connect() {}, start(t, o) { log.push([n.id, "start", t, o]); }, stop(t) { log.push([n.id, "stop", t]); } }; ctx.created.push(n); return n; },
  };
  return { ctx, log, calls };
}
const memStorage = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
function rig(extra = {}) {
  const f = fakeContext();
  const store = memStorage();
  let made = 0;
  const audio = A.createFractureAudio({ makeContext: () => { made++; f.calls.made = made; return f.ctx; }, storage: () => store, ...extra });
  return { audio, store, ...f };
}
/** What one cue did: node ids renumbered from 1, times made relative to the cue's own start. */
function cueLog(r, play) {
  const from = r.log.length, t0 = r.ctx.currentTime;
  play();
  const ids = new Map();
  const n = id => { if (!ids.has(id)) ids.set(id, ids.size + 1); return ids.get(id); };
  return r.log.slice(from).map(e => {
    const timeAt = ["start", "stop"].includes(e[1]) ? 2 : 4;
    return JSON.stringify(e.map((x, i) => (i === 0 ? n(x) : i === timeAt && typeof x === "number" ? +(x - t0).toFixed(6) : x)));
  });
}

{
  const r = rig();
  r.audio.follow(story.initialState());
  r.audio.follow({ ...fresh, align: -3, fragments: ["dire", "radiant"] });
  ok(r.calls.made === 0 && !r.audio.started(), "no AudioContext until a gesture, however the story moves");
  r.audio.unlock();
  ok(r.calls.made === 1 && r.audio.started(), "the first gesture makes the context");
  ok(r.calls.resume >= 1 && r.audio.state() === "running", "and calls resume()");
  r.audio.unlock(); r.audio.unlock();
  ok(r.calls.made === 1, "a later gesture does not make another");
  eq("a gesture mid-story starts the drone in the state the story is in", r.audio.key(), "dire|glass:2");
  eq("nothing one-shot played on the way in", r.audio.probe.cues, []);
  // restart: the page calls follow() with a fresh state; nothing else
  r.audio.follow(story.initialState());
  eq("a restart puts the drone back calm with no glass", r.audio.key(), "calm|glass:0");
  eq("and replays no cue", r.audio.probe.cues, []);
  eq("and plays no one-shot", r.audio.probe.played, { click: 0, shimmer: 0, bell: 0 });
  const targets = r.log.filter(e => e[2] === "target" && e[1] === "freq" && e[3] === A.CUTOFF_CALM);
  ok(targets.length >= 1, "the filter was sent back open");
}
{
  // a loaded save changes the ending tracker only: the drone is the same function of a fresh game
  const r = rig();
  r.store.setItem(SAVE_KEY, JSON.stringify({ seenEndings: ["end_dire"] }));
  r.audio.follow(story.initialState());
  r.audio.unlock();
  eq("a page that loaded a save starts calm", r.audio.key(), "calm|glass:0");
  eq("and replays no cue", r.audio.probe.cues, []);
  ok(r.store.getItem(SAVE_KEY) === JSON.stringify({ seenEndings: ["end_dire"] }), "and left the save exactly as it was");
}

/* ---------------- the one-shots ---------------- */
group("the click, the shimmer and the bell");
{
  const r = rig();
  r.audio.follow(story.initialState());
  r.audio.unlock();
  r.ctx.currentTime = 1;
  const a = cueLog(r, () => r.audio.click());
  r.ctx.currentTime = 9;
  const b = cueLog(r, () => r.audio.click());
  ok(a.length > 4, "a click builds a tick and a tone", `${a.length} events`);
  eq("the click is identical every time (same nodes, same envelope, same pitch)", a, b);
  ok(r.audio.click.length === 0, "and it takes no argument, so no choice can change it");
  ok(/audio\.click\(\);/.test(pageSrc) && !/if\([^)]*\)\s*audio\.click\(\)/.test(pageSrc), "the page calls it once per choice, unconditionally");
  const g = rig(); g.audio.unlock(); g.audio.shimmer("invoker");
  ok(g.ctx.created.filter(n => n.kind === "osc" && n.frequency.value === A.GLASS.invoker).length >= 2, "the invoker's shimmer sounds the invoker's partial");
  r.audio.bell();
  eq("every cue is counted as asked and as played", [r.audio.probe.cues, r.audio.probe.played], [["click", "click", "bell"], { click: 2, shimmer: 0, bell: 1 }]);
}

/* ---------------- the mute ---------------- */
group("the mute: silences everything, persists, guarded storage");
{
  const r = rig();
  ok(!r.audio.muted(), "sound starts on (D2)");
  r.audio.unlock();
  r.audio.setMuted(true);
  ok(r.store.getItem(A.MUTE_KEY) === "1", "muting is written to a new key, fracture-cycle.muted");
  ok(A.MUTE_KEY !== SAVE_KEY && A.MUTE_KEY.startsWith("fracture-cycle"), "which is not the ending tracker's key");
  const master = r.log.filter(e => e[1] === "gain" && e[2] === "target" && e[3] === 0 && e[5] === 0.02);
  ok(master.length === 1, "and the master gain goes to 0");
  const before = r.ctx.created.length;
  r.audio.click(); r.audio.shimmer("radiant"); r.audio.bell();
  eq("a muted page asks for its cues and plays none", [r.audio.probe.cues.length, r.audio.probe.played], [3, { click: 0, shimmer: 0, bell: 0 }]);
  ok(r.ctx.created.length === before, "and builds not one node for them");
  r.audio.setMuted(false);
  ok(r.store.getItem(A.MUTE_KEY) === null, "unmuting removes the key");
  r.audio.click();
  ok(r.audio.probe.played.click === 1, "and the click sounds again");
}
{
  const store = memStorage();
  store.setItem(A.MUTE_KEY, "1");
  const r = rig({ storage: () => store });
  ok(r.audio.muted(), "a page that loads with the key set is muted");
  r.audio.unlock();
  const g = r.ctx.created.find(n => n.kind === "gain");
  ok(g.gain.value === 0, "and its master gain is built at 0, so no blip gets out before a press");
  ok(A.readMuted(() => store) && !A.readMuted(() => memStorage()), "readMuted reads the key");
}
{
  const boom = () => { throw new Error("blocked"); };
  const blocked = { getItem: boom, setItem: boom, removeItem: boom };
  const safe = f => { try { return f(); } catch (e) { return "threw: " + e.message; } };
  ok(safe(() => A.readMuted(blocked)) === false && safe(() => A.readMuted(boom)) === false && safe(() => A.readMuted(null)) === false && safe(() => A.readMuted(() => null)) === false,
    "blocked, throwing or missing storage reads as not muted");
  ok(safe(() => A.writeMuted(blocked, true)) === false && safe(() => A.writeMuted(boom, false)) === false && safe(() => A.writeMuted(null, true)) === false, "writing to it fails quietly");
  const r = rig({ storage: () => blocked });
  r.audio.unlock();
  let threw = false;
  try { r.audio.setMuted(true); r.audio.click(); r.audio.setMuted(false); } catch (e) { threw = true; }
  ok(!threw && r.audio.probe.saveFailed === 2, "a mute with blocked storage works for the visit and is counted", `saveFailed ${r.audio.probe.saveFailed}`);
}

/* ---------------- a hidden tab ---------------- */
group("a hidden tab: the drone is suspended");
{
  const r = rig();
  r.audio.unlock();
  const resumed = r.calls.resume;
  r.audio.visibility(true);
  ok(r.calls.suspend === 1 && r.audio.state() === "suspended", "hiding the tab suspends the context");
  r.audio.click();
  ok(r.audio.probe.played.click === 0, "and a cue asked for while hidden plays nothing");
  r.audio.unlock();
  ok(r.audio.state() === "suspended", "and a gesture while hidden does not wake it");
  r.audio.visibility(false);
  ok(r.calls.resume > resumed && r.audio.state() === "running", "showing it again resumes it");
  const late = rig();
  late.audio.visibility(true);
  late.audio.unlock();
  ok(late.calls.resume === 0, "a page opened in a background tab does not resume on its first gesture");
}

/* ---------------- audio touches no story state and no random number ---------------- */
group("audio touches no story state and no RNG");
{
  ok(!/Math\.random|crypto\.getRandomValues/.test(audioSrc), "audio.js never asks for a random number (its noise is seeded)");
  ok(!/\bstate\.[A-Za-z.\[\]'"]*\s*(=[^=]|\+\+|--|\+=|-=)/.test(audioSrc) && !/\.(push|pop|splice|shift|unshift|sort)\(/.test(audioSrc.replace(/sources\.push|log\.push|probe\.targets\.push|probe\.cues\.push/g, "")),
    "audio.js never assigns to, or mutates, a state it was handed");
  const calls = [...pageSrc.matchAll(/\baudio\.(\w+)\(/g)].map(m => m[1]);
  ok(calls.every(n => ["unlock", "setMuted", "muted", "visibility", "follow", "click", "shimmer", "bell"].includes(n)), "the page calls only the driver's own methods", [...new Set(calls)].join(","));
  ok(pageSrc.includes("audio.follow(state, node.ending ? currentId : null)"), "the drone is handed the state on every draw (so a restart or a load is right)");
  const clickHandler = pageSrc.slice(pageSrc.indexOf("btn.addEventListener('click'"), pageSrc.indexOf("choicesEl.appendChild(btn)"));
  ok(clickHandler.indexOf("opt.effect(state)") < clickHandler.indexOf("audio.click()") && !/state\.[\w.]+\s*(=[^=]|\+\+|\+=)/.test(clickHandler),
    "a choice's handler runs the story's own effect first, then the cues, and writes no state itself");
  const withoutAudio = pageSrc.split("\n").filter(l => !/audio|Audio|muteBtn|paintMute|mute-btn|SOUND \(AU21\)/.test(l)).join("\n");
  ok(story.nodesSrc.length > 1000 && withoutAudio.includes(story.nodesSrc.slice(0, 200)), "the story literal is the one the walker plays, untouched by the sound code");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
