// render-cues.mjs — Pelican Cay's sound, rendered offline and measured.
//   node tools/render-cues.mjs <out folder>    writes WAVs and prints levels
// Chromium's OfflineAudioContext runs the page's own js/music.js, so what is
// measured is what plays. No ffmpeg: the LUFS meter below is ITU-R BS.1770-4
// (K-weighting, 400 ms blocks, both gates) in plain JavaScript.
// test/audio-browser.mjs imports openStudio() and holds the levels in CI.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { prepPage } from "../../../Tools/board-check/harness.mjs";

export const RATE = 48000; // the K-weighting coefficients below are for 48 kHz
export const SFX = ["rewind", "right", "close", "miss", "card"]; // the five that were here first

export async function openStudio(browser, base) {
  const page = await prepPage(browser, base, { width: 400, height: 300, dsf: 1 });
  await page.goto(`${base}/Projects/pelican-cay/README.md`, { waitUntil: "load" });
  // what: { track, chorus } for one whole chorus (0 original, 1 variation, 2
  // original in the answer voice), or { sfx }, or { sting }, or { leave, at,
  // sting }: that track playing, then at "at" seconds the page's own two calls,
  // sting() and play("home"), with the sting itself silenced so that what is
  // left is the old track dying away. "seed" sets the
  // noise, for asking whether a cue uses any.
  async function render(what) {
    const info = await page.evaluate(async ({ what, RATE }) => {
      const mod = await import("/Projects/pelican-cay/js/music.js");
      let seed = what.seed ?? 1; // the reverb and the noise are random: same ones every render
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const t = what.track && mod._TRACKS[what.track];
      const seconds = t ? (t.chords.length * 4 * 60) / t.bpm + 0.15 : what.leave ? what.at + 5 : 5;
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
      window.AudioContext = function () { return ctx; };
      const m = new mod.Music();
      m.unlock();
      if (t) {
        m.choruses[what.track] = what.chorus;
        m.play(what.track);
        clearInterval(m.timer);
        // Queue it a second at a time, as the page does: all at once is
        // thousands of live nodes and a render slower than real time.
        const end = seconds - 0.01;
        m.tick(1.1);
        for (let at = 1; at < end; at++) {
          ctx.suspend(at).then(() => { m.tick(Math.min(at + 1.1, end)); return ctx.resume(); });
        }
      } else if (what.leave) {
        m.play(what.leave);
        clearInterval(m.timer);
        m.tick(1.1);
        for (let at = 1; at <= what.at; at++) {
          ctx.suspend(at).then(() => {
            if (at < what.at) m.tick(at + (at + 1 === what.at ? 1.15 : 1.1));
            else { m.sfxBus.gain.value = 0; m.sting(what.sting); m.play("home"); }
            return ctx.resume();
          });
        }
      } else if (what.sfx) m.sfx(what.sfx);
      else m.sting(what.sting);
      const buf = await ctx.startRendering();
      window.__pcm = [0, 1].map(c => buf.getChannelData(c));
      return { n: buf.length, hold: m.holdUntil };
    }, { what, RATE });
    const ch = [];
    for (const c of [0, 1]) {
      const parts = [];
      for (let at = 0; at < info.n; at += 500_000) {
        const b64 = await page.evaluate(([c, at]) => {
          const a = window.__pcm[c].slice(at, at + 500_000), u = new Uint8Array(a.buffer);
          let s = "";
          for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
          return btoa(s);
        }, [c, at]);
        parts.push(Buffer.from(b64, "base64"));
      }
      const all = Buffer.concat(parts);
      ch.push(new Float32Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length)));
    }
    return { ch, hold: info.hold };
  }
  return { render, close: () => page.close() };
}

const db = x => 20 * Math.log10(Math.max(x, 1e-9));
export function peakDb(ch, from = 0) {
  let p = 0;
  for (const d of ch) for (let i = Math.floor(from * RATE); i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
  return db(p);
}

// Loudness of a stretch of the render, both channels together.
export function rmsDb(ch, from, to) {
  let sum = 0;
  const a = Math.round(from * RATE), b = Math.round(to * RATE);
  for (const d of ch) for (let i = a; i < b; i++) sum += d[i] * d[i];
  return db(Math.sqrt(sum / (ch.length * (b - a))));
}

export function lufs(ch) {
  const biquad = (x, b, a) => {
    const y = new Float64Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      y[i] = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y[i];
    }
    return y;
  };
  const k = ch.map(d => biquad(
    biquad(d, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]),
    [1, -2, 1], [-1.99004745483398, 0.99007225036621]));
  const size = 0.4 * RATE, hop = 0.1 * RATE, blocks = [];
  for (let at = 0; at + size <= k[0].length; at += hop) {
    let sum = 0;
    for (const d of k) for (let i = at; i < at + size; i++) sum += d[i] * d[i];
    blocks.push(sum / size);
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const loud = p => -0.691 + 10 * Math.log10(p);
  const abs = blocks.filter(p => loud(p) > -70);
  const gate = loud(mean(abs)) - 10;
  return loud(mean(abs.filter(p => loud(p) > gate)));
}

function wav(ch) {
  const n = ch[0].length, b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (const c of [0, 1]) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, ch[c][i])) * 32767), 44 + i * 4 + c * 2);
  }
  return b;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) { console.error("usage: node tools/render-cues.mjs <out folder>"); process.exit(1); }
  const { serve, launch } = await import("../../../Tools/board-check/harness.mjs");
  const { TRACK_NAMES, STING_NAMES } = await import("../js/music.js");
  mkdirSync(out, { recursive: true });
  const server = await serve(0), browser = await launch();
  try {
    const studio = await openStudio(browser, `http://127.0.0.1:${server.address().port}`);
    const jobs = [
      ...TRACK_NAMES.flatMap(t => ["original", "variation", "original-answer"].map((v, i) => [`${t}-${v}`, { track: t, chorus: i }])),
      ...STING_NAMES.map(s => [`sting-${s}`, { sting: s }]),
      ...[...SFX, "tap"].map(s => [`sfx-${s}`, { sfx: s }]),
    ];
    for (const [name, what] of jobs) {
      const { ch } = await studio.render(what);
      writeFileSync(join(out, `${name}.wav`), wav(ch));
      console.log(name.padEnd(26), `peak ${peakDb(ch).toFixed(1)} dBFS`, what.track ? `  ${lufs(ch).toFixed(1)} LUFS` : "");
    }
  } finally {
    await browser.close();
    server.close();
  }
}
