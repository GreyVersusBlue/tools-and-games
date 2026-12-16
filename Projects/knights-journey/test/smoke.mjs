// smoke.mjs — Knight's Journey's story graph and rules, in plain Node.
//
//   node Projects/knights-journey/test/smoke.mjs
//
// Exits non-zero on the first failed section's end, with every failure listed.
import { STORY } from "../js/story.js";
import { freshState, repair, begin, choose, undo, endingIds, journey, retake, openChoices, isOpen } from "../js/engine.js";
import { CLUES } from "../js/mystery.js";
import { ART } from "../js/art.js";
import { shortestRoutes, openlyReachable } from "../js/graph.js";
import { TIMED, DANGER, CARDS } from "../js/drama.js";
import { existsSync, readdirSync } from "node:fs";
import { chunks, createReader } from "../js/voice.js";
import { honours, visibleHonours, earnedIds } from "../js/honours.js";
import { VIRTUES, TAGS, tally } from "../js/virtues.js";
import { crest } from "../js/crest.js";
import { QUESTIONS, KINDS } from "../js/questions.js";
import { numbering } from "../js/booklet-numbers.js";

let failures = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { failures++; console.error("FAIL:", msg); } };

const ids = Object.keys(STORY.scenes);
const S = STORY.scenes;

// ---- graph ----
ok(S[STORY.start], "start scene exists");
for (const id of ids) {
  const s = S[id];
  ok(Array.isArray(s.text) && s.text.length > 0, `${id} has text`);
  if (s.ending) {
    ok(!s.choices, `${id} is an ending and has no choices`);
  } else {
    ok(Array.isArray(s.choices) && s.choices.length > 0, `${id} is not an ending, so it has choices`);
    for (const c of s.choices ?? []) ok(S[c.to], `${id} choice "${c.text}" leads to a real scene (${c.to})`);
  }
}
// everything reachable from the start
const seen = new Set([STORY.start]);
const queue = [STORY.start];
while (queue.length) {
  for (const c of S[queue.shift()].choices ?? []) if (!seen.has(c.to)) { seen.add(c.to); queue.push(c.to); }
}
for (const id of ids) ok(seen.has(id), `${id} is reachable from the start`);
// from every scene, some ending is reachable (no trap loops)
const canEnd = new Set(ids.filter(id => S[id].ending));
let grew = true;
while (grew) {
  grew = false;
  for (const id of ids) if (!canEnd.has(id) && (S[id].choices ?? []).some(c => canEnd.has(c.to))) { canEnd.add(id); grew = true; }
}
for (const id of ids) ok(canEnd.has(id), `an ending can be reached from ${id}`);
ok(endingIds(STORY).length === 21, `21 endings in all (found ${endingIds(STORY).length})`);
const OPENLY = openlyReachable(STORY);
const secretEnds = endingIds(STORY).filter(id => !OPENLY.has(id));
ok(endingIds(STORY).length - secretEnds.length === 20 && secretEnds.join() === "S4", `20 open endings and one secret, S4 (secret: ${secretEnds.join()})`);

// ---- props ----
const propScenes = new Set();
for (const p of STORY.props) {
  ok(S[p.scene]?.prop === p.id, `prop ${p.id} is placed in its scene ${p.scene}`);
  ok(!propScenes.has(p.scene), `only one prop in ${p.scene}`);
  propScenes.add(p.scene);
  ok(p.name && p.line, `prop ${p.id} has a name and a line`);
}
for (const id of endingIds(STORY)) ok(S[id].prop, `ending ${id} has a keepsake prop`);

// ---- rules ----
const st = freshState();
let news = begin(st, STORY);
ok(st.current === STORY.start && st.path.length === 1, "begin puts you at the start");
ok(news.prop?.id === S[STORY.start].prop, "the start scene's prop is announced");
// walk B2 -> C4 -> D7 -> E8 -> F6 by choice index, following the table
const route = ["B2", "C4", "D7", "E8", "F6"];
for (const target of route) {
  const i = S[st.current].choices.findIndex(c => c.to === target);
  ok(i >= 0, `${st.current} offers a way to ${target}`);
  news = choose(st, STORY, i);
}
ok(st.current === "F6", "the walk arrives at F6");
ok(news.ending === "F6" && st.endings.includes("F6"), "arriving at an ending files it in the book");
const propsBefore = st.props.length;
ok(propsBefore === route.filter(r => S[r].prop).length + 1, `props picked up along the walk (${propsBefore})`);
ok(undo(st) && st.current === "E8", "undo steps back one scene");
ok(st.props.length === propsBefore && st.endings.includes("F6"), "undo keeps props and endings");
news = choose(st, STORY, S.E8.choices.findIndex(c => c.to === "F6"));
ok(news.prop === null && news.ending === null, "a second visit announces nothing new");
let threw = false;
try { choose(st, STORY, 0); } catch { threw = true; }
ok(threw, "an ending has no choice 0 to take");

