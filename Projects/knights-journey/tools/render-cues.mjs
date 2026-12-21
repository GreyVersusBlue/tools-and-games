// render-cues.mjs — render every synthesized cue in js/sound.js offline, in
// the same Chromium the tests use (board-check's harness), write each as a
// WAV, and print its peak in dBFS. The WAVs are for listening and for
// measuring LUFS with ffmpeg; nothing here is a build step.
//
//   node Projects/knights-journey/tools/render-cues.mjs <out-dir>
//
// (needs npm ci in Tools/board-check)
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HARNESS = path.join(HERE, "..", "..", "..", "Tools", "board-check", "harness.mjs");
const { serve, launch, prepPage, settle } = await import(pathToFileURL(HARNESS).href);
const out = process.argv[2];
if (!out) { console.error("usage: render-cues.mjs <out-dir>"); process.exit(2); }
mkdirSync(out, { recursive: true });

// cue name -> seconds to render
const CUES = { seal: 0.5, candleOut: 0.8, pageTurn: 0.6, sparkle: 0.8, heartbeat: 0.8, victory: 3, bittersweet: 3.2, sad: 3.6 };
const RATE = 44100;

function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return buf;
}

const PORT = 8194;
const server = await serve(PORT);
const browser = await launch();
let bad = 0;
try {
  const page = await prepPage(browser, `http://127.0.0.1:${PORT}`, { width: 800, height: 600, dsf: 1 });
  await page.goto(`http://127.0.0.1:${PORT}/Projects/knights-journey/`, { waitUntil: "load" });
  await settle(page);
  for (const [cue, secs] of Object.entries(CUES)) {
    const samples = await page.evaluate(async (cue, secs, rate) => {
      const { CUES } = await import("./js/sound.js");
      const oc = new OfflineAudioContext(1, Math.round(secs * rate), rate);
      CUES[cue](oc, oc.destination, 0.01);
      return Array.from((await oc.startRendering()).getChannelData(0));
    }, cue, secs, RATE);
    const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const db = 20 * Math.log10(peak);
    writeFileSync(path.join(out, `${cue}.wav`), wav(samples));
    if (db > -3) bad++;
    console.log(`${cue.padEnd(12)} peak ${db.toFixed(1)} dBFS${db > -3 ? "  OVER -3" : ""}`);
  }
} finally {
  await browser.close();
  server.close();
}
process.exit(bad ? 1 : 0);
