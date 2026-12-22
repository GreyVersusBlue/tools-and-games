// derive-steps.mjs: node tools/derive-steps.mjs [--scratch <dir>]
//
// AU28 (HISTORY #1129). Four more footstep takes, made from the two CC0
// recordings already vendored (TinyWorlds' wood01 and wood03), so a walker does
// not keep repeating one of two. Each new take is its source with the pitch moved
// by well under 3 %, a few milliseconds trimmed off the front, and one EQ move,
// all with sox; then its gain is set so its loudest 400 ms (the number
// test/smoke-mix.mjs judges a one-shot by) matches its source's to within
// 0.1 dB. They are written as Vorbis beside the originals; `node tools/make-mp3.mjs`
// then writes their MP3 siblings. The files are committed: nothing here runs at
// play time and CI needs neither sox nor ffmpeg (the tests read the committed
// files and `audio/derived-steps.json`, which this writes).
//
// Needs sox and ffmpeg on the PATH. Re-running it rewrites the four files from
// the two originals; the originals are never touched.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure } from "./loudness.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "audio", "sfx", "footsteps");
const args = process.argv.slice(2);
const scratchArg = args.includes("--scratch") ? args[args.indexOf("--scratch") + 1] : null;

// pitch is in cents (100 cents = a semitone); 3 % is 51.2 cents, so every move
// below is inside it. trim is seconds taken off the front.
export const TAKES = [
  { key: "footstepC", file: "step-wood-c", from: "step-wood-a", cents: +40, trim: 0.004, eq: ["equalizer", "2500", "1.0q", "+2"] },
  { key: "footstepD", file: "step-wood-d", from: "step-wood-a", cents: -45, trim: 0.002, eq: ["equalizer", "4000", "1.0q", "-3"] },
  { key: "footstepE", file: "step-wood-e", from: "step-wood-b", cents: +35, trim: 0.003, eq: ["highpass", "90"] },
  { key: "footstepF", file: "step-wood-f", from: "step-wood-b", cents: -48, trim: 0.005, eq: ["equalizer", "1200", "1.0q", "+2"] },
];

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
const r2 = (v) => Math.round(v * 100) / 100;
const run = (cmd, a) => execFileSync(cmd, a, { stdio: ["ignore", "pipe", "pipe"] });
const levelOf = (wav) => { const { fs, channels } = readWav(readFileSync(wav)); return measure(channels, fs); };

const scratch = mkdtempSync(join(scratchArg || tmpdir(), "fq-steps-"));
const out = {};
try {
  for (const t of TAKES) {
    const src = join(DIR, t.from + ".ogg"), a = join(scratch, t.key + "-src.wav"), b = join(scratch, t.key + ".wav");
    run("ffmpeg", ["-v", "error", "-y", "-i", src, "-c:a", "pcm_f32le", a]);
    const want = levelOf(a);
    // sox: pitch, trim the front, the EQ move; the gain is applied afterwards
    const soxArgs = (g) => [a, "-e", "floating-point", "-b", "32", b, "pitch", String(t.cents), "trim", String(t.trim), ...t.eq, "gain", String(g)];
    run("sox", soxArgs(0));
    let gain = 0, got = levelOf(b);
    for (let pass = 0; pass < 4 && Math.abs(got.momentary - want.momentary) > 0.05; pass++) {
      gain += want.momentary - got.momentary;
      run("sox", soxArgs(r2(gain)));
      got = levelOf(b);
    }
    const dest = join(DIR, t.file + ".ogg");
    run("ffmpeg", ["-v", "error", "-y", "-i", b, "-c:a", "libvorbis", "-q:a", "4", dest]);
    const final = (() => { run("ffmpeg", ["-v", "error", "-y", "-i", dest, "-c:a", "pcm_f32le", join(scratch, "chk.wav")]); return levelOf(join(scratch, "chk.wav")); })();
    out[t.key] = {
      file: `audio/sfx/footsteps/${t.file}.ogg`, from: `audio/sfx/footsteps/${t.from}.ogg`,
      pitchCents: t.cents, pitchPercent: r2((2 ** (t.cents / 1200) - 1) * 100), trimSeconds: t.trim, eq: t.eq.join(" "), gainDb: r2(gain),
      seconds: r2(final.seconds), momentary: r2(final.momentary), peak: r2(final.peak),
      sourceMomentary: r2(want.momentary), sourcePeak: r2(want.peak), deltaDb: r2(final.momentary - want.momentary),
    };
    console.log(t.key, JSON.stringify(out[t.key]));
  }
} finally { rmSync(scratch, { recursive: true, force: true }); }
writeFileSync(join(ROOT, "audio", "derived-steps.json"), JSON.stringify({
  what: "The four footstep takes tools/derive-steps.mjs derives from the two CC0 recordings: the move made to each (pitch in cents, trim, EQ, gain) and the level it ended at, loudest 400 ms and sample peak in dB, against its source's. deltaDb is what test/smoke-mix.mjs holds to 1 dB.",
  takes: out,
}, null, 2) + "\n");
