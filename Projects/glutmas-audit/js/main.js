// main.js: The Glutmas Audit's page. Rules live in engine.js, words in
// locations.js, story.js and collect.js.
import { createSaveSlot } from "../../../assets/js/gvb-save.js";
import * as E from "./engine.js";
import { TITLE, ARRIVAL, ROOM, SQUARE, TELEGRAMS, PITCH, TRACKS, HEARING, SUMMARY } from "./story.js";
import { ORNAMENTS, EARNED, CLUES, CAST } from "./collect.js";
import { HOTSPOTS, MAP } from "./hotspots.js";
import { ART } from "./art.js";
import { music } from "./music.js";

// Never change these two keys (#36).
const slot = createSaveSlot({ game: "glutmas-audit", key: "glutmas-audit-save", version: E.SAVE_VERSION, validate: s => s && typeof s === "object", repair: E.repair, defaults: E.freshState });
const fixSettings = s => ({ music: s?.music !== false, spots: typeof s?.spots === "boolean" ? s.spots : matchMedia("(pointer: coarse)").matches, swiped: s?.swiped === true });
const settingsSlot = createSaveSlot({ game: "glutmas-audit-settings", key: "glutmas-audit-settings", version: 1, validate: s => s && typeof s === "object", repair: fixSettings, defaults: () => fixSettings({}) });
let state = E.repair(slot.load());
const settings = fixSettings(settingsSlot.load() ?? {});
const save = () => slot.save(state);

const $ = s => document.querySelector(s);
const stage = $("#stage"), panel = $("#panel"), status = $("#status"), dlg = $("#dlg"), dlgBody = $("#dlg-body");
const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const button = (label, fn, cls = "btn") => { const b = el("button", cls, esc(label)); b.type = "button"; b.addEventListener("click", e => { e.stopPropagation(); fn(e); }); return b; };
const locArt = (l, v) => `loc_${String(l.n).padStart(2, "0")}_${l.id}_${v}`;
const face = (who, cls = "face") => `<img class="${cls}" src="art/face_${who}.webp" alt="" width="240" height="240">`;
const speech = t => { if (t[0] !== "@") return { who: null, text: t }; const i = t.indexOf(" "); return { who: t.slice(1, i), text: t.slice(i + 1) }; };
const asked = new Set();
let advance = null; // the pending "continue", so a click on the picture or Enter can call it

// ---------------------------------------------------------------- the picture
// On a phone the picture is wider than the screen and slides sideways. The
// browser's own scrolling does it, so it already knows a swipe from a tap.
let scroller = null, shown = null;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const room = () => (scroller ? scroller.scrollWidth - scroller.clientWidth : 0);
function panTo(id, smooth = true) {
  const box = typeof id === "number" ? [id, 0, 0, 0] : (HOTSPOTS[shown] ?? {})[id]; if (!box || room() < 2) return;
  scroller.scrollTo({ left: (box[0] + box[2] / 2) / 100 * scroller.scrollWidth - scroller.clientWidth / 2, behavior: smooth && !calm() ? "smooth" : "auto" });
}
function edges() {
  if (!scroller) return;
  const x = scroller.scrollLeft, r = room();
  stage.classList.toggle("more-left", x > 4); stage.classList.toggle("more-right", r - x > 4);
}
function setStage({ art, name, alt, spots = [], big = null, focus = null }) {
  closeCard();
  const same = art && art === shown, was = same && scroller ? scroller.scrollLeft : null;
  stage.className = "stage"; shown = art ?? null;
  const scene = el("div", "scene"); scroller = el("div", "scroller"); scroller.append(scene); stage.replaceChildren(scroller);
  drawScene(scene, { art, name, alt, spots, big });
  if (was !== null) scroller.scrollLeft = was; else if (focus) panTo(focus, false); else scroller.scrollLeft = room() / 2;
  let finger = false; scroller.addEventListener("touchmove", () => { finger = true; }, { passive: true });
  scroller.addEventListener("scroll", () => { edges(); if (finger && !settings.swiped) { settings.swiped = true; settingsSlot.save(settings); stage.querySelector(".swipe")?.remove(); } }, { passive: true });
  if (!settings.swiped && (spots.length || art === "01_map")) stage.append(el("p", "swipe", "Swipe to look around"));
  edges();
}
function drawScene(stage, { art, name, alt, spots, big }) {
  if (art && ART.has(art)) {
    const img = el("img", "pic"); img.src = `art/${art}.webp`; img.alt = alt ?? name; img.width = 1344; img.height = 756; stage.append(img);
  } else {
    const p = el("div", "blank", `${big ? face(big, "blank-face") : ""}<p class="blank-name">${esc(name)}</p>`); stage.append(p);
  }
  const where = HOTSPOTS[art] ?? {};
  // Small things go on top, so a goose under a sofa can still be clicked.
  for (const s of spots.filter(s => where[s.id]).sort((a, b) => where[b.id][2] * where[b.id][3] - where[a.id][2] * where[a.id][3])) {
    const [x, y, w, h] = where[s.id];
    const b = button("", e => s.go(e.currentTarget), "spot" + (s.secret ? " secret" : "") + (s.seen ? " seen" : ""));
    b.setAttribute("aria-label", s.label); b.dataset.id = s.id;
    if (!s.secret) b.dataset.label = s.label;
    if (y < 14) b.classList.add("low");
    if (x + w > 88) b.classList.add("right"); if (x < 8) b.classList.add("left");
    b.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
    stage.append(b);
  }
}
stage.addEventListener("click", () => { closeCard(); advance?.(); });

