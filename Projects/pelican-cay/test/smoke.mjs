// smoke.mjs — Pelican Cay's story data and rules. Node only, no install.
//   node test/smoke.mjs
// Exits non-zero on any failure (#13).

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  SCENES, STAGES, SYSTEM_IDS, EFFECTS, METERS, REACTIONS, CARDS, ENDINGS, ENDING_ORDER,
  GLOSSARY, TIERS, PEOPLE,
} from "../js/story.js";
import {
  freshState, newRun, decide, rewind, canRewind, toCheck, answerCheck, advance,
  grade, normalize, repair, sceneFor, endingFor, shuffled,
} from "../js/engine.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) pass++;
  else { fail++; console.error("FAIL:", msg); }
}

// ---------------------------------------------------------------- data shape
const allScenes = ["landfall", ...SYSTEM_IDS.map(s => `spring-${s}`), ...SYSTEM_IDS.map(s => `summer-${s}`), "winter"];
ok(Object.keys(SCENES).sort().join() === allScenes.sort().join(), "SCENES holds exactly the 8 scenes");

const strings = [];
for (const [id, sc] of Object.entries(SCENES)) {
  const opts = sc.decision.options;
  ok(opts.length === 3, `${id}: 3 decision options`);
  ok(opts.map(o => o.sys).sort().join() === [...SYSTEM_IDS].sort().join(), `${id}: one option per system`);
  const arts = Array.isArray(sc.art) ? sc.art : [...sc.art.dawn, ...sc.art.dusk];
  for (const a of arts) {
    ok(existsSync(join(ROOT, a.src)), `${id}: art file ${a.src} exists`);
    ok(a.alt && a.alt.length > 20, `${id}: art ${a.src} has alt text`);
  }
  if (sc.stage === "spring" || sc.stage === "summer") ok(sc.open?.dawn && sc.open?.dusk, `${id}: dawn and dusk openings`);
  const ck = sc.check;
  if (ck.kind === "choice") {
    ok(ck.options.filter(o => o.tier === "best").length === 1, `${id}: exactly one best CHECK option`);
    ok(ck.options.every(o => Object.hasOwn(TIERS, o.tier) && o.why), `${id}: every CHECK option has a tier and a why`);
  } else {
    ok(ck.kind === "typed" && ck.answers.some(a => a.tier === "best") && ck.other, `${id}: typed CHECK has a best answer and fallback`);
  }
  ok(REACTIONS[id] && SYSTEM_IDS.every(s => REACTIONS[id][s]?.length === 3), `${id}: 3 reactions per pick`);
  for (const s of SYSTEM_IDS) {
    const r = REACTIONS[id]?.[s] ?? [];
    ok(r[0]?.[0] === { shared: "okafor", market: "bash", planned: "ana" }[s], `${id}/${s}: the pick's advocate reacts first`);
    ok(new Set(r.map(x => x[0])).size === 3 && r.every(x => PEOPLE[x[0]]), `${id}/${s}: three different advisors`);
  }
  strings.push(...sc.body.map(b => (typeof b === "string" ? b : b.text)), sc.check.prompt, ...opts.map(o => o.text));
  for (const b of sc.body) if (typeof b === "object") ok(PEOPLE[b.who], `${id}: speaker ${b.who} exists`);
}

// Meters: every choice in a stage nets the same total, so no system wins.
for (const st of STAGES) {
  const totals = SYSTEM_IDS.map(s => Object.values(EFFECTS[st][s]).reduce((a, b) => a + b, 0));
  ok(new Set(totals).size === 1, `${st}: every system's meter changes sum to the same total (${totals})`);
  for (const s of SYSTEM_IDS) ok(Object.keys(EFFECTS[st][s]).every(k => METERS.some(m => m.id === k)), `${st}/${s}: effects name real meters`);
}

