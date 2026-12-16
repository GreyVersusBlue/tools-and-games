// main.js — the page. Rules live in engine.js; words live in story.js; the
// list of finished pictures lives in art.js. Until a picture exists, its slot
// shows a drawn placeholder, so the game is whole with no art at all.

import { createSaveSlot } from "../../../assets/js/gvb-save.js";
import { STORY } from "./story.js";
import { ART } from "./art.js";
import { SAVE_VERSION, freshState, repair, begin, choose, undo, endingIds, journey, retake, openChoices } from "./engine.js";
import { openlyReachable } from "./graph.js";
import { CLUES, boardHint } from "./mystery.js";
import { TIMED, DANGER, CARDS } from "./drama.js";
import { sound } from "./sound.js";
import { createReader } from "./voice.js";
import { honours, visibleHonours, earnedIds } from "./honours.js";
import { tally, tagsFor, VIRTUES } from "./virtues.js";
import { crest } from "./crest.js";
import { QUESTIONS, KINDS } from "./questions.js";

const $ = sel => document.querySelector(sel);
const PROPS = STORY.props;
const ENDINGS = endingIds(STORY);
const OPEN = openlyReachable(STORY);
const SECRET_ENDINGS = ENDINGS.filter(id => !OPEN.has(id));
const PUBLIC_ENDINGS = ENDINGS.filter(id => OPEN.has(id));
// props found only in the secret chapter stay off the satchel until found
const PUBLIC_PROPS = PROPS.filter(p => OPEN.has(p.scene));
const shownProps = () => PROPS.filter(p => OPEN.has(p.scene) || state.props.includes(p.id));
const propById = new Map(PROPS.map(p => [p.id, p]));

// Never change this key (#36).
const slot = createSaveSlot({
  game: "knights-journey",
  key: "knights-journey-save",
  version: SAVE_VERSION,
  validate: s => s && typeof s === "object",
  repair: s => repair(s, STORY),
  defaults: freshState,
});
let state = repair(slot.load(), STORY);
const save = () => slot.save(state);
// honours already earned, so a move can announce only the new ones
let earned = new Set(earnedIds(state, STORY));

// Player settings live in their own slot (and their own game name, so a
// settings export can never import as a journey). Never change this key (#36).
const SETTINGS_DEFAULTS = () => ({ sound: false, timers: true, oath: false, name: "", read: false, slow: false });
const settingsSlot = createSaveSlot({
  game: "knights-journey-settings",
  key: "knights-journey-settings",
  version: 1,
  validate: s => s && typeof s === "object",
  repair: s => ({
    sound: s.sound === true,
    timers: s.timers !== false,
    oath: s.oath === true,
    name: typeof s.name === "string" ? s.name.slice(0, 60) : "",
    read: s.read === true,
    slow: s.slow === true,
  }),
  defaults: SETTINGS_DEFAULTS,
});
const settings = { ...SETTINGS_DEFAULTS(), ...(settingsSlot.load() ?? {}) };
const saveSettings = () => settingsSlot.save(settings);
const reader = createReader(window);
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- art ----------
const PATHS = { B1: "stables", B2: "kitchen", B3: "messenger" };
function pathOf(st) {
  return PATHS[st.path[1]] ?? "castle";
}
function artSrc(key) {
  return ART.has(key) ? `art/${key}.webp` : null;
}
const CASTLE_SVG = `<svg class="ph-mark" viewBox="0 0 120 60" aria-hidden="true"><path d="M6 58V30h8v-6h6v6h8V18h-4v-8h6v4h6v-4h6v4h6v-4h6v8h-4v12h8v-6h6v6h8v28z" /><path class="door" d="M54 58V44a6 6 0 0 1 12 0v14z"/></svg>`;

function paintArt(fig, key, label, tint) {
  fig.replaceChildren();
  fig.className = fig.className.replace(/\s*(placeholder|tint-\w+)/g, "");
  const src = artSrc(key);
  if (src) {
    const img = new Image();
    img.src = src;
    img.alt = "";
    img.decoding = "async";
    fig.append(img);
  } else {
    fig.classList.add("placeholder", `tint-${tint}`);
    fig.innerHTML = `${CASTLE_SVG}<figcaption>${escapeHtml(label)}</figcaption>`;
  }
}

