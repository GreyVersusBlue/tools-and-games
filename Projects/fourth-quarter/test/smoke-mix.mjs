// smoke-mix.mjs — node test/smoke-mix.mjs [--table]
//
// The mix (#942): how loud each sound is once js/audio.js has played it, and
// whether each role is still in its band. No DOM, no decoder.
//
// A sound's level here is its file's loudness (audio/levels.json, measured by
// tools/measure-audio.mjs) plus the gain audio.js sets on the element, which
// this file asks audio.js for (gainFor) and also reads off a stubbed Audio
// element, plus the multiplier each call site in js/ passes, which this file
// reads out of the source. One-shots are compared by their loudest 400 ms and
// loops by their gated programme loudness, both LUFS by ITU-R BS.1770.
//
// What it cannot do is decode: Node has no Vorbis or MP3 decoder and CI has no
// ffmpeg. So the file loudness is a committed measurement and what holds it to
// the file is the SHA-256 beside it. Replace a sound and this suite is red
// until tools/measure-audio.mjs has been run where a decoder is.
//
// Nobody has listened to the mix these bands describe. The bands are the
// arithmetic of #942, not a judgement that it sounds right; that is Devon's.
// --table prints the README's before-and-after table.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure } from "../tools/loudness.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const ok = (cond, name) => { cond ? pass++ : (fail++, console.error("FAIL:", name)); };
const dB = (g) => 20 * Math.log10(g);
const f1 = (v) => (v < 0 ? "" : "+") + v.toFixed(1);

// ---- the meter itself, against the standard's own reference tone ----
// BS.1770: a 997 Hz sine at -23 dBFS in both channels reads -23.0 LUFS.
{
  const fs = 48000, n = fs * 5, amp = Math.pow(10, -23 / 20);
  const tone = Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * 997 * i / fs));
  const st = measure([tone, tone], fs);
  ok(Math.abs(st.integrated + 23) < 0.05 && Math.abs(st.momentary + 23) < 0.05, `a 997 Hz tone at -23 dBFS in stereo reads -23.0 LUFS (${st.integrated.toFixed(2)})`);
  ok(Math.abs(st.peak + 23) < 0.01, "and peaks at -23.0 dBFS");
  ok(Math.abs(measure([tone], fs).integrated + 23) < 0.05, "a mono file is counted on both speakers, so the same tone in mono reads the same");
  const at = (hz) => { const t = Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / fs)); return measure([t, t], fs).integrated + 23; };
  ok(Math.abs(at(4000) - 3.28) < 0.1 && Math.abs(at(50) + 4.63) < 0.1 && at(25) < -10, `the K-weighting is on: the same tone reads 3.3 dB higher at 4 kHz and 4.6 lower at 50 Hz (${at(4000).toFixed(2)}, ${at(50).toFixed(2)})`);
  const click = new Float32Array(480).fill(amp);
  ok(measure([click, click], fs).integrated === null && measure([click, click], fs).momentary < -40, "a 10 ms clip has no programme loudness and is weighed inside 400 ms");
  const half = Float32Array.from(tone, (v, i) => i < n / 2 ? v : 0);
  ok(Math.abs(measure([half, half], fs).integrated + 23) < 0.3, "the gate drops the silent half of a clip instead of averaging it in");
}

// ---- audio.js, played into a stub Web Audio graph ----
// AU02 (#1095): audio.js builds BufferSource -> a per-key GainNode (the trim)
// -> one master GainNode -> destination. The stub records every node, so what
// is asserted is the number sitting on the gain nodes, which is what an iPad
// plays, instead of the .volume an <audio> element carries and iOS ignores.
const gains = [], sources = [], fetched = [];
const param = (value) => ({ value, setTargetAtTime(v) { this.value = v; }, setValueAtTime() {}, linearRampToValueAtTime(v) { this.value = v; } });
globalThis.AudioContext = class {
  constructor() { this.state = "suspended"; this.currentTime = 0; this.destination = { dest: true }; this.resumed = 0; }
  createGain() { const g = { gain: param(1), connect(n) { g.to = n; return n; } }; gains.push(g); return g; }
  createBufferSource() { const s = { buffer: null, loop: false, started: 0, stopped: 0, start() { s.started++; }, stop() { s.stopped++; }, connect(n) { s.to = n; return n; } }; sources.push(s); return s; }
  decodeAudioData(ab) { return Promise.resolve({ url: ab.url, duration: 1 }); }
  resume() { this.state = "running"; this.resumed++; return Promise.resolve(); }
};
// every .mp3 is served; the .ogg URLs in MISSING_MP3 are asked for after a 404
let MISSING_MP3 = new Set();
globalThis.fetch = async (url) => {
  fetched.push(url);
  const bad = MISSING_MP3.has(url.replace(/\.ogg$/, ".mp3")) && url.endsWith(".mp3") || (MISSING_MP3.has("*") && url.endsWith(".mp3"));
  const ab = new ArrayBuffer(8); ab.url = url;
  return { ok: !bad, status: bad ? 404 : 200, arrayBuffer: async () => ab };
};
const flush = () => new Promise((r) => setTimeout(r, 5));
const audio = await import("../js/audio.js");
const FILES = audio.files();
const KEYS = Object.keys(FILES);
/** The chain a started source feeds: { src, key gain, master gain } */
const chain = (src) => ({ src, key: src.to, master: src.to && src.to.to });