// ---- your journey + retake ----
const J = journey(st, STORY);
ok(J.length === 6 && J.map(s => s.id).join() === "START,B2,C4,D7,E8,F6", `journey lists the walk (${J.map(s => s.id).join()})`);
ok(J.slice(0, -1).every(s => S[s.id].choices[s.taken]?.to === J[s.step + 1].id), "each step's taken choice leads to the next step");
ok(J[0].others.length === 2 && J[0].others.every(o => o.to !== "B2"), "at the start, the two other roads are offered, not the one taken");
ok(J[J.length - 1].others.length === 0 && J[J.length - 1].taken === -1, "the ending step offers no roads");
ok(J[1].others.find(o => o.to === "C3")?.seen === false, "an unvisited road is marked unexplored");
const before = JSON.stringify(st);
let bad = false;
try { retake(st, STORY, 1, 9); } catch { bad = true; }
ok(bad && JSON.stringify(st) === before, "a retake with a bad choice throws and changes nothing");
const c3 = S.B2.choices.findIndex(c => c.to === "C3");
news = retake(st, STORY, 1, c3);
ok(st.current === "C3" && st.path.join() === "START,B2,C3", `retake goes back to B2 and takes the road to C3 (path ${st.path.join()})`);
ok(st.endings.includes("F6") && st.props.length >= propsBefore, "retake keeps the book and the satchel");
ok(journey(st, STORY)[1].others.find(o => o.to === "C4")?.seen === true, "the road already walked now shows as been-there");

// ---- repair ----
const junk = repair({ current: "NOPE", path: ["B1", 7, "ZZ"], props: ["nope", STORY.props[0].id, STORY.props[0].id], endings: ["B1", "F6"], seen: "x" }, STORY);
ok(junk.current === null && junk.path.length === 0, "repair drops an unknown current scene and its path");
ok(junk.props.length === 1, "repair drops unknown and duplicate props");
ok(junk.endings.length === 1 && junk.endings[0] === "F6", "repair keeps only real endings");
ok(Array.isArray(junk.seen) && junk.seen.length === 0, "repair replaces a malformed seen list");
const kept = repair(JSON.parse(JSON.stringify(st)), STORY);
ok(JSON.stringify(kept) === JSON.stringify(st), "repair leaves a good save untouched");
ok(repair(null, STORY).current === null, "repair of nothing is a fresh state");

// ---- art manifest matches the files (run tools/art-manifest.mjs after adding art) ----
const artDir = new URL("../art/", import.meta.url);
for (const key of ART) ok(existsSync(new URL(`${key}.webp`, artDir)), `art.js lists ${key}, and art/${key}.webp exists`);
for (const dir of ["scenes", "props", "ui"]) {
  const abs = new URL(`${dir}/`, artDir);
  if (!existsSync(abs)) continue;
  for (const f of readdirSync(abs)) if (f.endsWith(".webp")) ok(ART.has(`${dir}/${f.slice(0, -5)}`), `art/${dir}/${f} is listed in art.js`);
}

// ---- teacher map: shortest routes and thumbnails ----
const R = shortestRoutes(STORY);
for (const id of ids) {
  const path = R[id]?.path;
  ok(Array.isArray(path) && path[0] === STORY.start && path[path.length - 1] === id, `route to ${id} runs from the start to ${id}`);
  for (let i = 1; i < (path?.length ?? 0); i++) {
    ok((S[path[i - 1]].choices ?? []).some(c => c.to === path[i]), `route to ${id}: ${path[i - 1]} has a choice leading to ${path[i]}`);
  }
}
ok(R.F6.path.length - 1 === 5, `the shortest route to F6 is 5 choices (got ${R.F6.path.length - 1})`);
ok(R.E2.path.length - 1 === 4, `the shortest route to E2 is 4 choices (got ${R.E2.path.length - 1})`);
for (const key of ART) {
  if (!key.startsWith("scenes/")) continue;
  const id = key.slice(7);
  ok(existsSync(new URL(`thumbs/${id}.webp`, artDir)), `scene ${id} has a map thumbnail (run tools/make-thumbs.py)`);
}

