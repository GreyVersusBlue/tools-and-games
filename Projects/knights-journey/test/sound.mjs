// sound.mjs — Knight's Journey's sound, in plain Node (AU09).
//
//   node Projects/knights-journey/test/sound.mjs
//
// Every ending maps to one of the three stings; each cue builds real nodes
// (through a fake AudioContext that records what is made); the two music
// files are the ones tools/music/render.py measured, inside the level band.
// What happens in the page (the cues on their events, the danger crossfade,
// the heartbeat's spectrum, the setting surviving a reload) is in
// test/browser.mjs.
import { STORY } from "../js/story.js";
import { endingIds } from "../js/engine.js";
import { ENDING_TONE, DANGER } from "../js/drama.js";
import { CUES, STING_TONES, MUSIC, sound } from "../js/sound.js";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

let failures = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { failures++; console.error("FAIL:", msg); } };

// ---- a recording fake AudioContext ----
function fakeContext() {
  const made = [];
  const param = v => ({ value: v, calls: [], setValueAtTime(x, t) { this.calls.push(["set", x, t]); }, exponentialRampToValueAtTime(x, t) { this.calls.push(["exp", x, t]); }, linearRampToValueAtTime(x, t) { this.calls.push(["lin", x, t]); }, cancelScheduledValues() {} });
  const node = (kind, extra = {}) => {
    const n = { kind, out: [], connect(d) { this.out.push(d); return d; }, ...extra };
    made.push(n);
    return n;
  };
  const a = {
    sampleRate: 44100, currentTime: 0, made,
    destination: { kind: "destination" },
    createOscillator: () => node("osc", { type: "sine", frequency: param(440), started: null, start(t) { this.started = t; }, stop(t) { this.stopped = t; } }),
    createGain: () => node("gain", { gain: param(1) }),
    createBiquadFilter: () => node("filter", { type: "lowpass", frequency: param(350), Q: param(1) }),
    createBufferSource: () => node("source", { buffer: null, start(t) { this.started = t; }, stop() {} }),
    createBuffer: (ch, frames, rate) => ({ frames, rate, getChannelData: () => new Float32Array(frames) }),
  };
  return a;
}
// does a node reach the destination?
const reaches = (n, dest, seen = new Set()) => n === dest || (!seen.has(n) && (seen.add(n), (n.out ?? []).some(o => reaches(o, dest, seen))));

// ---- every ending has a sting ----
const ends = endingIds(STORY);
ok(ends.length === 21, `21 endings in the story: 20 in the book plus the secret one (got ${ends.length})`);
for (const id of ends) {
  ok(STING_TONES.includes(ENDING_TONE[id]), `ending ${id} (${STORY.scenes[id].ending}) maps to a sting (got ${ENDING_TONE[id]})`);
}
for (const id of Object.keys(ENDING_TONE)) ok(STORY.scenes[id]?.ending, `ENDING_TONE names only endings (${id})`);
for (const t of STING_TONES) ok(Object.values(ENDING_TONE).includes(t), `at least one ending gets the ${t} sting`);
{
  const tally = Object.values(ENDING_TONE).reduce((m, t) => ({ ...m, [t]: (m[t] ?? 0) + 1 }), {});
  ok(tally.victory === 17 && tally.bittersweet === 3 && tally.sad === 1, `17 victory, 3 bittersweet, 1 sad (${JSON.stringify(tally)})`);
}
ok(ENDING_TONE.F15 === "sad", "the Burdened Knight, who hides the truth, gets the sad sting");

// ---- each cue builds sound that reaches the output ----
const freqsOf = cue => {
  const a = fakeContext();
  CUES[cue](a, a.destination, 0);
  const oscs = a.made.filter(n => n.kind === "osc");
  ok(a.made.length > 0 && a.made.filter(n => n.kind === "osc" || n.kind === "source").every(n => reaches(n, a.destination) && n.started !== null), `${cue}: every voice is started and reaches the output`);
  return { a, oscs, freqs: oscs.map(o => o.frequency.value) };
};
const stingNotes = {};
for (const t of STING_TONES) {
  const { oscs, freqs } = freqsOf(t);
  ok(oscs.length >= 6, `the ${t} sting plays notes (${oscs.length} voices)`);
  const end = Math.max(...oscs.map(o => o.stopped));
  ok(end <= 3.5, `the ${t} sting is over within 3.5 s (${end.toFixed(2)})`);
  stingNotes[t] = freqs.map(f => f.toFixed(1)).join();
}
ok(new Set(Object.values(stingNotes)).size === 3, "the three stings are three different sets of notes");

{
  const { a } = freqsOf("pageTurn");
  const filters = a.made.filter(n => n.kind === "filter");
  ok(a.made.filter(n => n.kind === "source").length === 2 && filters.length === 2 && filters.every(f => f.type === "bandpass"), "the page turn is two band-passed noise bursts");
}
{
  const { freqs } = freqsOf("sparkle");
  ok(freqs.length === 3 && freqs.every(f => f >= 2000), `the prop sparkle is three high sines (${freqs.join(", ")})`);
}
{
  const { oscs } = freqsOf("heartbeat");
  const lowest = oscs.map(o => Math.min(...o.frequency.calls.map(c => c[1]))).sort((x, y) => x - y);
  ok(lowest[0] === 72 && lowest.includes(80), `the heartbeat settles on 80 Hz (72 on the dub); lowest ${lowest[0]}`);
  ok(oscs.filter(o => o.frequency.value === 2000).length === 2, "each beat has a 2 kHz click");
}

// ---- the music files ----
const levels = JSON.parse(readFileSync(new URL("../audio/music/levels.json", import.meta.url)));
for (const [mood, m] of Object.entries(MUSIC)) {
  const file = new URL(m.url);
  const name = file.pathname.split("/").pop();
  const lv = levels[name];
  ok(existsSync(file) && lv, `${mood}: ${name} exists and was measured`);
  if (!lv) continue;
  const bytes = readFileSync(file);
  ok(bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 || bytes.subarray(0, 3).toString() === "ID3", `${name} is an MP3`);
  ok(createHash("sha256").update(bytes).digest("hex") === lv.mp3_sha256, `${name} is the file render.py measured`);
  ok(Math.abs(lv.mp3_lufs + 22) <= 1, `${name} is -22 +/- 1 LUFS (${lv.mp3_lufs})`);
  ok(lv.mp3_true_peak_dbtp <= -1, `${name} true peak at or below -1 dBTP (${lv.mp3_true_peak_dbtp})`);
  ok(Math.abs(lv.bars * m.bar - lv.seconds) < 0.001, `${name}: ${lv.bars} bars of ${m.bar} s is the loop's length`);
}
ok(levels["journey.mp3"]?.bpm === 72 && levels["journey-danger.mp3"]?.bpm === 60, "calm at 72 bpm, danger at 60");
ok(DANGER.size > 0, "drama.js tags danger scenes for the crossfade");

// ---- off by default (the page with sound off is in test/browser.mjs) ----
ok(sound.on === false, "sound starts off");

console.log(`knights-journey sound: ${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