ok(KEYS.length === 22, `audio.js plays 22 sounds (${KEYS.length})`);
ok(KEYS.every((k) => typeof audio.TRIM[k] === "number" && audio.TRIM[k] > 0 && audio.TRIM[k] <= 1), "every one has a trim over 0 and no more than 1: " + KEYS.filter((k) => !(audio.TRIM[k] > 0 && audio.TRIM[k] <= 1)).join(" "));
ok(Object.keys(audio.TRIM).every((k) => FILES[k]), "and the trim table names no sound that is not there: " + Object.keys(audio.TRIM).filter((k) => !FILES[k]).join(" "));
ok(JSON.stringify(audio.TRIM) === JSON.stringify({"orderDing": 0.28, "ticketReady": 0.6, "cashRegister": 0.25, "qteHit": 0.18, "qteMiss": 0.56, "stingerKickoff": 0.85, "stingerFinal": 0.1, "uiClick": 0.85, "uiOpen": 0.14, "uiClose": 0.14, "crowdGroan": 0.25, "crowdCheer": 0.34, "stormOut": 0.22, "footstepA": 0.8, "footstepB": 0.36, "footstepC": 0.81, "footstepD": 0.81, "footstepE": 0.36, "footstepF": 0.36, "barBed": 0.08, "sizzle": 0.6, "pour": 0.6}), "the trim table is #942's and AU28's four new takes, value for value: AU02 moved the playback, not the mix");
ok(audio.MASTER === 0.8, "the master volume is 0.8, as it was");
ok(audio.getMasterVolume() === 0.8 && audio.masterGain() === 0.8, "and it is what the master gain starts at");
ok(audio.gainFor("orderDing") === audio.TRIM.orderDing && audio.gainFor("cashRegister", 0.7) === 0.7 * audio.TRIM.cashRegister, "gainFor is the trim and the call site's number multiplied; the master is a node of its own");
ok(audio.gainFor("orderDing", 50) === 1 && audio.gainFor("orderDing", -1) === 0, "and is held between 0 and 1");
ok(KEYS.every((k) => FILES[k].mp3 === FILES[k].file.replace(/\.ogg$/, ".mp3") && FILES[k].mp3.endsWith(".mp3")), "every sound names an MP3 sibling of its OGG");
for (const key of KEYS.filter((k) => !FILES[k].loop)) {
  sources.length = 0; gains.length = 0; fetched.length = 0;
  audio.playSfx(key);
  await flush();
  const c = chain(sources.find((s) => s.started));
  ok(c.src && c.src.buffer && c.src.buffer.url === FILES[key].mp3 && !c.src.loop, `playSfx("${key}") plays ${FILES[key].mp3} once`);
  ok(c.key && c.key.gain.value === audio.gainFor(key) && c.key.gain.value === audio.TRIM[key], `"${key}" goes through a gain node set to its trim, ${audio.TRIM[key]}`);
  ok(c.master && c.master.gain.value === audio.MASTER && c.master.to && c.master.to.dest, `and on through one master node at ${audio.MASTER} to the destination`);
}
{
  // one master node: every chain above ends in the same node
  sources.length = 0; audio.playSfx("orderDing"); audio.playSfx("uiClick"); await flush();
  const ms = sources.filter((s) => s.started).map((s) => chain(s).master);
  ok(ms.length === 2 && ms[0] === ms[1], "two sounds share the one master node");
  audio.playSfx("orderDing"); await flush();
  ok(sources.filter((s) => s.started).length === 3, "a repeat of a sound starts a new source: overlapping triggers do not cut each other off");
}
for (const key of KEYS.filter((k) => FILES[k].loop)) {
  sources.length = 0;
  audio.startLoop(key);
  await flush();
  const s = sources.find((x) => x.started), c = chain(s);
  ok(s && s.loop && s.buffer.url === FILES[key].mp3, `startLoop("${key}") loops ${FILES[key].mp3}`);
  ok(c.key.gain.value === audio.gainFor(key) && c.master.gain.value === audio.MASTER && audio.isLoopPlaying(key), `"${key}" plays at its trim ${audio.TRIM[key]} through the master`);
  audio.startLoop(key); await flush();
  ok(sources.filter((x) => x.started).length === 1, `a second startLoop("${key}") does not start another`);
  audio.setMuted(true);
  const silent = c.master.gain.value === 0 && c.key.gain.value === audio.gainFor(key);
  audio.setMuted(false);
  ok(silent && c.master.gain.value === audio.MASTER, `and "${key}" is silenced at the master by a mute and comes back at the same level`);
  audio.setMasterVolume(0.4);
  const halved = Math.abs(c.master.gain.value * c.key.gain.value - audio.TRIM[key] * 0.4) < 1e-12;
  audio.setMasterVolume(audio.MASTER);
  ok(halved, `and "${key}" follows the master volume`);
  audio.stopLoop(key);
  ok(s.stopped === 1 && !audio.isLoopPlaying(key), `and stopLoop("${key}") stops it`);
}
{
  sources.length = 0;
  audio.setMuted(true); audio.playSfx("orderDing"); await flush(); audio.setMuted(false);
  ok(sources.every((a) => !a.started), "a muted one-shot is not played");
  audio.setMasterVolume(7); const hi = audio.getMasterVolume(); audio.setMasterVolume(-3); const lo = audio.getMasterVolume(); audio.setMasterVolume(NaN); const nan = audio.getMasterVolume(); audio.setMasterVolume(audio.MASTER);
  ok(hi === 1 && lo === 0 && nan === audio.MASTER, "the master volume is held between 0 and 1");
}
{
  // MP3 first, the OGG when the MP3 is not there
  sources.length = 0; fetched.length = 0;
  MISSING_MP3 = new Set(["*"]);
  const fresh = await import("../js/audio.js?fresh"); // a second copy of the module, so nothing is cached yet
  fresh.preload("uiOpen");
  await flush();
  MISSING_MP3 = new Set();
  const asked = fetched.filter((u) => u.includes("ui-station-open"));
  ok(asked.length === 2 && asked[0].endsWith(".mp3") && asked[1].endsWith(".ogg"), `the MP3 is asked for first and the OGG after a 404 (${asked.join(", ")})`);
}
{
  const r = await audio.resume();
  ok(r === true, "resume() reports a running context");
}