function paintIcons() {
  for (const el of document.querySelectorAll("[data-icon]")) {
    const src = artSrc(`ui/icon-${el.dataset.icon}`);
    el.innerHTML = src ? `<img src="${src}" alt="">` : ICON_SVG[el.dataset.icon] ?? "";
  }
}
const ICON_SVG = {
  satchel: `<svg viewBox="0 0 24 24"><path d="M5 9h14l-1 11H6z"/><path d="M8 9V7a4 4 0 0 1 8 0v2" fill="none"/><path d="M5 9l3 4h8l3-4" fill="none"/></svg>`,
  book: `<svg viewBox="0 0 24 24"><path d="M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1z"/><path d="M20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z"/></svg>`,
};

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function renderCounts() {
  $("#prop-count").textContent = `${state.props.length}/${PUBLIC_PROPS.length}`;
  $("#ending-count").textContent = `${state.endings.length}/${PUBLIC_ENDINGS.length}`;
}

function renderTitle() {
  paintArt($(".art-title"), "ui/title", "Blackthorn Castle", "castle");
  $("#title-endings").textContent = PUBLIC_ENDINGS.length;
  $("#title-props").textContent = PUBLIC_PROPS.length;
  const midJourney = state.current && !STORY.scenes[state.current].ending;
  $("#btn-continue").hidden = !midJourney;
  $("#btn-new").classList.toggle("primary", !midJourney);
  $("#btn-new").textContent = state.seen.length ? "Begin a new journey" : "Begin your journey";
  $("#opt-timers").checked = settings.timers;
  $("#opt-oath").checked = settings.oath;
  $("#opt-read").checked = settings.read;
  $("#opt-read-row").hidden = !reader.supported;
  stopTension();
  stopReading();
  show("screen-title");
  renderCounts();
}

function renderScene(news = {}, { focus = true } = {}) {
  stopTension();
  stopReading();
  dropStaleToasts();
  const id = state.current;
  const scene = STORY.scenes[id];
  const danger = DANGER.has(id);
  $("#screen-scene").classList.toggle("danger", danger);
  $("#screen-scene").classList.toggle("sworn", state.oath);
  const tint = pathOf(state);
  paintArt($("#scene-art"), `scenes/${id}`, scene.title, tint);

  const step = state.path.length;
  $("#scene-eyebrow").textContent = scene.ending ? "An ending" : id === STORY.start ? "The beginning" : `Chapter ${step}`;
  $("#scene-title").textContent = scene.title;
  $("#scene-text").innerHTML = scene.text.map((p, i) => `<p style="--i:${i}">${escapeHtml(p)}</p>`).join("");

  // the prop found here (shown every visit; announced only the first time)
  const found = $("#scene-found");
  const prop = scene.prop ? propById.get(scene.prop) : null;
  if (prop) {
    found.hidden = false;
    found.innerHTML = `<figure class="prop-art" data-prop="${prop.id}"></figure>
      <div><p class="found-k">${news.prop ? "You found something!" : "Found here"}</p>
      <p class="found-name">${escapeHtml(prop.name)}</p>
      <p class="found-line">${escapeHtml(prop.line)}</p></div>`;
    paintArt(found.querySelector(".prop-art"), `props/${prop.id}`, prop.name, tint);
  } else {
    found.hidden = true;
  }

  const endBox = $("#scene-ending");
  const choices = $("#scene-choices");
  choices.replaceChildren();
  choices.classList.toggle("at-end", Boolean(scene.ending));
  if (scene.ending) {
    const n = ENDINGS.indexOf(id) + 1;
    endBox.hidden = false;
    endBox.innerHTML = `<p class="the-end">The End</p>
      <p class="ending-name">${escapeHtml(scene.ending)}</p>
      <p class="ending-meta">${news.ending ? "A new ending for your book!" : "Already in your book."}
        ${SECRET_ENDINGS.includes(id) ? "This is the secret ending. Very few squires ever find it." : `You have found ${state.endings.length} of ${PUBLIC_ENDINGS.length} endings (this is number ${n}).`}</p>
      ${state.oath ? `<p class="oath-seal">${news.oathEnding ? "Sworn under the Iron Oath: this ending earns a gold seal." : "Sworn under the Iron Oath."}</p>` : ""}`;
    renderCrest();
    renderQuestions(id);
    renderJourney();
    $("#scene-prompt").textContent = "";
    choices.append(
      button("Begin a new journey", "btn primary", () => startJourney()),
      button("Open the Book of Endings", "btn", () => openBook()),
    );
  } else {
    endBox.hidden = true;
    $("#scene-journey").hidden = true;
    $("#scene-prompt").textContent = scene.prompt ?? "What will you do?";
    for (const { choice: c, index: i } of openChoices(state, STORY)) {
      const b = button(c.text, c.requires ? "choice secret" : "choice", () => pick(i));
      if (c.requires) {
        b.prepend(Object.assign(document.createElement("span"), { className: "secret-k", textContent: "A secret road, opened by your clues" }));
      }
      choices.append(b);
    }
  }
  $("#btn-undo").hidden = state.oath || state.path.length < 2;
  $("#scene-steps").textContent = `${state.seen.length} of ${Object.keys(STORY.scenes).length} scenes discovered`;
  show("screen-scene");
  renderCounts();
  if (news.prop) toast(`Added to your satchel: ${news.prop.name}`);
  else if (news.ending) toast(`New ending: ${scene.ending}`);
  for (const h of honours(state, STORY)) {
    if (h.got && !earned.has(h.id)) { earned.add(h.id); toast(`Honour earned: ${h.name}`, "honour"); }
  }
  if (focus) $("#scene-title").focus({ preventScroll: true });
  $("#listen").hidden = !reader.supported;
  const reveal = () => {
    if (danger) sound.startHeart(1.1);
    armTimer(id);
    if (settings.read) startReading();
  };
  if (news.first && CARDS[id]) showCard(scene.title, CARDS[id], reveal);
  else reveal();
}

