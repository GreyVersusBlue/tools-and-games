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

  // a fake voice, so read-aloud can be checked without sound: it records what
  // it is asked to say and finishes each piece after 40 ms
  // (the harness runs Puppeteer or Playwright; each has its own name for this)
  await (page.addInitScript ?? page.evaluateOnNewDocument).call(page, () => {
    window.__said = [];
    let cur = null, t = 0;
    const fake = {
      speak(u) { window.__said.push(u.text); cur = u; setTimeout(() => u.onstart?.(), 5); t = setTimeout(() => { if (cur === u) { cur = null; u.onend?.(); } }, 40); },
      cancel() { clearTimeout(t); const u = cur; cur = null; u?.onerror?.({ error: "interrupted" }); },
      getVoices: () => [],
    };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
  });
  await page.goto(GAME, { waitUntil: "load" });
  await settle(page);
  // expose the story for goTo (read-only; the page itself does not need this)
  await page.evaluate(async () => {
    const { STORY } = await import("./js/story.js");
    window.__kjStory = { scenes: STORY.scenes };
  });

  ok(await visible("#screen-title"), "the title screen shows on load (main.js ran)");
  ok((await text("#prop-count")) === "0/40" && (await text("#ending-count")) === "0/20", `fresh counts read 0/40 and 0/20 (got ${await text("#prop-count")}, ${await text("#ending-count")})`);

  await click("#btn-new");
  ok((await text("#scene-title")) === "Blackthorn Castle", "a new journey opens at Blackthorn Castle");
  ok((await count("#scene-choices .choice")) === 3, "three roads at the start, no secret one");

  // read to me
  ok(await visible("#btn-read"), "the Read to me button shows");
  await click("#btn-read");
  ok((await text("#read-label")) === "Stop reading", "pressing it starts reading");
  ok((await page.evaluate(() => window.__said[0])) === "Blackthorn Castle", "the title is read first");
  await sleep(120);
  ok((await count("#scene-text .reading")) === 1, "the paragraph being read is lit");
  await click("#btn-read");
  ok((await text("#read-label")) === "Read to me" && (await count(".reading")) === 0, "pressing it again stops, and nothing stays lit");
  const before = await page.evaluate(() => window.__said.length);
  await sleep(200);
  ok((await page.evaluate(() => window.__said.length)) === before, "after stopping, nothing more is said");
  await page.evaluate(() => { window.__said.length = 0; });
  await click("#btn-read");
  for (let i = 0; i < 150 && (await text("#read-label")) !== "Read to me"; i++) await sleep(100);
  const said = await page.evaluate(() => window.__said);
  ok(said.at(-1)?.startsWith("Choice 3.") && said.some(t => t.startsWith("You found something!") || t.startsWith("Found here")), `a whole scene is read through to the last choice (${said.length} pieces, last "${said.at(-1)}")`);

  for (const to of ["B2", "C4", "D7", "E8", "F6"]) await goTo(to);
  await sleep(300);
  ok((await text(".ending-name")) === "Warrior Knight", `the walk reaches the Warrior Knight ending (got ${await text(".ending-name")})`);
  ok((await count(".j-step")) === 6, "the journey timeline shows six steps");
  ok((await count(".j-road")) === 6, "and six roads not taken");
  ok((await text(".crest-name")) === "The Bold", `the ending draws the crest of a bold journey (got ${await text(".crest-name")})`);
  ok((await count(".crest svg")) === 1 && (await count(".virtues li")) === 3, "with its svg and three virtues");
  ok((await count(".ponder li")) === 3 && (await page.evaluate(() => document.querySelector(".ponder-link a").getAttribute("href"))) === "worksheet.html?ending=F6", "the ending offers three questions and its worksheet");
  ok((await count(".j-virtue")) >= 4, "the journey timeline labels the virtues each choice showed");
  // the prop's toast comes first; the honour queues behind it
  let honourToast = false;
  for (let i = 0; i < 60 && !honourToast; i++) { honourToast = (await text("#toast")) === "Honour earned: First Steps"; if (!honourToast) await sleep(100); }
  ok(honourToast, "the first ending announces the honour First Steps after the prop");
  await click("[data-action=book]");
  ok((await count("#honours-grid .honour.got")) === 1, `the book lists one honour earned (got ${await count("#honours-grid .honour.got")})`);
  ok((await count("#honours-grid .honour.secret")) === 0, "and keeps the secret honour hidden");
  await page.evaluate(() => document.querySelector("#dlg-book").close());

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
  ok(await page.evaluate(() => document.querySelector("#crest").hidden) && (await text("#who")) === "a brave squire", "mid-journey, the charter has no crest");
  ok(await page.evaluate(() => [...document.querySelectorAll("#honours li b")].map(b => b.textContent).includes("First Steps")), "the charter lists the honour First Steps");

  // ended on the F6 walk: the charter carries that journey's crest
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("knights-journey-save"));
    Object.assign(raw.state ?? raw, { current: "F6", path: ["START", "B2", "C4", "D7", "E8", "F6"] });
    localStorage.setItem("knights-journey-save", JSON.stringify(raw));
  });
  await page.reload({ waitUntil: "load" });
  await settle(page);
  ok((await text("#who")) === "a brave squire, the Bold" && (await count("#crest svg")) === 1, `after an ending, the charter carries that journey's crest (who: ${await text("#who")})`);

  // the worksheet, for the ending just reached: the student's own route and crest
  await page.goto(`${GAME}worksheet.html?ending=F6`, { waitUntil: "load" });
  await settle(page);
  ok((await text("h1"))?.endsWith("Warrior Knight"), `the worksheet is for Warrior Knight (got ${await text("h1")})`);
  ok((await count(".choices li")) === 5 && (await count(".crest svg")) === 1, "it lists the five choices of this journey and its crest");
  ok((await count(".q")) === 4 && (await count(".lines span")) === 12, "four questions with lines to write on");
  ok((await page.evaluate(() => [...document.querySelectorAll("#pick option")].some(o => o.value === "S4"))) === false, "the secret ending is not offered to a student who has not found it");
  await page.goto(`${GAME}worksheet.html?all=1`, { waitUntil: "load" });
  await settle(page);
  ok((await count(".end")) === 21 && (await count(".end li")) === 63, `the teacher copy has every ending's three questions (${await count(".end")} endings)`);
  await page.goto(`${GAME}worksheet.html?ending=E2`, { waitUntil: "load" });
  await settle(page);
  ok((await count(".choices li")) === 0 && (await count(".route .lines span")) === 4, "for an ending not just reached, the route is left for the student to write");

  // the printable book: every "turn to" lands on the section the story says
  await page.goto(`${GAME}booklet.html`, { waitUntil: "load" });
  await settle(page);
  await page.evaluate(async () => { window.__kjStory = { scenes: (await import("./js/story.js")).STORY.scenes }; });
  ok((await count(".sec")) === 76 && (await count(".sec.end")) === 21, `the book has 76 sections and 21 endings (${await count(".sec")})`);
  ok((await text("#s1 .t")) === "Blackthorn Castle", "section 1 is the castle gate");
  const wrong = await page.evaluate(() => {
    const bad = [];
    for (const sec of document.querySelectorAll(".sec")) {
      const choices = window.__kjStory.scenes[sec.dataset.id].choices ?? [];
      const turns = [...sec.querySelectorAll(".choices .turn b")].map(b => document.querySelector(`#s${b.textContent}`)?.dataset.id);
      if (turns.join() !== choices.map(c => c.to).join()) bad.push(sec.dataset.id);
    }
    return bad;
  }).catch(() => null);
  ok(Array.isArray(wrong) && wrong.length === 0, `every "turn to" in the book leads to the right section (wrong: ${wrong})`);
  ok((await count("#s1 .gate")) === 1 && (await count(".satchel li")) === 40 && (await count(".endings li")) === 21, "section 1 has the secret road's condition; the satchel page has 40 props and the book 20 endings and a secret line");
  ok((await count(".pic")) > 60, "pictures are on by default");
  await click("#opt-pics");
  ok((await count(".pic")) === 0, "and can be turned off to save ink");

  ok(page.__errs.length === 0, `no page errors (${page.__errs.join(" | ")})`);
  ok(page.__blocked.length === 0, `no offsite requests (${page.__blocked.join(" | ")})`);
  await page.close();
} finally {
  await browser.close();
  server.close();
}
console.log(`knights-journey browser: ${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