// ---- the call sites: which keys the game fires, and what each passes ----
const calls = []; // { key, vol, fn, where }
const badCalls = [];
for (const name of readdirSync(join(ROOT, "js")).filter((f) => f.endsWith(".js") && f !== "audio.js")) {
  const src = readFileSync(join(ROOT, "js", name), "utf8");
  const re = /audio\.(playSfx|startLoop)\(/g;
  for (let m; (m = re.exec(src));) {
    let depth = 1, i = re.lastIndex;
    while (depth && i < src.length) { if (src[i] === "(") depth++; else if (src[i] === ")") depth--; i++; }
    const argText = src.slice(re.lastIndex, i - 1);
    const where = `${name}:${src.slice(0, m.index).split("\n").length}`;
    // a key is any quoted word that is not the right-hand side of a comparison
    const keys = [...argText.replace(/[!=]==?\s*"\w+"/g, "").matchAll(/"(\w+)"/g)].map((x) => x[1]);
    const tail = argText.slice(argText.lastIndexOf('"') + 1).trim();
    const vol = tail === "" ? 1 : /^,\s*\d*\.?\d+$/.test(tail) ? Number(tail.slice(1)) : NaN;
    if (!keys.length || keys.some((k) => !FILES[k]) || Number.isNaN(vol)) badCalls.push(`${where} (${argText})`);
    for (const key of keys) calls.push({ key, vol, fn: m[1], where });
  }
}
ok(badCalls.length === 0, "every playSfx and startLoop call in js/ names its sounds and its volume in plain literals: " + badCalls.join("; "));
ok(calls.length >= 20, `${calls.length} calls read out of js/`);
// The two footsteps are played by audio.playStep(), which picks the take, so a
// call site names neither. What is pinned for them is that main.js calls it.
const STEPS = ["footstepA", "footstepB", "footstepC", "footstepD", "footstepE", "footstepF"];
const mainSrc = readFileSync(join(ROOT, "js", "main.js"), "utf8");
const stepCalls = mainSrc.match(/audio\.playStep\(\s*f\.vol\s*,\s*f\.body\s*\)/g) || [];
const playerStepCalls = mainSrc.match(/audio\.playStep\(\s*f\.vol\s*,\s*"player"\s*\)/g) || [];
ok(KEYS.every((k) => STEPS.includes(k) || calls.some((c) => c.key === k)), "every sound audio.js has is played somewhere: " + KEYS.filter((k) => !STEPS.includes(k) && !calls.some((c) => c.key === k)).join(" "));
ok(stepCalls.length === 1 && playerStepCalls.length === 1 && !calls.some((c) => STEPS.includes(c.key)), "and the footsteps are played from two places in main.js, audio.playStep(f.vol, f.body) which walk.js's Footfalls feeds and audio.playStep(f.vol, \"player\") which PlayerSteps feeds");
ok(calls.every((c) => (c.fn === "startLoop") === FILES[c.key]?.loop), "loops are started and one-shots are fired, never the other way round");
ok(calls.every((c) => c.vol <= 1), "no call site turns a sound up past its trim");
const quieter = calls.filter((c) => c.vol !== 1);
ok(quieter.length === 1 && quieter[0].key === "cashRegister" && quieter[0].vol === 0.7 && quieter[0].where.startsWith("patrons.js"), "one call passes a number of its own: the staff's cash register at 0.7 (" + quieter.map((c) => `${c.where} ${c.key} ${c.vol}`).join("; ") + ")");

// ---- the measurements, held to the files by hash ----
const LEVELS = JSON.parse(readFileSync(join(ROOT, "audio", "levels.json"), "utf8")).files;
const onDisk = [];
(function walk(dir) {
  for (const f of readdirSync(join(ROOT, dir))) {
    const p = `${dir}/${f}`;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p); else if (/\.(ogg|mp3|wav|m4a|flac)$/i.test(f)) onDisk.push(p);
  }
})("audio");
const MUSIC = audio.musicFiles();
const played = [...KEYS, ...Object.keys(MUSIC)].flatMap((k) => [(FILES[k] || MUSIC[k]).file, (FILES[k] || MUSIC[k]).mp3]);
ok(onDisk.every((p) => played.includes(p)) && played.every((p) => onDisk.includes(p)), "the files under audio/ are the OGGs and MP3s audio.js plays, the music's included: " + [...onDisk.filter((p) => !played.includes(p)), ...played.filter((p) => !onDisk.includes(p))].join(" "));
ok(Object.keys(LEVELS).sort().join() === [...new Set(KEYS.map((k) => FILES[k].file))].sort().join(), "and audio/levels.json has a measurement for each OGG and for nothing else");
for (const key of KEYS) {
  const file = FILES[key].file, L = LEVELS[file];
  if (!L) { ok(false, `${file} has no measurement`); continue; }
  const sha = createHash("sha256").update(readFileSync(join(ROOT, file))).digest("hex");
  ok(sha === L.sha256, `${file} is the file that was measured (run tools/measure-audio.mjs if it was replaced)`);
  ok(L.peak <= 0 && L.momentary < 0 && L.momentary > -45 && (L.seconds < 0.4 ? L.integrated === null : L.integrated <= L.momentary), `${file}'s numbers are a measurement's: peak ${L.peak}, loudest 400 ms ${L.momentary}`);
}

