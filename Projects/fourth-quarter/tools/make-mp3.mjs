// make-mp3.mjs: node tools/make-mp3.mjs [--scratch <dir>] [--check]
//
// Writes an MP3 beside every OGG js/audio.js plays (AU02, #1095): 96 kbps mono
// for every effect and loop, 128 kbps for the pub bed, which keeps its two
// channels. The MP3 is the file the game asks for first (older iPad Safari
// cannot decode Vorbis), the OGG is the fallback.
//
// Mono is a downmix and can read a few tenths of a dB off, and an encoder
// adds its own colour, so each MP3 is measured against its OGG with
// tools/loudness.mjs (loudest 400 ms for a one-shot, programme loudness for a
// loop, the two numbers test/smoke-mix.mjs judges by) and re-encoded (up to three times) with
// the difference taken out when it is over 0.1 dB. The result is
// audio/mp3-levels.json: the MP3's hash, its levels and the difference, which
// smoke-mix holds to 0.3 dB. Needs ffmpeg on the PATH (CI has none; the file is
// committed and pinned by hash, as levels.json is). --check measures only.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { files } from "../js/audio.js";
import { measure } from "./loudness.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "audio", "mp3-levels.json");
const args = process.argv.slice(2);
const check = args.includes("--check");
const scratchArg = args.includes("--scratch") ? args[args.indexOf("--scratch") + 1] : null;
const BED = "audio/ambience/bar-bed-crowded-pub-loop.ogg";

// a copy of measure-audio.mjs's reader (that file runs its measuring on import)
function readWav(buf) {
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString("latin1", p, p + 4), len = buf.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { ch: buf.readUInt16LE(p + 10), fs: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === "data") { data = buf.subarray(p + 8, len && len !== 0xFFFFFFFF ? Math.min(buf.length, p + 8 + len) : buf.length); break; }
    p += 8 + len + (len & 1);
  }
  if (!fmt || !data || fmt.bits !== 32) throw new Error("not a 32-bit float WAV");
  const n = Math.floor(data.length / 4 / fmt.ch);
  const channels = Array.from({ length: fmt.ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) channels[c][i] = data.readFloatLE((i * fmt.ch + c) * 4);
  return { fs: fmt.fs, channels };
}
const r2 = (v) => v === null ? null : Math.round(v * 100) / 100;
const ff = (a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const level = (src, wav) => {
  ff(["-i", src, "-c:a", "pcm_f32le", wav]);
  const { fs, channels } = readWav(readFileSync(wav));
  return measure(channels, fs);
};

const scratch = mkdtempSync(join(scratchArg || tmpdir(), "fq-mp3-"));
const out = {};
try {
  const seen = new Set();
  for (const { file, loop } of Object.values(files())) {
    if (seen.has(file)) continue;
    seen.add(file);
    const ogg = join(ROOT, file), mp3rel = file.replace(/\.ogg$/, ".mp3"), mp3 = join(ROOT, mp3rel), wav = join(scratch, "clip.wav");
    const bed = file === BED;
    const want = level(ogg, wav);
    const metric = (m) => loop ? m.integrated : m.momentary;
    const encode = (db) => ff(["-i", ogg, ...(bed ? [] : ["-ac", "1"]), ...(db ? ["-af", `volume=${db}dB`] : []), "-c:a", "libmp3lame", "-b:a", bed ? "128k" : "96k", "-ar", "44100", "-map_metadata", "-1", "-write_xing", "1", mp3]);
    if (check) {
      const got = level(mp3, wav);
      out[mp3rel] = { delta: r2(metric(got) - metric(want)) };
      continue;
    }
    let gain = 0;
    encode(0);
    let got = level(mp3, wav);
    for (let pass = 0; pass < 3 && Math.abs(metric(got) - metric(want)) > 0.1; pass++) {
      gain += metric(want) - metric(got);
      encode(r2(gain));
      got = level(mp3, wav);
    }
    out[mp3rel] = {
      sha256: createHash("sha256").update(readFileSync(mp3)).digest("hex"),
      bytes: statSync(mp3).size, kbps: bed ? 128 : 96, channels: bed ? 2 : 1, correctionDb: r2(gain),
      seconds: r2(got.seconds), integrated: r2(got.integrated), momentary: r2(got.momentary), peak: r2(got.peak),
      oggIntegrated: r2(want.integrated), oggMomentary: r2(want.momentary), oggPeak: r2(want.peak),
      judgedBy: loop ? "integrated" : "momentary", deltaDb: r2(metric(got) - metric(want)),
    };
  }
} finally { rmSync(scratch, { recursive: true, force: true }); }

if (check) {
  let bad = 0;
  for (const [k, v] of Object.entries(out)) if (Math.abs(v.delta) > 0.3) { bad++; console.error("FAIL:", k, v.delta, "dB from its OGG"); }
  console.log(bad ? `${bad} MP3s over 0.3 dB from their OGG` : `${Object.keys(out).length} MP3s within 0.3 dB of their OGG`);
  process.exit(bad ? 1 : 0);
}
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
writeFileSync(OUT, JSON.stringify({
  what: "Each MP3 js/audio.js plays first, beside its OGG, written by tools/make-mp3.mjs (ffmpeg, libmp3lame; 96 kbps mono, the pub bed 128 kbps stereo). Levels by tools/loudness.mjs as in levels.json. deltaDb is the MP3 minus its OGG on the number the mix is judged by (loudest 400 ms for a one-shot, integrated for a loop); test/smoke-mix.mjs holds it to 0.3 dB and holds each MP3 to its hash.",
  encoder: execFileSync("ffmpeg", ["-version"]).toString().split("\n")[0],
  files: sorted,
}, null, 2) + "\n");
console.log(`wrote audio/mp3-levels.json: ${Object.keys(sorted).length} MP3s`);
