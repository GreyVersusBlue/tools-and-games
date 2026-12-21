// sound-browser.mjs: The Absalom Inheritance's sound (AU12) on the real page.
//
//   node Projects/absalom-inheritance/test/sound-browser.mjs
//
// test/sound.mjs reads the module's graph under Node; this opens the shell in
// real Chromium and checks the seams: the page's own engine, driven through a
// whole adventure live on the page, calls the module's cue once for every
// event that maps and for no other (read off the module's play() with a spy,
// never by listening); the first press makes the context and resumes it; the
// mute button sits in the command column after End Turn, its state survives a
// reload, and it is a NEW key beside the untouched save key; the game starts
// and plays with storage blocked and with no Web Audio at all; the column
// still fits at 375 px. Borrows Tools/board-check's harness as browser.mjs does.
//
// Each assertion added with the module was broken once on purpose and watched
// failing (#34); the comment above it says what was broken.

import { serve, launch, prepPage } from "../../../Tools/board-check/harness.mjs";
import { waitFor, wait } from "../../../Tools/board-check/drive.mjs";

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}`;
const URL_ = `${BASE}/Projects/absalom_inheritance.html`;

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok    ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? "  " + detail : ""}`); }
};
const eq = (label, actual, want) => ok(label, JSON.stringify(actual) === JSON.stringify(want),
  `got ${JSON.stringify(actual)}, want ${JSON.stringify(want)}`);
const group = t => console.log(`\n${t}`);
const initScript = async (page, fn) => { if (page.evaluateOnNewDocument) await page.evaluateOnNewDocument(fn); else await page.addInitScript(fn); };
const puppeteer = p => p.__engine === "puppeteer";
const shown = (p, selector) => p.waitForSelector(selector, puppeteer(p) ? { visible: true } : undefined);
const setSize = (p, width, height) => puppeteer(p) ? p.setViewport({ width, height, deviceScaleFactor: 1 }) : p.setViewportSize({ width, height });
const ready = page => waitFor(page, () => !!(window.__absalom && window.__absalom.sound), { timeout: 20000 });
/** Pick the first build on the character picker (a press: the first gesture). */
const begin = async page => {
  // the browser context shares one localStorage, so a save left by an earlier page boots straight in
  for (const t0 = Date.now(); Date.now() - t0 < 20000; await wait(50)) {
    const st = await page.evaluate(() => (window.__absalom && window.__absalom.sound) ? "in" : (document.querySelector("#create-veil.open .pc-card") ? "picker" : ""));
    if (st === "in") return;
    if (st === "picker") { await page.click("#create-grid .pc-card .pc-begin"); break; }
  }
  await ready(page);
};
const SOUND_KEY = "absalom-inheritance-sound";
const SAVE_KEY = "absalom-inheritance-save-v1";

