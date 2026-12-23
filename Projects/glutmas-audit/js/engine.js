// engine.js: the rules of The Glutmas Audit, with no DOM. Words live in
// locations.js, story.js and collect.js.
import { LOCATIONS } from "./locations.js";
import { TRACKS, ENDINGS, ROOM } from "./story.js";
import { ORNAMENTS, CLUES } from "./collect.js";

export const SAVE_VERSION = 1;
export const VISITS = { 1: 2, 2: 2, 3: 1, 4: 2 };
export const ALLIES = Object.keys(TRACKS);
export const LOC = Object.fromEntries(LOCATIONS.map(l => [l.id, l]));
export const LOC_IDS = LOCATIONS.map(l => l.id);
export const CLUES_NEEDED = 4;
export const METER_MAX = 20; // shown as ten buttons, two points each
const PHASES = ["arrival", "room", "map", "square", "loc", "pitch", "mid", "climax", "hearing", "ending"];
const clamp = n => Math.max(0, Math.min(METER_MAX, n));

export const freshState = () => ({ run: null, orns: [], clues: [], ends: [], geese: [], places: [], coat: false, audits: 0 });

export function newRun(state) {
  state.run = { day: 1, used: 0, visits: [], sol: 10, mer: 10, ally: null, phase: "arrival", loc: null, clicked: [], telegrams: [], picks: {}, ruling: null };
  state.audits++;
  return state.run;
}

// Things found since the page last asked, so it can announce them.
let news = [];
export const takeNews = () => { const n = news; news = []; return n; };
function give(state, n) {
  if (state.orns.includes(n)) return;
  state.orns.push(n);
  news.push({ kind: "orn", id: n });
}
function clue(state, id) {
  if (state.clues.includes(id)) return;
  state.clues.push(id);
  news.push({ kind: "clue", id });
}
// Ornaments earned by doing something rather than clicking something.
function earned(state) {
  if (LOC_IDS.every(id => state.geese.includes(id))) give(state, 31);
  if (LOC_IDS.every(id => state.places.includes(id))) give(state, 32);
  if (state.clues.length >= CLUES_NEEDED) give(state, 34);
  if (state.run && [1, 2, 3, 4, 5].every(d => state.run.telegrams.includes(d))) give(state, 35);
}

export const version = run => (run.day <= 2 ? "before" : "after");
export const visitsLeft = run => (VISITS[run.day] ?? 0) - run.used;
export const visited = (run, id) => run.visits.some(v => v.id === id && v.v === version(run));
export const mood = run => (run.day <= 2 ? "bright" : run.day === 3 ? "uneasy" : run.sol < 10 || run.mer < 8 ? "crisis" : "uneasy");
export const currentVisit = run => run.visits[run.visits.length - 1];

function shift(run, [, sol, mer]) { run.sol = clamp(run.sol + sol); run.mer = clamp(run.mer + mer); }

export function go(state, phase) {
  const run = state.run;
  if (!["room", "map", "square"].includes(phase)) throw new Error("not a free move: " + phase);
  if (!["arrival", "room", "map", "square"].includes(run.phase)) throw new Error("busy: " + run.phase);
  if (run.day === 5 && phase !== "room") throw new Error("the hearing is waiting");
  run.phase = phase;
}

export function visit(state, id) {
  const run = state.run;
  if (run.phase !== "map" || !LOC[id] || visitsLeft(run) < 1 || visited(run, id)) return false;
  run.visits.push({ id, v: version(run), pick: null });
  if (!state.places.includes(id)) state.places.push(id);
  run.loc = id; run.phase = "loc"; run.clicked = [];
  earned(state);
  return true;
}

// The objects on screen in the current phase.
export function objectsNow(run) {
  if (run.phase === "loc") return LOC[run.loc][currentVisit(run).v].objects;
  if (run.phase === "mid" || run.phase === "climax") return TRACKS[run.ally][run.phase].objects;
  return [];
}

export function look(state, id) {
  const run = state.run, o = objectsNow(run).find(x => x[0] === id);
  if (!o) return null;
  if (!run.clicked.includes(id)) run.clicked.push(id);
  if (o[3] === "orn") give(state, LOC[run.loc].orn); else if (typeof o[3] === "number") give(state, o[3]);
  if (o[4]) clue(state, o[4]);
  earned(state);
  return o;
}

export function findGoose(state) {
  const run = state.run;
  if (run.phase !== "loc") return null;
  const first = !state.geese.includes(run.loc);
  if (first) state.geese.push(run.loc);
  earned(state);
  return { first, count: state.geese.length };
}

export function choose(state, i) {
  const run = state.run;
  if (run.phase === "loc") {
    const v = currentVisit(run);
    if (v.pick !== null) return null;
    const opt = LOC[run.loc][v.v].choice[1][i];
    if (!opt) return null;
    v.pick = i; shift(run, opt); return opt;
  }
  if (run.phase === "mid" || run.phase === "climax") {
    if (run.picks[run.phase] !== undefined) return null;
    const opt = TRACKS[run.ally][run.phase].choice[1][i];
    if (!opt) return null;
    run.picks[run.phase] = i; shift(run, opt); return opt;
  }
  return null;
}

function endVisit(run) {
  run.used++; run.loc = null; run.clicked = [];
  run.phase = visitsLeft(run) > 0 ? "map" : { 1: "room", 2: "pitch", 3: "mid", 4: "climax" }[run.day];
  if (run.day === 1 && run.phase === "room") nextDay(run);
}
function nextDay(run) { run.day++; run.used = 0; run.phase = "room"; run.clicked = []; }