// ---- the MP3 siblings (AU02): held to their hash and to 0.3 dB of the OGG ----
const M = JSON.parse(readFileSync(join(ROOT, "audio", "mp3-levels.json"), "utf8")).files;
ok(Object.keys(M).sort().join() === KEYS.map((k) => FILES[k].mp3).sort().join(), "audio/mp3-levels.json has a measurement for each MP3 and for nothing else");
for (const key of KEYS) {
  const f = FILES[key], m = M[f.mp3], L = LEVELS[f.file];
  if (!m) { ok(false, `${f.mp3} has no measurement`); continue; }
  const sha = createHash("sha256").update(readFileSync(join(ROOT, f.mp3))).digest("hex");
  ok(sha === m.sha256, `${f.mp3} is the file that was measured (run tools/make-mp3.mjs if it was replaced)`);
  const want = f.loop ? L.integrated : L.momentary, got = f.loop ? m.integrated : m.momentary;
  ok(Math.abs(got - want) <= 0.3 && Math.abs(m.deltaDb - (got - want)) < 0.025 && Math.abs(m.oggMomentary - L.momentary) <= 0.06, `${f.mp3} is ${(got - want).toFixed(2)} dB from its OGG on the ${f.loop ? "programme loudness" : "loudest 400 ms"}, inside 0.3`);
  ok(m.peak <= -0.5 && m.kbps === (f.file.includes("ambience") ? 128 : 96) && m.channels === (f.file.includes("ambience") ? 2 : 1), `${f.mp3} is ${m.kbps} kbps ${m.channels === 1 ? "mono" : "stereo"} and peaks at ${m.peak} dBFS`);
}

// ---- the table ----
// One row per sound per call-site volume. `level` is what the role is judged
// by: the loudest 400 ms for a one-shot, the programme loudness for a loop.
const ROLE = {
  orderDing: "cue", ticketReady: "cue", cashRegister: "cue", qteHit: "cue", qteMiss: "cue",
  stingerKickoff: "cue", stingerFinal: "cue",
  uiClick: "ui", uiOpen: "ui", uiClose: "ui",
  crowdGroan: "crowd", crowdCheer: "crowd", stormOut: "crowd", barBed: "bed",
  footstepA: "step", footstepB: "step", footstepC: "step", footstepD: "step", footstepE: "step", footstepF: "step",
  sizzle: "work", pour: "work",
};
// What played on 2026-10-07, when Devon said "Sound levels are a bit all over
// the place, crowd is loud": no trims, master 0.8, and these at the call site.
const HEARD = { barBed: 0.35, sizzle: 0.55, pour: 0.55 };
const OFTEN = {
  orderDing: "every order, and each event card", ticketReady: "every ticket the kitchen finishes", cashRegister: "every sale",
  qteHit: "a QTE landed", qteMiss: "a QTE missed", stingerKickoff: "once a night", stingerFinal: "once a night",
  uiClick: "buttons, mostly by day", uiOpen: "a panel opened", uiClose: "a panel closed",
  crowdGroan: "once, on a loss, with the whistle", crowdCheer: "once, on a win, with the whistle", stormOut: "every walkout, 13 s each, several at once on a bad night",
  footstepA: "a body in earshot takes a step, at most 3 at a time and 6 a second", footstepB: "the other take of the same step", footstepC: "a pitched, trimmed and EQ'd take of A (AU28)", footstepD: "the same, the other way", footstepE: "a take of B (AU28)", footstepF: "the same, the other way",
  barBed: "the whole night", sizzle: "while searing", pour: "while pouring",
};
const rows = [];
for (const key of KEYS) {
  const L = LEVELS[FILES[key].file];
  if (!L) continue;
  // a footstep has no call site of its own: it is judged at its loudest, vol 1
  for (const vol of STEPS.includes(key) ? [1] : [...new Set(calls.filter((c) => c.key === key).map((c) => c.vol))].sort((a, b) => b - a)) {
    const gain = audio.gainFor(key, vol) * audio.MASTER, was = vol * (HEARD[key] ?? 1) * 0.8;
    const fileLevel = FILES[key].loop ? L.integrated : L.momentary;
    rows.push({ key, vol, role: key === "cashRegister" && vol < 1 ? "cue, staff" : ROLE[key], loop: FILES[key].loop, file: FILES[key].file, fileLevel, gain, was,
      level: fileLevel + dB(gain), before: fileLevel + dB(was), loudest: L.momentary + dB(gain), peak: Math.pow(10, L.peak / 20) * gain, peakBefore: Math.pow(10, L.peak / 20) * was });
  }
}
const row = (key) => rows.find((r) => r.key === key); // the loudest the key is played
ok(rows.length === 23 && KEYS.every((k) => ROLE[k]), `23 rows, a role for each of the 22 sounds and a second row for the staff's register (${rows.length})`);

