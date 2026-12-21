// audio.mjs — Closing Time's sound (AU17), plain Node, no browser, no ffmpeg.
//
//   node "Projects/Closing Time/tools/audio.mjs"
//
// Exits non-zero on any miss (#13). js/audio.js is handed a fake AudioContext
// that records every source it starts, and the REAL log(), acceptDeal() and
// endDay() are driven through the sfx hook, so each assertion reads what the
// engine did and what the module made, not a copy of either (#34). The cues are
// pure samples (renderCue), so the levels are measured here on the very samples
// the page plays. The page half (the footer button, a reload) is
// tools/audio-browser.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const J = p => import(pathToFileURL(path.join(HERE, "..", "js", p)).href);
const A = await J("audio.js");
const St = await J("state.js");
const { DB } = await J("data.js");
const Clients = await J("engine/clients.js");
const Deals = await J("engine/deals.js");
const Cal = await J("engine/calendar.js");
const html = fs.readFileSync(path.join(HERE, "..", "index.html"), "utf8");
const mainJs = fs.readFileSync(path.join(HERE, "..", "js", "main.js"), "utf8");

let pass = 0, fail = 0;
const ok = (cond, what, detail = "") => {
  if (cond) { pass++; console.log("  ok   " + what); }
  else { fail++; console.error("  FAIL " + what + (detail ? "  " + detail : "")); }
};
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

/* the same content load the smoke suite does */
const root = path.join(HERE, "..", "data");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json")));
for (const cat of Object.keys(DB)) for (const p of manifest[cat]) { const o = JSON.parse(fs.readFileSync(path.join(root, p))); DB[cat][o.id] = o; }