// Cards: one per stage per system, with photo, credit and source.
for (const st of STAGES) for (const s of SYSTEM_IDS) {
  const c = CARDS[st]?.[s];
  ok(c && c.title && c.right && c.wrong && c.caption && c.credit, `card ${st}.${s} is complete`);
  ok(c && existsSync(join(ROOT, c.photo)), `card ${st}.${s}: photo ${c?.photo} exists`);
  ok(c && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(c.source), `card ${st}.${s}: source is a Commons file page`);
}

// Endings: 9, each with art.
ok(ENDING_ORDER.length === 9, "9 endings");
for (const e of Object.values(ENDINGS)) {
  ok(existsSync(join(ROOT, e.art.src)), `ending ${e.id}: art exists`);
  strings.push(...e.body);
}

// Faces.
for (const [id, p] of Object.entries(PEOPLE)) ok(existsSync(join(ROOT, p.face)), `face for ${id} exists`);

// Glossary markup: every [[term]] names an entry.
for (const s of strings) {
  for (const m of s.matchAll(/\[\[([^\]]+)\]\]/g)) {
    const key = (m[1].split("|")[1] ?? m[1]).toLowerCase();
    ok(Object.hasOwn(GLOSSARY, key), `glossary has "${key}" (used in: ${s.slice(0, 40)}...)`);
  }
}

// The Schoology-era code must never ship in student text.
ok(!readFileSync(join(ROOT, "js/story.js"), "utf8").includes("508317"), "the old unlock code is nowhere in story.js");

// Music: importing it checks every bar of every tune adds up to 8 eighths.
{
  const { TRACK_NAMES } = await import("../js/music.js");
  ok(TRACK_NAMES.join() === "morning,market,night,home", "music: four tracks load");
}

// ---------------------------------------------------------------- shuffle
{
  const items = ["a", "b", "c"];
  const orders = new Set();
  // A seeded generator, so the run is repeatable.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) {
    const out = shuffled(items, rand);
    if (out.slice().sort().join() !== "a,b,c") ok(false, `shuffle lost or duplicated an option: ${out}`);
    orders.add(out.join());
  }
  ok(orders.size === 6, `shuffle reaches all 6 orders of 3 options (got ${orders.size})`);
  ok(items.join() === "a,b,c", "shuffle leaves the story's own list untouched");
}

// ---------------------------------------------------------------- grading
const qb = SCENES["spring-planned"].check;
ok(grade(qb, "Command").tier === "best", "typed: capitals ignored");
ok(grade(qb, "  command  ").tier === "best", "typed: extra spaces ignored");
ok(grade(qb, "a command economy").tier === "best", "typed: 'a ... economy' accepted");
ok(grade(qb, "Communist").tier === "close", "typed: communist is close (70%)");
ok(grade(qb, "capitalist").tier === "wrong", "typed: an unlisted answer is wrong");
ok(grade(SCENES["spring-market"].check, "23").tier === "close", "typed: 23 coins is close");
ok(grade(SCENES["spring-market"].check, "21 coins").tier === "best", "typed: '21 coins' accepted");
ok(normalize("The  Mixed Economy!") === "mixed", "normalize strips articles, 'economy' and punctuation");

// ---------------------------------------------------------------- every path
// Walk every pick at every stage, with strong and weak CHECKs, and confirm the
// routing: next topic = this pick, Dawn iff strong, ending = landfall+winter.
const strongIdx = id => {
  const c = SCENES[id].check;
  return c.kind === "choice" ? c.options.findIndex(o => o.tier === "best") : c.answers.find(a => a.tier === "best").match[0];
};
const weakAns = id => (SCENES[id].check.kind === "choice" ? SCENES[id].check.options.findIndex(o => !TIERS[o.tier].strong) : "zzz");

