// engine.js — Pelican Cay's rules, with no DOM, so Node can test them.
//
// A run is four stages: Landfall, Spring, Summer, Winter. Each stage is one
// scene: a DECISION (which system: shared, market or planned), the advisors'
// reactions, then a CHECK question. The decision picks the next scene's topic;
// a strong CHECK answer opens its Dawn version, a weak one its Dusk version.
// The ending is the Landfall pick plus the Winter pick (9 endings).
//
// One rewind per run: right after a decision, before the CHECK, the player can
// take that decision back and choose again (the meters roll back with it).
//
// What outlives a run: the endings found and the real-world cards seen.

import { SCENES, STAGES, SYSTEM_IDS, EFFECTS, METERS, METER_START, METER_MAX, TIERS, ENDINGS, CARDS } from "./story.js";

export const SAVE_VERSION = 1;

export function freshState() {
  return { run: null, found: [], cards: [] };
}

export function startMeters() {
  return Object.fromEntries(METERS.map(m => [m.id, METER_START]));
}

export function sceneFor(stage, prevPick) {
  if (stage === "landfall" || stage === "winter") return stage;
  return `${stage}-${prevPick}`;
}

export function newRun(state) {
  state.run = {
    stage: 0,
    scene: "landfall",
    flavor: null,
    phase: "decide",
    meters: startMeters(),
    path: [],
    rewind: null,
    ending: null,
  };
  return state.run;
}

// The art and opening line of the scene being played.
export function sceneView(run) {
  const scene = SCENES[run.scene];
  const art = Array.isArray(scene.art) ? scene.art : scene.art[run.flavor ?? "dawn"];
  const open = scene.open ? scene.open[run.flavor ?? "dawn"] : null;
  return { scene, art, open };
}

const clamp = n => Math.max(0, Math.min(METER_MAX, n));

export function applyEffects(meters, effects) {
  const out = { ...meters };
  for (const [k, d] of Object.entries(effects)) out[k] = clamp(out[k] + d);
  return out;
}

export function cardId(stage, sys) {
  return `${stage}.${sys}`;
}

