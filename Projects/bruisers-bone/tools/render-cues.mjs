// Writes sound.js's cues as 16-bit mono WAV files for listening: node tools/render-cues.mjs <out folder>
// Optional (needs nothing but Node); ffmpeg is only for the README's MP3s and loudness numbers.
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const S = createRequire(import.meta.url)(join(dirname(fileURLToPath(import.meta.url)), "..", "sound.js"));
const out = process.argv[2]; if (!out) { console.error("usage: node tools/render-cues.mjs <out folder>"); process.exit(1); }
mkdirSync(out, { recursive: true });
const RATE = 44100;
function wav(a) {
  const b = Buffer.alloc(44 + a.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(a.length * 2, 40);
  for (let i = 0; i < a.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(a[i] * 32767))), 44 + 2 * i);
  return b;
}
const files = { "bark": S.renderBark(RATE), "ref-bell": S.renderBell(RATE), "ref-blip": S.renderBlip(RATE), "fanfare": S.renderFanfare(RATE), "hallway-bed-8s-loop": S.renderBed(RATE) };
for (const w of Object.keys(S.TALK)) files["talk-" + w] = S.renderTalk(w, 0, RATE);
for (const [n, a] of Object.entries(files)) { writeFileSync(join(out, n + ".wav"), wav(a)); console.log(n.padEnd(22), S.peakDb(a).toFixed(1), "dBFS peak", (a.length / RATE).toFixed(2), "s"); }