/* ------------------------------------------------------------ the fake */
function fakeContext({ refuseResume = false } = {}) {
  const ctx = {
    state: "suspended", currentTime: 0, sampleRate: 8000, resumed: 0, started: [], gains: [],
    destination: { kind: "destination" },
    resume() { ctx.resumed++; if (!refuseResume) ctx.state = "running"; return Promise.resolve(); },
    createGain() { const n = { gain: { value: 1, calls: [], setTargetAtTime(...a) { n.gain.calls.push(a); n.gain.value = a[0]; } }, out: [], connect(d) { n.out.push(d); } }; ctx.gains.push(n); return n; },
    createBuffer: (ch, len, rate) => { const d = new Float32Array(len); return { length: len, getChannelData: () => d, copyToChannel: x => d.set(x) }; },
    createBufferSource() { const s = { buffer: null, connect() {}, start(at) { ctx.started.push({ buffer: s.buffer, at }); } }; return s; },
  };
  return ctx;
}
const memStorage = (seed = {}) => { const m = { ...seed }; return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
/** A sound whose batches flush when the test says so, over a fake made on unlock. */
function rig(opts = {}, ctxOpts = {}) {
  const r = { ctx: null, made: 0, queue: [] };
  r.s = A.createSound({ makeContext: () => { r.made++; r.ctx = fakeContext(ctxOpts); return r.ctx; }, storage: () => null, schedule: fn => r.queue.push(fn), ...opts });
  r.tick = () => { const q = r.queue.splice(0); q.forEach(f => f()); };
  return r;
}

/* ---------------------------------------------------------- the mapping */
console.log("which class is which cue");
eq(["milestone", "bad", "rep", "xp"].map(c => A.cueFor("log", c)), ["milestone", "bad", "rep", "xp"], "milestone, bad, rep and xp each map to their own cue");
for (const c of ["money", "", "toString", "constructor", "hasOwnProperty", "nonsense", undefined, null])
  eq(A.cueFor("log", c), null, `the class ${JSON.stringify(c) ?? "undefined"} has no cue`);
eq([A.cueFor("deal"), A.cueFor("day"), A.cueFor("other")], ["deal", "day", null], "a deal and a day end have cues; an unknown kind has none");
eq(new Set(A.CUE_IDS).size, 6, "six distinct cue ids");

/* ---------------------------- the real log() calling the module through the hook */
console.log("log() into the module, through the real engine");
St.newGame("bk_hearthstone");
{
  const { s } = rig();
  St.setSfxHook((k, c) => s.event(k, c));
  const lines = [["milestone", "milestone"], ["bad", "bad"], ["rep", "rep"], ["xp", "xp"]];
  for (const [cls, cue] of lines) { const n = s.probe.cues.length; St.log("a line", cls); eq(s.probe.cues.slice(n), [cue], `log(..., "${cls}") asks for the ${cue} cue`); }
  for (const cls of ["money", "", "other"]) { const n = s.probe.cues.length; St.log("a line", cls); eq(s.probe.cues.length, n, `log(..., ${JSON.stringify(cls)}) asks for none`); }
  { const n = s.probe.cues.length; St.log("a line"); eq(s.probe.cues.length, n, "log() with no class asks for none"); }
  { const n = s.probe.cues.length; St.addXP(3, "test"); eq(s.probe.cues.slice(n), ["xp"], "addXP (the real helper) logs an xp line, so an xp cue"); }
  { const n = s.probe.cues.length; St.addRep(-2, "test"); eq(s.probe.cues.slice(n), ["bad"], "a falling reputation logs a bad line, so a bad cue"); }
  { const n = s.probe.cues.length; St.addCash(500, "test"); eq(s.probe.cues.length, n, "cash coming in logs the money class: no cue"); }
  // a hook that throws never stops log()
  St.setSfxHook(() => { throw new Error("boom"); });
  let threw = false; try { St.log("x", "bad"); } catch (e) { threw = true; }
  ok(!threw && St.S.log[0].text === "x", "a hook that throws does not stop log() from writing its line");
  St.setSfxHook(null);
  let hookCalls = 0; St.setSfxHook(() => { hookCalls++; }); St.setSfxHook(null);
  St.log("y", "bad");
  eq(hookCalls, 0, "with the hook cleared (every node suite) log() asks nobody");
}

/* ------------------------------------------------- a deal, and the day end */
console.log("a deal and End day, through the real engine");
{
  const { s } = rig();
  St.newGame("bk_hearthstone");
  St.setSfxHook((k, c) => s.event(k, c));
  const rec = Clients.meetClient("cl_0001");
  const l = DB.listings["ls_0001"];
  Deals.startViewing(rec, l);
  const deal = Deals.writeOffer(rec, l, 160000, { closeDays: 21 });
  const n = s.probe.cues.length;
  Deals.acceptDeal(deal);
  eq(s.probe.cues[n], "deal", "acceptDeal asks for the deal cue first");
  const m = s.probe.cues.length;
  Cal.endDay();
  ok(s.probe.cues.slice(m).includes("day"), "endDay asks for the day cue", JSON.stringify(s.probe.cues.slice(m)));
  eq(s.probe.cues.slice(m)[0], "day", "...before the lines the new day writes");
  St.setSfxHook(null);
}
{
  // the deal and the day are the same game with no hook: nothing is asked, nothing breaks
  St.newGame("bk_hearthstone"); St.setSfxHook(null);
  const rec = Clients.meetClient("cl_0001");
  let threw = false; try { Cal.endDay(); Cal.endDay(); } catch (e) { threw = true; }
  ok(!threw, "End day runs with no hook installed");
}

/* ------------------------------------------------- the first gesture */
console.log("the first gesture");
{
  const r = rig();
  r.s.event("log", "milestone"); r.tick();
  eq(r.made, 0, "asking for a cue before any gesture makes no AudioContext");
  eq(r.s.probe.played, ["milestone"], "...though the batch still resolves");
  r.s.unlock();
  eq([r.made, r.ctx.resumed], [1, 1], "unlock makes the context and calls resume() on it");
  r.s.unlock();
  eq(r.made, 1, "a second unlock makes no second context");
  eq(r.ctx.gains.filter(g => g.out.includes(r.ctx.destination)).length, 1, "one master gain goes to the destination");
  r.s.event("log", "bad"); r.tick();
  eq(r.ctx.started.length, 1, "after the gesture a cue starts one source");
}
{
  const listeners = {};
  const target = { addEventListener: (e, f) => { (listeners[e] ||= new Set()).add(f); }, removeEventListener: (e, f) => listeners[e] && listeners[e].delete(f) };
  const r = rig({}, { refuseResume: true });
  r.s.wireGesture(target);
  eq(Object.keys(listeners).sort(), ["keydown", "pointerdown", "touchend"], "wireGesture listens for a press, a key and a touch");
  eq(r.made, 0, "...and makes nothing yet");
  [...listeners.pointerdown][0]();
  ok(r.made === 1 && r.ctx.resumed === 1, "a press makes the context and resumes it");
  ok(listeners.pointerdown.size === 1, "a context that stayed suspended keeps the listeners");
  r.ctx.state = "running"; [...listeners.pointerdown][0]();
  ok(listeners.pointerdown.size === 0, "once it runs the listeners come off");
}

/* ----------------------------------------------------- bursts do not stack */
console.log("a burst of lines");
{
  const r = rig(); r.s.unlock();
  for (const c of ["xp", "rep", "bad", "xp", "rep", "milestone", "bad"]) r.s.event("log", c);
  r.tick();
  eq(r.s.probe.played, ["milestone"], "seven lines in one tick play ONE cue, the most important (milestone)");
  eq(r.ctx.started.length, 1, "...and start one source");
}
{
  const r = rig(); r.s.unlock();
  for (const c of ["xp", "rep", "xp"]) r.s.event("log", c);
  r.tick();
  eq(r.s.probe.played, ["rep"], "rep outranks xp");
}
{
  const r = rig(); r.s.unlock();
  r.s.event("log", "xp"); r.s.event("log", "rep"); r.s.event("log", "bad"); r.s.event("deal");
  r.tick();
  eq(r.s.probe.played, ["deal"], "a deal outranks bad, rep and xp");
  const q = rig(); q.s.unlock();
  q.s.event("deal"); q.s.event("log", "milestone"); q.tick();
  eq(q.s.probe.played, ["milestone"], "...and a milestone outranks the deal");
}
{
  const r = rig(); r.s.unlock();
  r.s.event("day"); for (let i = 0; i < 12; i++) r.s.event("log", i % 2 ? "rep" : "xp"); r.s.event("log", "milestone");
  r.tick();
  eq(r.s.probe.played, ["day", "milestone"], "a day end with a dozen lines plays the page turn and one cue, no more");
  const at = r.ctx.started.map(x => x.at);
  ok(at[1] - at[0] >= A.DAY_LEAD_SECS - 1e-9, "...the cue after the page turn, not on top of it", JSON.stringify(at));
}
{
  const r = rig(); r.s.unlock();
  r.s.event("log", "bad"); r.tick();
  r.ctx.currentTime = 0.05; r.s.event("log", "bad"); r.tick();
  eq([r.ctx.started.length, r.s.probe.throttled], [1, 1], "a second batch within 120 ms of the first is dropped and counted");
  r.ctx.currentTime = 0.5; r.s.event("log", "bad"); r.tick();
  eq(r.ctx.started.length, 2, "a batch after the gap plays");
  r.ctx.state = "suspended"; r.ctx.currentTime = 0.5;
  r.s.event("log", "bad"); r.tick(); r.s.event("log", "bad"); r.tick();
  eq(r.s.probe.throttled, 1, "a suspended clock stands still, so it never throttles");
}
{
  // a flush that finds no event must not play
  const r = rig(); r.s.unlock(); r.s.flush();
  eq(r.s.probe.played, [], "a flush with nothing pending plays nothing");
  // an unmapped class never schedules a flush
  const q = rig(); q.s.unlock(); q.s.event("log", "money"); q.s.event("log", "");
  eq(q.queue.length, 0, "unmapped classes schedule nothing at all");
}

/* ----------------------------------------------------------- the mute */
console.log("the mute");
{
  const st = memStorage();
  const r = rig({ storage: () => st }); r.s.unlock();
  eq(r.s.muted(), false, "sound starts on (D2)");
  r.s.setMuted(true);
  eq(st.m, { "closingTime.sound": "off" }, "muting writes the new key and nothing else");
  const master = r.ctx.gains.find(g => g.out.includes(r.ctx.destination));
  ok(master.gain.calls.some(c => c[0] === 0), "the master gain goes to 0");
  for (const c of ["milestone", "bad", "rep", "xp"]) r.s.event("log", c);
  r.s.event("deal"); r.s.event("day"); r.tick();
  eq(r.ctx.started.length, 0, "muted, every cue is silent: no source starts");
  eq(r.s.probe.cues.length, 6, "...though the six cues were still asked for");
  const again = A.createSound({ makeContext: () => fakeContext(), storage: () => st });
  eq(again.muted(), true, "a new module over the same storage (a reload) starts muted");
  const r2 = rig({ storage: () => st }); r2.s.unlock();
  eq(r2.ctx.gains.find(g => g.out.includes(r2.ctx.destination)).gain.value, 0, "...and its master gain starts at 0");
  r.s.setMuted(false);
  eq(st.m, {}, "unmuting removes the key");
  r.ctx.currentTime = 5; r.s.event("log", "bad"); r.tick();
  eq(r.ctx.started.length, 1, "an unmuted cue sounds again");
  eq([A.SOUND_KEY, St.SAVE_KEY], ["closingTime.sound", "closingTime.save.v1"], "the new key is its own; the save key is untouched (#36)");
  ok(St.HALL_KEY === "closingTime.hall" && A.SOUND_KEY !== St.HALL_KEY, "...and so is the hall's");
}
console.log("blocked storage and no Web Audio");
{
  const boom = () => { throw new Error("SecurityError"); };
  let s, threw = false;
  try { s = A.createSound({ makeContext: () => fakeContext(), storage: boom }); } catch (e) { threw = true; }
  ok(!threw && s.muted() === false, "storage that throws on access reads as not muted");
  try { s.setMuted(true); } catch (e) { threw = true; }
  ok(!threw && s.muted() === true && s.probe.saveFailed === 1, "muting with blocked storage still mutes for the visit and counts the failed write");
  const t = A.createSound({ makeContext: () => fakeContext(), storage: () => ({ getItem: boom, setItem: boom, removeItem: boom }) });
  try { t.setMuted(true); t.setMuted(false); } catch (e) { threw = true; }
  ok(!threw, "getItem, setItem and removeItem that throw are swallowed");
  const warn = console.warn; console.warn = () => {};
  try {
    const none = A.createSound({ makeContext: () => { throw new Error("no AudioContext"); }, storage: () => memStorage(), schedule: f => f() });
    try { none.unlock(); none.event("log", "milestone"); none.event("day"); none.setMuted(true); } catch (e) { threw = true; }
    ok(!threw && none.available() === false, "a browser with no Web Audio: every call is a quiet no-op");
    const lone = A.createSound({ storage: () => null, schedule: f => f() });
    try { lone.unlock(); lone.event("deal"); } catch (e) { threw = true; }
    ok(!threw && !lone.started(), "the default makeContext with no AudioContext is survived too");
  } finally { console.warn = warn; }
  const r = rig(); r.s.unlock();
  r.ctx.createBufferSource = () => { throw new Error("boom"); };
  r.s.event("log", "bad"); try { r.tick(); } catch (e) { threw = true; }
  ok(!threw, "a source that throws mid-cue does not escape");
}

/* ------------------------------------------- loading a save plays nothing */
console.log("loading a save");
{
  const r = rig(); r.s.unlock();
  St.newGame("bk_hearthstone");
  St.setSfxHook((k, c) => r.s.event(k, c));
  const store = memStorage();
  St.save(store);
  r.s.probe.cues.length = 0;
  St.setSfxHook((k, c) => r.s.event(k, c));
  const loaded = St.loadSave(store);
  const career = JSON.parse(JSON.stringify(St.S));
  St.adoptState(St.repairCareer(career));
  r.tick();
  ok(loaded, "the save loads");
  eq([r.s.probe.cues, r.ctx.started.length], [[], 0], "loadSave, an import (adoptState + repair) and a finished-career enrol ask for no cue and start no source");
  St.setSfxHook(null);
}

/* ------------------------------------------------------- the levels */
console.log("the levels, measured on the samples");
{
  const RATE = 44100, rows = {};
  for (const id of A.CUE_IDS) {
    const d = A.renderCue(id, RATE);
    let peak = 0, sum = 0, bad = 0, last = 0;
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) bad++; const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; if (a > 0.002) last = i; }
    const db = 20 * Math.log10(peak);
    rows[id] = { peak: db, rms: 10 * Math.log10(sum / d.length), secs: d.length / RATE, last: last / RATE };
    ok(bad === 0, `${id}: every sample is a finite number`);
    ok(db > -60, `${id}: is not silent`, db.toFixed(1));
    ok(db <= -3, `${id}: peaks at or below -3 dBFS`, `${db.toFixed(1)} dBFS`);
    ok(rows[id].last < d.length / RATE - 0.02, `${id}: has died away before its buffer ends`, `${rows[id].last.toFixed(2)} s of ${rows[id].secs.toFixed(2)} s`);
    ok(rows[id].secs <= 10, `${id}: is at most 10 s long`);
  }
  const peaks = Object.values(rows).map(r => r.peak);
  const spread = Math.max(...peaks) - Math.min(...peaks);
  ok(spread <= 3, "the cues' peaks are within 3 dB of each other", `${spread.toFixed(2)} dB`);
  const rmss = Object.values(rows).map(r => r.rms);
  console.log("  levels: " + A.CUE_IDS.map(id => `${id} ${rows[id].peak.toFixed(1)} dBFS (rms ${rows[id].rms.toFixed(1)})`).join(", "));
  // the two voices that can overlap (page turn, then a cue 0.3 s later) never clip
  const day = A.renderCue("day", RATE), m = A.renderCue("milestone", RATE);
  const mix2 = new Float32Array(day.length + m.length + RATE);
  day.forEach((v, i) => { mix2[i] += v; }); m.forEach((v, i) => { mix2[i + Math.round(0.3 * RATE)] += v; });
  let pk = 0; for (const v of mix2) pk = Math.max(pk, Math.abs(v));
  ok(pk <= 0.7, "a page turn with a milestone 0.3 s behind it stays at or under about -3 dBFS summed", `${(20 * Math.log10(pk)).toFixed(1)} dBFS`);
  eq(A.renderCue("nope"), null, "an unknown cue renders nothing");
  const a = A.renderCue("deal", RATE), b = A.renderCue("deal", RATE);
  ok(a.every((v, i) => v === b[i]), "a cue renders the same samples every time (it has its own noise, not the game's)");
  const sigs = new Set(A.CUE_IDS.map(id => { const d = A.renderCue(id, RATE); let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + Math.round(d[i] * 1e4)) | 0; return h; }));
  eq(sigs.size, 6, "the six cues are six different sounds");
}

