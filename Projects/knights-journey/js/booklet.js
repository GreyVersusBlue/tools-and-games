// booklet.js — the whole story as a printable gamebook: numbered sections,
// "turn to" choices, a satchel page to tick props on and a book of endings at
// the back. Built from story.js on load, so it never goes stale. Teacher
// resource: linked from the teacher map, not from the game.

import { STORY } from "./story.js";
import { ART } from "./art.js";
import { endingIds } from "./engine.js";
import { openlyReachable } from "./graph.js";
import { numbering } from "./booklet-numbers.js";

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const S = STORY.scenes;
const { byId, byNumber } = numbering(STORY);
const OPEN = openlyReachable(STORY);
const propById = new Map(STORY.props.map(p => [p.id, p]));
// the satchel page lists only props found on the open roads; the secret
// chapter's keepsake is announced in its own section
const PUBLIC_PROPS = STORY.props.filter(p => OPEN.has(p.scene)).sort((a, b) => byId[a.scene] - byId[b.scene]);
const ENDINGS = endingIds(STORY).filter(id => OPEN.has(id));

function front() {
  const title = ART.has("ui/title") ? `<img class="title-art" src="art/ui/title.webp" alt="">` : "";
  return `<section class="front">
    ${title}
    <h1>Knight's Journey</h1>
    <p class="sub">A choose-your-own-adventure at Blackthorn Castle</p>
    <div class="how">
      <h2>How to read this book</h2>
      <p>Do not read this book from front to back. Start at <b>section 1</b>. At the end of each section you choose what to do next, and the book tells you which section to turn to. Each choice leads somewhere different.</p>
      <p>Along the way you will find <b>props</b>. When a section says you found one, tick it on your <b>Satchel</b> page. Some secrets can only be opened by someone carrying the right things.</p>
      <p>There are <b>${ENDINGS.length} endings</b> to find, and some say one more that is secret. When you reach an ending, tick it in your <b>Book of Endings</b> at the back, then start again at section 1 and try a different road.</p>
    </div>
  </section>
  <section class="checklist satchel">
    <h2>Your Satchel</h2>
    <p class="sub">Tick each prop when you find it.</p>
    <ul>${PUBLIC_PROPS.map(p => `<li><span class="box"></span><b>${esc(p.name)}</b></li>`).join("")}</ul>
  </section>`;
}

function section(id) {
  const n = byId[id];
  const s = S[id];
  const pics = $("#opt-pics").checked && ART.has(`scenes/${id}`);
  const prop = s.prop ? propById.get(s.prop) : null;
  const choices = (s.choices ?? []).map(c => {
    const gate = c.requires
      ? `<span class="gate">Only if you have ticked ${c.requires.map(r => `<b>${esc(propById.get(r).name)}</b>`).join(", ").replace(/, ([^,]*)$/, " and $1")} on your Satchel page:</span> `
      : "";
    return `<li>${gate}${esc(c.text)} <span class="turn">turn to <b>${byId[c.to]}</b></span></li>`;
  }).join("");
  return `<section class="sec${s.ending ? " end" : ""}" id="s${n}" data-id="${id}">
    <h2><span class="num">${n}</span><span class="t">${esc(s.title)}</span></h2>
    ${pics ? `<img class="pic" src="art/scenes/${id}.webp" alt="" decoding="async">` : ""}
    ${s.text.map(p => `<p>${esc(p)}</p>`).join("")}
    ${prop ? `<p class="found"><span class="box"></span>You found <b>${esc(prop.name)}</b>. ${OPEN.has(id) ? "Tick it on your Satchel page." : "Keep it safe."}</p>` : ""}
    ${s.ending
      ? `<p class="the-end">The End<br><b>${esc(s.ending)}</b></p><p class="after">${OPEN.has(id) ? "Tick this ending in your Book of Endings, then" : "You found the secret ending! Write it in the last line of your Book of Endings, then"} turn back to section 1 and try a different road.</p>`
      : `<p class="prompt">${esc(s.prompt ?? "What will you do?")}</p><ul class="choices">${choices}</ul>`}
  </section>`;
}

function back() {
  return `<section class="checklist endings">
    <h2>Book of Endings</h2>
    <p class="sub">Tick each ending when you reach it.</p>
    <ul>${ENDINGS.map(id => `<li><span class="box"></span><b>${esc(S[id].ending)}</b></li>`).join("")}
      <li class="secret"><span class="box"></span><span class="blank"></span> <i>(a secret ending)</i></li></ul>
  </section>`;
}

function render() {
  document.body.classList.toggle("large", $("#opt-large").checked);
  $("#book").innerHTML = front() + `<div class="sections">${byNumber.slice(1).map(section).join("")}</div>` + back();
  const words = Object.values(S).reduce((a, s) => a + s.text.join(" ").split(/\s+/).length, 0);
  $("#stats").textContent = `${byNumber.length - 1} sections, ${ENDINGS.length} endings, about ${Math.round(words / 1000)},000 words. Pictures add ${[...ART].filter(k => k.startsWith("scenes/")).length} images; turn them off to save ink.`;
}

$("#opt-pics").addEventListener("change", render);
$("#opt-large").addEventListener("change", render);
$("#print").addEventListener("click", () => window.print());
render();
