// make-music.mjs: node tools/music/make-music.mjs [--scratch <dir>] [--only day|night|swell]
//
// AU03 (TG-111): renders the three pieces tools/music/compose.py writes and
// turns them into the files js/audio.js plays from audio/music/:
//   1. python3 -I compose.py --render-dir <scratch>: day.mid, night.mid and
//      swell.mid beside this file, and the loops twice through in <scratch>
//   2. fluidsynth with FluidR3_GM, one render at a time on the machine (the
//      soundfont is 148 MB in RAM): it refuses to start while `pgrep fluidsynth`
//      finds one
//   3. the night through `lowpass=3000,aecho` (the screens over the bar), mono
//   4. a loop is cut out of the second pass, so its start carries the first
//      pass's tail; both ends are moved to the nearest rising zero crossing
//   5. gained to -21 LUFS integrated (tools/loudness.mjs), then MP3 and OGG
//   6. every file decoded again and measured; audio/music-levels.json gets
//      each file's hash, size, length, loudness, sample and true peak (ffmpeg's
//      ebur128), and for a loop the join: its first and last samples and sox's
//      stat of its first and last 10 ms
// The WAVs stay in <scratch> (default ~/.cache/fq-music), never in the repo.
// test/smoke-mix.mjs and test/smoke-sound.mjs hold the JSON to the files by
// hash, as audio/levels.json is held. Needs python3 + mido, fluidsynth, the
// FluidR3_GM soundfont, ffmpeg and sox; CI has none of them and runs none of this.

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { measure } from "../loudness.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const SF2 = "/usr/share/sounds/sf2/FluidR3_GM.sf2";
const TARGET = -21;
const args = process.argv.slice(2);
const SCRATCH = args.includes("--scratch") ? args[args.indexOf("--scratch") + 1] : join(homedir(), ".cache", "fq-music");
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
mkdirSync(SCRATCH, { recursive: true });
mkdirSync(join(ROOT, "audio", "music"), { recursive: true });

// name -> what it is. bars x beats x 60 / bpm is the loop's length.
export const PIECES = {
  day:   { out: "audio/music/day-bar-band-loop", loop: true, seconds: 64 * 4 * 60 / 118, mp3: ["-b:a", "112k"], kbps: 112, channels: 2, ogg: ["-q:a", "3"] },
  night: { out: "audio/music/night-tv-bed-loop", loop: true, seconds: 32 * 4 * 60 / 100, mp3: ["-b:a", "96k"], kbps: 96, channels: 1, ogg: ["-q:a", "2"],
           filter: "lowpass=f=3000,aecho=0.8:0.6:45|90:0.35|0.18" },
  swell: { out: "audio/music/q4-swell", loop: false, seconds: 6, mp3: ["-b:a", "128k"], kbps: 128, channels: 2, ogg: ["-q:a", "4"] },
};