let walked = 0;
const endingsSeen = new Set();
for (const picks of cartesian(STAGES.map(() => SYSTEM_IDS))) {
  for (const strong of cartesian(STAGES.map(() => [true, false]))) {
    const st = freshState();
    const run = newRun(st);
    for (let i = 0; i < 4; i++) {
      const want = sceneFor(STAGES[i], picks[i - 1]);
      if (run.scene !== want) { ok(false, `path ${picks}: stage ${i} is ${run.scene}, want ${want}`); break; }
      if (i === 3 && run.flavor !== null) ok(false, `path ${picks}: Winter has no dawn/dusk, got ${run.flavor}`);
      if (i === 1 || i === 2) {
        const f = strong[i - 1] ? "dawn" : "dusk";
        if (run.flavor !== f) ok(false, `path ${picks}/${strong}: stage ${i} flavor ${run.flavor}, want ${f}`);
      }
      decide(st, picks[i]);
      toCheck(st);
      answerCheck(st, strong[i] ? strongIdx(run.scene) : weakAns(run.scene));
      advance(st);
    }
    const want = `${picks[0]}_${picks[3]}`;
    if (run.ending !== want || !st.found.includes(want)) ok(false, `path ${picks}: ending ${run.ending}, want ${want}`);
    endingsSeen.add(run.ending);
    walked++;
  }
}
ok(walked === 81 * 16, `walked all ${81 * 16} path and CHECK combinations`);
ok(endingsSeen.size === 9, "all 9 endings reachable");

// ---------------------------------------------------------------- rewind
{
  const st = freshState();
  const run = newRun(st);
  const m0 = { ...run.meters };
  decide(st, "market");
  ok(canRewind(st), "can rewind right after a decision");
  rewind(st);
  ok(JSON.stringify(run.meters) === JSON.stringify(m0), "rewind restores the meters");
  ok(run.phase === "decide" && run.path.length === 0, "rewind returns to the decision");
  decide(st, "planned");
  ok(!canRewind(st), "only one rewind per run");
  toCheck(st);
  ok(run.rewind.from === "market" && run.rewind.to === "planned", "rewind records from and to");
  answerCheck(st, 1);
  advance(st);
  ok(run.scene === "spring-planned", "the new pick, not the rewound one, routes the story");
  ok(st.cards.includes("landfall.market") && st.cards.includes("landfall.planned"), "both cards count as seen");
}

// ---------------------------------------------------------------- repair
{
  ok(JSON.stringify(repair(null)) === JSON.stringify(freshState()), "repair(null) is a fresh state");
  ok(repair({ found: ["shared_shared", "nope", "shared_shared"] }).found.join() === "shared_shared", "repair drops unknown and duplicate endings");
  ok(repair({ cards: ["spring.market", "x.y"] }).cards.join() === "spring.market", "repair drops unknown cards");
  // A real mid-run save survives a JSON round trip.
  const st = freshState();
  newRun(st);
  decide(st, "shared"); toCheck(st); answerCheck(st, 1); advance(st);
  decide(st, "market");
  const back = repair(JSON.parse(JSON.stringify(st)));
  ok(back.run && back.run.scene === "spring-shared" && back.run.phase === "react" && back.run.flavor === "dawn", "repair keeps a valid mid-run save");
  // A path that does not follow from itself is dropped.
  const bad = JSON.parse(JSON.stringify(st));
  bad.run.path[1].scene = "spring-planned";
  ok(repair(bad).run === null, "repair drops a run whose path does not follow");
  const bad2 = JSON.parse(JSON.stringify(st));
  bad2.run.stage = 9;
  ok(repair(bad2).run === null, "repair drops a run at an impossible stage");
  const bad3 = JSON.parse(JSON.stringify(st));
  bad3.run.path[0].before.food = 999;
  ok(repair(bad3).run.path[0].before.food === 10, "repair clamps meters");
  ok(endingFor([]) === null, "no ending without landfall and winter");
}

function* cartesian(lists, i = 0, acc = []) {
  if (i === lists.length) { yield acc; return; }
  for (const x of lists[i]) yield* cartesian(lists, i + 1, [...acc, x]);
}

console.log(`pelican-cay smoke: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