// ---- read to me: every paragraph splits into short pieces that lose nothing ----
const squash = t => t.replace(/\s+/g, " ").trim();
let pieces = 0, longest = 0;
for (const id of ids) for (const para of S[id].text) {
  const cs = chunks(para);
  pieces += cs.length;
  longest = Math.max(longest, ...cs.map(c => c.length));
  if (squash(cs.join(" ")) !== squash(para)) ok(false, `${id}: read-aloud pieces rebuild the paragraph exactly`);
}
ok(longest <= 220, `every read-aloud piece is at most 220 characters (longest ${longest})`);
ok(pieces > ids.length * 3, `the story splits into ${pieces} pieces`);
ok(chunks("x".repeat(500)).every(c => c.length <= 220) && chunks("x".repeat(500)).join("").length === 500, "a 500-character word with no spaces is still cut");

// the reader against a fake speech engine: in order, lights each element, and a stop really stops
{
  const said = [];
  let current = null;
  const synth = {
    speak(u) { said.push(u.text); current = u; },
    cancel() { const u = current; current = null; u?.onerror?.({ error: "interrupted" }); },
    getVoices: () => [],
  };
  class Utter { constructor(t) { this.text = t; } }
  const el = name => ({ name, cls: new Set(), classList: { add(c) { this.o.cls.add(c); }, remove(c) { this.o.cls.delete(c); }, o: null } });
  const a = el("a"), b = el("b");
  a.classList.o = a; b.classList.o = b;
  const r = createReader({ speechSynthesis: synth, SpeechSynthesisUtterance: Utter });
  let ended = null;
  ok(r.supported, "the reader is supported when the browser has speech");
  r.read([{ text: "One. Two.", el: a }, { text: "Three.", el: b }], { onEnd: done => (ended = done) });
  ok(r.active && said.join("|") === "One. Two.", `the first piece is spoken first (${said.join("|")})`);
  current.onstart();
  ok(a.cls.has("reading"), "the element being read is lit");
  current.onend();
  current.onstart();
  ok(!a.cls.has("reading") && b.cls.has("reading"), "the light moves on with the reading");
  current.onend();
  ok(ended === true && !r.active && !b.cls.has("reading"), "after the last piece the reader is done and nothing stays lit");
  said.length = 0; ended = null;
  r.read([{ text: "Alpha.", el: a }, { text: "Beta.", el: b }], { onEnd: done => (ended = done) });
  const stale = current;
  r.stop();
  stale.onend?.();
  ok(!r.active && said.join("|") === "Alpha." && ended === null, `after stop, a late end from the old run speaks nothing more (${said.join("|")})`);
  ok(!createReader({}).supported && createReader({}).read([{ text: "x" }]) === false, "with no speech in the browser the reader says so and reads nothing");
}

// ---- honours: worked out from the save alone ----
{
  const fresh = freshState();
  const H0 = honours(fresh, STORY);
  ok(H0.length >= 12 && new Set(H0.map(h => h.id)).size === H0.length, `${H0.length} honours, ids unique`);
  ok(H0.every(h => !h.got && h.have === 0 && h.need >= 1), "a fresh save has earned no honour");
  ok(visibleHonours(H0, fresh).every(h => !h.secret), "the secret honour is hidden from a fresh save");
  const byId = (st, id) => honours(st, STORY).find(h => h.id === id);
  const one = repair({ current: "F6", path: ["START", "B2", "C4", "D7", "E8", "F6"], endings: ["F6"], seen: ["START", "B2", "C4", "D7", "E8", "F6"], props: [] }, STORY);
  ok(earnedIds(one, STORY).join() === "first-ending", `one ending earns First Steps and nothing else (${earnedIds(one, STORY).join()})`);
  ok(byId(one, "five-endings").have === 1 && byId(one, "five-endings").need === 5, "Seasoned Squire shows 1 of 5");
  const all = repair({
    current: null, endings: endingIds(STORY), seen: ids, props: STORY.props.map(p => p.id), oathEndings: endingIds(STORY),
  }, STORY);
  ok(honours(all, STORY).every(h => h.got), `a save with everything earns every honour (missing: ${honours(all, STORY).filter(h => !h.got).map(h => h.id).join()})`);
  ok(byId(all, "all-endings").need === 20 && byId(all, "all-props").need === 40 && byId(all, "all-scenes").need === 72, "the totals count only the open story (20 endings, 40 props, 72 scenes)");
  // the secret ending alone does not count toward Knight of Every Road
  const secretOnly = repair({ current: null, endings: ["S4"], seen: [], props: [] }, STORY);
  ok(byId(secretOnly, "secret-ending").got && byId(secretOnly, "first-ending").have === 0, "the secret ending earns The Hidden Hand but is not one of the 20");
  ok(visibleHonours(honours(secretOnly, STORY), secretOnly).some(h => h.secret), "once earned, the secret honour is listed");
  const clue = repair({ current: null, props: [CLUES[0].prop] }, STORY);
  ok(visibleHonours(honours(clue, STORY), clue).some(h => h.secret), "a single clue reveals the secret honour, as it does the secret ending");
}