const browser = await launch();
try {
  const page = await prepPage(browser, BASE, { width: 1280, height: 800, dsf: 1 });
  try {
    // count resume() calls, so "the first press resumes the context" is read, not assumed
    await initScript(page, () => {
      window.__resumes = 0;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && AC.prototype.resume) { const r = AC.prototype.resume; AC.prototype.resume = function () { window.__resumes++; return r.apply(this, arguments); }; }
    });
    group("the first press");
    await page.goto(URL_, { waitUntil: "load" });
    await shown(page, "#create-veil.open .pc-card");
    eq("before any press there is no context", await page.evaluate(() => window.__resumes), 0);
    await page.click("#create-grid .pc-card .pc-begin");
    await ready(page);
    // broken on purpose: not calling wireGesture in main.js left started() false
    ok("the press that began the game made the context", await page.evaluate(() => __absalom.sound.started()));
    ok("and resumed it", (await page.evaluate(() => window.__resumes)) >= 1);

    group("the mute button");
    // The button must not push the command buttons around: their tops are the same with it and without it.
    // broken on purpose: giving #btn-sound a margin-top and putting it first made the tops differ
    const tops = await page.evaluate(() => {
      const t = () => [...document.querySelectorAll("#cmd-col > button")].filter(b => b.id !== "btn-sound").map(b => Math.round(b.getBoundingClientRect().top));
      const b = document.getElementById("btn-sound"), next = b.nextSibling, par = b.parentNode;
      const withIt = t(); par.removeChild(b); const without = t(); par.insertBefore(b, next);
      return { withIt, without };
    });
    ok("at 1280 px the command buttons' tops are the same with and without the Sound button", tops.withIt.length > 3 && JSON.stringify(tops.withIt) === JSON.stringify(tops.without), JSON.stringify(tops));
    const col = await page.evaluate(() => {
      const kids = [...document.querySelectorAll("#cmd-col > button")];
      return { last: kids[kids.length - 1] && kids[kids.length - 1].id, prev: kids[kids.length - 2] && kids[kids.length - 2].id,
        pressed: document.getElementById("btn-sound").getAttribute("aria-pressed"), text: document.getElementById("btn-sound").textContent };
    });
    eq("it is in the command column, right after End Turn", [col.prev, col.last], ["cmd-end", "btn-sound"]);
    eq("it starts unpressed, saying sound is on", [col.pressed, /Sound: on/.test(col.text)], ["false", true]);
    eq("sound starts on: no key written yet", await page.evaluate(k => localStorage.getItem(k), SOUND_KEY), null);

    group("the mute survives a reload");
    await page.evaluate(() => { __absalom.slot.save(__absalom.game.snapshot()); });
    await page.click("#btn-sound");
    eq("a click presses it", await page.evaluate(() => document.getElementById("btn-sound").getAttribute("aria-pressed")), "true");
    eq("and writes the new key", await page.evaluate(k => localStorage.getItem(k), SOUND_KEY), "off");
    ok("beside the save, whose key is untouched", await page.evaluate(k => localStorage.getItem(k) !== null, SAVE_KEY));
    await page.reload({ waitUntil: "load" });
    await ready(page);
    // broken on purpose: readMuted() always false -> pressed came back "false"
    eq("after a reload the button is still pressed", await page.evaluate(() => document.getElementById("btn-sound").getAttribute("aria-pressed")), "true");
    eq("and the module is muted", await page.evaluate(() => __absalom.sound.muted()), true);
    await page.click("#btn-sound");
    eq("a second click unmutes", await page.evaluate(() => __absalom.sound.muted()), false);
    eq("and takes the key away", await page.evaluate(k => localStorage.getItem(k), SOUND_KEY), null);
    await page.reload({ waitUntil: "load" });
    await ready(page);
    eq("a reload after that is unmuted", await page.evaluate(() => document.getElementById("btn-sound").getAttribute("aria-pressed")), "false");
    group("the engine's events, live");
    // A spy on the module's own cue call, and a recorder on the engine's bus.
    // The whole adventure is played on the page by the autopilot the suites use.
    // The page's game rolls with Math.random, so a run can end early or in defeat
    // without taking a stairway; try fresh games until one is won and has shown every event type (at most 12).
    const liveRun = () => page.evaluate(async () => {
      const A = window.__absalom, g = A.game;
      const S = await import("/Projects/absalom-inheritance/js/sound.js");
      const { playThrough } = await import("/Projects/absalom-inheritance/test/autopilot.mjs");
      const spied = [], seen = [];
      A.sound.play = (id, ev) => { spied.push([id, ev && ev.type]); return id; };
      g.on(ev => seen.push(ev));
      const t0 = performance.now();
      const r = playThrough(g, { maxPhases: 80 });
      const types = {};
      for (const ev of seen) types[ev.type] = (types[ev.type] || 0) + 1;
      const mapped = seen.map(ev => S.cueFor(ev)).filter(Boolean);
      return { outcome: r.outcome, events: seen.length, types, spied, mapped, ms: Math.round(performance.now() - t0), ids: S.CUE_IDS };
    });
    let live = await liveRun();
    const WANT = ["turn", "moved", "ability", "condition", "died", "woke", "mode", "area", "gate", "lore", "end"];
    for (let n = 1; n < 12 && !(live.outcome === "victory" && WANT.every(t => live.types[t])); n++) {
      await page.evaluate(() => { localStorage.removeItem("absalom-inheritance-save-v1"); });
      await page.reload({ waitUntil: "load" });
      await begin(page);
      live = await liveRun();
    }
    ok(`the page played a run through (${live.outcome}, ${live.events} events)`, live.events > 100);
    // broken on purpose: unsubscribing handle() from the bus in main.js -> 0 calls
    eq("every mapped event on the live bus called the cue, and no other", live.spied.length, live.mapped.length);
    eq("each call was the cue its event maps to", live.spied.map(s => s[0]), live.mapped);
    ok("and each is a known cue id", live.spied.every(([id]) => live.ids.includes(id)));
    for (const t of ["turn", "moved", "ability", "condition", "died", "woke", "mode", "area", "gate", "lore", "end"])
      ok(`a live "${t}" event reached its cue`, !!live.types[t] && live.spied.some(([, type]) => type === t) , `${live.types[t] || 0} events`);
    ok("a live log line with a degree reached its cue", live.spied.some(([, type]) => type === "log"));
    ok("hint events (there were some) made no cue", (live.types.hint || 0) > 0 && !live.spied.some(([, type]) => type === "hint"));
    ok("the whole run's cue calls took no noticeable time on the page", live.ms < 20000, `${live.ms} ms`);

    ok("no page errors anywhere above", page.__errs.length === 0, page.__errs.slice(0, 3).join(" | "));

    group("375 px");
    await setSize(page, 375, 780);
    await page.evaluate(() => { document.body.dataset.tab = "sheet"; });   // the command column lives on the Sheet tab on a phone
    const fit = await page.evaluate(() => {
      const b = document.getElementById("btn-sound").getBoundingClientRect();
      return { right: Math.round(b.right), w: Math.round(b.width), over: document.documentElement.scrollWidth > window.innerWidth + 1 };
    });
    ok("the button fits the screen, and the page does not scroll sideways", fit.right <= 375 && fit.w > 100 && !fit.over, JSON.stringify(fit));
    await setSize(page, 1280, 800);
  } finally { await page.close().catch(() => {}); }

  group("storage blocked");
  {
    const p2 = await prepPage(browser, BASE, { width: 1280, height: 800, dsf: 1 });
    try {
      await initScript(p2, () => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }); });
      await p2.goto(URL_, { waitUntil: "load" });
      await begin(p2);
      ok("the game starts with storage blocked", await p2.evaluate(() => !!__absalom.game));
      await p2.click("#btn-sound");
      const r = await p2.evaluate(() => ({ pressed: document.getElementById("btn-sound").getAttribute("aria-pressed"), muted: __absalom.sound.muted(), failed: __absalom.sound.probe.saveFailed }));
      eq("the mute still works, for this visit", [r.pressed, r.muted], ["true", true]);
      ok("and the failed save was counted, not thrown", r.failed >= 1);
      const live = await p2.evaluate(async () => {
        const { playThrough } = await import("/Projects/absalom-inheritance/test/autopilot.mjs");
        const r = playThrough(__absalom.game, { maxPhases: 6 });
        return { events: __absalom.sound.probe.cues.length, outcome: r.outcome };
      });
      ok("and the engine plays on, its cues asked for, muted", live.events > 0);
      ok("no page error", p2.__errs.every(e => /localStorage|blocked|storage/i.test(e)), JSON.stringify(p2.__errs.slice(0, 3)));
    } finally { await p2.close().catch(() => {}); }
  }

  group("no Web Audio");
  {
    const p3 = await prepPage(browser, BASE, { width: 1280, height: 800, dsf: 1 });
    try {
      await initScript(p3, () => { window.AudioContext = undefined; window.webkitAudioContext = undefined; window.OfflineAudioContext = undefined; try { localStorage.clear(); } catch (e) {} });
      await p3.goto(URL_, { waitUntil: "load" });
      await begin(p3);
      ok("the game starts with no AudioContext", await p3.evaluate(() => !!__absalom.game));
      await p3.click("#btn-sound");
      ok("the button says why", /no Web Audio/.test(await p3.evaluate(() => document.getElementById("btn-sound").title)));
      eq("the mute button works with nothing to mute", await p3.evaluate(() => document.getElementById("btn-sound").getAttribute("aria-pressed")), "true");
      const r = await p3.evaluate(async () => {
        const { playThrough } = await import("/Projects/absalom-inheritance/test/autopilot.mjs");
        const out = playThrough(__absalom.game, { maxPhases: 8 });
        const s = __absalom.sound;
        return { cues: s.probe.cues.length, available: s.available(), started: s.started(), outcome: out.outcome };
      });
      ok("it plays on, silent: cues asked for and none made", r.cues > 0 && !r.available && !r.started, JSON.stringify(r));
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
