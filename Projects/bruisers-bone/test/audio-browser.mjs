// Bruiser's Bone Hunt's sound wiring in a real browser: what game.js asks to play, and when.
// game.js keeps a log of the cues it actually started (window.__bruiser.cues), so this spies on
// the game's own calls rather than listening. Covers: the bed starts only after a gesture, in a
// hallway, and stops on mute and on a hidden tab; talk blips follow a speaker's typed line and
// narration makes none; the fanfare plays once on case close; the mute persists across a reload.
// Run: node Projects/bruisers-bone/test/audio-browser.mjs   (exits 1 on any failure, #13)
import { serve, launch, prepPage, settle } from "../../../Tools/board-check/harness.mjs";

const PORT = 8175, BASE = `http://127.0.0.1:${PORT}`, URL = BASE + "/Projects/bruisers-bone/index.html";
const KEY = "mhms-bruiser-hunt-v1";
const server = await serve(PORT), browser = await launch();
let checks = 0, fails = 0;
const ok = (c, what, d = "") => { checks++; if (!c) fails++; console.log(`  ${c ? "ok  " : "FAIL"}  ${what}${d ? "  " + d : ""}`); };
const cues = page => page.evaluate(() => window.__bruiser.cues.map(c => c.filter(x => x !== undefined).join(":")));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fresh(seed) {
  const page = await prepPage(browser, BASE, { width: 1280, height: 800, dsf: 1 });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate((k, s) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(s)); }, KEY, seed);
  await page.goto(URL, { waitUntil: "load" });
  await settle(page, 600);
  return page;
}
const base = { v: 1, started: true, done: false, flags: {}, items: ["note"], seen: {}, herrings: {}, squirrels: {}, snoozed: "9999-12-31", last: "west", mute: false };

try {
  // 1. The bed: nothing before a gesture, a bed in the hallway after one, off on mute, off when hidden.
  console.log("\nthe hallway bed");
  let page = await fresh(base);
  await page.evaluate(() => window.__bruiser.go("west"));           // opened by script: no gesture yet
  await sleep(300);
  ok(!(await cues(page)).includes("bed:on"), "no bed before a gesture");
  await page.mouse.click(5, 5);                                       // a real click is the gesture
  await sleep(400);
  ok((await cues(page)).includes("bed:on"), "the bed starts after the first gesture, in the West Hall");
  await page.evaluate(() => window.__bruiser.go("cafeteria")); await sleep(200);
  ok((await cues(page)).slice(-1)[0] === "bed:off", "it stops when you leave the hallways");
  await page.evaluate(() => window.__bruiser.go("east")); await sleep(200);
  ok((await cues(page)).slice(-1)[0] === "bed:on", "it starts again in the East Hall");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await sleep(200);
  ok((await cues(page)).slice(-1)[0] === "bed:off", "it stops when the tab is hidden");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
  await sleep(200);
  ok((await cues(page)).slice(-1)[0] === "bed:on", "it comes back when the tab does");
  await page.click('[data-hud="mute"]'); await sleep(200);
  ok((await cues(page)).slice(-1)[0] === "bed:off", "it stops when muted");
  ok(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).mute === true, KEY), "the mute is saved under the same key");
  await page.reload({ waitUntil: "load" }); await settle(page, 500);
  ok(await page.evaluate(() => window.__bruiser.state().mute === true), "the mute survives a reload");
  await page.mouse.click(5, 5); await page.evaluate(() => window.__bruiser.go("west")); await sleep(300);
  ok((await cues(page)).length === 0, "muted after a reload: nothing plays");
  await page.close();

  // 2. Talk blips: a speaker's line blips while it types, narration does not.
  console.log("\ntalk blips");
  page = await fresh(base);
  await page.mouse.click(5, 5);
  await page.evaluate(() => window.__bruiser.go("west")); await sleep(500);
  await page.evaluate(() => { window.__bruiser.cues.length = 0; });
  await page.click('[data-item="note"]');                            // line 1 narration, line 2 Bruiser
  await sleep(500);                                                  // the narration is typing: no blips
  ok(!(await cues(page)).some(c => c.startsWith("talk")), "a narration line makes no blip");
  await sleep(1300);                                                 // it finishes typing by itself
  await page.keyboard.press("Space");                                // next line: Bruiser, typed in full
  await sleep(1500);
  const len = await page.evaluate(() => document.querySelector(".gm-text").textContent.length);
  const talk = (await cues(page)).filter(c => c.startsWith("talk"));
  ok(talk.length >= 3 && talk.every(c => c === "talk:bruiser"), "Bruiser's line blips in Bruiser's voice", `${talk.length} blips`);
  ok(talk.length <= Math.ceil(len / 5), "the blips are throttled to the typed text", `${talk.length} for ${len} characters`);
  await page.close();

  // 3. The fanfare: case close plays the bark, then the fanfare, once.
  console.log("\nthe found-it fanfare");
  page = await fresh({ ...base, flags: { readPost: 1 }, items: [] });
  await page.mouse.click(5, 5);
  await page.evaluate(() => window.__bruiser.go("west")); await sleep(500);
  await page.evaluate(() => { window.__bruiser.cues.length = 0; });
  await page.evaluate(() => document.querySelector('button[aria-label="Trophy case"]').click());
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__bruiser.state().done)); i++) { await page.keyboard.press("Space"); await sleep(150); }
  await sleep(300);
  const c = await cues(page);
  ok(await page.evaluate(() => window.__bruiser.state().done), "the case closes");
  ok(c.filter(x => x === "fanfare").length === 1, "the fanfare plays once on S.done", c.join(" "));
  ok(c.indexOf("bark") >= 0 && c.indexOf("bark") < c.indexOf("fanfare"), "after the bark");
  await page.close();
} finally {
  await browser.close(); server.close();
}
console.log(`\n${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