// ---- virtues and the crest ----
{
  const all = ids.flatMap(id => (S[id].choices ?? []).map(c => `${id}>${c.to}`));
  ok(new Set(all).size === all.length, "no scene has two choices to the same target, so FROM>TO names one choice");
  for (const [k, vs] of Object.entries(TAGS)) {
    ok(all.includes(k), `virtue tag ${k} names a real choice`);
    ok(Array.isArray(vs) && vs.length >= 1 && vs.length <= 2 && new Set(vs).size === vs.length && vs.every(v => VIRTUES[v]), `virtue tag ${k} lists one or two known virtues`);
  }
  const tagged = all.filter(k => TAGS[k]).length;
  ok(tagged / all.length > 0.7, `most choices show a virtue (${tagged} of ${all.length})`);
  for (const v of Object.keys(VIRTUES)) {
    const n = Object.values(TAGS).filter(vs => vs.includes(v)).length;
    ok(n >= 5, `${v} can be shown on at least 5 choices (${n})`);
  }
  const t = tally(["START", "B2", "C4", "D7", "E8", "F6"]);
  ok(t[0].id === "courage" && t[0].count === 2 && t[1].id === "kindness" && t[1].count === 2, `a tie goes to the virtue shown last: courage before kindness on the F6 walk (${t.map(v => v.id + v.count).join(" ")})`);
  ok(tally(["START"]).every(v => v.count === 0), "a journey with no choices shows no virtue");
  const seenCrests = new Set();
  for (const top of Object.keys(VIRTUES)) {
    const c = crest(Object.keys(VIRTUES).map(id => ({ id, count: id === top ? 2 : 0, last: 0 })).sort((a, b) => b.count - a.count));
    ok(c.top === top && c.epithet === VIRTUES[top].epithet && c.motto === VIRTUES[top].motto, `a ${top} journey gives the ${top} crest, epithet and motto`);
    ok(c.svg.startsWith("<svg") && c.svg.includes("clip-path") && !c.svg.includes("undefined"), `the ${top} crest is a whole svg`);
    seenCrests.add(c.svg);
  }
  ok(seenCrests.size === 6, "each virtue draws a different crest");
  const none = crest(tally(["START"]));
  ok(none.top === "none" && none.svg.startsWith("<svg") && /shield/.test(none.alt), "a journey with no virtue still gets a crest");
  const two = crest(tally(["START", "B2", "C4", "D7", "E8", "F6"]));
  ok(two.second === "kindness" && /chevron/.test(two.alt) && /sword/.test(two.alt), `the second virtue adds its band (${two.alt})`);
}

// ---- ending questions ----
{
  const ends = endingIds(STORY);
  ok(Object.keys(QUESTIONS).sort().join() === [...ends].sort().join(), `questions for exactly the ${ends.length} endings (extra or missing: ${[...new Set([...Object.keys(QUESTIONS), ...ends])].filter(id => !(id in QUESTIONS) || !ends.includes(id)).join() || "none"})`);
  for (const [id, q] of Object.entries(QUESTIONS)) {
    for (const k of KINDS) ok(typeof q[k.key] === "string" && q[k.key].length > 30 && q[k.key].includes("?"), `${id} ${k.key} is a real question`);
    ok(typeof q.note === "string" && q.note.length > 40 && !q.note.includes("?"), `${id} has an "In real castles" note`);
    ok(Object.keys(q).length === KINDS.length + 1, `${id} has only the three questions and the note`);
  }
}

