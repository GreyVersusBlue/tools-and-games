// render-cues.mjs — every cue in js/audio.js as a 16-bit mono WAV (AU17).
//
//   node "Projects/Closing Time/tools/render-cues.mjs" <out-dir>
//
// The cues are pure samples (renderCue), so this needs no browser. It prints
// each cue's sample peak and RMS, and loudness through ffmpeg's ebur128 when
// ffmpeg is on PATH (it is optional: tools/audio.mjs asserts the levels in
// plain Node). Writes levels.json. Not a build step; nothing here ships.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const OUT = process.argv[2];
if (!OUT) { console.error("usage: render-cues.mjs <out-dir>"); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const A = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "js", "audio.js")).href);
const RATE = 44100;
const levels = {};
for (const id of A.CUE_IDS) {
  const d = A.renderCue(id, RATE);
  const buf = Buffer.alloc(44 + d.length * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + d.length * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(d.length * 2, 40);
  let peak = 0, sum = 0;
  for (let i = 0; i < d.length; i++) { peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[i])) * 32767), 44 + i * 2); }
  const file = path.join(OUT, `${id}.wav`);
  fs.writeFileSync(file, buf);
  let lufs = null, tp = null;
  const r = spawnSync("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  if (!r.error) { const t = (r.stderr || "").split("Summary:").pop(); const I = /I:\s+(-?[\d.]+) LUFS/.exec(t), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(t); lufs = I ? +I[1] : null; tp = P ? +P[1] : null; }
  levels[id] = { peakDbfs: +(20 * Math.log10(peak)).toFixed(1), rmsDbfs: +(10 * Math.log10(sum / d.length)).toFixed(1), lufs, truePeakDbfs: tp, seconds: +(d.length / RATE).toFixed(2) };
  console.log(`${id.padEnd(10)} peak ${levels[id].peakDbfs} dBFS  rms ${levels[id].rmsDbfs}  ${lufs ?? "n/a"} LUFS  tp ${tp ?? "n/a"}  ${levels[id].seconds}s`);
}
fs.writeFileSync(path.join(OUT, "levels.json"), JSON.stringify(levels, null, 2) + "\n");
