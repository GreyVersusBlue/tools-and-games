// Bruiser's Bone Hunt's sounds, measured offline in plain Node (no ffmpeg, no browser).
// sound.js holds every new cue as a pure sample function; game.js plays those very samples.
// Run: node Projects/bruisers-bone/test/audio.mjs   (exits 1 on any failure, #13)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const S = createRequire(import.meta.url)(join(root, "sound.js"));
const RATE = 44100;
let checks = 0, fails = 0;
const ok = (c, what, d = "") => { checks++; if (!c) fails++; console.log(`  ${c ? "ok  " : "FAIL"}  ${what}${d ? "  " + d : ""}`); };
const db = a => S.peakDb(a);
const f1 = x => x.toFixed(1);

// Levels. bell and blip are the game's existing cues (game.js's tone(), reproduced in sound.js).
const bell = S.renderBell(RATE), blip = S.renderBlip(RATE), bark = S.renderBark(RATE);
console.log("levels (dBFS peak)");
ok(Math.abs(db(bark) - db(bell)) <= 3, "bark peak is within 3 dB of bell", `${f1(db(bark))} vs ${f1(db(bell))}`);
ok(Math.abs(db(bark) - db(blip)) <= 3, "bark peak is within 3 dB of blip", `${f1(db(bark))} vs ${f1(db(blip))}`);
ok(db(bark) <= -3, "bark peak is at or below -3 dBFS");
// The reference cues really are what game.js plays: the literals in game.js must match the ones sound.js reproduces.
const game = readFileSync(join(root, "game.js"), "utf8");
ok(game.includes('function blip(){ tone(880, .08, "square", .04); }'), "game.js's blip is still the cue sound.js measures against");
ok(game.includes('tone(i % 2 ? 1180 : 1320, .11, "square", .05, i * .085)'), "game.js's bell is still the cue sound.js measures against");

// The bark is low-passed: almost no energy above 4 kHz relative to its loudest band.
function band(a, f) { let re = 0, im = 0; for (let i = 0; i < a.length; i++) { const w = 2 * Math.PI * f * i / RATE; re += a[i] * Math.cos(w); im += a[i] * Math.sin(w); } return Math.hypot(re, im) / a.length; }
const hi = Math.max(band(bark, 4500), band(bark, 6000), band(bark, 8000)), lo = Math.max(band(bark, 200), band(bark, 400), band(bark, 700));
ok(20 * Math.log10(hi / lo) < -30, "bark has no bright edge: 4.5-8 kHz at least 30 dB under 200-700 Hz", `${f1(20 * Math.log10(hi / lo))} dB`);
ok(band(bark, 150) > band(bark, 3000) * 5, "the body sine is there: 150 Hz is 5x louder than 3 kHz");

// Talk blips: a voice per speaker in the table, none for narration or strangers, peaks near blip.
const who = Object.keys(S.TALK);
ok(who.includes("bruiser") && who.includes("dottie") && who.length >= 10, "a table of speakers", who.join(" "));
ok(S.renderTalk("", 0, RATE) === null && S.renderTalk("nobody", 0, RATE) === null, "narration and unknown speakers have no blip");
let worst = 0;
for (const w of who) for (let st = 0; st < S.TALK_STEPS.length; st++) worst = Math.max(worst, Math.abs(db(S.renderTalk(w, st, RATE)) - db(blip)));
ok(worst <= 3, "every talk blip peaks within 3 dB of blip", `worst ${f1(worst)} dB`);
const pitch = w => { const a = S.renderTalk(w, 0, RATE); let z = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) z++; return z / (a.length / RATE); };
ok(pitch("bruiser") < pitch("dottie") && pitch("bruiser") < 200, "Bruiser is the low voice", `${pitch("bruiser").toFixed(0)} vs ${pitch("dottie").toFixed(0)} Hz`);
// Throttle: typing 2 characters at a time, blips follow the characters, one per TALK_EVERY at most.
const line = "Claim ticket number 314. Gus gave it to us. Mrs. Pruitt won't hand over a mitten without one.";
let n = 0, prev = 0; for (let shown = 2; ; shown += 2) { const now = Math.min(shown, line.length); if (S.talkStep(line, prev, now) >= 0) n++; prev = now; if (now >= line.length) break; }
ok(n >= 8 && n <= Math.ceil(line.length / 5), "a typed line gets about one blip per few characters", `${n} for ${line.length} characters`);
let q = 0; const dots = "...   ...   ...   ...   "; for (let i = 2; i <= dots.length; i += 2) if (S.talkStep(dots, i - 2, i) >= 0) q++;
ok(q === 0, "spaces and dots make no blips", `${q}`);
ok(S.talkStep(line, 10, 10) === -1 && S.talkStep(line, 12, 10) === -1, "no blip when nothing new was typed");

