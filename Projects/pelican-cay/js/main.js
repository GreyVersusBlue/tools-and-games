// main.js — the Pelican Cay page. Rules live in engine.js; words in story.js.

import { createSaveSlot } from "../../../assets/js/gvb-save.js";
import {
  SCENES, STAGES, SYSTEMS, SYSTEM_IDS, PEOPLE, METERS, METER_MAX, REACTIONS, CARDS,
  ENDINGS, ENDING_ORDER, GLOSSARY, TIERS,
} from "./story.js";
import {
  SAVE_VERSION, freshState, repair, newRun, sceneView, decide, canRewind, rewind,
  toCheck, answerCheck, advance, cardId, shuffled, endingTier,
} from "./engine.js";
import { music } from "./music.js";

// Never change this key (#36).
const slot = createSaveSlot({
  game: "pelican-cay",
  key: "pelican-cay-save",
  version: SAVE_VERSION,
  validate: s => s && typeof s === "object",
  repair,
  defaults: freshState,
});
let state = repair(slot.load());
const save = () => slot.save(state);

// Settings in their own slot, so a settings export can never import as a game.
// Never change this key (#36).
const settingsSlot = createSaveSlot({
  game: "pelican-cay-settings",
  key: "pelican-cay-settings",
  version: 1,
  validate: s => s && typeof s === "object",
  repair: s => ({ music: s.music !== false }),
  defaults: () => ({ music: true }),
});
const settings = { music: true, ...(settingsSlot.load() ?? {}) };
const saveSettings = () => settingsSlot.save(settings);

const $ = (sel, root = document) => root.querySelector(sel);
const main = $("#main");
const dlg = $("#dlg");
const dlgBody = $("#dlg-body");
const pop = $("#pop");
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The last reaction/feedback shown, kept only for this page view.
let lastDecision = null;
let lastFeedback = null;
let showTitle = true;
// Option order for the decision on screen: shuffled once per visit, so a
// re-render (music toggle, dialog) does not reorder it under the player's finger.
let optionOrder = { key: null, order: null };
function optionsFor(run, scene) {
  const key = `${run.stage}|${run.scene}|${run.rewind?.from ?? ""}`;
  if (optionOrder.key !== key) optionOrder = { key, order: shuffled(scene.decision.options) };
  return optionOrder.order;
}

// ---------------------------------------------------------------- text
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function rich(s) {
  return esc(s).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, shown, key) =>
    `<button type="button" class="term" data-term="${esc((key ?? shown).toLowerCase())}">${shown}</button>`);
}
const plain = s => String(s).replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1");

function face(who, size = 56) {
  const p = PEOPLE[who];
  return `<img class="face" src="${p.face}" alt="" width="${size}" height="${size}">`;
}
function chip(sys) {
  return `<span class="chip chip-${sys}">${SYSTEMS[sys].label}</span>`;
}
function stageLabel(i) {
  return ["Chapter 1 of 4", "Chapter 2 of 4", "Chapter 3 of 4", "Chapter 4 of 4"][i];
}