// ---- the bands ----
const CUE = -26; // LUFS, the loudest 400 ms of a foreground one-shot at the master volume
const BAND = {
  cue: [CUE - 1.5, CUE + 1.5],          // heard at once, level with each other
  "cue, staff": [CUE - 4.5, CUE - 1.5], // the register when the staff ring it: it fires all night
  ui: [CUE - 5.5, CUE - 2.5],           // panels and buttons, under the game's own cues
  crowd: [CUE - 12, CUE - 6],           // a crowd reaction, clearly under a cue
  step: [CUE - 20, CUE - 15],           // a footfall, loudest 400 ms; the crowd's own feet, under the crowd
  work: [CUE - 21, CUE - 15],           // the sear and the pour, programme loudness
  bed: [CUE - 26, CUE - 22],            // the room, programme loudness
};
for (const r of rows) {
  const [lo, hi] = BAND[r.role] || [NaN, NaN];
  ok(r.level >= lo && r.level <= hi, `${r.key}${r.vol < 1 ? " at " + r.vol : ""} (${r.role}) is ${r.level.toFixed(1)} LUFS, inside ${lo} to ${hi}`);
}
const by = (role) => rows.filter((r) => r.role === role);
const spread = (rs) => Math.max(...rs.map((r) => r.level)) - Math.min(...rs.map((r) => r.level));
const spreadBefore = (rs) => Math.max(...rs.map((r) => r.before)) - Math.min(...rs.map((r) => r.before));
ok(spread(by("cue")) < 1.5, `the seven cues are within 1.5 dB of each other (${spread(by("cue")).toFixed(2)}; they were ${spreadBefore(by("cue")).toFixed(2)} apart)`);
ok(Math.abs(spreadBefore(by("cue")) - 19.55) < 0.05, "and 19.55 dB apart is what was heard on 2026-10-07");
ok(spread(by("ui")) < 1, `the three UI sounds are within 1 dB of each other (${spread(by("ui")).toFixed(2)})`);
ok(Math.max(...by("ui").map((r) => r.level)) < Math.min(...by("cue").map((r) => r.level)) - 2.5, "every UI sound is over 2.5 dB under every cue");
ok(Math.abs(row("sizzle").level - row("pour").level) < 3 && Math.abs(row("sizzle").loudest - row("pour").loudest) < 3.5, "the sear and the pour are within 3 dB of each other as programmes and 3.5 at their loudest");

// The crowd. Each of its three sounds is at least 12 dB under what was heard,
// and that is more than any frequent cue came down, so the crowd is lower
// against the order ding and the register as well as in itself.
const CROWD = ["barBed", "crowdGroan", "stormOut"];
for (const k of CROWD) ok(row(k).before - row(k).level >= 12, `${k} is ${(row(k).before - row(k).level).toFixed(1)} dB under what Devon heard, which is at least 12`);
ok(Math.abs(row("barBed").before - row("barBed").level - 12.82) < 0.01, "the bed is 12.8 dB down");
const cueDrop = (k) => row(k).before - row(k).level;
ok(["orderDing", "cashRegister", "ticketReady", "qteMiss"].every((k) => CROWD.every((c) => row(c).before - row(c).level > cueDrop(k) - 0.3)),
  "no crowd sound has gained on the order ding, the register, the ticket bell or a missed QTE (to 0.3 dB)");
