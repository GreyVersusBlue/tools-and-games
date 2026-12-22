// tools/render-review.mjs — renders The Fracture Cycle's sound to MP3 for a
// listener (AU21, #1123). Same code the page runs, played in Chromium's
// OfflineAudioContext; then ffmpeg encodes. Nothing here is a runtime dependency.
//
//   node Projects/the-fracture-cycle/tools/render-review.mjs <out-dir>
//
// Port 8184. Needs ffmpeg on PATH (Huginn has it; the CI runner does not, which
// is why the tests measure in the browser and this file is not in CI).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { serve, launch, prepPage } from "../../../Tools/board-check/harness.mjs";
import { render, RATE } from "../test/audio-render.mjs";

const out = path.resolve(process.argv[2] || "audio-review");
fs.mkdirSync(out, { recursive: true });
const PORT = 8184, BASE = `http://127.0.0.1:${PORT}`;
const server = await serve(PORT);
const browser = await launch();
const page = await prepPage(browser, BASE, { dsf: 1 });
await page.goto(`${BASE}/Projects/the-fracture-cycle.html`, { waitUntil: "load" });

function wav(x) {
  const n = x.length, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return b;
}
const files = {
  "drone-calm": "drone-calm", "drone-fragments": "drone-with-fragments", "drone-dire": "drone-dire",
  "drone-turns": "drone-calm-then-dire-then-recovered", "click": "one-shot-choice-click", "shimmer": "one-shot-fragment-shimmer",
  "bell": "one-shot-ending-bell", "mix": "mix-click-shimmer-bell-over-drone",
};
for (const [scenario, name] of Object.entries(files)) {
  const x = await render(page, BASE, scenario);
  const tmp = path.join(out, name + ".wav");
  fs.writeFileSync(tmp, wav(x));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", tmp, "-codec:a", "libmp3lame", "-b:a", "96k", "-ac", "1", path.join(out, name + ".mp3")]);
  fs.unlinkSync(tmp);
  console.log("wrote", name + ".mp3");
}
await page.close().catch(() => {});
await browser.close().catch(() => {});
server.close();