/* ------------------------------------------- the module touches no game state */
console.log("no game state, no RNG");
{
  const src = fs.readFileSync(path.join(HERE, "..", "js", "audio.js"), "utf8");
  ok(!/Math\.random|from "\.\/state\.js"|rand\(/.test(src.replace(/\/\/.*$/gm, "")), "audio.js imports no game state and calls no random");
  St.newGame("bk_hearthstone");
  const r = rig(); r.s.unlock();
  const snap = JSON.stringify(St.S);
  for (const c of ["milestone", "bad", "rep", "xp"]) r.s.event("log", c);
  r.s.event("deal"); r.s.event("day"); r.tick(); r.s.setMuted(true);
  eq(JSON.stringify(St.S) === snap, true, "playing every cue changes nothing in the career");
}

/* --------------------------------------------------------- the page's seams */
console.log("the page's seams");
ok(/<div id="save-bar"><\/div>\s*(<!--[\s\S]*?-->\s*)?<button[^>]*id="soundBtn"[^>]*aria-pressed="false"[^>]*>Mute<\/button>/.test(html), "the footer has a native Mute button after the save bar, aria-pressed false to begin with");
ok(/btn\.setAttribute\("aria-pressed", sound\.muted\(\) \? "true" : "false"\)/.test(mainJs) && !/textContent\s*=/.test(mainJs.slice(mainJs.indexOf("function mountSound"), mainJs.indexOf("async function boot"))), "main.js sets aria-pressed and never swaps the label");
ok(/setSfxHook\(\(kind, cls\) => sound\.event\(kind, cls\)\)/.test(mainJs), "main.js points the hook at the module");
ok(/wireGesture\(document\)/.test(mainJs), "the first press is wired on the document");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