// ---------- chapter cards ----------
function showCard(title, line, then) {
  const card = $("#chapter-card");
  $("#card-k").textContent = title;
  $("#card-line").textContent = line;
  card.hidden = false;
  card.classList.remove("going");
  const done = () => {
    card.removeEventListener("click", done);
    document.removeEventListener("keydown", done, true);
    clearTimeout(auto);
    if (reducedMotion()) { card.hidden = true; return then(); }
    card.classList.add("going");
    setTimeout(() => { card.hidden = true; card.classList.remove("going"); then(); }, 450);
  };
  const auto = setTimeout(done, 4500);
  card.addEventListener("click", done);
  document.addEventListener("keydown", done, true);
}

// ---------- timed moments ----------
// The candle only starts once the choices are on screen, pauses while a
// dialog, a chapter card or another tab is in front, and on burning out takes
// the cautious choice the story already has.
let timer = null;
function stopTension() {
  if (timer) { timer.observer.disconnect(); cancelAnimationFrame(timer.raf); timer = null; }
  sound.stopHeart();
  $("#scene-candle")?.remove();
}
function armTimer(id) {
  const t = TIMED[id];
  if (!t || !settings.timers) return;
  const candle = document.createElement("div");
  candle.id = "scene-candle";
  candle.className = "candle";
  candle.setAttribute("role", "timer");
  candle.innerHTML = `<span class="candle-flame" aria-hidden="true"></span><span class="candle-wax"><span class="candle-burn"></span></span><span class="candle-label">Decide before the candle burns out</span>`;
  $("#scene-choices").before(candle);
  const total = t.seconds * 1000;
  timer = { left: total, last: 0, raf: 0, started: false, observer: null };
  const blocked = () => reader.active || document.hidden || !$("#chapter-card").hidden || [...document.querySelectorAll("dialog")].some(d => d.open);
  const tick = now => {
    if (!timer) return;
    const dt = timer.last ? now - timer.last : 0;
    timer.last = now;
    if (!blocked()) timer.left -= dt;
    const frac = Math.max(0, timer.left / total);
    candle.style.setProperty("--left", frac.toFixed(4));
    candle.classList.toggle("low", frac < 0.3);
    sound.setHeartRate(1.1 + (1 - frac) * 1.6);
    if (timer.left <= 0) {
      const fallback = t.fallback;
      stopTension();
      sound.candleOut();
      toast(t.why);
      return pick(fallback, { hesitated: true });
    }
    timer.raf = requestAnimationFrame(tick);
  };
  timer.observer = new IntersectionObserver(entries => {
    if (!timer || timer.started || !entries.some(e => e.isIntersecting)) return;
    timer.started = true;
    sound.startHeart(1.1);
    timer.raf = requestAnimationFrame(tick);
  }, { threshold: 0.5 });
  timer.observer.observe($("#scene-choices"));
}

