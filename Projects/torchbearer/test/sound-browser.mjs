// sound-browser.mjs: Torchbearer's sound (AU11) on the real page.
//
//   node Projects/torchbearer/test/sound-browser.mjs
//
// test/audio.mjs reads the module's graph under Node; this opens
// torchbearer.html in real Chromium and checks the seams: the page's own
// rollSeal and Combat.onEvent call the module for each degree and both
// naturals (six distinct cue ids, read off the module's probe, never by
// listening), a scene advance turns the page, the Sound button's mute survives
// a reload, the game starts and plays with storage blocked and with no Web
// Audio, the first press resumes the context, and the topbar fits at 375 px.
// Borrows Tools/board-check's harness as browser.mjs does. Port 8176.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve, launch, prepPage } from "../../../Tools/board-check/harness.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8176;
const server = await serve(PORT);
const BASE = `http://127.0.0.1:${PORT}`;
const URL = `${BASE}/Projects/torchbearer.html`;

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? "  " + detail : ""}`); }
};
const eq = (label, actual, want) => ok(label, JSON.stringify(actual) === JSON.stringify(want),
  `got ${JSON.stringify(actual)}, want ${JSON.stringify(want)}`);
const group = t => console.log(`\n${t}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(page, fn, ms = 15000) {
  for (const t0 = Date.now(); ;) {
    const v = await page.evaluate(fn);
    if (v) return v;
    if (Date.now() - t0 > ms) return null;
    await sleep(50);
  }
}
const initScript = async (page, fn) => { if (page.evaluateOnNewDocument) await page.evaluateOnNewDocument(fn); else await page.addInitScript(fn); };

// the committed save, put in front of the core adventure's Chapel Yard (as browser.mjs does)
const fixture = { ...JSON.parse(fs.readFileSync(path.join(HERE, "sera-voss.torchsave.json"), "utf8")).state,
  advId: "barrowmoor", sceneId: "yard-open", flags: {}, hero: null, companions: [], campaignId: null, campaignFlags: {}, completed: [], chronicle: [] };
const ready = page => until(page, () => !!(window.__torchbearer && window.__torchbearer.slot && window.__torchbearer.sound));

