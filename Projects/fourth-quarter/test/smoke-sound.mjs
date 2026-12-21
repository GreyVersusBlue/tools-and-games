// smoke-sound.mjs — node test/smoke-sound.mjs
//
// AU02 (#1095): the pieces of the sound work that Node can hold.
//   1. mute and master volume are two new fields of the save (campaign.sound),
//      repaired on every load, and they survive a save and a load through the
//      storage slot (the browser half, a real reload, is tools/browser-check.mjs).
//   2. every sound has an MP3 beside its OGG, and a local server answers 200 for it.
//   3. js/audio.js sets no .volume anywhere (iOS Safari ignores it).
//   4. main.js writes the mute and the volume back into the save, resumes the
//      audio context on the start overlay's click, and index.html has the slider
//      beside #muteBtn.
//   5. no file in js/ calls localStorage: the storage probe is the slot's.
//   6. AU03 (TG-111): the music, played into a stub Web Audio graph that
//      records every ramp: nothing before the start click, the day loop after
//      it, a 3 s crossfade to the night bed, the swell on the music bus, a
//      -10 dB duck for 2.5 s under each stinger, the mute and the volume over
//      it all; and main.js asking for each at its phase and its event.
// Binds one port on 127.0.0.1 for the second.

import http from "node:http";
import { readFileSync, existsSync, statSync, createReadStream, readdirSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import * as C from "../js/campaign.js";
import { files, musicFiles } from "../js/audio.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const ok = (cond, name) => { cond ? pass++ : (fail++, console.error("FAIL:", name)); };

// ---- 1. the two fields, through the slot ----
{
  const n = C.newCampaign();
  ok(n.sound && n.sound.muted === false && n.sound.volume === 0.8 && Object.keys(n.sound).join() === "muted,volume", "a new campaign is unmuted at volume 0.8 (audio.js's MASTER)");
  const R = C.repairSound;
  ok(JSON.stringify(R(undefined)) === JSON.stringify({ muted: false, volume: 0.8 }) && JSON.stringify(R("loud")) === JSON.stringify({ muted: false, volume: 0.8 }), "repair gives an older save, or nonsense, the defaults");
  ok(R({ muted: true, volume: 0.35 }).muted === true && R({ muted: true, volume: 0.35 }).volume === 0.35, "repair keeps a real mute and volume");
  ok(R({ muted: "yes", volume: 9 }).muted === false && R({ muted: 1, volume: 9 }).volume === 1 && R({ volume: -2 }).volume === 0 && R({ volume: NaN }).volume === 0.8, "and holds the volume to 0..1, takes only a true boolean as a mute, and replaces NaN");
  const store = { d: {}, setItem(k, v) { this.d[k] = String(v); }, getItem(k) { return this.d[k] ?? null; }, removeItem(k) { delete this.d[k]; } };
  const slot = C.campaignSlot(store);
  const live = slot.load() || C.newCampaign();
  live.sound = { muted: true, volume: 0.35 };
  slot.save(live);
  const back = C.campaignSlot(store).load();
  ok(back.sound.muted === true && back.sound.volume === 0.35, "a mute and a volume survive a save and a load through the slot");
  ok(Object.keys(store.d).join() === C.SAVE_KEY && C.SAVE_KEY === "fq3d-save" && JSON.parse(store.d[C.SAVE_KEY]).__v === C.SAVE_VERSION, "in the one storage key it always used, fq3d-save, at the same save version");
  // a save from before AU02 has no `sound`
  const old = JSON.parse(store.d[C.SAVE_KEY]); delete old.sound;
  const store2 = { d: { [C.SAVE_KEY]: JSON.stringify(old) }, setItem(k, v) { this.d[k] = String(v); }, getItem(k) { return this.d[k] ?? null; }, removeItem(k) { delete this.d[k]; } };
  const older = C.campaignSlot(store2).load();
  ok(older && older.sound.muted === false && older.sound.volume === 0.8 && older.day === live.day, "a save from before the fields loads, unmuted at 0.8, with its books intact");
}

// ---- 2. an MP3 for every sound, served ----
const TYPES = { ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(ROOT) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[extname(p)] || "application/octet-stream", "Content-Length": statSync(p).size });
  createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
