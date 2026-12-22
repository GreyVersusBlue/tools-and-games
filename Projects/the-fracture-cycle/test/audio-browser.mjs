// test/audio-browser.mjs — The Fracture Cycle's sound, in Chromium (AU21, #1123).
//
//   node Projects/the-fracture-cycle/test/audio-browser.mjs
//
// Two halves. The first renders audio.js's graph in an OfflineAudioContext (the
// runner has no ffmpeg; the browser is the one thing that has the Web Audio
// nodes) and measures it: the drone is a bed (K-weighted, integrated, at or
// below -30 LUFS), every one-shot peaks at or below -3 dBFS and well above the
// bed, nothing clicks when the drone starts, changes or stops, and the drone
// does what the story says (the filter closes and a minor second enters at
// dire; a glassy partial arrives with a fragment). The second half plays the
// real page: a real dire path by real clicks, the cue each click makes, the
// drone's state on the dire step, a restart, the mute across reloads, a blocked
// storage, a hidden tab.
//
// Borrows Tools/board-check's harness like browser.mjs does; port 8183.

import { serve, launch, prepPage } from "../../../Tools/board-check/harness.mjs";
import { loadStory } from "./story.mjs";
import { render, SCENARIOS, RATE } from "./audio-render.mjs";
import { measure } from "./loudness.mjs";
import * as A from "../audio.js";

const PORT = 8183;
const server = await serve(PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const URL_ = `${BASE}/Projects/the-fracture-cycle.html`;

let pass = 0, fail = 0;
const ok = (cond, label, detail = "") => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? "  " + detail : ""}`); }
};
const eq = (label, a, b) => ok(JSON.stringify(a) === JSON.stringify(b), label, `got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const group = t => console.log(`\n${t}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await launch();
const puppeteer = p => p.__engine === "puppeteer";
const pages = [];
async function open() {
  const page = await prepPage(browser, BASE, { dsf: 1, width: 1280, height: 1400 });
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.errors = errors;
  pages.push(page);
  return page;
}
const addInit = (page, fn) => (puppeteer(page) ? page.evaluateOnNewDocument(fn) : page.addInitScript(fn));
async function until(page, fn, ms = 4000) {
  for (const t0 = Date.now(); ;) {
    const v = await page.evaluate(fn);
    if (v) return v;
    if (Date.now() - t0 > ms) return null;
    await sleep(25);
  }
}

/* ---------------- offline: the levels ---------------- */
group("offline render: the levels");

const page = await open();
await page.goto(URL_, { waitUntil: "load" });
const audio = {};
for (const name of Object.keys(SCENARIOS)) audio[name] = await render(page, BASE, name);

const db = x => 20 * Math.log10(x);
const peakOf = (x, a = 0, b = x.length) => { let m = 0; for (let i = a; i < b; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return db(m); };
const seg = (x, from, to) => x.slice(Math.round(from * RATE), Math.round(to * RATE));
const BED_LUFS = -30;
const bedNames = ["drone-calm", "drone-fragments", "drone-dire", "drone-turns", "drone-gains"];
const lufs = {};
for (const n of bedNames) {
  const m = measure([seg(audio[n], 4, SCENARIOS[n].seconds)], RATE);
  lufs[n] = m.integrated;
  ok(m.integrated <= BED_LUFS && m.integrated >= -45, `${n}: ${m.integrated.toFixed(1)} LUFS integrated, a bed (at or below ${BED_LUFS}, not silent)`);
}
const bedPeak = Math.max(...bedNames.map(n => peakOf(audio[n])));
ok(bedPeak <= -20, `the loudest sample of any bed is ${bedPeak.toFixed(1)} dBFS`);
const shots = {};
for (const n of ["click", "shimmer", "bell"]) {
  shots[n] = measure([audio[n]], RATE);
  ok(shots[n].peak <= -3, `${n} peaks at ${shots[n].peak.toFixed(1)} dBFS, at or below -3`);
  ok(shots[n].peak >= bedPeak + 12, `${n} sits ${(shots[n].peak - bedPeak).toFixed(1)} dB over the loudest bed sample (at least 12)`);
}
{
  const mix = measure([audio["mix"]], RATE);
  ok(mix.peak <= -3, `the one-shots over the drone still peak at ${mix.peak.toFixed(1)} dBFS, at or below -3`);
  const calm = audio["mix"];
  const around = (t0, ms) => peakOf(calm, Math.round(t0 * RATE), Math.round((t0 + ms / 1000) * RATE));
  ok(around(5.0, 80) >= peakOf(calm, 3 * RATE, 4.9 * RATE) + 12, "in the mix the click stands at least 12 dB over the bed beside it");
}

/* ---------------- offline: nothing clicks ---------------- */
group("offline render: no click when the drone starts, changes or stops");
const steepest = (x, a = 0, b = x.length) => { let m = 0; for (let i = Math.max(a, 1); i < b; i++) { const d = Math.abs(x[i] - x[i - 1]); if (d > m) m = d; } return m; };
{
  const steady = steepest(audio["drone-calm"], 4 * RATE, 14 * RATE);
  const worst = Math.max(steady, steepest(audio["drone-dire"], 4 * RATE, 14 * RATE));
  ok(steady > 0, `the settled bed moves about ${db(steady).toFixed(1)} dBFS per sample at its steepest`);
  for (const n of ["drone-calm", "drone-fragments", "drone-dire", "drone-turns", "drone-gains", "drone-stops"]) {
    const s = steepest(audio[n]);
    ok(s <= worst * 1.5, `${n}: steepest step over the whole render is ${db(s).toFixed(1)} dBFS, no worse than the settled bed's ${db(worst).toFixed(1)} (+3.5 dB)`);
  }
  const stops = audio["drone-stops"];
  const drop = db(Math.sqrt(seg(stops, 8.0, 8.03).reduce((m, v) => m + v * v, 0))) - db(Math.sqrt(seg(stops, 7.97, 8.0).reduce((m, v) => m + v * v, 0)));
  ok(drop >= -3, `the instant the drone is told to stop it is only ${drop.toFixed(1)} dB lower than the instant before: it fades, it does not cut`);
  ok(peakOf(stops, 10.5 * RATE) < -80, `the drone is silent a few seconds after it stops (${peakOf(stops, 10.5 * RATE).toFixed(1)} dBFS)`);
  ok(peakOf(audio["drone-calm"], 0, 0.02 * RATE) < -50, `the first 20 ms of a drone is at most ${peakOf(audio["drone-calm"], 0, 0.02 * RATE).toFixed(1)} dBFS: it fades in, it does not start`);
}