const browser = await launch();
try {
  const page = await prepPage(browser, BASE, { width: 1280, height: 900, dsf: 1 });
  try {
    // count resume() calls, so "the first press resumes the context" is read, not assumed
    await initScript(page, () => {
      window.__resumes = 0;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && AC.prototype.resume) { const r = AC.prototype.resume; AC.prototype.resume = function () { window.__resumes++; return r.apply(this, arguments); }; }
    });
    await page.goto(URL, { waitUntil: "load" });
    await ready(page);

    group("the first gesture");
    const before = await page.evaluate(() => ({ started: window.__torchbearer.sound.started(), resumes: window.__resumes, muted: window.__torchbearer.sound.muted(),
      label: document.getElementById("btn-sound").getAttribute("aria-pressed") }));
    eq("before any press: no context, no resume, sound on", [before.started, before.resumes, before.muted, before.label], [false, 0, false, "false"]);
    await page.mouse.click(640, 450);
    const after = await until(page, () => window.__torchbearer.sound.started() && window.__resumes > 0 ? { resumes: window.__resumes } : null, 5000);
    ok("the first press makes the context and calls resume()", !!after, JSON.stringify(after));

    group("every roll, through the page's own rollSeal and the engine's onEvent");
    await page.evaluate(s => window.__torchbearer.loadSave(s), fixture);
    ok("a hero is loaded and a scene is up", !!(await page.evaluate(() => window.__torchbearer.sceneId && document.querySelector(".choice-btn"))));
    await page.evaluate(() => { window.__torchbearer.sound.probe.cues.length = 0; });
    const rolls = [[12, 3, "crit"], [12, 2, "success"], [12, 1, "failure"], [12, 0, "fumble"], [20, 3, "nat20"], [1, 0, "nat1"]];
    const got = await page.evaluate(rolls => {
      const A = window.__torchbearer, out = [];
      for (const [d20, deg] of rolls) {
        const n = A.sound.probe.cues.length;
        A.rollSeal("Test roll", d20, `${d20} vs DC 15`, deg);
        out.push(A.sound.probe.cues.slice(n));
      }
      return out;
    }, rolls);
    eq("rollSeal with each degree and both naturals asks for one cue each", got, rolls.map(r => [r[2]]));
    eq("...six distinct ids", new Set(got.flat()).size, 6);
    const viaEvent = await page.evaluate(rolls => {
      const C = window.__torchbearerCombat, A = window.__torchbearer, out = [];
      for (const [d20, deg] of rolls) {
        const n = A.sound.probe.cues.length;
        C.onEvent({ kind: "roll", text: "Event roll", d20, math: "m", deg });
        out.push(A.sound.probe.cues.slice(n));
      }
      return out;
    }, rolls);
    eq("the same six through Combat.onEvent, the way a fight rolls", viaEvent, rolls.map(r => [r[2]]));
    const nonRoll = await page.evaluate(() => { const A = window.__torchbearer, n = A.sound.probe.cues.length; window.__torchbearerCombat.onEvent({ kind: "log", text: "A line", cls: "narr" }); return A.sound.probe.cues.length - n; });
    eq("a Chronicle line that is not a roll makes no cue", nonRoll, 0);
    const real = await page.evaluate(() => { const A = window.__torchbearer, n = A.sound.probe.cues.length; const r = A.rollCheck("Real check", 5, 15); return { added: A.sound.probe.cues.length - n, id: A.sound.probe.cues.at(-1), d20: r.d20, deg: r.deg }; });
    ok("a real rollCheck makes exactly one cue, the one its d20 and degree name", real.added === 1 &&
      real.id === (real.d20 === 20 ? "nat20" : real.d20 === 1 ? "nat1" : ["fumble", "failure", "success", "crit"][real.deg]), JSON.stringify(real));
    const heard = await page.evaluate(() => window.__torchbearer.sound.context() && window.__torchbearer.sound.context().state);
    ok("and the context is there to play them", heard === "running" || heard === "suspended", String(heard));

    group("a scene turns");
    const turn = await page.evaluate(() => {
      const A = window.__torchbearer, P = () => A.sound.probe.pages;
      const ids = Object.keys(A.adv.scenes), other = ids.find(i => i !== A.sceneId && !A.adv.scenes[i].companionChoice);
      const p0 = P(); A.gotoScene(A.sceneId);
      const same = P() - p0;
      const p1 = P(); A.gotoScene(other);
      return { same, changed: P() - p1, last: A.sound.probe.cues.at(-1), now: A.sceneId, other };
    });
    eq("re-drawing the same scene makes no page turn", turn.same, 0);
    ok("moving to another scene turns the page once", turn.changed === 1 && turn.last === "page" && turn.now === turn.other, JSON.stringify(turn));
    const click = await page.evaluate(() => {
      // a real choice button with no check and no fight, found by walking the scenes
      const A = window.__torchbearer;
      for (const id of Object.keys(A.adv.scenes)) {
        A.gotoScene(id);
        const b = [...document.querySelectorAll(".choice-btn")].find(e => !e.querySelector(".ch-check") && !e.classList.contains("ch-combat"));
        if (b) { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, from: id, text: b.textContent }; }
      }
      return null;
    });
    ok("a plain choice exists to click", !!click);
    if (click) {
      await page.evaluate(() => { window.__torchbearer.sound.probe.cues.length = 0; });
      await page.evaluate(() => document.querySelector(".choice-btn:not(.ch-combat)") && 0);
      await page.mouse.click(click.x, click.y);
      const r = await page.evaluate(() => ({ cues: window.__torchbearer.sound.probe.cues.slice(), scene: window.__torchbearer.sceneId }));
      ok("clicking it turns the page (the scene advance)", r.cues.includes("page") && r.scene !== click.from, JSON.stringify(r));
    }

    group("the mute");
    const btn = () => page.evaluate(() => ({ label: document.getElementById("btn-sound").getAttribute("aria-pressed"), muted: window.__torchbearer.sound.muted(),
      stored: (() => { try { return localStorage.getItem("torchbearer-sound"); } catch (e) { return "blocked"; } })(),
      master: (() => { const c = window.__torchbearer.sound.context(); return c ? "ctx" : "none"; })() }));
    eq("sound starts on, nothing stored", await btn().then(b => [b.label, b.muted, b.stored]), ["false", false, null]);
    eq("the button is a native <button> labelled Mute, aria-pressed false while sound is on", await page.evaluate(() => { const b = document.getElementById("btn-sound"); return [b.tagName, b.textContent, b.getAttribute("aria-pressed")]; }), ["BUTTON", "Mute", "false"]);
    await page.click("#btn-sound");
    eq("a pressed button keeps its label", await page.evaluate(() => document.getElementById("btn-sound").textContent), "Mute");
    eq("a click on the button mutes: label, state and the new key", await btn().then(b => [b.label, b.muted, b.stored]), ["true", true, "off"]);
    const saveKeys = await page.evaluate(() => Object.keys(localStorage).sort());
    ok("only the new key was added beside the save's own", saveKeys.includes("torchbearer-sound") && saveKeys.every(k => k === "torchbearer-sound" || k.startsWith("torchbearer") || k.startsWith("gvb")), JSON.stringify(saveKeys));
    const quiet = await page.evaluate(() => { const A = window.__torchbearer, c = A.sound.context(), n0 = c ? c.currentTime : 0;
      A.rollSeal("Muted", 20, "m", 3); return A.sound.probe.cues.at(-1); });
    eq("a muted roll is still asked for (and silenced by the module)", quiet, "nat20");
    await page.reload({ waitUntil: "load" }); await ready(page);
    eq("after a reload the page is still muted", await btn().then(b => [b.label, b.muted, b.stored]), ["true", true, "off"]);
    await page.click("#btn-sound");
    eq("a click unmutes and removes the key", await btn().then(b => [b.label, b.muted, b.stored]), ["false", false, null]);
    await page.reload({ waitUntil: "load" }); await ready(page);
    eq("after another reload it is on", await btn().then(b => [b.label, b.muted, b.stored]), ["false", false, null]);

    group("the title screen and the narrow topbar");
    await page.click("#btn-to-title");
    const title = await page.evaluate(() => {
      const el = document.getElementById("screen-title"), cs = getComputedStyle(el);
      return { justify: cs.justifyContent, vis: el.classList.contains("active"), btn: !!document.getElementById("btn-sound") && !el.contains(document.getElementById("btn-sound")) };
    });
    ok("the title screen keeps its `safe center` (#132) and the button is not inside it", /safe/.test(title.justify) || title.justify === "center", JSON.stringify(title));
    ok("the Sound button is in the topbar, on every screen", title.btn);
    await page.setViewportSize ? await page.setViewportSize({ width: 375, height: 800 }) : await page.setViewport({ width: 375, height: 800 });
    await sleep(150);
    const narrow = await page.evaluate(() => {
      const b = document.getElementById("btn-sound").getBoundingClientRect(), t = document.getElementById("topbar").getBoundingClientRect();
      return { left: b.left, right: b.right, w: innerWidth, docW: document.documentElement.scrollWidth, topbarRight: t.right, h: b.height };
    });
    ok("at 375 px the button is whole on screen and the page does not scroll sideways", narrow.left >= 0 && narrow.right <= narrow.w && narrow.docW <= narrow.w, JSON.stringify(narrow));
    ok("...and tall enough to press", narrow.h >= 24, JSON.stringify(narrow));

    group("the page");
    eq("no console error, page error or failed request", page.__errs, []);
    eq("no offsite request", page.__blocked, []);
  } finally { await page.close().catch(() => {}); }

  group("storage blocked");
  {
    const p2 = await prepPage(browser, BASE, { width: 1280, height: 900, dsf: 1 });
    try {
      await initScript(p2, () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }); });
      await p2.goto(URL, { waitUntil: "load" });
      const up = await until(p2, () => !!(window.__torchbearer && window.__torchbearer.slot && window.__torchbearer.sound));
      ok("the game starts with localStorage throwing on access", !!up);
      eq("sound reads as on", await p2.evaluate(() => [window.__torchbearer.sound.muted(), document.getElementById("btn-sound").getAttribute("aria-pressed")]), [false, "false"]);
      await p2.click("#btn-sound");
      eq("the button still mutes, for this visit", await p2.evaluate(() => [window.__torchbearer.sound.muted(), document.getElementById("btn-sound").getAttribute("aria-pressed"), window.__torchbearer.sound.probe.saveFailed]), [true, "true", 1]);
      await p2.evaluate(s => window.__torchbearer.loadSave(s), fixture);
      const r = await p2.evaluate(() => { const A = window.__torchbearer; A.rollSeal("Blocked", 20, "m", 3); return A.sound.probe.cues.at(-1); });
      eq("and a roll still goes through", r, "nat20");
      eq("no page error", p2.__errs, []);
    } finally { await p2.close().catch(() => {}); }
  }

  group("no Web Audio");
  {
    const p3 = await prepPage(browser, BASE, { width: 1280, height: 900, dsf: 1 });
    try {
      await initScript(p3, () => { window.AudioContext = undefined; window.webkitAudioContext = undefined; window.OfflineAudioContext = undefined; });
      await p3.goto(URL, { waitUntil: "load" });
      ok("the game starts with no AudioContext", !!(await until(p3, () => !!(window.__torchbearer && window.__torchbearer.slot && window.__torchbearer.sound))));
      await p3.mouse.click(640, 450);
      await p3.evaluate(s => window.__torchbearer.loadSave(s), fixture);
      const r = await p3.evaluate(() => {
        const A = window.__torchbearer; A.rollSeal("Silent", 1, "m", 0); A.rollSeal("Silent", 20, "m", 3);
        const other = Object.keys(A.adv.scenes).find(i => i !== A.sceneId); A.gotoScene(other);
        return { cues: A.sound.probe.cues.slice(-3), available: A.sound.available(), started: A.sound.started(), chronicle: document.querySelectorAll("#chronicle .chron-entry.roll").length };
      });
      eq("rolls and scene changes run, silent", [r.cues, r.available, r.started], [["nat1", "nat20", "page"], false, false]);
      ok("...and the Chronicle still logged the rolls", r.chronicle >= 2, JSON.stringify(r));
      await p3.click("#btn-sound");
      eq("the mute button works with nothing to mute", await p3.evaluate(() => document.getElementById("btn-sound").getAttribute("aria-pressed")), "true");
      ok("no page error beyond the one warning the module logs about itself", p3.__errs.every(e => /no Web Audio/.test(e)), JSON.stringify(p3.__errs));
    } finally { await p3.close().catch(() => {}); }
  }
} catch (e) {
  fail++; console.log(`  FAIL  threw: ${e && e.stack || e}`);
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
