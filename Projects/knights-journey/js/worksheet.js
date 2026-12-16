// worksheet.js — a printable reading response for one ending, or with
// ?all=1 a teacher copy of every ending's questions on a few pages.
// It only reads the save; the name typed here goes in the settings slot, the
// same field the charter uses.

import { createSaveSlot } from "../../../assets/js/gvb-save.js";
import { STORY } from "./story.js";
import { SAVE_VERSION, freshState, repair, endingIds } from "./engine.js";
import { openlyReachable } from "./graph.js";
import { QUESTIONS, KINDS } from "./questions.js";
import { tally, tagsFor, VIRTUES } from "./virtues.js";
import { crest } from "./crest.js";

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// The same keys and game names as main.js (#36).
const state = repair(createSaveSlot({
  game: "knights-journey", key: "knights-journey-save", version: SAVE_VERSION,
  validate: s => s && typeof s === "object", repair: s => repair(s, STORY), defaults: freshState,
}).load(), STORY);
const settingsSlot = createSaveSlot({
  game: "knights-journey-settings", key: "knights-journey-settings", version: 1,
  validate: s => s && typeof s === "object",
  defaults: () => ({ sound: false, timers: true, oath: false, name: "" }),
});
const settings = { sound: false, timers: true, oath: false, name: "", ...(settingsSlot.load() ?? {}) };

const OPEN = openlyReachable(STORY);
const ENDINGS = endingIds(STORY);
const params = new URLSearchParams(location.search);
const teacher = params.get("all") === "1";
// a student sees the secret ending only once they have found it
const listed = ENDINGS.filter(id => teacher || OPEN.has(id) || state.endings.includes(id));
const lines = n => `<div class="lines">${"<span></span>".repeat(n)}</div>`;

// ---- the picker ----
const pick = $("#pick");
const found = listed.filter(id => state.endings.includes(id));
const rest = listed.filter(id => !state.endings.includes(id));
const opt = id => `<option value="${id}">${esc(STORY.scenes[id].ending)}</option>`;
pick.innerHTML = `<option value="all">Every ending (teacher copy)</option>` +
  (found.length ? `<optgroup label="Endings you have found">${found.map(opt).join("")}</optgroup>` : "") +
  `<optgroup label="${found.length ? "Other endings" : "Endings"}">${rest.map(opt).join("")}</optgroup>`;
const lastEnded = state.current && STORY.scenes[state.current].ending ? state.current : null;
const wanted = teacher ? "all" : params.get("ending");
pick.value = listed.includes(wanted) || wanted === "all" ? wanted : lastEnded ?? found.at(-1) ?? listed[0];

const name = $("#name");
name.value = settings.name;
name.addEventListener("input", () => {
  settings.name = name.value.slice(0, 60);
  settingsSlot.save(settings);
  for (const el of document.querySelectorAll(".who")) el.textContent = name.value.trim();
});
pick.addEventListener("change", () => {
  const u = new URL(location.href);
  u.search = pick.value === "all" ? "?all=1" : `?ending=${pick.value}`;
  history.replaceState(null, "", u);
  render();
});
$("#print").addEventListener("click", () => window.print());

function render() {
  document.body.classList.toggle("teacher", pick.value === "all");
  $("#name").closest("label").hidden = pick.value === "all";
  $("#sheet").innerHTML = pick.value === "all" ? teacherCopy() : studentSheet(pick.value);
}

// ---- one ending, for a student ----
function studentSheet(id) {
  const scene = STORY.scenes[id];
  const q = QUESTIONS[id];
  // the student's own route, if this ending is the one the save last reached
  const mine = id === lastEnded ? state.path : null;
  const choices = mine ? mine.slice(0, -1).map((from, i) => {
    const c = STORY.scenes[from].choices.find(ch => ch.to === mine[i + 1]);
    return { text: c.text, virtues: tagsFor(from, c.to).map(v => VIRTUES[v].name) };
  }) : null;
  const shield = mine ? crest(tally(mine), { id: "ws-crest" }) : null;
  return `<article class="page">
    <header class="head">
      <p class="k">Knight's Journey · Reading Response</p>
      <div class="fields">
        <span>Name <b class="who">${esc(settings.name)}</b></span>
        <span>Class <b></b></span>
        <span>Date <b></b></span>
      </div>
    </header>
    <h1><span class="the-end">The ending I reached:</span> ${esc(scene.ending)}</h1>
    <section class="route">
      <h2>My journey</h2>
      ${choices ? `<ol class="choices">${choices.map(c => `<li>${esc(c.text)}${c.virtues.length ? ` <i>(${esc(c.virtues.join(", "))})</i>` : ""}</li>`).join("")}</ol>`
        : `<p class="hint">Write the choices you made on the way to this ending, in order.</p>${lines(4)}`}
    </section>
    ${KINDS.map((k, i) => `<section class="q">
      <h2><span class="n">${i + 1}</span> ${esc(k.label)}</h2>
      <p>${esc(q[k.key])}</p>
      ${lines(3)}
    </section>`).join("")}
    <section class="q virtue">
      <h2><span class="n">4</span> My crest</h2>
      ${shield && shield.top !== "none" ? `<div class="crest-row"><div class="crest">${shield.svg}</div><p>Your crest called you <b>${esc(shield.epithet)}</b>. Which of your choices showed ${esc(VIRTUES[shield.top].name.toLowerCase())} most? Do you think this crest fits the knight you were? Why or why not?</p></div>`
        : `<p>Which virtue did your choices show most: courage, wisdom, loyalty, kindness, humility or honesty? Give one choice as evidence.</p>`}
      ${lines(3)}
    </section>
    <aside class="fact"><b>In real castles:</b> ${esc(q.note)}</aside>
  </article>`;
}

// ---- every ending, for the teacher ----
function teacherCopy() {
  return `<article class="page all">
    <header class="head"><p class="k">Knight's Journey · Discussion questions for every ending</p></header>
    <p class="intro">Three questions for each of the ${listed.length} endings: what happened, a link to history, and an opinion question. Students can print their own sheet for the ending they reached from the Book of Endings.</p>
    ${listed.map(id => {
      const q = QUESTIONS[id];
      return `<section class="end">
        <h2>${esc(STORY.scenes[id].ending)}${OPEN.has(id) ? "" : " <small>(secret ending)</small>"}</h2>
        <ol>${KINDS.map(k => `<li><b>${esc(k.label)}</b> ${esc(q[k.key])}</li>`).join("")}</ol>
        <p class="fact"><b>In real castles:</b> ${esc(q.note)}</p>
      </section>`;
    }).join("")}
  </article>`;
}

render();
