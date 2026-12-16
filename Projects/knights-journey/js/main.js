// main.js — the page. Rules live in engine.js; words live in story.js; the
// list of finished pictures lives in art.js. Until a picture exists, its slot
// shows a drawn placeholder, so the game is whole with no art at all.

import { createSaveSlot } from "../../../assets/js/gvb-save.js";
import { STORY } from "./story.js";
import { ART } from "./art.js";
import { SAVE_VERSION, freshState, repair, begin, choose, undo, endingIds, journey, retake } from "./engine.js";

const $ = sel => document.querySelector(sel);
const ENDINGS = endingIds(STORY);
const PROPS = STORY.props;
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
  $("#prop-count").textContent = `${state.props.length}/${PROPS.length}`;
  $("#ending-count").textContent = `${state.endings.length}/${ENDINGS.length}`;
}

function renderTitle() {
  paintArt($(".art-title"), "ui/title", "Blackthorn Castle", "castle");
  $("#title-endings").textContent = ENDINGS.length;
  $("#title-props").textContent = PROPS.length;
  const midJourney = state.current && !STORY.scenes[state.current].ending;
  $("#btn-continue").hidden = !midJourney;
  $("#btn-new").classList.toggle("primary", !midJourney);
  $("#btn-new").textContent = state.seen.length ? "Begin a new journey" : "Begin your journey";
  show("screen-title");
  renderCounts();
}

function renderScene(news = {}, { focus = true } = {}) {
  const id = state.current;
  const scene = STORY.scenes[id];
  const tint = pathOf(state);
  paintArt($("#scene-art"), `scenes/${id}`, scene.title, tint);

  const step = state.path.length;
  $("#scene-eyebrow").textContent = scene.ending ? "An ending" : id === STORY.start ? "The beginning" : `Chapter ${step}`;
  $("#scene-title").textContent = scene.title;
  $("#scene-text").innerHTML = scene.text.map(p => `<p>${escapeHtml(p)}</p>`).join("");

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
        You have found ${state.endings.length} of ${ENDINGS.length} endings (this is number ${n}).</p>`;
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
    scene.choices.forEach((c, i) => {
      const b = button(c.text, "choice", () => pick(i));
      choices.append(b);
    });
  }
  $("#btn-undo").hidden = state.path.length < 2;
  $("#scene-steps").textContent = `${state.seen.length} of ${Object.keys(STORY.scenes).length} scenes discovered`;
  show("screen-scene");
  renderCounts();
  if (news.prop) toast(`Added to your satchel: ${news.prop.name}`);
  else if (news.ending) toast(`New ending: ${scene.ending}`);
  if (focus) $("#scene-title").focus({ preventScroll: true });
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
      ${roads.length ? `You passed <b>${roads.length}</b> road${roads.length === 1 ? "" : "s"} you didn't take${unexplored ? `, and <b>${unexplored}</b> ${unexplored === 1 ? "is" : "are"} still a mystery` : ""}. Pick one to go back and take it.` : ""}</p>
    <ol class="j-steps"></ol>`;
  const list = box.querySelector(".j-steps");
  for (const s of steps) {
    const scene = STORY.scenes[s.id];
    const li = document.createElement("li");
    li.className = "j-step" + (scene.ending ? " j-last" : "");
    const art = ART.has(`scenes/${s.id}`) ? `<img src="art/thumbs/${s.id}.webp" alt="" loading="lazy" decoding="async">` : `<span class="j-noart"></span>`;
    const chose = s.taken >= 0 ? `<p class="j-chose">You chose: <i>${escapeHtml(scene.choices[s.taken].text)}</i></p>` : "";
    li.innerHTML = `<div class="j-node"><span class="j-thumb">${art}</span>
        <div><p class="j-title">${escapeHtml(scene.title)}</p>${chose}</div></div>`;
    if (s.others.length) {
      const ul = document.createElement("ul");
      ul.className = "j-others";
      for (const o of s.others) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "j-road" + (o.seen ? " seen" : "");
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
  const news = begin(state, STORY);
  save();
  renderScene(news);
}
function pick(i) {
  const news = choose(state, STORY, i);
  save();
  renderScene(news);
}

function openSatchel() {
  const grid = $("#satchel-grid");
  grid.replaceChildren();
  const tint = pathOf(state);
  for (const p of PROPS) {
    const have = state.props.includes(p.id);
    const li = document.createElement("li");
    li.className = have ? "have" : "missing";
    li.innerHTML = have
      ? `<figure class="prop-art"></figure><p class="p-name">${escapeHtml(p.name)}</p><p class="p-line">${escapeHtml(p.line)}</p>`
      : `<figure class="prop-art unknown"><span>?</span></figure><p class="p-name">Not found yet</p>`;
    if (have) paintArt(li.querySelector(".prop-art"), `props/${p.id}`, p.name, tint);
    grid.append(li);
  }
  $("#satchel-sub").textContent = state.props.length
    ? `${state.props.length} of ${PROPS.length} props found. Different paths hide different things.`
    : `Empty for now. Props are hidden along every path; keep your eyes open.`;
  $("#dlg-satchel").showModal();
}

function openBook() {
  const grid = $("#book-grid");
  grid.replaceChildren();
  for (const id of ENDINGS) {
    const have = state.endings.includes(id);
    const li = document.createElement("li");
    li.className = have ? "have" : "missing";
    li.innerHTML = have
      ? `<span class="e-name">${escapeHtml(STORY.scenes[id].ending)}</span><span class="e-scene">${escapeHtml(STORY.scenes[id].title)}</span>`
      : `<span class="e-name">? ? ?</span><span class="e-scene">Not found yet</span>`;
    grid.append(li);
  }
  $("#book-sub").textContent = `${state.endings.length} of ${ENDINGS.length} endings found.`;
  $("#dlg-book").showModal();
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3200);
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
  }
});
for (const d of document.querySelectorAll("dialog")) {
  d.addEventListener("click", e => { if (e.target === d) d.close(); });
}
$("#btn-forget").addEventListener("click", () => {
  if (!confirm("Erase your satchel, your book of endings and your current journey? This cannot be undone.")) return;
  state = freshState();
  save();
  $("#dlg-book").close();
  renderTitle();
});

paintIcons();
renderTitle();