try {
  for (const [key, f] of Object.entries({ ...files(), ...musicFiles() })) {
    const res = await fetch(base + f.mp3), body = Buffer.from(await res.arrayBuffer());
    // an MP3 starts with an ID3 tag or a frame sync (0xFFEx/0xFFFx); the Xing/LAME header ffmpeg writes is in the first frame
    ok(res.status === 200 && res.headers.get("content-type") === "audio/mpeg" && body.length > 500 && (body.toString("latin1", 0, 3) === "ID3" || (body[0] === 0xff && (body[1] & 0xe0) === 0xe0)), `${key}: ${f.mp3} returns 200 and is an MP3 (${res.status}, ${body.length} bytes)`);
    const og = await fetch(base + f.file);
    ok(og.status === 200, `${key}: and its OGG fallback ${f.file} still returns 200`);
    ok(f.mp3.slice(0, -4) === f.file.slice(0, -4), `${key}: the MP3 sits beside the OGG`);
  }
  const gone = await fetch(base + "audio/sfx/nothing.mp3");
  ok(gone.status === 404, "the server answers 404 for an MP3 that is not there, so a 200 above is a real file");
} finally { server.close(); }

// ---- 3. no .volume in audio.js ----
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const audioSrc = readFileSync(join(ROOT, "js", "audio.js"), "utf8");
ok(!/\.volume\s*=[^=]/.test(code(audioSrc)), "js/audio.js has no .volume assignment left");
ok(!/\bnew Audio\b|cloneNode|HTMLAudioElement/.test(code(audioSrc)), "and builds no <audio> element");
ok(/createGain/.test(code(audioSrc)) && /decodeAudioData/.test(code(audioSrc)) && /createBufferSource/.test(code(audioSrc)), "it plays AudioBuffers through gain nodes instead");

