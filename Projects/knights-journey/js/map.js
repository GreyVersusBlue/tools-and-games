// map.js — the teacher map: the whole story as columns of scene cards, one
// column per chapter letter, with the choices drawn between them. Reads the
// same generated story.js the game plays, so it can never disagree with it.

import { STORY } from "./story.js";
import { ART } from "./art.js";
import { shortestRoutes, chapterOf } from "./graph.js";

const $ = s => document.querySelector(s);
const S = STORY.scenes;
const IDS = Object.keys(S);
const PROPS = new Map(STORY.props.map(p => [p.id, p]));
const routes = shortestRoutes(STORY);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------- columns ----------
const CHAPTERS = ["START", "B", "C", "D", "E", "F", "G", "H", "S"];
const NAMES = { START: "Start", B: "Chapter B", C: "Chapter C", D: "Chapter D", E: "Chapter E", F: "Chapter F", G: "Chapter G", H: "Chapter H", S: "Secret chapter" };
const num = id => (id === "START" ? 0 : Number(id.slice(1)));

const cols = $("#cols");
for (const ch of CHAPTERS) {
  const col = document.createElement("section");
  col.className = "col";
  col.innerHTML = `<h2>${NAMES[ch]}</h2>`;
  for (const id of IDS.filter(i => chapterOf(i) === ch).sort((a, b) => num(a) - num(b))) {
    const s = S[id];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "card" + (s.ending ? " is-end" : "") + (s.prop ? " has-prop" : "");
    card.dataset.id = id;
    const thumb = ART.has(`scenes/${id}`) ? `<img src="art/thumbs/${id}.webp" alt="" loading="lazy" width="320" height="180">` : `<span class="noimg"></span>`;
    card.innerHTML = `${thumb}<span class="cap"><b>${id}</b> ${esc(s.title)}</span>` +
      (s.ending ? `<span class="end-tag">${esc(s.ending)}</span>` : "");
    card.setAttribute("aria-label", `${id}, ${s.title}${s.ending ? ", ending: " + s.ending : ""}`);
    col.append(card);
  }
  cols.append(col);
}

// ---------- edges ----------
const svg = $("#edges");
const edges = [];
for (const id of IDS) for (const c of S[id].choices ?? []) edges.push({ from: id, to: c.to, secret: Boolean(c.requires) });
const isBack = e => CHAPTERS.indexOf(chapterOf(e.to)) <= CHAPTERS.indexOf(chapterOf(e.from));

function drawEdges() {
  document.documentElement.style.setProperty("--top-h", `${$(".top").offsetHeight}px`);
  const box = $("#map").getBoundingClientRect();
  const sx = $("#map").scrollLeft, sy = $("#map").scrollTop;
  svg.setAttribute("width", cols.scrollWidth);
  svg.setAttribute("height", cols.scrollHeight);
  const at = id => {
    const r = document.querySelector(`.card[data-id="${id}"]`).getBoundingClientRect();
    return { l: r.left - box.left + sx, r: r.right - box.left + sx, y: r.top - box.top + sy + r.height / 2 };
  };
  svg.innerHTML = `<defs>
    <marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="context-stroke"/></marker></defs>`;
  for (const e of edges) {
    const a = at(e.from), b = at(e.to);
    let d;
    if (isBack(e)) {
      // loop back: leave right, swing out, come into the target's left side
      const dx = Math.max(60, (a.r - b.l) / 3);
      d = `M${a.r},${a.y} C${a.r + dx},${a.y} ${b.l - dx},${b.y} ${b.l},${b.y}`;
    } else {
      const mid = (a.r + b.l) / 2;
      d = `M${a.r},${a.y} C${mid},${a.y} ${mid},${b.y} ${b.l},${b.y}`;
    }
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    p.setAttribute("class", e.secret ? "edge secret" : isBack(e) ? "edge back" : "edge");
    p.setAttribute("marker-end", "url(#ah)");
    p.dataset.from = e.from;
    p.dataset.to = e.to;
    svg.append(p);
  }
  applySelection();
}