export function leave(state) {
  const run = state.run;
  if (run.phase === "loc") { if (currentVisit(run).pick === null) return false; endVisit(run); return true; }
  if (run.phase === "mid" || run.phase === "climax") { if (run.picks[run.phase] === undefined) return false; nextDay(run); return true; }
  return false;
}

export function stayInBed(state) {
  const run = state.run;
  if (run.phase !== "room" || visitsLeft(run) < 1) return false;
  run.visits.push({ id: "bed", v: version(run), pick: 0 });
  shift(run, [null, ROOM.bed.sol, ROOM.bed.mer]);
  give(state, ROOM.bed.orn);
  endVisit(run);
  return true;
}

export function readTelegram(state) {
  const run = state.run;
  if (!run.telegrams.includes(run.day)) run.telegrams.push(run.day);
  earned(state);
}

// The coat's text deepens with clues. At four it clicks, and stays clicked.
export function lookCoat(state) {
  const n = state.clues.length;
  const level = Object.keys(ROOM.coat).map(Number).filter(k => k <= n).sort((a, b) => b - a)[0];
  if (n >= CLUES_NEEDED) state.coat = true;
  return ROOM.coat[level];
}
export const canThird = state => state.coat && state.clues.length >= CLUES_NEEDED;

export function pickAlly(state, ally) {
  const run = state.run;
  if (run.phase !== "pitch" || !ALLIES.includes(ally)) return false;
  run.ally = ally; nextDay(run); return true;
}

export function toHearing(state) {
  if (state.run.phase !== "room" || state.run.day !== 5) return false;
  state.run.phase = "hearing"; return true;
}

export const endingOf = run => (run.ruling === "third" ? ENDINGS.secret : ENDINGS[run.ally]?.[run.ruling] ?? null);
export function rule(state, ruling) {
  const run = state.run;
  if (run.phase !== "hearing" || !["endorse", "dissent", "third"].includes(ruling)) return null;
  if (ruling === "third" && !canThird(state)) return null;
  run.ruling = ruling; run.phase = "ending";
  const e = endingOf(run);
  if (!state.ends.includes(e.n)) state.ends.push(e.n);
  give(state, e.orn);
  return e;
}

// Findings for the hearing, one per place, in the order you went.
export const findings = run => [...new Set(run.visits.filter(v => LOC[v.id]).map(v => v.id))].map(id => LOC[id]);
export const missedPlaces = run => LOCATIONS.filter(l => !run.visits.some(v => v.id === l.id));

// Runs on every load (#37). Collections keep what still exists; a run that
// doesn't add up is dropped rather than half-loaded.
export function repair(raw) {
  const s = freshState();
  if (!raw || typeof raw !== "object") return s;
  const keep = (a, ok) => [...new Set(Array.isArray(a) ? a.filter(ok) : [])];
  s.orns = keep(raw.orns, n => ORNAMENTS.some(o => o.n === n));
  s.clues = keep(raw.clues, c => Object.hasOwn(CLUES, c));
  s.ends = keep(raw.ends, n => Number.isInteger(n) && n >= 1 && n <= 13);
  s.geese = keep(raw.geese, id => LOC[id]);
  s.places = keep(raw.places, id => LOC[id]);
  s.coat = raw.coat === true && s.clues.length >= CLUES_NEEDED;
  s.audits = Number.isInteger(raw.audits) && raw.audits > 0 ? raw.audits : 0;
  s.run = repairRun(raw.run, s);
  return s;
}
function repairRun(r, s) {
  if (!r || typeof r !== "object" || !PHASES.includes(r.phase)) return null;
  if (!Number.isInteger(r.day) || r.day < 1 || r.day > 5) return null;
  if (!Array.isArray(r.visits) || !r.visits.every(v => v && (LOC[v.id] || v.id === "bed") && ["before", "after"].includes(v.v) && [null, 0, 1].includes(v.pick))) return null;
  const open = r.phase === "loc" ? 1 : 0;
  let before = 0; for (let d = 1; d < r.day; d++) before += VISITS[d];
  const used = r.visits.length - open - before;
  const cap = VISITS[r.day] ?? 0;
  if (used < 0 || used > cap || (open && used >= cap)) return null;
  const done = { pitch: 2, mid: 3, climax: 4 }[r.phase];
  if (done ? r.day !== done || used !== cap : r.day < 5 && used >= cap) return null;
  if (["hearing", "ending"].includes(r.phase) && r.day !== 5) return null;
  if (r.day === 5 && !["room", "hearing", "ending"].includes(r.phase)) return null;
  if (r.day >= 3 ? !ALLIES.includes(r.ally) : r.ally !== null) return null;
  if (open && r.visits.at(-1).id !== r.loc) return null;
  const run = {
    day: r.day, used, visits: r.visits.map(({ id, v, pick }) => ({ id, v, pick })),
    sol: clamp(Number(r.sol) || 0), mer: clamp(Number(r.mer) || 0), ally: r.ally, phase: r.phase,
    loc: open ? r.loc : null, clicked: [], telegrams: [...new Set((Array.isArray(r.telegrams) ? r.telegrams : []).filter(d => d >= 1 && d <= r.day))],
    picks: {}, ruling: null,
  };
  for (const k of ["mid", "climax"]) if ([0, 1].includes(r.picks?.[k])) run.picks[k] = r.picks[k];
  const names = objectsNow(run).map(o => o[0]);
  run.clicked = (Array.isArray(r.clicked) ? r.clicked : []).filter(id => names.includes(id));
  if (r.phase === "ending") {
    if (!["endorse", "dissent", "third"].includes(r.ruling)) return null;
    run.ruling = r.ruling;
  }
  return run;
}
