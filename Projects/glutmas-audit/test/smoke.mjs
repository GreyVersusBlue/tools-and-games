// smoke.mjs: The Glutmas Audit's words and rules. Node only, no install.
//   node test/smoke.mjs
// Exits non-zero on any failure (#13).
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as E from "../js/engine.js";
import { LOCATIONS } from "../js/locations.js";
import { TRACKS, ENDINGS, ROOM, SQUARE, ARRIVAL } from "../js/story.js";
import { ORNAMENTS, CLUES, CAST } from "../js/collect.js";
import { HOTSPOTS, MAP } from "../js/hotspots.js";
import { ART } from "../js/art.js";
import { CUES } from "../js/cues.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("FAIL:", m); } };

// ---------------------------------------------------------------- the words
const chk = spawnSync(process.execPath, [join(ROOT, "tools/check-script.mjs")], { encoding: "utf8" });
ok(chk.status === 0, "tools/check-script.mjs passes: " + chk.stdout + chk.stderr);

// ---------------------------------------------------------------- files
for (const a of ART) ok(existsSync(join(ROOT, `art/${a}.webp`)), `art/${a}.webp exists`);
for (const w of [...Object.keys(CAST), "goose"]) ok(ART.has("face_" + w), `a face for ${w}`);
for (const c of Object.keys(CUES)) ok(existsSync(join(ROOT, `music/${c}.mp3`)), `music/${c}.mp3 exists`);
for (const c of [...E.LOC_IDS, "square_bright", "square_uneasy", "square_crisis", "hearing", "secret_ending", ...E.ALLIES.map(a => "ally_" + a)]) ok(CUES[c], `music cue ${c}`);

// ---------------------------------------------------------------- hotspots
const want = { "02_arrival": ARRIVAL.objects, "03_your_room": [...ROOM.objects, ["coat"]] };
for (const m of ["bright", "uneasy", "crisis"]) want["04_square_" + m] = SQUARE[m].objects;
for (const l of LOCATIONS) for (const v of ["before", "after"]) want[`loc_${String(l.n).padStart(2, "0")}_${l.id}_${v}`] = [...l[v].objects, ["keeper"], ["goose"]];
E.ALLIES.forEach((a, i) => { want[`track_${i + 1}_${a}_midpoint`] = TRACKS[a].mid.objects; want[`track_${i + 1}_${a}_climax`] = TRACKS[a].climax.objects; });
for (const [k, spots] of Object.entries(HOTSPOTS)) {
  ok(ART.has(k), `hotspots for ${k} have a picture`);
  const ids = want[k]?.map(o => o[0]) ?? [];
  ok(Object.keys(spots).every(id => ids.includes(id)), `${k}: every hotspot is a real object`);
  if (!k.startsWith("track_")) ok(ids.every(id => spots[id]), `${k}: a hotspot for every object`);
  for (const [id, [x, y, w, h]] of Object.entries(spots)) ok(x >= 0 && y >= 0 && w >= 5 && h >= 8 && x + w <= 100.01 && y + h <= 100.01, `${k}.${id} is inside the picture and big enough`);
}
for (const a of ART) if (/^(02_|03_|04_|loc_|track_)/.test(a)) ok(HOTSPOTS[a], `${a} has hotspots`);
ok(Object.keys(MAP).sort().join() === [...E.LOC_IDS, "square"].sort().join(), "the map has every location and the square");

// Every picture the game can ask for exists, so nobody meets a placeholder.
for (const k of Object.keys(want)) ok(ART.has(k), `a picture for ${k}`);
for (const e of Object.values(ENDINGS).flatMap(e => e.n ? [e] : [e.endorse, e.dissent])) ok([...ART].some(a => a.startsWith(`end_${String(e.n).padStart(2, "0")}_`)), `a picture for ending ${e.n}`);
for (const o of ORNAMENTS) ok(ART.has(`orn_${String(o.n).padStart(2, "0")}`), `a picture for ornament ${o.n}`);
for (const c of Object.keys(CLUES)) ok(ART.has("clue_" + c), `a picture for clue ${c}`);
for (const a of ["00_title", "01_map", "05_hearing"]) ok(ART.has(a), `a picture for ${a}`);

