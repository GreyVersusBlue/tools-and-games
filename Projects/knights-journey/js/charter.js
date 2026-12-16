// charter.js — a printable certificate built from the player's own save.
// It only reads the journey; the name typed here goes in the settings slot.

import { createSaveSlot } from "../../../assets/js/gvb-save.js";
import { STORY } from "./story.js";
import { SAVE_VERSION, freshState, repair, endingIds } from "./engine.js";
import { openlyReachable } from "./graph.js";
import { honours } from "./honours.js";
import { tally } from "./virtues.js";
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

const ENDINGS = endingIds(STORY);
const OPEN = openlyReachable(STORY);
$("#n-end").textContent = state.endings.length;
$("#t-end").textContent = ENDINGS.filter(id => OPEN.has(id)).length;
$("#n-prop").textContent = state.props.length;
$("#t-prop").textContent = STORY.props.filter(p => OPEN.has(p.scene)).length;
$("#n-scene").textContent = state.seen.length;
$("#t-scene").textContent = Object.keys(STORY.scenes).length;
$("#n-oath").textContent = state.oathEndings.length;

const found = ENDINGS.filter(id => state.endings.includes(id));
$("#titles").innerHTML = found.map(id =>
  `<li class="${state.oathEndings.includes(id) ? "oath" : ""}">${esc(STORY.scenes[id].ending)}${state.oathEndings.includes(id) ? ' <span class="oath-tag">Iron Oath</span>' : ""}</li>`).join("");
$("#none").hidden = found.length > 0;
const won = honours(state, STORY).filter(h => h.got);
$("#honours").innerHTML = won.map(h => `<li><b>${esc(h.name)}</b> <span>${esc(h.line)}</span></li>`).join("");
$("#honours-sec").hidden = won.length === 0;
$("#date").textContent = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

const name = $("#name");
name.value = settings.name;
// the crest of the journey that last reached an ending, if there is one
const lastEnded = state.current && STORY.scenes[state.current].ending;
const shield = lastEnded ? crest(tally(state.path), { id: "charter-crest" }) : null;
if (shield) {
  $("#crest").innerHTML = `${shield.svg}<p class="crest-motto">“${esc(shield.motto)}”</p>`;
  $("#crest").hidden = false;
}
const paintName = () => { $("#who").textContent = (name.value.trim() || "a brave squire") + (shield && shield.top !== "none" ? `, ${shield.epithet}` : ""); };
paintName();
name.addEventListener("input", () => {
  paintName();
  settings.name = name.value.slice(0, 60);
  settingsSlot.save(settings);
});
$("#print").addEventListener("click", () => window.print());