const ff = (a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const r2 = (v) => v === null ? null : Math.round(v * 100) / 100;
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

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
function writeWav(path, fs, channels) {
  const n = channels[0].length, ch = channels.length, data = Buffer.alloc(n * ch * 4);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) data.writeFloatLE(channels[c][i], (i * ch + c) * 4);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(ch, 22); h.writeUInt32LE(fs, 24);
  h.writeUInt32LE(fs * ch * 4, 28); h.writeUInt16LE(ch * 4, 32); h.writeUInt16LE(32, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}
const decode = (src) => { const wav = join(SCRATCH, "decoded.wav"); ff(["-i", src, "-c:a", "pcm_f32le", wav]); return readWav(readFileSync(wav)); };

function render(mid, wav) {
  const busy = spawnSync("pgrep", ["-a", "fluidsynth"], { encoding: "utf8" }).stdout.trim();
  if (busy) { console.error("FAIL: a FluidSynth render is already running (one at a time on this machine):\n" + busy); process.exit(1); }
  const raw = wav.replace(/\.wav$/, "-s16.wav");
  execFileSync("fluidsynth", ["-ni", "-q", "-g", "1.0", "-F", raw, "-r", "44100", SF2, mid], { stdio: ["ignore", "ignore", "inherit"] });
  ff(["-i", raw, "-c:a", "pcm_f32le", wav]);
}

/** The rising zero crossing of the summed channels nearest i (searching +-maxD), with the
 *  smallest sum of |sample| over the channels at the crossing. */
function crossingNear(chs, i, maxD) {
  const mid = (k) => chs.reduce((s, c) => s + c[k], 0);
  let best = -1, bestScore = Infinity;
  for (let d = -maxD; d <= maxD; d++) {
    const k = i + d;
    if (k < 1 || k >= chs[0].length) continue;
    if (mid(k - 1) < 0 && mid(k) >= 0) {
      const score = chs.reduce((s, c) => s + Math.abs(c[k]), 0) + Math.abs(d) * 1e-7;
      if (score < bestScore) { bestScore = score; best = k; }
    }
  }
  if (best < 0) throw new Error("no rising zero crossing within " + maxD + " samples of " + i);
  return best;
}

function soxStat(wav, args) {
  const r = spawnSync("sox", [wav, "-n", ...args, "stat"], { encoding: "utf8" });
  const get = (label) => { const m = r.stderr.match(new RegExp(label + ":\\s+(-?[\\d.e+-]+)")); return m ? +m[1] : null; };
  return { maxAmplitude: get("Maximum amplitude"), minAmplitude: get("Minimum amplitude"), rms: get("RMS +amplitude") };
}

function truePeak(file) {
  const r = spawnSync("ffmpeg", ["-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  const m = r.stderr.match(/True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/);
  return m ? (m[1] === "-inf" ? null : +m[1]) : null;
}

const LEVELS = join(ROOT, "audio", "music-levels.json");
const prev = existsSync(LEVELS) ? JSON.parse(readFileSync(LEVELS, "utf8")).files : {};
const out = { ...prev };

execFileSync("python3", ["-I", join(HERE, "compose.py"), "--render-dir", SCRATCH], { stdio: "inherit" });

for (const [name, P] of Object.entries(PIECES)) {
  if (ONLY && ONLY !== name) continue;
  const raw = join(SCRATCH, `${name}-render.wav`);
  render(join(P.loop ? SCRATCH : HERE, P.loop ? `${name}-x2.mid` : `${name}.mid`), raw);
  let src = raw;
  if (P.filter) { src = join(SCRATCH, `${name}-tv.wav`); ff(["-i", raw, "-af", P.filter, "-ac", "1", "-c:a", "pcm_f32le", src]); }
  let { fs, channels } = readWav(readFileSync(src));
  if (P.channels === 1 && channels.length > 1) channels = [Float32Array.from(channels[0], (v, i) => (v + channels[1][i]) / 2)];
  let cut, join_ = null;
  if (P.loop) {
    const L = Math.round(P.seconds * fs);
    const s = crossingNear(channels, L, 200);
    const e = crossingNear(channels, s + L, 200);
    cut = channels.map((c) => c.slice(s, e));
    join_ = { cutFromSample: s, lengthSamples: e - s, offByMs: r2((e - s - P.seconds * fs) / fs * 1000) };
  } else {
    const n = Math.round(P.seconds * fs), fade = Math.round(0.6 * fs), fin = Math.round(0.005 * fs);
    cut = channels.map((c) => Float32Array.from({ length: n }, (_, i) => (c[i] || 0) * Math.min(1, i / fin, (n - 1 - i) / fade)));
  }
  // gain to the target, then check the sample peak leaves room for the true peak
  const m0 = measure(cut, fs);
  const g = Math.pow(10, (TARGET - m0.integrated) / 20);
  cut = cut.map((c) => c.map((v) => v * g));
  const master = join(SCRATCH, `${name}-master.wav`);
  writeWav(master, fs, cut);
  const mm = measure(cut, fs);
  if (P.loop) {
    const d = (c) => Math.abs(c[0] - c[c.length - 1]);
    let step = 0; for (const c of cut) for (let i = 1; i < c.length; i++) step += Math.abs(c[i] - c[i - 1]);
    step /= cut.length * (cut[0].length - 1);
    Object.assign(join_, {
      first: cut.map((c) => r2(c[0] * 1e4) / 1e4), last: cut.map((c) => r2(c[c.length - 1] * 1e4) / 1e4),
      jumpAtJoin: r2(Math.max(...cut.map(d)) * 1e5) / 1e5, meanStep: r2(step * 1e5) / 1e5,
      soxFirst10ms: soxStat(master, ["trim", "0", "0.01"]), soxLast10ms: soxStat(master, ["trim", `${((cut[0].length / fs) - 0.01).toFixed(6)}`]),
    });
  }
  const files = { mp3: `${P.out}.mp3`, ogg: `${P.out}.ogg` };
  for (const [kind, rel] of Object.entries(files)) {
    const dst = join(ROOT, rel);
    let corr = 0;
    const enc = () => ff(["-i", master, ...(corr ? ["-af", `volume=${r2(corr)}dB`] : []), "-ac", String(P.channels), ...(kind === "mp3"
      ? ["-c:a", "libmp3lame", ...P.mp3, "-ar", "44100", "-write_xing", "1"] : ["-c:a", "libvorbis", ...P.ogg, "-ar", "44100"]), "-map_metadata", "-1", dst]);
    enc();
    let d = measure(decode(dst).channels, fs);
    for (let pass = 0; pass < 2 && Math.abs(d.integrated - TARGET) > 0.1; pass++) { corr += TARGET - d.integrated; enc(); d = measure(decode(dst).channels, fs); }
    out[rel] = {
      sha256: sha(dst), bytes: statSync(dst).size, kbps: kind === "mp3" ? P.kbps : null, channels: d.channels, loop: P.loop,
      seconds: r2(d.seconds), integrated: r2(d.integrated), momentary: r2(d.momentary), peak: r2(d.peak), truePeak: truePeak(dst),
      correctionDb: r2(corr), master: { integrated: r2(mm.integrated), momentary: r2(mm.momentary), peak: r2(mm.peak), gainDb: r2(20 * Math.log10(g)) },
      ...(join_ ? { join: join_ } : {}),
    };
    console.log(`${rel}: ${out[rel].bytes} bytes, ${out[rel].seconds} s, ${out[rel].integrated} LUFS, loudest 400 ms ${out[rel].momentary}, true peak ${out[rel].truePeak} dBTP`);
  }
}

const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
writeFileSync(LEVELS, JSON.stringify({
  what: "The Fourth Quarter's music (AU03): three original pieces, composed in tools/music/compose.py, rendered with FluidSynth and FluidR3_GM, cut, gained and encoded by tools/music/make-music.mjs. LUFS by tools/loudness.mjs on the decoded file (integrated = programme loudness, momentary = the loudest 400 ms), peak = sample peak in dBFS, truePeak = ffmpeg ebur128 in dBTP. join (the loops): where the cut was taken, its first and last samples, the jump across the join against the mean step between samples, and sox stat of the first and last 10 ms of the master WAV. test/smoke-mix.mjs reads this and fails if a file's hash is not the one here.",
  target: TARGET,
  encoder: execFileSync("ffmpeg", ["-version"]).toString().split("\n")[0],
  synth: spawnSync("fluidsynth", ["--version"], { encoding: "utf8" }).stdout.split("\n")[0] + ", FluidR3_GM.sf2",
  files: sorted,
}, null, 2) + "\n");
console.log("wrote audio/music-levels.json");