// ---- 4. the wiring in main.js and index.html ----
const main = code(readFileSync(join(ROOT, "js", "main.js"), "utf8"));
const html = readFileSync(join(ROOT, "index.html"), "utf8");
ok(/<button id="muteBtn"[^>]*>[^<]*<\/button>\s*<input id="volSlider" type="range" min="0" max="100"/.test(html), "index.html has the volume slider right beside #muteBtn");
const handler = (sel, ev) => (main.match(new RegExp("\\$\\(\"" + sel + "\"\\)\\.addEventListener\\(\"" + ev + "\", [^{]*\\{([\\s\\S]*?)\\n\\}\\);")) || [])[1] || "";
ok(/keepSound\(\);/.test(handler("#muteBtn", "click")) && /audio\.setMuted\(/.test(handler("#muteBtn", "click")), "main.js saves after the mute button flips the mute");
ok(/keepSound\(\);/.test(handler("#volSlider", "input")) && /audio\.setMasterVolume\(/.test(handler("#volSlider", "input")), "and after the slider moves the volume");
ok(/function keepSound\(\)\s*\{[^}]*campaign\.sound = \{ muted: audio\.isMuted\(\), volume: [^}]*\}[^}]*save\(\)/.test(main), "keepSound writes the mute and the volume into campaign.sound and saves");
ok(/function applySound\(\)\s*\{[^}]*audio\.setMuted\(campaign\.sound\.muted\)[^}]*audio\.setMasterVolume\(campaign\.sound\.volume\)/.test(main) && /\n\s*applySound\(\);\n/.test(main), "applySound puts the save's mute and volume on the audio, and runs at load");
ok(/function adoptCampaign\(c\)\s*\{[\s\S]*?campaign = c;\s*applySound\(\);/.test(main) && /fresh\.sound = C\.repairSound\(sound\)/.test(main), "an imported or wiped campaign is put on the audio, and a wipe keeps the speaker's settings");
ok(/\$\("#startBtn"\)\.addEventListener\("click", \(\) => \{\s*audio\.resume\(\);/.test(main), "the start overlay's click calls audio.resume() first");

// ---- 5. no raw localStorage in js/ ----
const raw = readdirSync(join(ROOT, "js")).filter((f) => f.endsWith(".js") && /\blocalStorage\b|\bsessionStorage\b/.test(code(readFileSync(join(ROOT, "js", f), "utf8"))));
ok(raw.length === 0, "no file in js/ touches localStorage: the slot's probe is the only way in" + (raw.length ? " (" + raw.join(", ") + ")" : ""));

// ---- 6. the music (AU03) ----
{
  const nodes = [], sources = [];
  const param = (value) => {
    const p = { value, log: [],
      setValueAtTime(v, t) { p.log.push(["set", +v.toFixed(4), t]); },
      linearRampToValueAtTime(v, t) { p.log.push(["ramp", +v.toFixed(4), t]); p.value = v; },
      setTargetAtTime(v, t) { p.log.push(["target", v, t]); p.value = v; },
      cancelScheduledValues(t) { p.log.push(["cancel", t]); } };
    return p;
  };
  class Ctx {
    constructor() { this.state = "suspended"; this.currentTime = 0; this.destination = { dest: true }; }
    createGain() { const g = { gain: param(1), connect(n) { g.to = n; return n; } }; nodes.push(g); return g; }
    createBufferSource() { const s = { buffer: null, loop: false, started: 0, stoppedAt: null, start() { s.started++; }, stop(t) { s.stoppedAt = t ?? 0; }, connect(n) { s.to = n; return n; } }; sources.push(s); return s; }
    decodeAudioData(ab) { return Promise.resolve({ url: ab.url }); }
    resume() { this.state = "running"; return Promise.resolve(); }
  }
  globalThis.AudioContext = Ctx;
  globalThis.fetch = async (url) => { const ab = new ArrayBuffer(8); ab.url = url; return { ok: true, status: 200, arrayBuffer: async () => ab }; };
  const flush = () => new Promise((r) => setTimeout(r, 5));
  const A = await import("../js/audio.js?music");
  const M = A.musicFiles();
  const playing = () => sources.filter((s) => s.started && s.stoppedAt === null && s.buffer && /\/music\//.test(s.buffer.url));
  const chainOf = (s) => ({ piece: s.to, bus: s.to && s.to.to, master: s.to && s.to.to && s.to.to.to });

  A.setMusic("musicDay");
  await flush();
  ok(A.musicNow() === "musicDay" && sources.length === 0 && A.contextState() === "none", "asking for the day loop before the start click records it and builds nothing");
  await A.resume(); await flush();
  const day = playing();
  ok(day.length === 1 && day[0].buffer.url === M.musicDay.mp3 && day[0].loop, `the start click starts the day loop, looped, from its MP3 (${day.map((s) => s.buffer.url)})`);
  const dc = chainOf(day[0]);
  ok(dc.piece.gain.log.some((e) => e[0] === "ramp" && e[1] === A.MUSIC_TRIM.musicDay && e[2] === 3), "it fades in to its trim over 3 s");
  ok(dc.bus && dc.bus.gain.value === 1 && dc.master && dc.master.to && dc.master.to.dest, "through the music bus, at 1, into the master and out");
  ok(A.musicHistory().join() === "musicDay", "the module's record has the day loop");
  ok(sources.some((s) => s.buffer && s.buffer.url === M.musicSwell.mp3) === false && !A.musicHistory().includes("musicSwell"), "and no swell yet");

  // the master governs it: the mute, then the slider
  A.setMuted(true); const mutedGain = dc.master?.gain?.value; A.setMuted(false);
  A.setMasterVolume(0.3); const slid = dc.master?.gain?.value; A.setMasterVolume(A.MASTER);
  ok(mutedGain === 0 && slid === 0.3 && dc.master?.gain?.value === A.MASTER, "the mute takes the music to 0 at the master, and the slider sets it, as for every other sound");

  // day to night: a 3 s crossfade
  A.setMusic("musicNight"); await flush();
  const night = playing().filter((s) => s.buffer.url === M.musicNight.mp3);
  ok(night.length === 1 && night[0].loop && chainOf(night[0]).bus === dc.bus, "the night asks for the TV bed and it starts on the same bus");
  ok(chainOf(night[0]).piece.gain.log.some((e) => e[0] === "ramp" && e[1] === A.MUSIC_TRIM.musicNight && e[2] === 3), "fading in to its trim over 3 s");
  ok(dc.piece.gain.log.some((e) => e[0] === "ramp" && e[1] === 0 && e[2] === 3) && Math.abs(day[0].stoppedAt - 3.05) < 1e-9, `while the day loop fades to 0 over the same 3 s and stops after it (${day[0].stoppedAt})`);
  A.setMusic("musicNight"); await flush();
  ok(sources.filter((s) => s.buffer && s.buffer.url === M.musicNight.mp3).length === 1, "asking for the night again starts nothing new");
  ok(A.musicHistory().join() === "musicDay,musicNight", "the record reads day, then night");

  // the fourth quarter's swell, once, on the bus
  A.playSwell(); await flush();
  const sw = sources.filter((s) => s.buffer && s.buffer.url === M.musicSwell.mp3);
  ok(sw.length === 1 && sw[0].started === 1 && !sw[0].loop && chainOf(sw[0]).bus === dc.bus && chainOf(sw[0]).piece.gain.value === A.MUSIC_TRIM.musicSwell, "playSwell() plays the swell once, at its trim, on the music bus");
  A.setMuted(true); A.playSwell(); await flush(); A.setMuted(false);
  ok(sources.filter((s) => s.buffer && s.buffer.url === M.musicSwell.mp3).length === 1, "and not while muted");

  // the duck: each stinger, and nothing else
  const low = +Math.pow(10, -10 / 20).toFixed(4);
  for (const key of ["stingerKickoff", "stingerFinal"]) {
    dc.bus.gain.log.length = 0;
    const before = A.duckCount();
    A.playSfx(key); await flush();
    const L = dc.bus.gain.log, ramps = L.filter((e) => e[0] === "ramp");
    ok(A.duckCount() === before + 1 && ramps.length === 2 && ramps[0][1] === low && ramps[1][1] === 1, `${key} ducks the music bus to ${low} (-10 dB) and brings it back to 1 (${JSON.stringify(L)})`);
    ok(L.some((e) => e[0] === "set" && e[1] === low && e[2] === 2.5) && ramps[0][2] <= 0.1 && ramps[1][2] > 2.5, `and holds it there until 2.5 s`);
  }
  for (const key of ["orderDing", "ticketReady", "crowdCheer", "uiClick"]) {
    const before = A.duckCount(); A.playSfx(key); await flush();
    ok(A.duckCount() === before, `${key} does not duck the music`);
  }
  A.setMusic(null); await flush();
  ok(A.musicNow() === null && night[0].stoppedAt !== null, "no music asked for fades the night bed out and stops it");
}

// ---- 6b. main.js asks for each piece at its phase and its event ----
{
  const fn = (name) => (main.match(new RegExp("function " + name + "\\(\\)\\s*\\{([\\s\\S]*?)\\n\\}")) || [])[1] || "";
  ok(/audio\.setMusic\("musicDay"\)/.test(fn("enterDay")) && !/setMusic/.test(fn("beginNight").replace(/audio\.setMusic\("musicNight"\)/, "")), "enterDay() asks for the day loop");
  ok(/audio\.setMusic\("musicNight"\)/.test(fn("beginNight")) && !/musicDay/.test(fn("beginNight")), "beginNight() asks for the night bed");
  ok(/case "fourthQuarter":[^\n]*audio\.playSwell\(\)/.test(main) && (main.match(/audio\.playSwell\(/g) || []).length === 1, "the engine's fourthQuarter event plays the swell, and nothing else does");
  ok(/case "kickoff":[^\n]*audio\.playSfx\("stingerKickoff"\)/.test(main) && /case "final":[\s\S]{0,200}audio\.playSfx\("stingerFinal"\)/.test(main), "the stingers the music ducks under are still played on kickoff and the final whistle");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