ok(row("barBed").level <= row("sizzle").level - 4 && row("barBed").level <= row("pour").level - 4, `the bed is at least 4 dB under the sear and the pour (${(row("sizzle").level - row("barBed").level).toFixed(1)}, ${(row("pour").level - row("barBed").level).toFixed(1)})`);
ok(row("barBed").before > row("sizzle").before + 9, "where it had been 9 dB over the sear");
// Footsteps are left out: a step is meant to sit in the room, under the bed's
// loudest 400 ms and over its programme loudness (checked below).
const quietest = Math.min(...rows.filter((r) => !r.loop && r.role !== "step").map((r) => r.level));
ok(row("barBed").loudest <= quietest - 5, `the bed's loudest 400 ms (${row("barBed").loudest.toFixed(1)}) is at least 5 dB under the quietest one-shot that is not a step`);
const three = row("stormOut").level + 10 * Math.log10(3);
ok(three <= CUE - 5, `three walkouts sounding at once (${three.toFixed(1)}) are still 5 dB under a cue`);
ok(row("crowdGroan").level <= row("stingerFinal").level - 6, "the groan sits at least 6 dB under the whistle it plays with");
// The cheer (TG-36) came after the cut and was never heard, so it has no
// "before" to be 12 dB under. It stands in for the groan on a win, so it is
// held level with the groan, and under the whistle by the same margin.
{
  const cheer = row("crowdCheer") || { level: NaN, loudest: NaN }, groan = row("crowdGroan");
  ok(Math.abs(cheer.level - groan.level) <= 0.5, `the cheer (${cheer.level.toFixed(1)}) is level with the groan (${groan.level.toFixed(1)}), to 0.5 dB`);
  ok(cheer.loudest <= groan.loudest + 0.5, "and no louder than the groan at its loudest 400 ms");
  ok(cheer.level <= row("stingerFinal").level - 6, "the cheer sits at least 6 dB under the whistle it plays with");
}
// Which crowd sound answers the whistle. A cheer on a loss reads the same to
// every number above, so the call itself is pinned: one call in the final
// whistle's case, after the whistle, picking the cheer when the Mules won.
{
  const src = readFileSync(join(ROOT, "js", "main.js"), "utf8");
  const final = src.slice(src.indexOf('case "final":'), src.indexOf("break;", src.indexOf('case "final":')));
  const answer = final.match(/audio\.playSfx\(([^)]*"crowd(?:Cheer|Groan)"[^)]*)\)/g) || [];
  ok(final.indexOf('audio.playSfx("stingerFinal")') >= 0 && answer.length === 1 && final.indexOf(answer[0]) > final.indexOf('audio.playSfx("stingerFinal")'),
    `the final whistle's case plays the whistle and then one crowd answer (${answer.join("; ") || "none"})`);
  ok(/^audio\.playSfx\(\s*e\.win\s*\?\s*"crowdCheer"\s*:\s*"crowdGroan"\s*\)$/.test(answer[0] || ""), "and that answer is the cheer when e.win and the groan when not");
  ok(calls.filter((c) => c.key === "crowdCheer" || c.key === "crowdGroan").every((c) => c.where.startsWith("main.js")) && calls.filter((c) => c.key === "crowdCheer").length === 1,
    "nothing else in js/ plays the cheer or the groan");
}

// The footsteps (TG-37), never heard. A boot on a board is 0.24 and 0.32 s
// long, so its loudest 400 ms is spread over silence and reads low; the band
// above is for that reading. What is pinned beyond the band: the two takes
// sit within 1 dB so the alternation is not a limp, and a step is under the
// walkout, the crowd sound it walks with, by at least 6 dB.
ok(Math.abs(row("footstepA").level - row("footstepB").level) < 1, `the two footstep takes are within 1 dB (${row("footstepA").level.toFixed(1)}, ${row("footstepB").level.toFixed(1)})`);
ok(Math.max(row("footstepA").level, row("footstepB").level) <= row("stormOut").level - 6, "and both are at least 6 dB under a walkout");
ok(row("footstepA").level > row("barBed").level && row("footstepA").level < row("barBed").loudest, `a step (${row("footstepA").level.toFixed(1)}) is over the bed's programme loudness (${row("barBed").level.toFixed(1)}) and under its loudest 400 ms (${row("barBed").loudest.toFixed(1)}): in the room, not on top of it`);
ok(STEPS.every((k) => audio.TRIM[k] <= 0.9), "no take is at the top of its trim: there is room to turn them up");
// AU28: six takes. All six within 1 dB of each other at the level the game plays
// them, and each derived take within 1 dB of the recording it came from, as
// measured by tools/derive-steps.mjs (audio/derived-steps.json) and, here again,
// from audio/levels.json by hash, so a re-encoded file cannot slip past a stale number.
const stepLevels = STEPS.map((k) => row(k).level);
ok(Math.max(...stepLevels) - Math.min(...stepLevels) < 1, `all six footstep takes are within 1 dB of each other at the level played (${stepLevels.map((v) => v.toFixed(1)).join(", ")})`);
const DERIVED = JSON.parse(readFileSync(join(ROOT, "audio", "derived-steps.json"), "utf8")).takes;
const SRC_OF = { footstepC: "footstepA", footstepD: "footstepA", footstepE: "footstepB", footstepF: "footstepB" };
for (const [k, src] of Object.entries(SRC_OF)) {
  const d = DERIVED[k], own = LEVELS[FILES[k].file], from = LEVELS[FILES[src].file];
  ok(d && d.file === FILES[k].file && d.from === FILES[src].file, `${k} is derived from ${src}'s recording, as audio/derived-steps.json says`);
  ok(Math.abs(own.momentary - from.momentary) <= 1, `${k} measures ${own.momentary.toFixed(2)} LUFS, within 1 dB of ${src}'s ${from.momentary.toFixed(2)} (levels.json)`);
  ok(Math.abs(d.pitchPercent) <= 3 && Math.abs(2 ** (d.pitchCents / 1200) - 1) <= 0.03, `${k}'s pitch is moved ${d.pitchPercent} %, within 3 %`);
  ok(d.trimSeconds > 0 && d.trimSeconds < 0.02 && d.eq.length > 0 && Math.abs(own.seconds - from.seconds) < 0.05, `${k} is trimmed (${d.trimSeconds} s) and EQ'd (${d.eq}) and is as long as its source within 50 ms`);
}
{
  // they are four different sounds, not copies: distinct bytes, distinct hashes
  const hashes = STEPS.map((k) => LEVELS[FILES[k].file].sha256);
  ok(new Set(hashes).size === 6, "the six takes are six different files");
}