/* ---------------- offline: the drone does what the story says ---------------- */
group("offline render: the drone turns with the story");
function goertzel(x, f) {
  const w = 2 * Math.PI * f / RATE, c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) { const s = x[i] + c * s1 - s2; s2 = s1; s1 = s; }
  return db(Math.sqrt((s1 * s1 + s2 * s2 - c * s1 * s2)) / x.length * 2 + 1e-12);
}
const rms = x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return db(Math.sqrt(s / x.length)); };
const bright = x => { const d = new Float32Array(x.length - 1); for (let i = 1; i < x.length; i++) d[i - 1] = x[i] - x[i - 1]; return rms(d) - rms(x); };
{
  const t = audio["drone-turns"];
  const before = seg(t, 3, 5.9), during = seg(t, 11, 13.9), after = seg(t, 21.5, 24);
  const brightBefore = bright(before), brightDuring = bright(during), brightAfter = bright(after);
  ok(brightDuring <= brightBefore - 6, `at dire the filter closes: the bed loses ${(brightBefore - brightDuring).toFixed(1)} dB of brightness`);
  ok(Math.abs(brightAfter - brightBefore) <= 3, `and it eases back when alignment recovers (${brightAfter.toFixed(1)} vs ${brightBefore.toFixed(1)} dB)`);
  const m2 = f => goertzel(f, A.MINOR_SECOND);
  ok(m2(during) >= m2(before) + 12, `a minor second enters at dire: ${A.MINOR_SECOND.toFixed(1)} Hz is ${(m2(during) - m2(before)).toFixed(1)} dB stronger`);
  ok(m2(after) <= m2(during) - 12, `and leaves when alignment recovers (${(m2(during) - m2(after)).toFixed(1)} dB weaker)`);
  const early = seg(t, 6.0, 6.3), settled = seg(t, 11, 12);
  ok(rms(early) !== rms(settled), "the change is gradual (a quarter of a second in, it is not yet where it will settle)");
  const g = audio["drone-gains"];
  const partial = (x, f) => goertzel(x, f);
  ok(partial(seg(g, 10, 13), A.GLASS.invoker) >= partial(seg(g, 2, 5), A.GLASS.invoker) + 20, `a fragment adds its glassy partial (${A.GLASS.invoker} Hz is ${(partial(seg(g, 10, 13), A.GLASS.invoker) - partial(seg(g, 2, 5), A.GLASS.invoker)).toFixed(1)} dB stronger)`);
  const three = audio["drone-fragments"], none = audio["drone-calm"];
  ok(Object.values(A.GLASS).every(f => goertzel(seg(three, 6, 10), f) >= goertzel(seg(none, 6, 10), f) + 20), "three fragments, three partials");
  const dire = audio["drone-dire"];
  ok(goertzel(seg(dire, 6, 12), A.GLASS.dire) < goertzel(seg(three, 6, 10), A.GLASS.dire) - 10, "a partial a fragment did not bring is not there");
}