// ---- the printed book's section numbers ----
{
  const { byId, byNumber } = numbering(STORY);
  ok(byId[STORY.start] === 1 && byNumber[1] === STORY.start, "the book starts at section 1");
  ok(byNumber.length - 1 === ids.length && ids.every(id => byNumber[byId[id]] === id), `every scene has its own section number, 1 to ${ids.length}`);
  ok(JSON.stringify(numbering(STORY)) === JSON.stringify({ byId, byNumber }), "the numbers are the same every time the book is printed");
  const steps = ids.flatMap(id => (S[id].choices ?? []).map(c => byId[c.to] - byId[id]));
  ok(steps.filter(d => d === 1).length <= 3, `the next section is rarely the next number, so readers cannot peek (${steps.filter(d => d === 1).length} of ${steps.length})`);
  ok(byNumber.slice(1, 6).join() !== ["START", ...Object.keys(S).filter(id => id !== "START").sort()].slice(0, 5).join(), "the sections are shuffled, not in story order");
}

// ---- drama: timed moments, danger, chapter cards ----
for (const [id, tm] of Object.entries(TIMED)) {
  ok(S[id] && !S[id].ending, `timed scene ${id} exists and is not an ending`);
  ok(Number.isInteger(tm.fallback) && S[id]?.choices?.[tm.fallback], `timed scene ${id}: fallback ${tm.fallback} is a real choice`);
  ok(tm.seconds >= 20 && tm.seconds <= 60, `timed scene ${id}: ${tm.seconds}s leaves time to read the choices`);
  ok(typeof tm.why === "string" && tm.why.length > 10, `timed scene ${id} says what happens when you hesitate`);
}
for (const id of DANGER) ok(S[id], `danger scene ${id} exists`);
for (const [id, line] of Object.entries(CARDS)) ok(S[id] && line.length > 10, `chapter card for ${id} has a scene and a line`);

// ---- the Iron Oath ----
const o = freshState();
begin(o, STORY, { oath: true });
ok(o.oath === true, "begin with the oath marks the journey sworn");
choose(o, STORY, 1);
ok(undo(o) === false && o.current === "B2", "undo refuses under the oath");
let oathThrew = false;
try { retake(o, STORY, 0, 0); } catch { oathThrew = true; }
ok(oathThrew && o.current === "B2", "retake refuses under the oath and changes nothing");
for (const target of ["C4", "D7", "E8", "F6"]) choose(o, STORY, S[o.current].choices.findIndex(c => c.to === target));
ok(o.oathEndings.includes("F6"), "an ending reached under the oath is sealed");
const o2 = repair(JSON.parse(JSON.stringify(o)), STORY);
ok(o2.oath === true && o2.oathEndings.includes("F6"), "repair keeps the oath and its seals");
const forged = repair({ ...JSON.parse(JSON.stringify(o)), oathEndings: ["F6", "H1", "B1"], endings: ["F6"] }, STORY);
ok(forged.oathEndings.length === 1, "repair drops oath seals for endings not in the book");
const plain = freshState();
let n1 = begin(plain, STORY);
ok(plain.oath === false && n1.first === true, "a plain journey is not sworn, and the first visit is flagged");
choose(plain, STORY, 0); undo(plain);
n1 = choose(plain, STORY, 0);
ok(n1.first === false, "a second visit is not flagged as first");

// ---- the secret road and the mystery board ----
const gate = S.START.choices.find(c => c.requires);
ok(gate && gate.to === "S1", "START has a gated choice leading to S1");
const keyClues = CLUES.filter(c => c.key).map(c => c.prop).sort().join();
ok(gate && [...gate.requires].sort().join() === keyClues, `the board's key clues are exactly the gate's requirements (${keyClues})`);
for (const c of CLUES) ok(STORY.props.some(p => p.id === c.prop), `clue ${c.prop} is a real prop`);
const sg = freshState();
begin(sg, STORY);
ok(!openChoices(sg, STORY).some(c => c.choice.requires), "with no clues, the secret road is hidden");
const gi = S.START.choices.indexOf(gate);
let locked = false;
try { choose(sg, STORY, gi); } catch { locked = true; }
ok(locked && sg.current === "START", "choosing the locked road throws and changes nothing");
sg.props.push(...gate.requires.slice(0, 2));
ok(!isOpen(gate, sg), "two of three clues is not enough");
sg.props.push(gate.requires[2]);
ok(openChoices(sg, STORY).some(c => c.choice === gate), "with all three clues, the secret road appears");
choose(sg, STORY, gi);
ok(sg.current === "S1", "the secret road leads to S1");
const pj = freshState(); begin(pj, STORY); choose(pj, STORY, 0);
ok(journey(pj, STORY)[0].others.every(o => !o.text.includes("captain of the guard")), "the journey timeline never shows a locked secret road");

console.log(`knights-journey smoke: ${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