// ---- headroom ----
// The sets below are what the code fires on one tick over what is already
// looping. The sum of their sample peaks is the most the output can reach.
const peakSum = (keys, f = "peak") => keys.reduce((s, k) => s + (typeof k === "string" ? (row(k) || {})[f] : k[1] * row(k[0])[f]), 0);
const TICK = {
  "kickoff, mid-sear": ["barBed", "sizzle", "stingerKickoff"],
  "the final whistle on a loss, mid-sear": ["barBed", "sizzle", "stingerFinal", "crowdGroan"],
  "the final whistle on a win, mid-sear": ["barBed", "sizzle", "stingerFinal", "crowdCheer"],
  "a QTE scored as its loop fades": ["barBed", "sizzle", "qteMiss"],
  "a ticket comes ready, mid-sear": ["barBed", "sizzle", "ticketReady"],
};
for (const [name, keys] of Object.entries(TICK)) ok(peakSum(keys) <= 1, `${name}: sample peaks sum to ${f1(dB(peakSum(keys)))} dBFS, under full scale`);
ok(peakSum(TICK["kickoff, mid-sear"], "peakBefore") > 1, "kickoff mid-sear went over full scale at the old gains");
// The loudest moment worth calling plausible: all of it at once.
const PILE = ["barBed", "sizzle", "stingerKickoff", ["stormOut", 3], "orderDing", "ticketReady", "cashRegister"];
const power = (f) => 10 * Math.log10(PILE.reduce((s, k) => { const [key, n] = typeof k === "string" ? [k, 1] : k; return s + n * Math.pow(10, (row(key).loudest + (f === "before" ? row(key).before - row(key).level : 0)) / 10); }, 0));
ok(power() <= -18, `bed, sear, kickoff, three walkouts, a ding, a bell and a sale at once are ${power().toFixed(1)} LUFS, under -18 (${power("before").toFixed(1)} before)`);
// Said out loud (#147): the sample-peak bound on that pile is over full
// scale. It needs nine one-sample peaks to land on the same sample; it was
// +12 dBFS before; and taking it under 0 would cost every sound another 6 dB.
// What is pinned is that it does not grow.
ok(dB(peakSum(PILE)) <= 6 && dB(peakSum(PILE, "peakBefore")) > 11.9, `the same pile's sample peaks sum to ${f1(dB(peakSum(PILE)))} dBFS (${f1(dB(peakSum(PILE, "peakBefore")))} before): over full scale only if nine peaks align`);