// ---------------------------------------------------------------- playing
// Plays one whole audit. `route` lists where to go; "bed" stays in.
function play(state, ally, ruling, route, { click = true } = {}) {
  const run = E.newRun(state); const seen = [];
  E.go(state, "room");
  let r = 0;
  for (let guard = 0; run.phase !== "ending" && guard < 80; guard++) {
    // Every step must survive a save and a reload.
    const back = E.repair(JSON.parse(JSON.stringify(state)));
    if (JSON.stringify(back) !== JSON.stringify(state)) { ok(false, `repair changes a live save at day ${run.day} ${run.phase}`); return seen; }
    seen.push(run.day + run.phase);
    if (run.phase === "room") {
      if (click) { E.readTelegram(state); E.lookCoat(state); }
      if (run.day === 5) { E.toHearing(state); continue; }
      if (route[r] === "bed") { r++; E.stayInBed(state); } else E.go(state, "map");
    } else if (run.phase === "map") {
      if (route[r] === "bed") { E.go(state, "room"); continue; }
      if (!E.visit(state, route[r++])) { ok(false, "visit refused: " + route[r - 1]); return seen; }
      if (click) E.findGoose(state);
    } else if (["loc", "mid", "climax"].includes(run.phase)) {
      if (click) for (const o of E.objectsNow(run)) E.look(state, o[0]);
      if (E.leave(state)) ok(false, "left without choosing");
      E.choose(state, guard % 2); ok(E.choose(state, 0) === null, "a choice can't be made twice"); E.leave(state);
    } else if (run.phase === "pitch") E.pickAlly(state, ally);
    else if (run.phase === "hearing") { if (!E.rule(state, ruling)) { ok(false, "ruling refused: " + ruling); return seen; } }
  }
  ok(run.phase === "ending", `${ally}/${ruling} reaches an ending`);
  return seen;
}
const ids = E.LOC_IDS, all = E.freshState(); let k = 0;
for (const ally of E.ALLIES) for (const ruling of ["endorse", "dissent"]) {
  const route = Array.from({ length: 7 }, (_, i) => ids[(k * 7 + i) % 12]); if (k === 3) route[2] = "bed"; k++;
  const seen = play(all, ally, ruling, route);
  ok(["2pitch", "3mid", "4climax", "5hearing"].every(p => seen.includes(p)), `${ally}/${ruling} passes every set piece`);
  ok(all.run.visits.length === 7, "seven visits, exactly");
  ok(E.missedPlaces(all.run).length >= 5, "at least five places missed");
  ok(E.endingOf(all.run) === ENDINGS[ally][ruling], "the right ending");
}
ok(all.ends.length === 12, "twelve endings from twelve audits");
ok(E.canThird(all), "all clues plus the coat opens the third choice");
play(all, "bank", "third", ids.slice(0, 7));
ok(all.ends.length === 13, "the secret ending");
ok(ORNAMENTS.every(o => all.orns.includes(o.n)), "all 36 ornaments can be had: missing " + ORNAMENTS.filter(o => !all.orns.includes(o.n)).map(o => o.n));
ok(Object.keys(CLUES).every(c => all.clues.includes(c)), "all six clues");
for (const o of ORNAMENTS) ok(o.checked, `ornament ${o.n}'s fact has been source-checked`);

// ---------------------------------------------------------------- the third choice is locked until earned
{
  const s = E.freshState();
  for (const a of ["exchange", "guild", "bank"]) play(s, a, "endorse", ids.slice(0, 7));
  ok(s.clues.length === 3 && !E.canThird(s), "three clues are not enough");
  play(s, "wick", "endorse", ids.slice(0, 7), { click: true });
  ok(s.clues.length === 4 && s.orns.includes(34), "four clues earn the ink blot");
  ok(E.canThird(s), "the fourth clue is found on Day 4, in time for the coat on Day 5");
  const u = E.freshState(), ur = E.newRun(u); ur.ally = "bank"; ur.day = 5; ur.phase = "hearing";
  ok(E.rule(u, "third") === null && ur.phase === "hearing" && !u.ends.length, "the third ruling is refused to someone who hasn't earned it");
  const t = E.freshState(); t.clues = Object.keys(CLUES);
  ok(!E.canThird(t), "clues without the coat are not enough");
  E.lookCoat(t); ok(E.canThird(t), "looking at the coat is");
}
// ---------------------------------------------------------------- limits and moods
{
  const s = E.freshState(), run = E.newRun(s); E.go(s, "map"); E.visit(s, "pub");
  ok(!E.visit(s, "bank"), "can't be in two places");
  E.choose(s, 0); E.leave(s);
  ok(!E.visit(s, "pub"), "can't repeat a visit before the town changes");
  ok(E.mood(run) === "bright", "bright on Day 1");
  run.day = 4; run.sol = 6; ok(E.mood(run) === "crisis", "a broke town is in crisis on Day 4");
  run.sol = 14; run.mer = 14; ok(E.mood(run) === "uneasy", "a healthy one is only uneasy");
}
// ---------------------------------------------------------------- repair
{
  ok(JSON.stringify(E.repair(null)) === JSON.stringify(E.freshState()), "repair(null) is fresh");
  const r = E.repair({ orns: [1, 1, 99, "x"], clues: ["wax", "nope"], ends: [3, 40], geese: ["pub", "moon"], coat: true, run: { phase: "loc", day: 9 } });
  ok(r.orns.join() === "1" && r.clues.join() === "wax" && r.ends.join() === "3" && r.geese.join() === "pub", "repair drops unknown finds");
  ok(r.coat === false && r.run === null, "repair drops an unearned coat and an impossible run");
  const s = E.freshState(); E.newRun(s); E.go(s, "map"); E.visit(s, "pub");
  const bad = JSON.parse(JSON.stringify(s)); bad.run.day = 3;
  ok(E.repair(bad).run === null, "repair drops a run with too few visits for its day");
}
// ---------------------------------------------------------------- nothing offsite (#17)
for (const f of ["index.html", "css/style.css", "js/main.js", "js/music.js"]) {
  if (!existsSync(join(ROOT, f))) { ok(false, f + " exists"); continue; }
  const t = readFileSync(join(ROOT, f), "utf8").replace(/https:\/\/greyversusblue\.com[^"]*/g, "").replace(/http:\/\/www\.w3\.org[^"')]*/g, "");
  ok(!/https?:\/\//.test(t), f + " asks for nothing offsite");
}
console.log(`glutmas-audit smoke: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