// ---------- read to me ----------
// Reads what is on the page, in order: the title, the story, the prop found
// here, the ending, then the choices, each lit while it is spoken. A timed
// moment's candle waits while the scene is being read.
function startReading() {
  if (!reader.supported || $("#screen-scene").hidden) return;
  const parts = [{ text: $("#scene-title").textContent, el: $("#scene-title") }];
  for (const p of $("#scene-text").children) parts.push({ text: p.textContent, el: p });
  const found = $("#scene-found");
  if (!found.hidden) {
    parts.push({ text: `${found.querySelector(".found-k").textContent} ${found.querySelector(".found-name").textContent}. ${found.querySelector(".found-line").textContent}`, el: found });
  }
  const end = $("#scene-ending");
  if (!end.hidden) {
    parts.push({ text: `The end. ${end.querySelector(".ending-name").textContent}.`, el: end.querySelector(".ending-name") });
    const cr = end.querySelector(".crest");
    if (cr) parts.push({ text: `Your crest: ${cr.querySelector(".crest-name").textContent}. ${cr.querySelector(".crest-motto").textContent}`, el: cr });
  }
  else {
    const prompt = $("#scene-prompt").textContent;
    if (prompt) parts.push({ text: prompt, el: $("#scene-prompt") });
    [...$("#scene-choices").querySelectorAll(".choice")].forEach((b, i) => {
      const label = b.querySelector(".secret-k") ? b.lastChild.textContent : b.textContent;
      parts.push({ text: `Choice ${i + 1}. ${label}`, el: b });
    });
  }
  reader.read(parts, { rate: settings.slow ? 0.75 : 0.95, onEnd: () => paintReadButton() });
  paintReadButton();
}
function stopReading() {
  reader.stop();
  paintReadButton();
}
function paintReadButton() {
  const on = reader.active;
  $("#btn-read").setAttribute("aria-pressed", String(on));
  $("#btn-read").classList.toggle("on", on);
  $("#read-label").textContent = on ? "Stop reading" : "Read to me";
  $("#btn-slow").setAttribute("aria-pressed", String(settings.slow));
}