/* ---------------- the real page ---------------- */
group("the real page: a dire path by real clicks");
const story = loadStory();
const { paths } = story.enumerate();
const shown = p => p.steps.map((st, i) => (i === 0 ? story.initialState() : JSON.parse(p.steps[i - 1].after)));
const direPath = paths.filter(p => shown(p).some(s => s.align <= -2)).sort((a, b) => a.steps.length - b.steps.length)[0];
const choiceCount = () => document.querySelectorAll("#choices .choice-btn").length;
const probe = pg => pg.evaluate(() => {
  const a = window.__fractureAudio;
  return { key: a.key(), cues: [...a.probe.cues], played: { ...a.probe.played }, started: a.started(), state: a.state(), muted: a.muted(),
    pressed: document.getElementById("muteBtn").getAttribute("aria-pressed"), label: document.getElementById("muteBtn").textContent,
    save: localStorage.getItem("fracture-cycle.muted"), tracker: localStorage.getItem("fracture-cycle-v1"), title: document.getElementById("nodeTitle").textContent };
});
async function clickChoice(pg, k) {
  const n = await pg.evaluate(choiceCount);
  const btn = (await pg.$$("#choices .choice-btn"))[k];
  if (!btn) throw new Error(`no choice ${k} of ${n}`);
  await btn.click();
}
{
  const p0 = await probe(page);
  eq("before a gesture there is no context", [p0.started, p0.state, p0.cues], [false, "none", []]);
  eq("the drone is already where a fresh game puts it", p0.key, "calm|glass:0");
  eq("the button is named Mute and is not pressed (sound starts on)", [p0.label, p0.pressed], ["Mute", "false"]);

  const states = shown(direPath);
  const expectKey = i => {
    const id = direPath.steps[i].id;
    return A.targetKey(A.droneTarget(states[i], story.nodes[id].ending ? id : null));
  };
  const seen = [p0.key];
  let heldBefore = 0, shimmers = 0;
  for (let i = 0; i < direPath.picks.length; i++) {
    await clickChoice(page, direPath.picks[i]);
    if (states[i + 1].fragments.length > states[i].fragments.length) shimmers++;
    const p = await probe(page);
    seen.push(p.key);
    if (i === 0) ok(p.started && p.state !== "none", "the first click makes the context");
  }
  const end = await probe(page);
  eq("after the whole path the drone's state at every step is the pure function's", seen, states.map((s, i) => expectKey(i)));
  const first = states.findIndex(s => s.align <= -2);
  ok(seen[first].startsWith("dire") && seen[first - 1].startsWith("calm"), `the drone turned on the dire step (${direPath.steps[first].id}): ${seen[first - 1]} -> ${seen[first]}`);
  const steps = direPath.picks.length;
  eq("one click per choice, one shimmer per fragment gained, one bell at the end",
    [end.cues.filter(c => c === "click").length, end.cues.filter(c => c === "shimmer").length, end.cues.filter(c => c === "bell").length], [steps, shimmers, 1]);
  eq("the bell is the last cue", end.cues.at(-1), "bell");
  const ran = await until(page, () => window.__fractureAudio.state() === "running");
  ok(ran, "the context is running after the gesture (resume() ran)");
  const ctxPlayed = end.played;
  ok(ctxPlayed.click === steps && ctxPlayed.bell === 1, "and every cue asked for was played", JSON.stringify(ctxPlayed));
  ok(page.errors.length === 0, "no page error", page.errors.join(" | "));

  // restart: the drone comes back calm and nothing is replayed
  const cuesBefore = end.cues.length;
  await page.click("#restartBtn");
  const r = await probe(page);
  eq("a restart puts the drone back calm with no glass", r.key, "calm|glass:0");
  eq("and replays no cue", r.cues.length, cuesBefore);
}