// Decision options are shown in a random order, with no system label, so a
// player picks on the idea and not on the name. Returns a new array; the
// input is untouched. rand defaults to Math.random.
export function shuffled(items, rand = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Make the DECISION. Returns what the page announces.
export function decide(state, sys) {
  const run = state.run;
  if (!run || run.phase !== "decide") throw new Error("not deciding");
  if (!SYSTEM_IDS.includes(sys)) throw new Error(`unknown system ${sys}`);
  const stage = STAGES[run.stage];
  const before = run.meters;
  run.meters = applyEffects(before, EFFECTS[stage][sys]);
  run.path.push({ scene: run.scene, flavor: run.flavor, pick: sys, before, after: run.meters, check: null });
  run.phase = "react";
  const id = cardId(stage, sys);
  const newCard = !state.cards.includes(id);
  if (newCard) state.cards.push(id);
  return { stage, sys, before, after: run.meters, card: CARDS[stage][sys], newCard };
}

export function canRewind(state) {
  const run = state.run;
  return !!run && run.phase === "react" && !run.rewind;
}

// Take back the decision just made. One per run.
export function rewind(state) {
  if (!canRewind(state)) throw new Error("cannot rewind");
  const run = state.run;
  const step = run.path.pop();
  run.meters = step.before;
  run.rewind = { scene: step.scene, stage: run.stage, from: step.pick, to: null };
  run.phase = "decide";
  return run.rewind;
}

export function toCheck(state) {
  const run = state.run;
  if (!run || run.phase !== "react") throw new Error("not reacting");
  // A rewind is settled once the player moves on from the new pick.
  if (run.rewind && run.rewind.to === null && run.rewind.stage === run.stage) {
    run.rewind.to = run.path[run.path.length - 1].pick;
  }
  run.phase = "check";
}

export function normalize(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[‘’'".,!?]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(an? |the )/, "")
    .replace(/ (economy|coins?)$/, "")
    .trim();
}

// Grade a CHECK answer: an option index for "choice", a string for "typed".
export function grade(check, answer) {
  if (check.kind === "choice") {
    const opt = check.options[answer];
    if (!opt) throw new Error("no such option");
    return { tier: opt.tier, why: opt.why, answer: opt.text };
  }
  const said = normalize(answer);
  for (const a of check.answers) {
    if (a.match.some(m => normalize(m) === said)) return { tier: a.tier, why: a.why, answer: String(answer).trim() };
  }
  return { tier: "wrong", why: check.other, answer: String(answer).trim() };
}

export function answerCheck(state, answer) {
  const run = state.run;
  if (!run || run.phase !== "check") throw new Error("not checking");
  const result = grade(SCENES[run.scene].check, answer);
  run.path[run.path.length - 1].check = { answer: result.answer, tier: result.tier };
  run.phase = "feedback";
  return { ...result, strong: TIERS[result.tier].strong };
}

export function endingFor(path) {
  const start = path.find(p => p.scene === "landfall")?.pick;
  const end = path.find(p => p.scene === "winter")?.pick;
  return start && end ? `${start}_${end}` : null;
}

// Which sting an ending gets: how many of the four CHECKs were strong. It reads
// the CHECKs only, never the picks, because no system is the winning one.
export function endingTier(path) {
  const strong = path.filter(p => p.check && TIERS[p.check.tier].strong).length;
  return strong === 4 ? "bright" : strong >= 2 ? "warm" : "gentle";
}

// Move on from the CHECK feedback: the next scene, or the ending.
export function advance(state) {
  const run = state.run;
  if (!run || run.phase !== "feedback") throw new Error("not ready to advance");
  const last = run.path[run.path.length - 1];
  if (run.stage === STAGES.length - 1) {
    run.ending = endingFor(run.path);
    run.phase = "end";
    const newEnding = !state.found.includes(run.ending);
    if (newEnding) state.found.push(run.ending);
    return { ending: ENDINGS[run.ending], newEnding };
  }
  run.stage += 1;
  run.scene = sceneFor(STAGES[run.stage], last.pick);
  const st = STAGES[run.stage];
  run.flavor = st === "spring" || st === "summer" ? (TIERS[last.check.tier].strong ? "dawn" : "dusk") : null;
  run.phase = "decide";
  return { scene: run.scene, flavor: run.flavor };
}

// ---------------------------------------------------------------------------
// repair runs on every load (#37): anything malformed is dropped, not trusted.
const PHASES = ["decide", "react", "check", "feedback", "end"];
const isSys = s => SYSTEM_IDS.includes(s);
const isTier = t => Object.hasOwn(TIERS, t);

function repairMeters(m) {
  const out = startMeters();
  if (m && typeof m === "object") {
    for (const k of Object.keys(out)) if (Number.isFinite(m[k])) out[k] = clamp(Math.round(m[k]));
  }
  return out;
}

function repairRun(r) {
  if (!r || typeof r !== "object") return null;
  if (!Number.isInteger(r.stage) || r.stage < 0 || r.stage >= STAGES.length) return null;
  if (!PHASES.includes(r.phase)) return null;
  const path = Array.isArray(r.path) ? r.path : [];
  // Rebuild the path stage by stage; any step that does not follow from the
  // one before ends the run (a fresh start beats a broken one).
  const clean = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const want = i === 0 ? "landfall" : sceneFor(STAGES[i], clean[i - 1].pick);
    if (!p || p.scene !== want || !isSys(p.pick)) return null;
    const checkOk = p.check && isTier(p.check.tier);
    if (!checkOk && i < path.length - 1) return null;
    const flavor = i === 0 || i === 3 ? null : TIERS[clean[i - 1].check.tier].strong ? "dawn" : "dusk";
    clean.push({
      scene: p.scene, flavor, pick: p.pick,
      before: repairMeters(p.before), after: repairMeters(p.after),
      check: checkOk ? { answer: String(p.check.answer ?? ""), tier: p.check.tier } : null,
    });
  }
  // How many steps each phase implies at this stage.
  const done = r.phase === "decide" ? r.stage : r.stage + 1;
  if (clean.length !== done) return null;
  const last = clean[clean.length - 1];
  if ((r.phase === "react" || r.phase === "check") && last.check) return null;
  if ((r.phase === "feedback" || r.phase === "end") && !last?.check) return null;
  if (r.phase === "end" && r.stage !== STAGES.length - 1) return null;
  const scene = r.phase === "decide"
    ? (r.stage === 0 ? "landfall" : sceneFor(STAGES[r.stage], clean[r.stage - 1].pick))
    : last.scene;
  const flavor = r.stage === 0 || r.stage === 3 ? null
    : TIERS[clean[r.stage - 1].check.tier].strong ? "dawn" : "dusk";
  let rewind = null;
  if (r.rewind && typeof r.rewind === "object" && isSys(r.rewind.from) && Number.isInteger(r.rewind.stage)) {
    rewind = { scene: String(r.rewind.scene), stage: r.rewind.stage, from: r.rewind.from, to: isSys(r.rewind.to) ? r.rewind.to : null };
  }
  return {
    stage: r.stage, scene, flavor, phase: r.phase,
    meters: clean.length ? last.after : startMeters(),
    path: clean, rewind,
    ending: r.phase === "end" ? endingFor(clean) : null,
  };
}

export function repair(raw) {
  const s = freshState();
  if (!raw || typeof raw !== "object") return s;
  const uniq = a => [...new Set(a)];
  s.found = Array.isArray(raw.found) ? uniq(raw.found.filter(id => Object.hasOwn(ENDINGS, id))) : [];
  const cardIds = STAGES.flatMap(st => SYSTEM_IDS.map(sys => cardId(st, sys)));
  s.cards = Array.isArray(raw.cards) ? uniq(raw.cards.filter(id => cardIds.includes(id))) : [];
  s.run = repairRun(raw.run);
  if (s.run?.ending && !s.found.includes(s.run.ending)) s.found.push(s.run.ending);
  for (const p of s.run?.path ?? []) {
    const id = cardId(SCENES[p.scene].stage, p.pick);
    if (!s.cards.includes(id)) s.cards.push(id);
  }
  return s;
}