// ---------- the crest (ending screen) ----------
// The virtues this journey's choices showed, drawn as a coat of arms.
function renderCrest() {
  const t = tally(state.path);
  const c = crest(t, { id: "end-crest" });
  const shown = t.filter(v => v.count > 0);
  const max = Math.max(1, ...shown.map(v => v.count));
  const box = document.createElement("section");
  box.className = "crest";
  box.setAttribute("aria-labelledby", "crest-h");
  box.innerHTML = `<div class="crest-art">${c.svg}</div>
    <div class="crest-words">
      <p class="crest-k" id="crest-h">Your crest</p>
      <p class="crest-name">${escapeHtml(c.epithet.replace(/^the/, "The"))}</p>
      <p class="crest-motto">“${escapeHtml(c.motto)}”</p>
      ${shown.length ? `<ul class="virtues">${shown.map(v => `<li><span class="v-name">${escapeHtml(v.name)}</span><span class="v-bar"><span style="width:${(100 * v.count / max).toFixed(0)}%"></span></span><span class="v-n">${v.count}</span><span class="v-about">${escapeHtml(v.about)}</span></li>`).join("")}</ul>
        <p class="crest-note">Every choice says something about the knight you are becoming. Choose differently next time and your crest will change.</p>`
      : `<p class="crest-note">This journey's choices did not show any one virtue yet. Choose differently next time and your crest will change.</p>`}
    </div>`;
  $("#scene-ending").append(box);
}

// ---------- think about it (ending screen) ----------
function renderQuestions(id) {
  const q = QUESTIONS[id];
  if (!q) return;
  const box = document.createElement("details");
  box.className = "ponder";
  box.innerHTML = `<summary>Think about it: three questions about this ending</summary>
    <ol>${KINDS.map(k => `<li><b>${escapeHtml(k.label)}</b> ${escapeHtml(q[k.key])}</li>`).join("")}</ol>
    <p class="ponder-fact"><b>In real castles:</b> ${escapeHtml(q.note)}</p>
    <p class="ponder-link"><a href="worksheet.html?ending=${id}">Print a worksheet for this ending</a></p>`;
  $("#scene-ending").append(box);
}

// ---------- your journey (ending screen) ----------
// The path just walked, with the roads not taken at each step. Clicking one
// goes back to that step and takes it: the strongest reason to play again.
function renderJourney() {
  const steps = journey(state, STORY);
  const roads = steps.flatMap(s => s.others);
  const unexplored = roads.filter(r => !r.seen).length;
  const box = $("#scene-journey");
  box.hidden = false;
  box.innerHTML = `<h3 id="journey-h">Your journey</h3>
    <p class="j-sum">${steps.length - 1} choices from the castle gate to here.
      ${roads.length ? `You passed <b>${roads.length}</b> road${roads.length === 1 ? "" : "s"} you didn't take${unexplored ? `, and <b>${unexplored}</b> ${unexplored === 1 ? "is" : "are"} still a mystery` : ""}. ${state.oath ? "Your oath forbids going back; begin a new journey to try them." : "Pick one to go back and take it."}` : ""}</p>
    <ol class="j-steps"></ol>`;
  const list = box.querySelector(".j-steps");
  for (const s of steps) {
    const scene = STORY.scenes[s.id];
    const li = document.createElement("li");
    li.className = "j-step" + (scene.ending ? " j-last" : "");
    const art = ART.has(`scenes/${s.id}`) ? `<img src="art/thumbs/${s.id}.webp" alt="" loading="lazy" decoding="async">` : `<span class="j-noart"></span>`;
    const shownV = s.taken >= 0 ? tagsFor(s.id, scene.choices[s.taken].to) : [];
    const chose = s.taken >= 0 ? `<p class="j-chose">You chose: <i>${escapeHtml(scene.choices[s.taken].text)}</i>${shownV.map(v => ` <span class="j-virtue v-${v}">${escapeHtml(VIRTUES[v].name)}</span>`).join("")}</p>` : "";
    li.innerHTML = `<div class="j-node"><span class="j-thumb">${art}</span>
        <div><p class="j-title">${escapeHtml(scene.title)}</p>${chose}</div></div>`;
    if (s.others.length) {
      const ul = document.createElement("ul");
      ul.className = "j-others";
      for (const o of s.others) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "j-road" + (o.seen ? " seen" : "");
        b.disabled = state.oath;
        b.innerHTML = `<span class="j-road-k">${o.seen ? "Been there" : "Unexplored"}</span>${escapeHtml(o.text)}`;
        b.setAttribute("aria-label", `Go back and ${o.text}${o.seen ? " (you have been there before)" : " (unexplored)"}`);
        b.addEventListener("click", () => {
          const news = retake(state, STORY, s.step, o.index);
          save();
          renderScene(news);
          if (!news.prop && !news.ending) toast("You go back and take the other road...");
        });
        const item = document.createElement("li");
        item.append(b);
        ul.append(item);
      }
      li.append(ul);
    }
    list.append(li);
  }
}

function button(text, cls, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}

// ---------- actions ----------
function startJourney() {
  const news = begin(state, STORY, { oath: settings.oath });
  save();
  renderScene(news);
}
function pick(i, { hesitated = false } = {}) {
  stopTension();
  if (!hesitated) sound.seal();
  const news = choose(state, STORY, i);
  save();
  renderScene(news);
}

function openSatchel() {
  stopReading();
  const grid = $("#satchel-grid");
  grid.replaceChildren();
  const tint = pathOf(state);
  for (const p of shownProps()) {
    const have = state.props.includes(p.id);
    const li = document.createElement("li");
    li.className = have ? "have" : "missing";
    li.innerHTML = have
      ? `<figure class="prop-art"></figure><p class="p-name">${escapeHtml(p.name)}</p><p class="p-line">${escapeHtml(p.line)}</p>`
      : `<figure class="prop-art unknown"><span>?</span></figure><p class="p-name">Not found yet</p>`;
    if (have) paintArt(li.querySelector(".prop-art"), `props/${p.id}`, p.name, tint);
    grid.append(li);
  }
  renderMystery();
  $("#satchel-sub").textContent = state.props.length
    ? `${state.props.length} of ${PUBLIC_PROPS.length} props found. Different paths hide different things.`
    : `Empty for now. Props are hidden along every path; keep your eyes open.`;
  $("#dlg-satchel").showModal();
}

// ---------- the mystery board ----------
// Appears in the satchel once the first clue is found: clue props pinned to
// a board, the three key ones marked, and a hint that changes as they gather.
function renderMystery() {
  const box = $("#mystery");
  const have = CLUES.filter(c => state.props.includes(c.prop));
  if (!have.length) { box.hidden = true; return; }
  const keys = CLUES.filter(c => c.key);
  const keysHeld = keys.filter(c => state.props.includes(c.prop)).length;
  const solved = SECRET_ENDINGS.some(id => state.endings.includes(id));
  box.hidden = false;
  box.innerHTML = `<h3 id="mystery-h">The Mystery Board</h3>
    <p class="m-hint${keysHeld === keys.length && !solved ? " ready" : ""}">${escapeHtml(boardHint(keysHeld, keys.length, solved))}</p>
    <ul class="m-pins"></ul>`;
  const ul = box.querySelector(".m-pins");
  CLUES.forEach((c, i) => {
    const got = state.props.includes(c.prop);
    const prop = propById.get(c.prop);
    const li = document.createElement("li");
    li.className = "m-pin" + (got ? " got" : "") + (c.key ? " key" : "");
    li.style.setProperty("--tilt", `${[-3, 2, -1.5, 3, -2, 1.5][i % 6]}deg`);
    li.innerHTML = got
      ? `<figure class="prop-art"></figure><p class="m-name">${escapeHtml(prop.name)}</p><p class="m-note">${escapeHtml(c.note)}</p>`
      : `<figure class="prop-art unknown"><span>?</span></figure><p class="m-name">Missing clue</p>`;
    if (got) paintArt(li.querySelector(".prop-art"), `props/${c.prop}`, prop.name, "messenger");
    ul.append(li);
  });
}

function openBook() {
  stopReading();
  const grid = $("#book-grid");
  grid.replaceChildren();
  for (const id of [...PUBLIC_ENDINGS, ...SECRET_ENDINGS]) {
    const have = state.endings.includes(id);
    const secret = SECRET_ENDINGS.includes(id);
    if (secret && !have && !CLUES.some(c => state.props.includes(c.prop))) continue; // no hint until a clue is found
    const li = document.createElement("li");
    li.className = (have ? "have" : "missing") + (state.oathEndings.includes(id) ? " sealed" : "") + (secret ? " secret" : "");
    li.innerHTML = have
      ? `<span class="e-name">${escapeHtml(STORY.scenes[id].ending)}</span><span class="e-scene">${escapeHtml(STORY.scenes[id].title)}${state.oathEndings.includes(id) ? ` <b class="e-oath">Iron Oath</b>` : ""}</span>`
      : `<span class="e-name">? ? ?</span><span class="e-scene">${secret ? "A secret ending" : "Not found yet"}</span>`;
    grid.append(li);
  }
  renderHonours();
  $("#book-sub").textContent = `${state.endings.length} of ${PUBLIC_ENDINGS.length} endings found` +
    (state.oathEndings.length ? `, ${state.oathEndings.length} sealed under the Iron Oath.` : ".");
  $("#dlg-book").showModal();
}

// Toasts queue, so an honour earned on the same step as a prop is not lost.
// A new scene clears what is still waiting from the last one.
// ---------- honours ----------
function renderHonours() {
  const all = honours(state, STORY);
  const list = visibleHonours(all, state);
  const got = list.filter(h => h.got).length;
  $("#honours-sub").textContent = `${got} of ${list.length} earned.`;
  const ul = $("#honours-grid");
  ul.replaceChildren();
  for (const h of list) {
    const li = document.createElement("li");
    li.className = "honour" + (h.got ? " got" : "") + (h.secret ? " secret" : "");
    const bar = h.need > 1 && !h.got ? `<span class="h-bar" role="img" aria-label="${h.have} of ${h.need}"><span style="width:${(100 * h.have / h.need).toFixed(1)}%"></span></span><span class="h-n">${h.have}/${h.need}</span>` : "";
    li.innerHTML = `<span class="h-seal" aria-hidden="true">${h.got ? "★" : ""}</span>
      <span class="h-body"><span class="h-name">${escapeHtml(h.name)}</span><span class="h-line">${escapeHtml(h.line)}</span>${bar}</span>
      <span class="sr">${h.got ? "Earned" : "Not yet earned"}</span>`;
    ul.append(li);
  }
}

let toastTimer, toasts = [];
function toast(msg, kind = "") {
  toasts.push({ msg, kind });
  if (toasts.length === 1) showToast();
}
// A new scene drops last scene's notes still waiting (honours stay queued).
function dropStaleToasts() {
  toasts = toasts.slice(0, 1).concat(toasts.slice(1).filter(t => t.kind === "honour"));
}
function showToast() {
  const t = $("#toast");
  const next = toasts[0];
  if (!next) { t.hidden = true; return; }
  t.textContent = next.msg;
  t.className = `toast ${next.kind}`.trim();
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toasts.shift(); showToast(); }, toasts.length > 1 ? 2400 : 3200);
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-action], [data-close]");
  if (!el) return;
  if (el.hasAttribute("data-close")) return el.closest("dialog").close();
  switch (el.dataset.action) {
    case "title": return renderTitle();
    case "continue": return renderScene();
    case "new": return startJourney();
    case "undo": if (undo(state)) { save(); renderScene(); } return;
    case "satchel": return openSatchel();
    case "book": return openBook();
    case "sound":
      settings.sound = !settings.sound;
      sound.set(settings.sound);
      saveSettings();
      renderSoundButton();
      if (settings.sound) { sound.seal(); if (!$("#screen-scene").hidden && DANGER.has(state.current)) sound.startHeart(1.1); }
      return;
  }
});
function renderSoundButton() {
  $("#btn-sound").setAttribute("aria-pressed", String(settings.sound));
  $("#btn-sound").classList.toggle("on", settings.sound);
  $("#sound-label").textContent = settings.sound ? "Sound on" : "Sound off";
}
$("#opt-timers").addEventListener("change", e => { settings.timers = e.target.checked; saveSettings(); });
$("#opt-read").addEventListener("change", e => { settings.read = e.target.checked; saveSettings(); });
$("#btn-read").addEventListener("click", () => (reader.active ? stopReading() : startReading()));
$("#btn-slow").addEventListener("click", () => {
  settings.slow = !settings.slow;
  saveSettings();
  if (reader.active) startReading(); else paintReadButton();
});
$("#opt-oath").addEventListener("change", e => { settings.oath = e.target.checked; saveSettings(); });
for (const d of document.querySelectorAll("dialog")) {
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
}
$("#btn-forget").addEventListener("click", () => {
  if (!confirm("Erase your satchel, your book of endings and your current journey? This cannot be undone.")) return;
  state = freshState();
  save();
  earned = new Set();
  $("#dlg-book").close();
  renderTitle();
});

paintIcons();
sound.set(settings.sound);
renderSoundButton();
renderTitle();