// With a mouse, what an item says appears on a card beside it, and goes when
// the mouse leaves. On a touchscreen it goes in the panel, near the thumb.
const mouse = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
let card = null;
function closeCard() { if (!card) return; clearTimeout(card.timer); card.box.remove(); card.by.classList.remove("open"); card = null; }
function openCard(by, lines, cls = "") {
  closeCard();
  const box = el("div", "card " + cls); box.setAttribute("role", "status"); box.append(...lines.map(lineEl)); stage.append(box);
  box.addEventListener("click", e => e.stopPropagation());
  // Beside the item, on whichever side has more room, and always inside the picture.
  const s = stage.getBoundingClientRect(), r = by.getBoundingClientRect(), left = r.left - s.left, right = left + r.width, gap = 8;
  const toRight = s.width - right >= left, x = toRight ? right + gap : left - gap - box.offsetWidth;
  box.style.left = Math.max(gap, Math.min(x, s.width - box.offsetWidth - gap)) + "px";
  box.style.top = Math.max(gap, Math.min(r.top - s.top + r.height / 2 - box.offsetHeight / 2, s.height - box.offsetHeight - gap)) + "px";
  by.classList.add("open"); card = { box, by, timer: 0 };
}
addEventListener("pointermove", e => {
  if (!card || e.pointerType !== "mouse") return;
  const near = [card.box, card.by].some(n => { const r = n.getBoundingClientRect(), m = 16; return e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m; });
  if (near) { clearTimeout(card.timer); card.timer = 0; } else if (!card.timer) card.timer = setTimeout(closeCard, 450);
});
panel.addEventListener("click", e => { closeCard(); if (!e.target.closest("button,a")) advance?.(); });
addEventListener("resize", edges);

function setStatus() {
  const run = state.run;
  $("#orn-count").textContent = `${state.orns.length}/36`;
  if (!run || run.phase === "arrival") { status.replaceChildren(); return; }
  const left = E.visitsLeft(run), free = ["room", "map", "square", "loc"].includes(run.phase) && run.day < 5;
  const pips = n => Array.from({ length: 10 }, (_, i) => `<i class="pip${i < n ? " on" : ""}"></i>`).join("");
  const meter = (label, raw) => { const n = Math.round(raw / 2); return `<span class="meter" role="img" aria-label="${label}: ${n} out of 10"><span>${label}</span><span class="pips">${pips(n)}</span></span>`; };
  status.innerHTML = `<span class="day"><b>${DAYS[run.day]}</b><span class="left">${free ? ` ${left === 1 ? "1 visit" : left + " visits"} left` : ""}</span></span><span class="meters">${meter("Solvency", run.sol)}${meter("Merriment", run.mer)}</span>`;
}