// The fanfare: 8 bars, three voices, original, at a level near the other cues.
const ff = S.renderFanfare(RATE), notes = S.FANFARE_NOTES;
const bars = new Set(notes.map(n => n.bar));
ok(S.FANFARE_BARS === 8 && Math.max(...bars) === 8 && Math.min(...bars) === 1, "the fanfare is 8 bars");
ok(["clarinet", "tuba", "woodblock"].every(v => notes.some(n => n.voice === v)), "clarinet, tuba and woodblock all play");
ok(ff.length / RATE <= 14 && ff.length / RATE > 12, "it lasts under 14 s", `${f1(ff.length / RATE)} s`);
ok(Math.abs(db(ff) - db(bell)) <= 3 && db(ff) <= -3, "fanfare peak is within 3 dB of bell", `${f1(db(ff))} vs ${f1(db(bell))}`);
const mel = notes.filter(n => n.voice === "clarinet").sort((a, b) => (a.bar - b.bar) || (a.slot - b.slot));
ok(mel.length >= 30 && mel.every(n => n.midi >= 62 && n.midi <= 84), "the melody is 30+ notes inside a clarinet's range", `${mel.length} notes`);
ok(mel[mel.length - 1].midi === 77 && mel[mel.length - 1].bar === 8, "it lands on the tonic (F) in bar 8");
const tail = ff.slice(Math.floor((ff.length / RATE - 0.05) * RATE)); ok(S.peakOf(tail) < 0.002, "it ends without a click");

// The hallway bed: -40 dBFS, a seamless loop, and it has a clock in it.
const bed = S.renderBed(RATE);
ok(db(bed) <= -39 && db(bed) >= -41, "bed peak is -40 dBFS", `${f1(db(bed))}`);
ok(bed.length === S.BED_SECONDS * RATE, "the bed loop is a whole number of seconds");
ok(Math.abs(bed[0] - bed[bed.length - 1]) < S.peakOf(bed) * 0.05, "the loop seam is smooth", `${Math.abs(bed[0] - bed[bed.length - 1]).toExponential(1)}`);
const jump = (from) => { let m = 0; for (let i = 1; i < 0.01 * RATE; i++) m = Math.max(m, Math.abs(bed[from + i] - bed[from + i - 1])); return m; };
const tickHit = jump(RATE), between = jump(Math.floor(1.5 * RATE));
ok(tickHit > between * 3, "a tick lands on the second (a sharp edge the hum alone lacks)", `${tickHit.toExponential(1)} vs ${between.toExponential(1)}`);

// Wiring in game.js (the event-to-cue mapping is exercised in a real browser by audio-browser.mjs).
ok(/bark\(\); fanfare\(\); S\.done = true/.test(game), "case close plays the bark and the fanfare");
ok(game.includes('const GM_KEY = "mhms-bruiser-hunt-v1"') && /mute:false\}\)/.test(game), "the save key and the mute field are unchanged");
ok(!/Math\.random/.test(readFileSync(join(root, "sound.js"), "utf8")), "sound.js touches no random");

console.log(`\n${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