// ---------- selection ----------
let selected = null;
function applySelection() {
  const route = selected ? new Set(routes[selected]?.path ?? []) : null;
  document.body.classList.toggle("has-sel", Boolean(selected));
  for (const c of document.querySelectorAll(".card")) {
    const id = c.dataset.id;
    c.classList.toggle("sel", id === selected);
    c.classList.toggle("on-route", Boolean(route?.has(id)) && id !== selected);
  }
  for (const p of svg.querySelectorAll(".edge")) {
    const { from, to } = p.dataset;
    const onRoute = route && route.has(from) && route.has(to) && routes[selected].path.indexOf(to) === routes[selected].path.indexOf(from) + 1;
    p.classList.toggle("out", from === selected);
    p.classList.toggle("in", to === selected && !onRoute);
    p.classList.toggle("route", Boolean(onRoute));
  }
}

function select(id, { scroll = false } = {}) {
  selected = id;
  applySelection();
  const s = S[id];
  const r = routes[id];
  const prop = s.prop ? PROPS.get(s.prop) : null;
  const parents = IDS.filter(p => (S[p].choices ?? []).some(c => c.to === id));
  $("#panel-body").innerHTML = `
    <p class="p-id">${id}${s.ending ? " · Ending" : ""}</p>
    <h2>${esc(s.title)}</h2>
    ${s.ending ? `<p class="p-ending">${esc(s.ending)}</p>` : ""}
    ${ART.has(`scenes/${id}`) ? `<img class="p-art" src="art/scenes/${id}.webp" alt="">` : ""}
    <div class="p-route"><b>Shortest route${r ? ` (${r.path.length - 1} choices)` : ""}:</b>
      ${r ? r.path.map(n => `<button type="button" class="chip" data-go="${n}">${n}</button>`).join(" → ") : "not reachable"}</div>
    <p class="p-meta"><b>Reached from:</b> ${parents.length ? parents.map(n => `<button type="button" class="chip" data-go="${n}">${n}</button>`).join(" ") : "the beginning"}</p>
    ${prop ? `<p class="p-meta"><b>Prop here:</b> ${esc(prop.name)}: <i>${esc(prop.line)}</i></p>` : ""}
    <div class="p-text">${s.text.map(t => `<p>${esc(t)}</p>`).join("")}</div>
    ${s.choices ? `<p class="p-prompt">${esc(s.prompt ?? "What will you do?")}</p>
      <ol class="p-choices">${s.choices.map(c => `<li>${c.requires ? `<b class="p-secret">Secret, needs: ${c.requires.map(r => esc(PROPS.get(r)?.name ?? r)).join(", ")}.</b> ` : ""}${esc(c.text)} <button type="button" class="chip" data-go="${c.to}">→ ${c.to}</button></li>`).join("")}</ol>` : ""}`;
  $("#panel").hidden = false;
  $("#panel").scrollTop = 0;
  if (scroll) document.querySelector(`.card[data-id="${id}"]`).scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
}

document.addEventListener("click", e => {
  const card = e.target.closest(".card");
  if (card) return select(card.dataset.id);
  const go = e.target.closest("[data-go]");
  if (go) { $("#dlg-endings").open && $("#dlg-endings").close(); return select(go.dataset.go, { scroll: true }); }
  if (e.target.closest("[data-close]")) return e.target.closest("dialog").close();
});
$("#panel-close").addEventListener("click", () => { $("#panel").hidden = true; selected = null; applySelection(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#panel").hidden) $("#panel-close").click(); });

// ---------- endings list ----------
const endings = IDS.filter(id => S[id].ending).sort((a, b) => routes[a].path.length - routes[b].path.length || a.localeCompare(b, "en", { numeric: true }));
$("#btn-endings").textContent = `Endings (${endings.length})`;
$("#endings-list").innerHTML = endings.map(id =>
  `<li><button type="button" class="end-row" data-go="${id}"><b>${esc(S[id].ending)}</b><span>${id} · ${routes[id].path.length - 1} choices</span></button></li>`).join("");
$("#btn-endings").addEventListener("click", () => $("#dlg-endings").showModal());
$("#dlg-endings").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ---------- options ----------
$("#opt-pics").addEventListener("change", e => { document.body.classList.toggle("no-pics", !e.target.checked); requestAnimationFrame(drawEdges); });
$("#btn-print").addEventListener("click", () => window.print());
window.addEventListener("beforeprint", () => { document.body.classList.add("printing"); drawEdges(); });
window.addEventListener("afterprint", () => { document.body.classList.remove("printing"); drawEdges(); });

let raf = 0;
window.addEventListener("resize", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(drawEdges); });
for (const img of document.querySelectorAll(".card img")) img.addEventListener("load", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(drawEdges); });
drawEdges();
