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
// Binds one port on 127.0.0.1 for the second.

import http from "node:http";
import { readFileSync, existsSync, statSync, createReadStream, readdirSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import * as C from "../js/campaign.js";
import { files } from "../js/audio.js";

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
  for (const [key, f] of Object.entries(files())) {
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

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
