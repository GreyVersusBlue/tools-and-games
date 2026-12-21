// browser.mjs — Knight's Journey in a real browser, through board-check's
// harness (the same Chromium CI uses). smoke.mjs checks the rules in Node;
// this checks the page actually loads and plays, which Node cannot: on
// 2026-12-14 a declaration-order slip crashed main.js on load with every
// Node assertion green.
//
//   node Projects/knights-journey/test/browser.mjs     (needs npm ci in Tools/board-check)
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HARNESS = path.join(HERE, "..", "..", "..", "Tools", "board-check", "harness.mjs");
const { serve, launch, prepPage, settle } = await import(pathToFileURL(HARNESS).href);

const PORT = 8193;
const BASE = `http://127.0.0.1:${PORT}`;
const GAME = `${BASE}/Projects/knights-journey/`;
let failures = 0, passes = 0;
const ok = (cond, msg) => { if (cond) passes++; else { failures++; console.error("FAIL:", msg); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const server = await serve(PORT);
const browser = await launch();
try {
  const page = await prepPage(browser, BASE, { width: 1280, height: 900, dsf: 1 });
  const text = sel => page.evaluate(s => document.querySelector(s)?.textContent?.trim() ?? null, sel);
  const visible = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.offsetParent !== null; }, sel);
  const count = sel => page.evaluate(s => document.querySelectorAll(s).length, sel);
  const click = async sel => { await page.evaluate(s => document.querySelector(s).click(), sel); await sleep(150); };
  const dismissCard = async () => { if (await visible("#chapter-card")) { await click("#chapter-card"); await sleep(600); } };
  // pick the choice that leads to `to`, the way a player would: by its text
  const goTo = async to => {
    await dismissCard();
    const i = await page.evaluate(t => {
      const wants = new Set(Object.values(window.__kjStory.scenes).flatMap(s => (s.choices ?? []).filter(c => c.to === t).map(c => c.text)));
      return [...document.querySelectorAll("#scene-choices .choice")].findIndex(b => [...wants].some(w => b.textContent.endsWith(w)));
    }, to);
    ok(i >= 0, `a choice leading to ${to} is on screen`);
    await page.evaluate(n => document.querySelectorAll("#scene-choices .choice")[n].click(), i);
    await sleep(200);
  };

  await page.goto(GAME, { waitUntil: "load" });
  await settle(page);
  // expose the story for goTo (read-only; the page itself does not need this)
  await page.evaluate(async () => {
    const { STORY } = await import("./js/story.js");
    window.__kjStory = { scenes: STORY.scenes };
  });

  ok(await visible("#screen-title"), "the title screen shows on load (main.js ran)");
  ok((await page.evaluate(() => document.querySelector("#btn-sound").getAttribute("aria-pressed"))) === "false", "sound is off on a first visit (D2)");
  ok((await text("#prop-count")) === "0/40" && (await text("#ending-count")) === "0/20", `fresh counts read 0/40 and 0/20 (got ${await text("#prop-count")}, ${await text("#ending-count")})`);

  await click("#btn-new");
  ok((await text("#scene-title")) === "Blackthorn Castle", "a new journey opens at Blackthorn Castle");
  ok((await count("#scene-choices .choice")) === 3, "three roads at the start, no secret one");

  for (const to of ["B2", "C4", "D7", "E8", "F6"]) await goTo(to);
  await sleep(300);
  ok((await text(".ending-name")) === "Warrior Knight", `the walk reaches the Warrior Knight ending (got ${await text(".ending-name")})`);
  ok((await count(".j-step")) === 6, "the journey timeline shows six steps");
  ok((await count(".j-road")) === 6, "and six roads not taken");

  await page.evaluate(() => document.querySelectorAll(".j-step")[1].querySelector(".j-road").click());
  await sleep(300);
  ok((await text("#scene-title")) === "Report Thief", `taking a road not taken goes back to B2 and on to C3 (got ${await text("#scene-title")})`);

  await page.reload({ waitUntil: "load" });
  await settle(page);
  ok(await visible("#btn-continue"), "after a reload the journey can be continued");
  ok((await text("#ending-count")) === "1/20", "and the book still has its ending");

  // the secret road: give the save the three key clues, then start again
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("knights-journey-save"));
    (raw.state ?? raw).props.push("coded-charcoal-note", "coded-journal", "captured-spy-letters");
    localStorage.setItem("knights-journey-save", JSON.stringify(raw));
  });
  await page.reload({ waitUntil: "load" });
  await settle(page);
  await click("#btn-new");
  ok((await count("#scene-choices .choice.secret")) === 1, "with the three key clues, the secret road appears at the start");
  await click("[data-action=satchel]");
  ok(await visible("#mystery"), "the Mystery Board shows in the satchel");
  await page.evaluate(() => document.querySelector("#dlg-satchel").close());

  await page.goto(`${GAME}map.html`, { waitUntil: "load" });
  await settle(page);
  ok((await count(".card")) === 76, `the teacher map draws 76 scene cards (got ${await count(".card")})`);
  ok((await count(".edge")) > 100, "and the choices between them");

  await page.goto(`${GAME}charter.html`, { waitUntil: "load" });
  await settle(page);
  ok((await text("#n-end")) === "1", `the charter reads the save: 1 ending (got ${await text("#n-end")})`);

  // ---- sound (AU09): cues asserted by spying on the module the page uses ----
  await page.goto(GAME, { waitUntil: "load" });
  await settle(page);
  await page.evaluate(async () => {
    const { sound } = await import("./js/sound.js");
    window.__kjStory = { scenes: (await import("./js/story.js")).STORY.scenes };
    window.__kjCalls = [];
    for (const k of ["pageTurn", "sparkle", "sting", "mood"]) {
      const real = sound[k].bind(sound);
      sound[k] = (...args) => { window.__kjCalls.push([k, ...args]); return real(...args); };
    }
    window.__kjSound = sound;
  });
  const calls = () => page.evaluate(() => window.__kjCalls.splice(0));
  const has = (list, ...want) => list.some(c => want.every((w, i) => c[i] === w));
  let d;
  // the crossfade itself: the music loads once and the module records each fade
  const fadeTo = async to => {
    for (let i = 0; i < 100; i++) {
      const d = await page.evaluate(() => window.__kjSound.debug());
      if (d.playing === to) return d;
      await sleep(100);
    }
    return page.evaluate(() => window.__kjSound.debug());
  };
  // with sound off, clicks (gestures) and a danger scene make nothing
  await click("#btn-new");
  await goTo("B2");
  await goTo("C4");
  await sleep(500);
  d = await page.evaluate(() => window.__kjSound.debug());
  ok(d.playing === "none" && d.fades.length === 0, `with sound off, a danger scene plays no music (${JSON.stringify(d)})`);
  await calls();
  await click("[data-action=title]");
  await click("#btn-sound");
  ok((await page.evaluate(() => document.querySelector("#btn-sound").getAttribute("aria-pressed"))) === "true", "the sound button turns sound on");
  ok(has(await calls(), "mood", "calm"), "turning sound on over the title asks for the calm music");
  await click("#btn-new");
  let c = await calls();
  ok(has(c, "pageTurn") && has(c, "mood", "calm"), `a new journey turns a page under calm music (${JSON.stringify(c)})`);
  ok((await fadeTo("calm")).playing === "calm", "the calm music loads and plays");
  await goTo("B1");
  c = await calls();
  ok(has(c, "mood", "danger"), "the stables (a DANGER scene) ask for the danger music");
  ok(has(c, "pageTurn") && has(c, "sparkle"), "the choice turns a page, and the prop found there sparkles");
  d = await fadeTo("danger");
  ok(d.playing === "danger" && d.fades.some(f => f.from === "calm" && f.to === "danger"), `on a danger scene the music crossfades from calm to danger (${JSON.stringify(d)})`);
  await goTo("C1");
  await goTo("D2");
  d = await fadeTo("calm");
  ok(d.playing === "calm" && d.fades.some(f => f.from === "danger" && f.to === "calm"), "leaving danger crossfades back to calm");
  await goTo("E2");
  c = await calls();
  const tone = await page.evaluate(async () => (await import("./js/drama.js")).ENDING_TONE.E2);
  ok(has(c, "sting", tone) && has(c, "mood", "none"), `an ending (E2) plays its ${tone} sting and lets the music go (${JSON.stringify(c)})`);
  d = await fadeTo("none");
  ok(d.playing === "none", "and the music fades out under the sting");
  await page.reload({ waitUntil: "load" });
  await settle(page);
  ok((await page.evaluate(() => document.querySelector("#btn-sound").getAttribute("aria-pressed"))) === "true", "sound on survives a reload");
  ok((await page.evaluate(async () => (await import("./js/sound.js")).sound.on)) === true, "and the module is on after it");
  ok(((await page.evaluate(() => localStorage.getItem("knights-journey-settings"))) ?? "").includes('"sound":true'), "in the settings key, knights-journey-settings");
  // the heartbeat, rendered offline: at least 20% of its energy above 150 Hz
  const hb = await page.evaluate(async () => {
    const { CUES } = await import("./js/sound.js");
    const rate = 44100, n = 32768;
    const oc = new OfflineAudioContext(1, n, rate);
    CUES.heartbeat(oc, oc.destination, 0.01);
    const x = (await oc.startRendering()).getChannelData(0);
    // radix-2 FFT
    const re = Float64Array.from(x), im = new Float64Array(n);
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < len / 2; k++) {
          const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
          const ur = re[i + k], ui = im[i + k];
          const vr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
          const vi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        }
      }
    }
    let total = 0, high = 0, click = 0;
    for (let k = 1; k < n / 2; k++) {
      const e = re[k] ** 2 + im[k] ** 2;
      total += e;
      if (k * rate / n > 150) high += e;
      if (k * rate / n > 1000) click += e;
    }
    let peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    return { share: high / total, clickShare: click / total, peakDb: 20 * Math.log10(peak) };
  });
  ok(hb.share >= 0.2, `the heartbeat has at least 20% of its energy above 150 Hz (${(hb.share * 100).toFixed(1)}%)`);
  ok(hb.clickShare >= 0.01, `and at least 1% above 1 kHz, the 2 kHz click (${(hb.clickShare * 100).toFixed(1)}%)`);
  ok(hb.peakDb <= -3, `and peaks at or below -3 dBFS (${hb.peakDb.toFixed(1)})`);

  ok(page.__errs.length === 0, `no page errors (${page.__errs.join(" | ")})`);
  ok(page.__blocked.length === 0, `no offsite requests (${page.__blocked.join(" | ")})`);
  await page.close();
} finally {
  await browser.close();
  server.close();
}
console.log(`knights-journey browser: ${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