// ---------------------------------------------------------------- meters
function metersHtml(m, before = null, { compact = false } = {}) {
  return `<ul class="meters${compact ? " compact" : ""}" aria-label="Island meters">${METERS.map(x => {
    const v = m[x.id];
    const d = before ? v - before[x.id] : 0;
    const delta = d ? `<span class="delta ${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</span>` : "";
    const fromPct = before ? (before[x.id] / METER_MAX) * 100 : (v / METER_MAX) * 100;
    return `<li class="meter" title="${esc(x.hint)}">
      <span class="m-label"><span aria-hidden="true">${x.icon}</span> ${x.label}</span>
      <span class="m-track" role="meter" aria-valuemin="0" aria-valuemax="${METER_MAX}" aria-valuenow="${v}" aria-label="${x.label}: ${v} of ${METER_MAX}${d ? `, ${d > 0 ? "up" : "down"} ${Math.abs(d)}` : ""}">
        <span class="m-fill m-${x.id}" style="width:${fromPct}%" data-to="${(v / METER_MAX) * 100}"></span>
      </span>
      <span class="m-val">${v}</span>${delta}
    </li>`;
  }).join("")}</ul>`;
}
function animateMeters(root) {
  const fills = root.querySelectorAll(".m-fill[data-to]");
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const f of fills) f.style.width = `${f.dataset.to}%`;
  }));
}

// ---------------------------------------------------------------- cards
function cardHtml(stage, sys, { fresh = false } = {}) {
  const c = CARDS[stage][sys];
  return `<article class="card">
    <header><span class="card-kicker">${fresh ? "New! " : ""}This really happened</span>
      <h3>${esc(c.title)}</h3><p class="where">${esc(c.where)}</p></header>
    <figure><img src="${c.photo}" alt="${esc(c.caption)}" loading="lazy">
      <figcaption>${esc(c.caption)} <a href="${c.source}" target="_blank" rel="noopener">Photo: ${esc(c.credit)}</a></figcaption></figure>
    <p class="went right"><strong>What worked:</strong> ${esc(c.right)}</p>
    <p class="went wrong"><strong>The catch:</strong> ${esc(c.wrong)}</p>
  </article>`;
}

// ---------------------------------------------------------------- music
function trackFor() {
  if (showTitle || !state.run) return "morning";
  const r = state.run;
  if (r.phase === "end") return "home";
  return { landfall: "morning", spring: "morning", summer: "market", winter: "night" }[STAGES[r.stage]];
}
function syncMusicButton() {
  const b = $("#music-btn");
  b.setAttribute("aria-pressed", String(settings.music));
  $(".label", b).textContent = settings.music ? "Music on" : "Music off";
}

// ---------------------------------------------------------------- screens
function render({ focus = true } = {}) {
  pop.hidden = true;
  $("#ending-count").textContent = `${state.found.length}/9`;
  if (showTitle || !state.run) renderTitle();
  else {
    const ph = state.run.phase;
    if (ph === "decide") renderDecide();
    else if (ph === "react") renderReact();
    else if (ph === "check" || ph === "feedback") renderCheck();
    else renderEnd();
  }
  music.play(trackFor());
  if (focus) {
    const h = $("h1, h2", main);
    if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  }
  animateMeters(main);
}

function renderTitle() {
  const inRun = state.run && state.run.phase !== "end";
  main.innerHTML = `<section class="title wrap">
    <figure class="hero"><img src="art/00_key_gate.webp" alt="A wooden chest with a brass padlock half buried in sand on a beach, with a pelican peeking over the lid." width="1600" height="900"></figure>
    <h1>Pelican Cay</h1>
    <p class="tagline">Forty castaways. One island. Three ways to run it.</p>
    <p class="lede">A storm has wrecked your ship, and the survivors have to decide how their new island will work.
      Will you share everything, let families trade freely, or follow one master plan?
      Every choice has a cost, and every system gets a fair shake.</p>
    <div class="actions">
      ${inRun ? `<button type="button" class="btn primary" data-action="continue">Continue</button>` : ""}
      <button type="button" class="btn ${inRun ? "" : "primary"}" data-action="new">${inRun ? "Start over" : "New game"}</button>
    </div>
    <p class="progress">Endings found: <strong>${state.found.length} of 9</strong> · Real stories found: <strong>${state.cards.length} of 12</strong></p>
    <figure class="cast"><img src="art/ref_character_sheet.webp" alt="The castaways: Captain Vega in a yellow rain jacket, Bash the cook in an apron and bandana, Dr. Okafor the botanist in a straw hat, Ana the first mate with a clipboard, Kalani the trader with a brass scale, and Gus the pelican." loading="lazy" width="1600" height="900">
      <figcaption>Meet the castaways.</figcaption></figure>
    <div class="how">
      <h2>How it works</h2>
      <ul>
        <li><strong>Decide.</strong> At each chapter, pick how the island handles a problem. Your pick sends the story down one of three paths.</li>
        <li><strong>Watch the meters.</strong> Food, Wealth, Fairness, Freedom and Speed. No system wins them all.</li>
        <li><strong>Check yourself.</strong> Each chapter ends with a question. A strong answer gives the next chapter a better start.</li>
        <li><strong>Rewind once.</strong> One time per game, you can take back a choice right after you make it.</li>
        <li>Tap any <button type="button" class="term" data-term="scarcity">underlined word</button> to see what it means.</li>
      </ul>
    </div>
  </section>`;
}

function sceneHead(run) {
  const { scene, art, open } = sceneView(run);
  return `<p class="kicker">${stageLabel(run.stage)}</p>
    <h1>${esc(scene.title)}</h1>
    ${metersHtml(run.meters, null, { compact: true })}
    <div class="art${art.length > 1 ? " two" : ""}">${art.map(a => `<img src="${a.src}" alt="${esc(a.alt)}" width="1600" height="900">`).join("")}</div>
    ${open ? `<p class="open">${esc(open)}</p>` : ""}`;
}

function bodyHtml(scene) {
  return scene.body.map(b => typeof b === "string"
    ? `<p>${rich(b)}</p>`
    : `<div class="speech">${face(b.who)}<p>${rich(b.text)}</p></div>`).join("");
}

function renderDecide() {
  const run = state.run;
  const { scene } = sceneView(run);
  const rw = run.rewind && run.rewind.stage === run.stage && run.rewind.to === null ? run.rewind : null;
  main.innerHTML = `<section class="scene wrap">
    ${sceneHead(run)}
    <div class="story">${bodyHtml(scene)}</div>
    <div class="decision">
      <h2><span class="tag">Decision</span> ${esc(scene.decision.prompt)}</h2>
      ${rw ? `<p class="rewound">↺ You rewound time. The island is back where it was. Choose again.</p>` : ""}
      <div class="options">${optionsFor(run, scene).map(o => `
        <button type="button" class="option${rw && rw.from === o.sys ? " was" : ""}" data-pick="${o.sys}">
          <span class="o-text">${esc(plain(o.text))}</span>
          ${rw && rw.from === o.sys ? `<span class="was-note">You picked this before you rewound.</span>` : ""}
        </button>`).join("")}</div>
    </div>
  </section>`;
}

function renderReact() {
  const run = state.run;
  const step = run.path[run.path.length - 1];
  const stage = STAGES[run.stage];
  const scene = SCENES[step.scene];
  const opt = scene.decision.options.find(o => o.sys === step.pick);
  const reactions = REACTIONS[step.scene][step.pick];
  const fresh = lastDecision?.newCard && lastDecision.stage === stage && lastDecision.sys === step.pick;
  main.innerHTML = `<section class="react wrap">
    <p class="kicker">${stageLabel(run.stage)} · ${esc(scene.title)}</p>
    <h1>Your decision</h1>
    <p class="picked">${rich(opt.text)}</p>
    <h2 class="sub">What happened to the island</h2>
    ${metersHtml(step.after, step.before)}
    <h2 class="sub">What the advisors think</h2>
    <div class="reactions">${reactions.map(([who, line], i) => `
      <div class="bubble${i === 0 ? " fan" : ""}">${face(who, 64)}<p><strong>${PEOPLE[who].name}:</strong> ${esc(line)}</p></div>`).join("")}
    </div>
    ${cardHtml(stage, step.pick, { fresh })}
    <div class="actions">
      ${canRewind(state)
        ? `<button type="button" class="btn rewind" data-action="rewind" aria-describedby="rw-note">↺ Rewind this choice</button>`
        : ""}
      <button type="button" class="btn primary" data-action="to-check">On to the Check →</button>
    </div>
    ${canRewind(state)
      ? `<p class="note" id="rw-note">You can rewind time once per game. Use it now, or save it for later.</p>`
      : run.rewind ? `<p class="note">You've used your rewind for this game.</p>` : ""}
  </section>`;
}

function renderCheck() {
  const run = state.run;
  const step = run.path[run.path.length - 1];
  const scene = SCENES[step.scene];
  const ck = scene.check;
  const done = run.phase === "feedback";
  const { art } = sceneView(run);
  const board = step.scene === "spring-market" ? art.find(a => a.src.includes("priceboard")) : null;
  let answers;
  if (ck.kind === "choice") {
    answers = `<div class="options check-opts">${ck.options.map((o, i) => {
      const mine = done && step.check.answer === o.text;
      const best = done && o.tier === "best";
      return `<button type="button" class="option${mine ? " mine" : ""}${best ? " best" : ""}" data-answer="${i}" ${done ? "disabled" : ""}>${esc(o.text)}${best ? ` <span class="mark">✓</span>` : ""}</button>`;
    }).join("")}</div>`;
  } else {
    answers = `<form class="typed" data-form="typed">
      <label for="typed-in">Your answer</label>
      <input id="typed-in" name="answer" autocomplete="off" ${ck.numeric ? `inputmode="numeric"` : ""} ${done ? `value="${esc(step.check.answer)}" disabled` : ""} required>
      ${done ? "" : `<button type="submit" class="btn primary">Check it</button>`}
    </form>`;
  }
  const last = run.stage === STAGES.length - 1;
  const fb = done ? lastFeedback ?? { tier: step.check.tier, why: whyFor(ck, step.check) } : null;
  main.innerHTML = `<section class="check wrap">
    <p class="kicker">${stageLabel(run.stage)} · ${esc(scene.title)}</p>
    <h1><span class="tag">Check</span> What do you know?</h1>
    ${board ? `<div class="art"><img src="${board.src}" alt="${esc(board.alt)}" width="1600" height="900"></div>` : ""}
    <p class="q">${rich(ck.prompt)}</p>
    ${answers}
    <div class="feedback" aria-live="polite">${fb ? `
      <div class="fb fb-${fb.tier}">
        <p class="fb-head">${fb.tier === "best" ? "✅" : TIERS[fb.tier].strong ? "👍" : "💡"} ${TIERS[fb.tier].label}</p>
        <p>${esc(fb.why)}</p>
        <p class="fb-next">${TIERS[fb.tier].strong
          ? (last ? "" : "A strong answer gives the next chapter a better start.")
          : (last ? "" : "The next chapter will start a little rougher, but you can still turn it around.")}</p>
      </div>
      <div class="actions"><button type="button" class="btn primary" data-action="advance">${last ? "See how it ends →" : "Next chapter →"}</button></div>` : ""}
    </div>
  </section>`;
}
function whyFor(ck, c) {
  if (ck.kind === "choice") return ck.options.find(o => o.text === c.answer)?.why ?? "";
  return ck.answers.find(a => a.tier === c.tier)?.why ?? ck.other;
}

const TIER_ICON = { best: "✅", close: "👍", partial: "💡", weak: "💡", wrong: "💡" };

function renderEnd() {
  const run = state.run;
  const e = ENDINGS[run.ending];
  const fresh = lastDecision?.newEnding;
  const pathRows = run.path.map((p, i) => {
    const sc = SCENES[p.scene];
    const opt = sc.decision.options.find(o => o.sys === p.pick);
    const rw = run.rewind && run.rewind.stage === i ? `<p class="rw">↺ You rewound here. You first picked ${chip(run.rewind.from)}.</p>` : "";
    return `<li class="path-step">
      <div class="ps-head"><span class="ps-n">${i + 1}</span><div><p class="ps-title">${esc(sc.title)}${p.flavor ? ` <span class="flavor">${p.flavor === "dawn" ? "strong start" : "rough start"}</span>` : ""}</p>
      <p class="ps-pick">${chip(p.pick)} ${rich(opt.text)}</p>${rw}
      <p class="ps-check">${TIER_ICON[p.check.tier]} Check: ${esc(TIERS[p.check.tier].label)} (${esc(p.check.answer)})</p></div></div>
      ${metersHtml(p.after, p.before, { compact: true })}
    </li>`;
  }).join("");
  const runCards = run.path.map(p => `<button type="button" class="mini-card" data-card="${SCENES[p.scene].stage}.${p.pick}">
      <img src="${CARDS[SCENES[p.scene].stage][p.pick].photo}" alt="" loading="lazy"><span>${esc(CARDS[SCENES[p.scene].stage][p.pick].title)}</span></button>`).join("");
  main.innerHTML = `<section class="ending wrap">
    <p class="kicker">One year later${fresh ? " · New ending found!" : ""}</p>
    <h1>${esc(e.title)}</h1>
    <div class="art"><img src="${e.art.src}" alt="${esc(e.art.alt)}" width="1280" height="720"></div>
    ${e.body.map(b => `<p>${rich(b)}</p>`).join("")}
    <h2>Your island today</h2>
    ${metersHtml(run.meters)}
    <h2>Your path</h2>
    <ol class="path">${pathRows}</ol>
    <h2>Real stories from your path</h2>
    <div class="mini-cards">${runCards}</div>
    <h2>Endings found: ${state.found.length} of 9</h2>
    ${endingsGrid(run.ending)}
    <div class="actions"><button type="button" class="btn primary" data-action="new">Play again</button>
      <button type="button" class="btn" data-action="title">Title page</button></div>
  </section>`;
}

function endingsGrid(current = null) {
  return `<ul class="endings-grid">${ENDING_ORDER.map(id => {
    const got = state.found.includes(id);
    const e = ENDINGS[id];
    return `<li class="eg${got ? " got" : ""}${id === current ? " here" : ""}">
      ${got ? `<img src="${e.art.src}" alt="" loading="lazy">` : `<span class="lock" aria-hidden="true">?</span>`}
      <span>${got ? esc(e.title) : "Not found yet"}</span></li>`;
  }).join("")}</ul>
  <p class="note">Your ending depends on how the island starts (Chapter 1) and the rule it chooses in the end (Chapter 4).</p>`;
}

// ---------------------------------------------------------------- dialogs
function openDialog(html, label) {
  dlgBody.innerHTML = html;
  dlg.setAttribute("aria-label", label);
  if (!dlg.open) dlg.showModal();
}
function showWords() {
  const keys = Object.keys(GLOSSARY).sort();
  openDialog(`<h2 id="dlg-title">Words to know</h2><dl class="words">${keys.map(k =>
    `<dt>${esc(k)}</dt><dd>${esc(GLOSSARY[k])}</dd>`).join("")}</dl>`, "Words to know");
}
function showCollection() {
  const all = STAGES.flatMap(st => SYSTEM_IDS.map(sys => [st, sys]));
  openDialog(`<h2 id="dlg-title">Your collection</h2>
    <h3>Endings: ${state.found.length} of 9</h3>${endingsGrid()}
    <h3>Real stories: ${state.cards.length} of 12</h3>
    <div class="mini-cards">${all.map(([st, sys]) => {
      const got = state.cards.includes(cardId(st, sys));
      const c = CARDS[st][sys];
      return got
        ? `<button type="button" class="mini-card" data-card="${st}.${sys}"><img src="${c.photo}" alt="" loading="lazy"><span>${esc(c.title)}</span></button>`
        : `<span class="mini-card locked"><span class="lock" aria-hidden="true">?</span><span>Not found yet</span></span>`;
    }).join("")}</div>`, "Your collection");
}
function showCard(id) {
  const [st, sys] = id.split(".");
  openDialog(`<h2 id="dlg-title" class="vh">${esc(CARDS[st][sys].title)}</h2>${cardHtml(st, sys)}`, CARDS[st][sys].title);
}

// Glossary popover: one at a time, anchored under the word.
function showTerm(btn) {
  const key = btn.dataset.term;
  if (!pop.hidden && pop.dataset.for === key && pop._anchor === btn) { pop.hidden = true; return; }
  pop.innerHTML = `<strong>${esc(key)}</strong> ${esc(GLOSSARY[key] ?? "")}`;
  pop.dataset.for = key;
  pop._anchor = btn;
  pop.hidden = false;
  const r = btn.getBoundingClientRect();
  const w = Math.min(320, window.innerWidth - 24);
  pop.style.width = `${w}px`;
  const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
  pop.style.left = `${left + window.scrollX}px`;
  pop.style.top = `${r.bottom + window.scrollY + 8}px`;
}

// ---------------------------------------------------------------- effects
function flashRewind() {
  const f = $("#flash");
  if (reducedMotion()) return;
  f.classList.remove("go");
  void f.offsetWidth;
  f.classList.add("go");
  document.body.classList.add("rewinding");
  setTimeout(() => document.body.classList.remove("rewinding"), 1100);
}

// ---------------------------------------------------------------- actions
document.addEventListener("click", ev => {
  const t = ev.target.closest("button, [data-action]");
  if (!t) { pop.hidden = true; return; }
  if (t.classList.contains("term")) { ev.preventDefault(); showTerm(t); return; }
  pop.hidden = true;
  music.unlock();
  const a = t.dataset.action;
  if (t.dataset.card) { showCard(t.dataset.card); return; }
  if (a === "words") return showWords();
  if (a === "collection") return showCollection();
  if (a === "music") {
    settings.music = !settings.music;
    saveSettings();
    music.setEnabled(settings.music);
    syncMusicButton();
    return;
  }
  if (a === "title") { showTitle = true; if (dlg.open) dlg.close(); render(); return; }
  if (a === "continue") { showTitle = false; render(); return; }
  if (a === "new") {
    newRun(state);
    optionOrder = { key: null, order: null };
    lastDecision = null; lastFeedback = null;
    showTitle = false; save(); render(); return;
  }
  if (!state.run || showTitle) return;
  if (t.dataset.pick && state.run.phase === "decide") {
    music.sfx("tap");
    lastDecision = decide(state, t.dataset.pick);
    if (lastDecision.newCard) music.sfx("card");
    save(); render(); return;
  }
  if (a === "rewind" && canRewind(state)) {
    rewind(state);
    music.sfx("rewind");
    flashRewind();
    save();
    setTimeout(() => render(), reducedMotion() ? 0 : 450);
    return;
  }
  if (a === "to-check") { toCheck(state); lastFeedback = null; save(); render(); return; }
  if (t.dataset.answer !== undefined && state.run.phase === "check") {
    music.sfx("tap");
    submitAnswer(Number(t.dataset.answer)); return;
  }
  if (a === "advance" && state.run.phase === "feedback") {
    const out = advance(state);
    if (out.ending) music.sting(endingTier(state.run.path));
    lastDecision = out.ending ? { newEnding: out.newEnding } : null;
    lastFeedback = null;
    save(); render(); return;
  }
});

document.addEventListener("submit", ev => {
  const f = ev.target;
  if (f.dataset.form !== "typed") return;
  ev.preventDefault();
  const v = new FormData(f).get("answer");
  if (String(v).trim() === "") return;
  music.unlock();
  submitAnswer(String(v));
});

function submitAnswer(answer) {
  const r = answerCheck(state, answer);
  lastFeedback = r;
  music.sfx(r.tier === "best" ? "right" : TIERS[r.tier].strong ? "close" : "miss");
  save();
  render({ focus: false });
  $(".feedback", main)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
  $(".feedback .btn", main)?.focus({ preventScroll: true });
}

document.addEventListener("keydown", ev => {
  if (ev.key === "Escape") pop.hidden = true;
});
window.addEventListener("resize", () => { pop.hidden = true; });

// ---------------------------------------------------------------- start
music.setEnabled(settings.music);
syncMusicButton();
render({ focus: false });