group("the real page: the mute");
{
  const pg = await open();
  await pg.goto(URL_, { waitUntil: "load" });
  await pg.evaluate(() => localStorage.clear());
  await pg.reload({ waitUntil: "load" });
  await pg.click("#muteBtn");
  let p = await probe(pg);
  eq("pressing Mute presses it (the label stays Mute) and writes the new key", [p.label, p.pressed, p.save, p.muted], ["Mute", "true", "1", true]);
  ok(p.started, "a press is a gesture: the context is made");
  const gain0 = await until(pg, () => window.__fractureAudio.masterGain() === 0);
  ok(gain0, "the master gain is 0");
  await clickChoice(pg, 0);
  p = await probe(pg);
  eq("a muted click is asked for and plays nothing", [p.cues, p.played], [["click"], { click: 0, shimmer: 0, bell: 0 }]);
  await pg.reload({ waitUntil: "load" });
  p = await probe(pg);
  eq("after a reload it is still muted, before any gesture", [p.pressed, p.muted, p.started, p.save], ["true", true, false, "1"]);
  await pg.click("#muteBtn");
  p = await probe(pg);
  eq("pressing again unmutes and removes the key", [p.pressed, p.muted, p.save], ["false", false, null]);
  await clickChoice(pg, 0);
  p = await probe(pg);
  ok(p.played.click === 1, "and the click sounds again");
  const g1 = await until(pg, () => window.__fractureAudio.masterGain() === 1);
  ok(g1, "with the master gain back at 1");
  await pg.reload({ waitUntil: "load" });
  p = await probe(pg);
  eq("after another reload it is unmuted", [p.pressed, p.muted], ["false", false]);
  ok(pg.errors.length === 0, "no page error", pg.errors.join(" | "));
  const keyed = await pg.evaluate(() => document.getElementById("muteBtn").matches("button[aria-pressed]") && document.getElementById("muteBtn").textContent === "Mute");
  ok(keyed, "the control is a button named Mute with aria-pressed");
}

group("the real page: a blocked storage, a hidden tab, a loaded save");
{
  const pg = await open();
  await addInit(pg, () => {
    const boom = () => { throw new Error("blocked"); };
    Storage.prototype.getItem = boom; Storage.prototype.setItem = boom; Storage.prototype.removeItem = boom;
  });
  await pg.goto(URL_, { waitUntil: "load" });
  const booted = await pg.evaluate(() => !!window.__fractureAudio && document.getElementById("nodeTitle").textContent.length > 0);
  ok(booted, "with storage blocked the page still draws and the sound still builds");
  await pg.click("#muteBtn");
  const pressed = await pg.evaluate(() => document.getElementById("muteBtn").getAttribute("aria-pressed"));
  ok(pressed === "true", "and Mute still mutes, for the visit");
  const fails = await pg.evaluate(() => window.__fractureAudio.probe.saveFailed);
  ok(fails === 1, "the failed write is counted, not thrown", String(fails));
  ok(pg.errors.length === 0, "no page error with storage blocked", pg.errors.join(" | "));
}
{
  const pg = await open();
  await pg.goto(URL_, { waitUntil: "load" });
  await clickChoice(pg, 0);
  ok(await until(pg, () => window.__fractureAudio.state() === "running"), "a click starts the context");
  await pg.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  ok(await until(pg, () => window.__fractureAudio.state() === "suspended"), "hiding the tab suspends the drone");
  await pg.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  ok(await until(pg, () => window.__fractureAudio.state() === "running"), "showing it again resumes it");
}
{
  const pg = await open();
  await pg.goto(URL_, { waitUntil: "load" });
  await pg.evaluate(() => localStorage.clear());
  await pg.reload({ waitUntil: "load" });
  for (const k of direPath.picks) await clickChoice(pg, k);
  const saved = (await probe(pg)).tracker;
  ok(saved && saved.includes("end_dire"), "a played-out ending is in the save");
  await pg.reload({ waitUntil: "load" });
  const p = await probe(pg);
  eq("a page that loaded a save starts calm and plays nothing", [p.key, p.cues, p.started], ["calm|glass:0", [], false]);
  eq("and the save is as it was", p.tracker, saved);
}

console.log(`\n${pass} passed, ${fail} failed`);
for (const pg of pages) await pg.close().catch(() => {});
await browser.close().catch(() => {});
server.close();
process.exit(fail ? 1 : 0);