// ---------------------------------------------------------------- the panel
function lineEl(t) {
  const { who, text } = speech(t);
  return el("div", who ? "line said" : "line", who ? `${face(who)}<div><p class="who">${esc(CAST[who])}</p><p>${esc(text)}</p></div>` : `<p>${esc(text)}</p>`);
}
// Shows lines one at a time, keeping the last few in view, then calls done().
function say(lines, done, { last = "Continue" } = {}) {
  let i = 0;
  closeCard();
  const log = el("div", "log"); log.setAttribute("role", "log");
  const bar = el("div", "acts on"); panel.replaceChildren(log, bar); stage.classList.add("talking");
  const step = () => {
    if (i >= lines.length) { advance = null; stage.classList.remove("talking"); done(); return; }
    for (const e of log.children) e.classList.add("old");
    log.append(lineEl(lines[i++])); while (log.children.length > 3) log.firstChild.remove();
    const b = button(i < lines.length ? "Continue" : last, step, "btn go"); bar.replaceChildren(b); b.focus({ preventScroll: true });
    log.scrollTop = log.scrollHeight; keepInView();
  };
  advance = step; step();
}
function keepInView() { if (getComputedStyle(document.body).overflowY === "hidden") return; const r = panel.getBoundingClientRect(); if (r.bottom > innerHeight) panel.scrollIntoView({ block: "end", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
// Replaces only the panel's buttons, keeping whatever was last said.
function menu({ text = null, looks = [], acts = [], stack = false, note = null }) {
  advance = null; stage.classList.remove("talking");
  const parts = [];
  if (text) { const log = el("div", "log"); for (const t of [].concat(text)) log.append(lineEl(t)); parts.push(log); }
  if (note) parts.push(note);
  if (looks.length) {
    const box = el("div", "looks"); box.append(el("p", "looks-label", "Look at"));
    for (const s of looks) { const b = button(s.label, s.go, "chip" + (s.seen ? " seen" : "")); if (s.seen) b.setAttribute("aria-label", s.label + ", seen"); box.append(b); }
    parts.push(box);
  }
  const bar = el("div", "acts wake" + (stack ? " stack" : "")); for (const [label, fn, cls] of acts) bar.append(button(label, fn, cls ?? "btn")); parts.push(bar);
  panel.replaceChildren(...parts); keepInView();
}
function announce() {
  for (const n of E.takeNews()) {
    const orn = n.kind === "orn", o = orn ? ORNAMENTS.find(x => x.n === n.id) : null;
    const pic = orn ? `orn_${String(n.id).padStart(2, "0")}` : `clue_${n.id}`;
    const t = button("", () => { t.remove(); orn ? showOrnaments() : showNotebook(); }, "toast");
    t.innerHTML = `${ART.has(pic) ? `<img src="art/${pic}.webp" alt="" width="64" height="64">` : `<span class="star" aria-hidden="true"></span>`}<span><small>${orn ? "Ornament found" : "Clue found"}</small>${esc(orn ? o.name : CLUES[n.id][0])}</span>`;
    $("#toasts").append(t); while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove(); setTimeout(() => t.remove(), 6000); music.chime();
  }
  setStatus();
}
const commit = () => { save(); announce(); };

// ---------------------------------------------------------------- screens
const DRAW = { arrival: drawArrival, room: drawRoom, map: drawMap, square: drawSquare, loc: drawLoc, pitch: drawPitch, mid: drawTrack, climax: drawTrack, hearing: drawHearing, ending: drawEnding };
function render() {
  document.body.className = state.run.phase === "ending" ? "playing ended" : "playing"; $("#sheet").hidden = true; panel.hidden = false; stage.hidden = false;
  setStatus(); scrollTo(0, 0); DRAW[state.run.phase]();
}

function drawTitle() {
  document.body.className = "title"; $("#sheet").hidden = true; panel.hidden = false; stage.hidden = false; status.replaceChildren();
  setStage({ art: "00_title", name: TITLE.name, alt: "A snowbound town at dusk. A white goose in a red scarf stands on a wall, unimpressed.", focus: 39 });
  stage.append(el("div", "title-card", `<h1>${esc(TITLE.name)}</h1>`));
  const acts = []; const live = state.run && state.run.phase !== "ending";
  if (live) acts.push([`Continue ${DAYS[state.run.day]}'s audit`, () => { music.unlock(); render(); }, "btn go"]);
  acts.push([live ? "Start a new audit" : state.audits ? TITLE.again : TITLE.start, () => { music.unlock(); live ? confirmNew() : start(); }, live ? "btn" : "btn go"]);
  menu({ text: [TITLE.tag, ...(state.ends.length ? [SUMMARY.again.replace("{n}", state.ends.length)] : [])], acts });
  music.play("square_bright");
}
function start() { asked.clear(); E.newRun(state); save(); render(); }
function confirmNew() { menu({ text: "This ends the audit you're in the middle of. Ornaments, clues and endings are kept.", acts: [["Start a new audit", start, "btn go"], ["Never mind", drawTitle]] }); }

// A place with things to click. `extra` adds buttons under the list.
function explore({ art, name, alt, objects, seen, onLook, extraSpots = [], acts, text = null, big = null, focus = null }) {
  // `by` is the spot that was clicked in the picture; the list has none.
  const tell = (o, by) => (lines, done, cls) => {
    if (!by || !mouse()) { say(lines, done); return; }
    seen.add(o.id); by.classList.add("seen"); openCard(by, lines, cls); draw(null);
  };
  const spots = objects.map(o => ({ id: o[0], label: o[1], seen: seen.has(o[0]), go: by => { panTo(o[0]); onLook(o, tell({ id: o[0] }, by), by); } }));
  const extras = extraSpots.map(s => ({ ...s, go: by => s.go(tell(s, by)) }));
  let listed = !mouse();
  const draw = words => {
    const n = objects.filter(o => seen.has(o[0])).length, note = listed ? null : el("p", "tally-line", n === objects.length ? "You've looked at everything here." : `Click things in the picture. ${n} of ${objects.length} looked at.`);
    menu({ text: words, note, looks: listed ? spots.map(s => ({ ...s, seen: seen.has(s.id), go: () => s.go(null) })) : [], acts: listed ? acts : [...acts, ["List what's here", () => { listed = true; draw(null); }, "btn quiet"]] });
  };
  setStage({ art, name, alt, big, focus, spots: [...spots, ...extras] });
  if (seen.size === 0) { stage.classList.add("hinting"); setTimeout(() => stage.classList.remove("hinting"), 2600); }
  draw(text);
}

function drawArrival() {
  music.play("square_bright");
  const seen = new Set();
  const show = text => explore({ art: "02_arrival", name: "The road into Nether Wobbling", alt: "A traveler in a green coat, seen from behind, faces a snowy street. A goose blocks the way.", objects: ARRIVAL.objects, seen, text,
    onLook: (o, tell) => { seen.add(o[0]); tell(o[2], () => show(null)); }, acts: [[ARRIVAL.leave, () => { E.go(state, "room"); commit(); render(); }, "btn go"]] });
  setStage({ art: "02_arrival", name: "The road into Nether Wobbling", focus: "goose" });
  say(ARRIVAL.lines, () => show(null));
}

let roomSeen = { day: 0, set: new Set() }, greeted = false;
function drawRoom() {
  const run = state.run; music.play("pub");
  if (roomSeen.day !== run.day) roomSeen = { day: run.day, set: new Set() };
  const seen = roomSeen.set;
  const show = text => {
    const acts = run.day === 5 ? [["Go to the hearing", () => { E.toHearing(state); commit(); render(); }, "btn go"]]
      : [["Go out", () => { E.go(state, "map"); commit(); render(); }, "btn go"], [ROOM.bed.label, inBed]];
    explore({ art: "03_your_room", name: ROOM.name, alt: "An attic bedroom. A green coat with a missing button hangs on the wall.", objects: [["coat", "Your coat", null], ...ROOM.objects], seen, acts,
      text: text ?? (run.telegrams.includes(run.day) ? "Your room over the pub." : "The telegraph is chattering."),
      onLook: (o, tell, by) => {
        seen.add(o[0]);
        if (o[0] === "coat") { const t = E.lookCoat(state); commit(); (t.length > 3 ? say : tell)(t, () => show("Your room over the pub.")); return; }
        if (o[0] === "telegraph") { E.readTelegram(state); commit(); if (by && mouse()) tell(TELEGRAMS[run.day], null, "wire"); else telegram(o[2], () => show("Your room over the pub.")); return; }
        if (o[0] === "shelf") { state.orns.length ? showOrnaments() : tell(o[2], () => show("Your room over the pub.")); return; }
        tell(o[2], () => show("Your room over the pub."));
      } });
  };
  if (run.day === 1 && !run.visits.length && !greeted) { greeted = true; setStage({ art: "03_your_room", name: ROOM.name }); say(ROOM.first, () => show(null)); } else show(null);
}
function inBed() { say(ROOM.bed.lines, () => { E.stayInBed(state); commit(); render(); }); }
function telegram(lines, done) {
  advance = done; const t = el("div", "telegram", `<p class="tg-head">Ministry of Reasonable Expectations</p>${TELEGRAMS[state.run.day].map(x => `<p>${esc(x)}</p>`).join("")}`);
  const bar = el("div", "acts"); const b = button("Fold it away", done, "btn go"); bar.append(b); panel.replaceChildren(t, bar); b.focus({ preventScroll: true }); keepInView();
}

const SHORT = { pub: "The pub", exchange: "Pudding Exchange", candleworks: "Wick & Daughters", mistletoe: "Mistletoe Brokerage", bank: "Button Bank", enough: "Enough", sleighs: "Honest Odd's", returns: "Returns", planning: "Forward Planning", toyworks: "Toyworks", baths: "Thermal Baths", common: "Goose Common", square: "Town square" };
function drawMap() {
  const run = state.run; music.play("square_" + E.mood(run)); stage.className = "stage map"; stage.replaceChildren();
  setStage({ art: "01_map", name: "Nether Wobbling" }); stage.classList.add("map"); const scene = stage.querySelector(".scene");
  const go = id => { if (id === "square") E.go(state, "square"); else if (!E.visit(state, id)) return; asked.clear(); commit(); render(); };
  const items = Object.keys(MAP).map(id => ({ id, short: SHORT[id], label: id === "square" ? "Town square" : E.LOC[id].name, done: id !== "square" && E.visited(run, id), fresh: id !== "square" && !state.places.includes(id) }));
  for (const it of items) {
    const [x, y, w, h] = MAP[it.id], b = button("", () => go(it.id), "pin" + (it.done ? " done" : "") + (it.fresh ? " fresh" : ""));
    b.innerHTML = `<span>${esc(it.short)}</span>`; b.setAttribute("aria-label", it.label); b.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`; b.disabled = it.done; b.dataset.id = it.id; scene.append(b);
  }
  const left = E.visitsLeft(run);
  menu({ text: left === 1 ? "One visit left today. Wherever you go, you won't be going somewhere else." : "Two visits today. Where to first?", acts: [["Back to your room", () => { E.go(state, "room"); commit(); render(); }]] });
}

function drawSquare() {
  const m = E.mood(state.run), S = SQUARE[m], seen = new Set(); music.play("square_" + m);
  const show = text => explore({ art: "04_square_" + m, name: "The town square", alt: "The town square of Nether Wobbling under snow, with its great tree.", objects: S.objects, seen, text, onLook: (o, tell) => { seen.add(o[0]); tell(o[2], () => show(null)); }, acts: [["Back to the map", () => { E.go(state, "map"); commit(); render(); }, "btn go"]] });
  show(S.intro);
}

function drawLoc() {
  const run = state.run, L = E.LOC[run.loc], cur = E.currentVisit(run), V = L[cur.v], who = CAST[L.keeper]; music.play(L.id);
  const art = locArt(L, cur.v), alt = `${L.name}. ${who} is here.`;
  const out = () => menu({ acts: [["Leave", () => { E.leave(state); commit(); render(); }, "btn go"]], text: "That's all you can do here today." });
  const talk = () => { panTo("keeper"); menu({ text: `@${L.keeper} ${asked.size ? "Anything else?" : "Go on, then. Ask."}`, stack: true,
    acts: [...V.asks.map(([q, a], i) => [q, () => { asked.add(i); say(a, talk); }, "btn ask" + (asked.has(i) ? " seen" : "")]), ["Look around", () => show(null)]] }); };
  const wrap = () => menu({ text: V.choice[0], stack: true, acts: [...V.choice[1].map((o, i) => [o[0], () => { E.choose(state, i); commit(); say(o[3], out); }, "btn ask"]), ["Wait, keep looking", () => show(null), "btn quiet"]] });
  const goose = { id: "goose", label: "Something white", secret: true, go: tell => { const g = E.findGoose(state); commit(); tell([L.goose, g.first ? `You've found Dividend in ${g.count} of 12 places.` : "She's still there. She was always going to be."], () => show(null)); } };
  const keeper = { id: "keeper", label: `Talk to ${who}`, go: talk };
  const show = text => explore({ art, name: L.name, alt, big: L.keeper, focus: "keeper", objects: V.objects, seen: new Set(run.clicked), text, extraSpots: [keeper, goose],
    onLook: (o, tell) => { E.look(state, o[0]); commit(); tell(o[2], () => show(null)); }, acts: [[`Talk to ${who}`, talk], ["Finish up here", wrap, "btn go"]] });
  if (cur.pick !== null) { setStage({ art, name: L.name, alt, big: L.keeper, focus: "keeper" }); out(); }
  else if (run.clicked.length) show(null);
  else { setStage({ art, name: L.name, alt, big: L.keeper, focus: "keeper" }); say(V.intro, () => show(null)); }
}

function drawPitch() {
  music.play("pub"); setStage({ art: "loc_01_pub_after", name: PITCH.name, alt: "The pub, full." });
  const heard = new Set();
  const pick = () => {
    menu({ text: "Six people, six explanations. Hear them out, then choose one.", acts: [] });
    const grid = el("div", "allies");
    for (const [k, a] of Object.entries(PITCH.allies)) {
      const b = button("", () => { heard.add(k); say(a.lines, () => menu({ text: a.lines.filter(t => t.startsWith("@" + a.who)).at(-1), acts: [[a.button, () => join(k, a), "btn go"], ["Hear someone else", pick]] })); }, "ally" + (heard.has(k) ? " seen" : ""));
      b.dataset.ally = k; b.innerHTML = `${face(a.who)}<b>${esc(CAST[a.who])}</b><i>${esc(a.slogan)}</i>`; grid.append(b);
    }
    panel.append(grid); keepInView();
  };
  const join = (k, a) => say([...a.join, ...PITCH.after], () => { E.pickAlly(state, k); commit(); render(); });
  say(PITCH.intro, pick);
}

function drawTrack() {
  const run = state.run, T = TRACKS[run.ally], S = T[run.phase], n = E.ALLIES.indexOf(run.ally) + 1; music.play("ally_" + run.ally);
  const base = { art: `track_${n}_${run.ally}_${run.phase === "mid" ? "midpoint" : "climax"}`, name: S.title, big: PITCH.allies[run.ally].who };
  const out = () => menu({ text: "It's late. There's nothing more to be done tonight.", acts: [["Go to bed", () => { E.leave(state); commit(); render(); }, "btn go"]] });
  const act = () => menu({ text: S.choice[0], stack: true, acts: [...S.choice[1].map((o, i) => [o[0], () => { E.choose(state, i); commit(); say(o[3], out); }, "btn ask"]), ["Wait, keep looking", () => show(), "btn quiet"]] });
  const show = () => explore({ ...base, objects: S.objects, seen: new Set(run.clicked), onLook: (o, tell) => { E.look(state, o[0]); commit(); tell(o[2], show); }, acts: [["Step in", act, "btn go"]] });
  setStage(base);
  if (run.picks[run.phase] !== undefined) out(); else if (run.clicked.length) show(); else say(S.lines, show);
}

function drawHearing() {
  const run = state.run; music.play("hearing"); setStage({ art: "05_hearing", name: HEARING.title, alt: "The council chamber. All six of them sit in a row behind the ledger." });
  const f = E.findings(run), lines = [...HEARING.lines, ...(f.length ? f.flatMap(l => [l.finding, l.rebuttal]) : HEARING.noFindings), ...HEARING.beforeRuling, ...TRACKS[run.ally].plea];
  const decide = r => () => { E.rule(state, r); commit(); render(); };
  say(lines, () => menu({ text: "The stamp is in your hand. It's heavier than it looks.", acts: [[HEARING.endorse, decide("endorse"), "btn go"], [HEARING.dissent, decide("dissent"), "btn go"], ...(E.canThird(state) ? [[HEARING.third, decide("third"), "btn quiet"]] : [])] }));
}

function drawEnding() {
  const run = state.run, e = E.endingOf(run), third = run.ruling === "third", n = String(e.n).padStart(2, "0");
  music.play(third ? "secret_ending" : run.ruling === "endorse" ? "ally_" + run.ally : "square_bright");
  const art = [...ART].find(a => a.startsWith(`end_${n}_`));
  setStage({ art, name: e.title, big: third ? "goose" : PITCH.allies[run.ally].who, alt: e.title });
  panel.hidden = true; advance = null;
  const been = E.findings(run), missed = E.missedPlaces(run), sheet = $("#sheet"); sheet.hidden = false;
  sheet.innerHTML = `<p class="ruling">${esc(e.ruling)}</p><h1>${esc(e.title)}</h1><div class="story"></div><p class="epitaph">${esc(e.epitaph)}</p>
    <section><h2>${esc(SUMMARY.missed)}</h2><p>${esc(SUMMARY.missedIntro)}</p><ul>${missed.map(l => `<li>${esc(l.missed)}</li>`).join("")}</ul></section>
    <section><h2>${esc(SUMMARY.visited)}</h2>${been.length ? `<ul>${been.map(l => `<li><b>${esc(l.name)}.</b> ${esc(l.finding)}</li>`).join("")}</ul>` : `<p>${esc(HEARING.noFindings[0])}</p>`}</section>
    <p class="tally">${esc(SUMMARY.again.replace("{n}", state.ends.length))} You have ${state.orns.length} of 36 ornaments and ${state.clues.length} of 6 clues.</p>`;
  for (const t of e.lines) sheet.querySelector(".story").append(lineEl(t));
  const bar = el("div", "acts"); bar.append(button(TITLE.again, start, "btn go"), button("See your ornaments", showOrnaments), button("Title page", drawTitle)); sheet.append(bar);
}

// ---------------------------------------------------------------- the drawers
// The phone's one menu button. Desktop shows these as links along the top.
const canFill = () => !!document.documentElement.requestFullscreen && !matchMedia("(display-mode: standalone)").matches;
function showMenu() {
  const row = (act, label, note = "") => `<button type="button" class="menu-row" data-do="${act}"><span>${label}</span><small>${note}</small></button>`;
  open(`<h2 id="dlg-title">Menu</h2><div class="menu" data-menu>${row("notebook", "Notebook", `${state.clues.length} of 6 clues`)}${row("ornaments", "Ornaments", `${state.orns.length} of 36`)}${row("spots", "Mark things to tap", settings.spots ? "On" : "Off")}${row("music", "Music", settings.music ? "On" : "Off")}${canFill() ? row("full", "Full screen", document.fullscreenElement ? "On" : "Off") : ""}${row("title", "Title page")}<a class="menu-row" href="../../"><span>Leave for the board</span></a></div>`);
}
function open(html) { dlgBody.innerHTML = html; if (!dlg.open) dlg.showModal(); dlgBody.scrollTop = 0; }
const WHERE = n => n <= 12 ? `Somewhere in ${E.LOC_IDS.map(i => E.LOC[i]).find(l => l.orn === n).name}.` : n <= 30 ? `With an ally: ${TRACKS[E.ALLIES[Math.floor((n - 13) / 3)]].name}.` : n === 33 ? "Waste some time." : n === 36 ? "You'll know." : EARNED[n];
function showOrnaments() {
  const have = new Set(state.orns);
  open(`<h2 id="dlg-title">Ornaments <small>${have.size} of 36</small></h2><p>All hideous. They stay with you from one audit to the next.</p><ul class="orns">${ORNAMENTS.map(o => {
    const pic = `orn_${String(o.n).padStart(2, "0")}`, img = ART.has(pic) ? `<img src="art/${pic}.webp" alt="" width="120" height="120" loading="lazy">` : `<span class="star" aria-hidden="true"></span>`;
    return have.has(o.n) ? `<li>${img}<div><h3>${esc(o.name)}</h3><p>${esc(o.joke)}</p><p class="fact">${esc(o.fact)}</p></div></li>` : `<li class="none"><span class="hole" aria-hidden="true"></span><div><h3>Not found yet</h3><p>${esc(WHERE(o.n))}</p></div></li>`;
  }).join("")}</ul>`);
}
function showNotebook() {
  const run = state.run, f = run ? E.findings(run) : [];
  open(`<h2 id="dlg-title">Notebook</h2>
    <h3>This audit</h3>${f.length ? `<ul>${f.map(l => `<li><b>${esc(l.name)}.</b> ${esc(l.finding)}</li>`).join("")}</ul>` : "<p>Nothing yet. There's a drawing of a goose.</p>"}
    <h3>The missing button <small>${state.clues.length} of 6 clues</small></h3>${state.clues.length ? `<ul>${state.clues.map(c => `<li><b>${esc(CLUES[c][0])}.</b> ${esc(CLUES[c][1])}</li>`).join("")}</ul>` : "<p>The books are out by one button. Each ally's side of the story may hold a clue, and clues carry over between audits.</p>"}
    <h3>Dividend</h3><p>Found in ${state.geese.length} of 12 places.</p>
    <h3>Endings</h3><p>${state.ends.length} of 13 seen.</p>`);
}

function applySettings() {
  document.documentElement.classList.toggle("spots", settings.spots);
  const m = $("#music-btn"), s = $("#spots-btn");
  m.setAttribute("aria-pressed", settings.music); m.querySelector(".label").textContent = settings.music ? "Music on" : "Music off";
  s.setAttribute("aria-pressed", settings.spots); music.setEnabled(settings.music); settingsSlot.save(settings);
  if (dlg.open && dlg.querySelector("[data-menu]")) showMenu();
}
document.addEventListener("click", e => {
  music.unlock(); const a = e.target.closest("[data-do]")?.dataset.do; if (!a) return;
  if (a === "menu") showMenu();
  if (a === "full") (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}).then(() => { if (dlg.open) showMenu(); });
  if (a === "title") { dlg.close(); drawTitle(); }
  if (a === "ornaments") showOrnaments();
  if (a === "notebook") showNotebook();
  if (a === "music") { settings.music = !settings.music; applySettings(); }
  if (a === "spots") { settings.spots = !settings.spots; applySettings(); }
});
dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
// A phone in a pocket shouldn't keep playing the waltz.
document.addEventListener("visibilitychange", () => music.pause(document.hidden));
document.addEventListener("keydown", e => { if (e.key === "Escape") closeCard(); if ((e.key === " " || e.key === "Enter") && advance && !dlg.open && !e.target.closest("button,a")) { e.preventDefault(); advance(); } });
applySettings(); setStatus(); drawTitle();