// ---- the music (AU03, TG-111) ----
// Three original pieces, measured by tools/music/make-music.mjs into
// audio/music-levels.json on the decoded file and held to it by hash. The
// files are mastered to -21 LUFS; MUSIC_TRIM puts them under the cues.
const ML = JSON.parse(readFileSync(join(ROOT, "audio", "music-levels.json"), "utf8")).files;
const MK = Object.keys(MUSIC);
ok(MK.join() === "musicDay,musicNight,musicSwell" && MUSIC.musicDay.loop && MUSIC.musicNight.loop && !MUSIC.musicSwell.loop, "three pieces: the day loop, the night loop and the swell, which plays once");
ok(Object.keys(ML).sort().join() === MK.flatMap((k) => [MUSIC[k].file, MUSIC[k].mp3]).sort().join(), "audio/music-levels.json measures each music OGG and MP3 and nothing else");
const LEN = { musicDay: 64 * 4 * 60 / 118, musicNight: 32 * 4 * 60 / 100, musicSwell: 6 };
let mp3Bytes = 0;
for (const k of MK) for (const f of [MUSIC[k].file, MUSIC[k].mp3]) {
  const m = ML[f];
  if (!m) { ok(false, `${f} has no measurement`); continue; }
  ok(createHash("sha256").update(readFileSync(join(ROOT, f))).digest("hex") === m.sha256, `${f} is the file that was measured (run tools/music/make-music.mjs if it was replaced)`);
  ok(Math.abs(m.integrated + 21) <= 1, `${f} measures ${m.integrated} LUFS, inside -21 +-1`);
  ok(m.truePeak !== null && m.truePeak <= -1 && m.peak <= -1, `${f} peaks at ${m.peak} dBFS, ${m.truePeak} dBTP: at or under -1`);
  ok(Math.abs(m.seconds - LEN[k]) < 0.02, `${f} is ${m.seconds} s, the piece's ${LEN[k].toFixed(2)} s`);
  if (f.endsWith(".mp3")) { mp3Bytes += statSync(join(ROOT, f)).size; ok(m.kbps === { musicDay: 112, musicNight: 96, musicSwell: 128 }[k] && m.channels === (k === "musicNight" ? 1 : 2), `${f} is ${m.kbps} kbps, ${m.channels === 1 ? "mono" : "stereo"}`); }
  if (MUSIC[k].loop) {
    // Rule 3: cut on a rising zero crossing; the step across the join is no
    // bigger than the piece's own mean step between samples, so it does not click
    const j = m.join;
    ok(j && j.first.every((v) => Math.abs(v) < 0.01) && j.last.every((v) => Math.abs(v) < 0.01), `${f}'s first and last samples are near zero (${j && j.first} / ${j && j.last})`);
    ok(j && j.jumpAtJoin <= j.meanStep, `${f} joins with a step of ${j && j.jumpAtJoin}, not over its mean step ${j && j.meanStep}`);
    ok(j && j.soxFirst10ms.rms > 0.005 && j.soxLast10ms.rms > 0.005 && Math.abs(Math.log10(j.soxFirst10ms.rms / j.soxLast10ms.rms)) < 0.5, `${f}'s first and last 10 ms (sox RMS ${j && j.soxFirst10ms.rms}, ${j && j.soxLast10ms.rms}) are both music, within 10 dB of each other: no gap at the join`);
  }
}
ok(mp3Bytes < 3e6, `the music's MP3s total ${mp3Bytes} bytes, under 3 MB`);
ok(JSON.stringify(audio.MUSIC_TRIM) === JSON.stringify({ musicDay: 0.18, musicNight: 0.1, musicSwell: 0.15 }), "the music trims are AU03's, value for value");
// In the mix: the file's level plus the trim and the master, as the rows above.
const mus = Object.fromEntries(MK.map((k) => { const m = ML[MUSIC[k].mp3], g = dB(audio.musicGainFor(k) * audio.MASTER); return [k, { level: m.integrated + g, loudest: m.momentary + g }]; }));
for (const k of MK) ok(mus[k].level >= CUE - 18 && mus[k].level <= CUE - 10, `${k} plays at ${mus[k].level.toFixed(1)} LUFS, inside ${CUE - 18} to ${CUE - 10}: under the cues, over the room's bed`);
ok(mus.musicNight.level > row("barBed").level, "the TV bed is over the pub's own bed, which it plays with");
// The order ding at the moment it plays, measured offline: its loudest 400 ms
// in the mix against the music's loudest 400 ms, and against two pieces at once
// where they can sound together (the night with the swell, and the 3 s
// crossfade, both at full level as the bound).
const sum = (...ks) => 10 * Math.log10(ks.reduce((s, k) => s + Math.pow(10, mus[k].loudest / 10), 0));
const DING = row("orderDing").level;
for (const [name, lvl] of [["the day loop", sum("musicDay")], ["the night bed", sum("musicNight")], ["the swell", sum("musicSwell")],
  ["the night bed and the swell together", sum("musicNight", "musicSwell")], ["the day and the night crossfading", sum("musicDay", "musicNight")]])
  ok(DING - lvl >= 6, `the order ding (${DING.toFixed(1)}) is ${(DING - lvl).toFixed(1)} dB over ${name} at its loudest (${lvl.toFixed(1)}), at least 6`);
ok(audio.DUCK_DB === -10 && audio.DUCK_SEC === 2.5 && audio.CROSSFADE_SEC === 3 && audio.DUCKED_BY.join() === "stingerKickoff,stingerFinal", "the music ducks 10 dB for 2.5 s under the two stingers and crossfades over 3 s");

if (process.argv.includes("--table")) {
  console.log("\n| Sound | Role | Fires | File | File, LUFS | Peak, dBFS | Gain before | Heard before | Gain now | Now, LUFS | Change |");
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  const NEW = ["crowdCheer", "footstepA", "footstepB", "footstepC", "footstepD", "footstepE", "footstepF"]; // added after 2026-10-07, so never heard at the old gains
  for (const r of rows) { const n = NEW.includes(r.key);
    console.log(`| \`${r.key}\`${r.vol < 1 ? " × " + r.vol : ""} | ${r.role} | ${OFTEN[r.key]}${r.vol < 1 ? ", by staff" : ""} | \`${r.file.replace("audio/", "")}\` | ${r.fileLevel.toFixed(1)}${r.loop ? " I" : ""} | ${LEVELS[r.file].peak.toFixed(1)} | ${n ? "new" : +r.was.toFixed(3)} | ${n ? "new" : r.before.toFixed(1)} | ${+r.gain.toFixed(3)} | ${r.level.toFixed(1)} | ${n ? "new" : f1(r.level - r.before) + " dB"} |`); }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
