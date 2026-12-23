// browser.mjs: The Glutmas Audit in real Chromium. smoke.mjs checks the rules;
// this checks that the page loads, that a whole audit can be clicked through,
// that a reload keeps your place, and that every hotspot can actually be hit.
//   node test/browser.mjs            (needs npm ci in Tools/board-check)
//   SHOTS=<folder> node test/browser.mjs     also saves pictures to look at
import path from "node:path";
import { serve, launch, prepPage } from "../../../Tools/board-check/harness.mjs";

const server = await serve(0), base = `http://127.0.0.1:${server.address().port}`, GAME = `${base}/Projects/glutmas-audit/`;
const browser = await launch();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error("FAIL:", m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SHOTS = process.env.SHOTS;

async function open(view, seed) {
  const page = await prepPage(browser, base, view), errors = [];
  page.on("pageerror", e => errors.push(String(e.message ?? e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  // Headless Chromium says it has no mouse. A desktop has one.
  if (!view.mobile) await (page.evaluateOnNewDocument ?? page.addInitScript).call(page, () => { const real = matchMedia.bind(window); window.matchMedia = q => /hover: hover/.test(q) ? { matches: true, addEventListener() {} } : /pointer: coarse/.test(q) ? { matches: false, addEventListener() {} } : real(q); });
  await page.goto(GAME, { waitUntil: "load" });
  if (!seed) { await page.evaluate(() => localStorage.clear()); await page.goto(GAME, { waitUntil: "load" }); }
  if (seed) { await page.evaluate(async s => { const { createSaveSlot } = await import("/assets/js/gvb-save.js"); createSaveSlot({ game: "glutmas-audit", key: "glutmas-audit-save", version: 1, validate: () => true, repair: x => x, defaults: () => ({}) }).save(s); }, seed); await page.goto(GAME, { waitUntil: "load" }); }
  await sleep(300);
  const t = {
    page, errors, phone: !!view.mobile,
    shot: async n => { if (SHOTS) { await sleep(350); await page.screenshot({ path: path.join(SHOTS, n + ".png") }); } },
    has: s => page.evaluate(s => !!document.querySelector(s), s),
    text: s => page.evaluate(s => document.querySelector(s)?.textContent ?? "", s),
    click: async label => { const hit = await page.evaluate(l => { const b = [...document.querySelectorAll("main button")].find(b => !b.disabled && b.offsetParent && b.textContent.trim().startsWith(l)); b?.click(); return !!b; }, label); ok(hit, `a button says "${label}"`); await sleep(20); },
    talk: () => page.evaluate(() => { let n = 0; while (document.querySelector("#stage.talking") && n < 80) { const b = document.querySelector("#panel .go"), r = b.getBoundingClientRect(); (window.__at ??= new Set()).add([r.left, r.top + scrollY, r.right, r.bottom + scrollY].map(Math.round).join()); const log = document.querySelector("#panel .log"), now = log.lastChild.getBoundingClientRect(), box = log.getBoundingClientRect(); if (now.top < box.top - 1 || now.bottom > box.bottom + 1) (window.__cut ??= []).push(log.lastChild.textContent.slice(0, 40)); b.click(); n++; } return n; }),
    // Clicks an item in the picture with a real mouse, wherever it isn't covered.
    point: async id => {
      const p = await page.evaluate(id => { const b = document.querySelector(`.spot[data-id="${id}"]`), r = b.getBoundingClientRect(); for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = r.left + r.width * i / 10, y = r.top + r.height * j / 10; if (document.elementFromPoint(x, y) === b) return [x, y]; } return null; }, id);
      ok(p, `${id} can be pointed at`); if (p) await page.mouse.click(...p); await sleep(30); return p;
    },
    card: () => page.evaluate(() => { const c = document.querySelector(".card"); if (!c) return null; const r = c.getBoundingClientRect(), s = document.querySelector("#stage").getBoundingClientRect(); return { text: c.textContent, inside: r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1, cut: c.scrollHeight - c.clientHeight }; }),
    phase: () => page.evaluate(() => { const o = JSON.parse(localStorage.getItem("glutmas-audit-save")); return (o.state ?? o.data ?? o).run?.phase; }),
    wide: () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  };
  return t;
}
// Clicks through one whole audit, start to ruling.
async function audit(g, ally, ruling, shots) {
  const s = n => shots ? g.shot(shots + n) : null;
  await g.talk(); await s("02-arrival"); await g.click("Walk into town"); await g.talk(); await s("03-room");
  let v = 0; const route = ["pub", "exchange", "mistletoe", "returns", "sleighs", "bank", "toyworks"];
  for (let guard = 0; guard < 60 && (await g.phase()) !== "ending"; guard++) {
    const p = await g.phase();
    ok((await g.wide()) <= 0, `nothing scrolls sideways in ${p}`);
    if (p === "room") { 
      if (await g.has(".chip")) {
        await g.page.evaluate(() => [...document.querySelectorAll(".chip")].find(b => b.textContent === "The telegraph").click()); await sleep(20);
        if (v === 0) await s("04-telegram"); ok(await g.has(".telegram"), "the telegram opens"); await g.click("Fold it away");
      } else { await g.page.mouse.move(2, 2); await g.point("telegraph"); if (v === 0) await s("04-telegram"); ok((await g.card())?.text.includes("STOP"), "the telegram opens on a card"); }
      await g.click((await g.page.evaluate(() => document.body.innerText.includes("Go to the hearing"))) ? "Go to the hearing" : "Go out");
      if ((await g.phase()) === "map" && v === 0) await s("05-map");
    } else if (p === "map") { const id = route[v++]; await g.page.evaluate(i => document.querySelector(`.pin[data-id="${i}"]`).click(), id); await sleep(20); ok((await g.phase()) === "loc", "went to " + id); }
    else if (p === "loc" || p === "mid" || p === "climax") {
      if (v === 2) await s("06-speech"); await g.talk(); const loc = p === "loc";
      if (v === 2) await s("07-explore"); if (!loc) await s("08-" + p);
      const byMouse = !(await g.has(".chip"));
      if (byMouse) for (const id of await g.page.evaluate(() => [...document.querySelectorAll(".spot[data-label]")].map(b => b.dataset.id).filter(i => i !== "keeper"))) {
        await g.page.mouse.move(2, 2); await sleep(520); ok(!(await g.card()), `the card goes when the mouse leaves (before ${id})`);
        await g.point(id); const c = await g.card(); ok(c?.text.length > 10, `${id} speaks up in the picture`); ok(c?.inside && c.cut <= 1, `${id}'s card fits in the picture: ${JSON.stringify(c && [c.inside, c.cut])}`);
        if (v === 2 && loc) await s("09-card-" + id); if (!loc) await s(`08-${p}-card-${id}`);
      }
      for (const c of await g.page.evaluate(() => [...document.querySelectorAll(".looks .chip")].map(b => b.textContent).filter(t => !t.startsWith("Talk")))) { await g.click(c); if (v === 2 && c === "Rolling ladder") await s("09-found"); await g.talk(); }
      if (loc && await g.has('.spot[data-id="goose"]')) { await g.page.evaluate(() => document.querySelector('.spot[data-id="goose"]').click()); await sleep(20); await g.talk(); }
      if (byMouse) { await g.page.mouse.move(2, 2); ok((await g.text(".tally-line")).includes("everything"), "the panel knows you have seen everything"); }
      if (loc) { await g.click("Talk to"); if (v === 2) await s("10-talk"); await g.page.evaluate(() => document.querySelector(".ask").click()); await g.talk(); await g.click("Look around"); }
      await g.click(loc ? "Finish up here" : "Step in"); if (v === 2) await s("11-choice");
      await g.page.evaluate(() => document.querySelector(".ask").click()); await sleep(20); await g.talk(); await g.click(loc ? "Leave" : "Go to bed");
    } else if (p === "pitch") { await g.talk(); await s("12-allies"); if (!g.phone) ok(await g.page.evaluate(() => { const p = document.querySelector("#panel").getBoundingClientRect(); return [...document.querySelectorAll(".ally")].every(a => a.getBoundingClientRect().bottom <= p.bottom) && document.querySelector("#panel .log").scrollHeight <= document.querySelector("#panel .log").clientHeight + 1; }), "all six allies fit"); await g.page.evaluate(k => [...document.querySelectorAll(".ally")].find(b => b.dataset.ally === k).click(), ally); await sleep(20); await g.talk(); await g.click("Side with"); await g.talk(); }
    else if (p === "hearing") { await g.talk(); await s("13-ruling"); await g.click(ruling); await sleep(50); }
  }
  ok((await g.phase()) === "ending", "the audit ends"); await s("14-ending");
}

try {
  { // a whole audit on a desktop, with a reload in the middle
    const g = await open({ width: 1366, height: 768, dsf: 1 });
    await g.shot("d-01-title"); await g.click("Begin the audit"); await audit(g, "bank", "Stamp it: APPROVED", "d-");
    const spots = await g.page.evaluate(() => [...window.__at]); ok(spots.length === 1, `Continue never moves on a desktop: ${spots}`);
    const cut = await g.page.evaluate(() => window.__cut ?? []); ok(cut.length === 0, `every line shows in full: ${cut}`);
    ok((await g.text("#sheet h1")) === "The Long Thaw", "endorsing the Bank gives The Long Thaw");
    ok(await g.page.evaluate(() => document.querySelectorAll("#sheet section li").length === 12), "the summary lists all twelve places, been or missed");
    await g.page.evaluate(() => document.querySelector('[data-do="ornaments"]').click()); await g.shot("d-15-ornaments");
    ok(await g.page.evaluate(() => document.querySelectorAll(".orns li:not(.none)").length >= 10), "ornaments collected on the way are in the drawer");
    await g.page.evaluate(() => document.querySelector("#dlg").close());
    await g.page.goto(GAME, { waitUntil: "load" }); await sleep(200);
    ok((await g.text("#orn-count")) !== "0/36", "a reload keeps the ornaments");
    ok(g.errors.length === 0, "no errors: " + g.errors.join(" | ")); await g.page.close();
  }
  const run = { day: 1, used: 0, visits: [], sol: 10, mer: 10, ally: null, phase: "map", loc: null, clicked: [], telegrams: [], picks: {}, ruling: null };
  const seed = (r, more = {}) => ({ run: { ...run, ...r }, orns: [], clues: [], ends: [], geese: [], places: [], coat: false, audits: 1, ...more });
  // A phone, upright and sideways: one whole audit each. The page itself never
  // scrolls, and the button that moves things on is always on the screen.
  for (const [tag, view] of [["p", { width: 412, height: 780, dsf: 2, mobile: true }], ["l", { width: 860, height: 372, dsf: 2, mobile: true }], ["s", { width: 360, height: 600, dsf: 2, mobile: true }]]) {
    const g = await open(view);
    await g.shot(tag + "-01-title"); await g.click("Begin the audit");
    g.talk = () => g.page.evaluate(() => { let n = 0; while (document.querySelector("#stage.talking") && n < 80) { const b = document.querySelector("#panel .go"), r = b.getBoundingClientRect(); if (r.bottom > innerHeight + 1 || r.top < 0 || r.height < 44) (window.__off ??= []).push(b.textContent + " " + Math.round(r.top) + "-" + Math.round(r.bottom)); if (document.documentElement.scrollHeight > innerHeight + 1) (window.__tall ??= []).push(document.documentElement.scrollHeight); b.click(); n++; } return n; });
    await audit(g, "wick", "Stamp it: REFUSED", tag + "-");
    const bad = await g.page.evaluate(() => [window.__off ?? [], window.__tall ?? []]);
    ok(bad[0].length === 0, `${tag}: the way on is always on screen: ${bad[0].slice(0, 3)}`); ok(bad[1].length === 0, `${tag}: the page never scrolls during play: ${bad[1].slice(0, 3)}`);
    ok(await g.page.evaluate(() => document.documentElement.scrollHeight > innerHeight), `${tag}: an ending does scroll`);
    ok(g.errors.length === 0, `${tag}: no errors: ` + g.errors.join(" | ")); await g.page.close();
  }
  { // fingers: a swipe slides the picture without tapping anything, a tap taps
    const at = seed({ phase: "loc", loc: "exchange", visits: [{ id: "exchange", v: "before", pick: null }], clicked: ["bell"] });
    const g = await open({ width: 412, height: 780, dsf: 2, mobile: true }, at); await g.click("Continue Monday"); await sleep(200);
    const x = () => g.page.evaluate(() => Math.round(document.querySelector(".scroller").scrollLeft)), was = await x(), before = await g.text("#panel");
    ok(await g.has(".swipe"), "a first-timer is told to swipe"); await g.shot("p-20-swipe");
    const cdp = await (g.page.createCDPSession?.() ?? g.page.context().newCDPSession(g.page));
    const touch = (type, tx) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: tx === null ? [] : [{ x: tx, y: 250 }] });
    await touch("touchStart", 320); for (let t = 310; t >= 140; t -= 10) { await touch("touchMove", t); await sleep(16); } await touch("touchEnd", null); await sleep(500);
    ok((await x()) > was + 80, `a swipe slides the picture (${was} to ${await x()})`); ok((await g.text("#panel")) === before, "a swipe taps nothing"); ok(!(await g.has(".swipe")), "the hint goes once you've swiped");
    const small = await g.page.evaluate(() => [...document.querySelectorAll(".spot, .chip, .btn, .menu-btn")].filter(b => b.offsetParent && (b.offsetWidth < 44 || b.offsetHeight < 44)).map(b => b.dataset.id ?? b.textContent + b.offsetWidth + "x" + b.offsetHeight));
    ok(small.length === 0, "nothing to tap is under 44 pixels: " + small);
    const p = await g.page.evaluate(() => { const s = document.querySelector(".scroller"), b = document.querySelector('.spot[data-id="goose"]'); s.scrollLeft = b.offsetLeft - 150; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await sleep(100); await g.page.touchscreen.tap(...p); await sleep(200); ok((await g.text("#panel")).includes("balcony rail"), "a tap finds the goose");
    await g.page.touchscreen.tap(206, 700); await sleep(100); await g.page.evaluate(() => document.querySelector(".menu-btn").click()); await sleep(100); await g.shot("p-21-menu"); ok(await g.has("[data-menu]"), "the menu opens");
    await g.page.evaluate(() => document.querySelector('[data-menu] [data-do="music"]').click()); ok((await g.text('[data-menu] [data-do="music"]')).endsWith("Off"), "the menu turns the music off");
    ok(g.errors.length === 0, "no errors with fingers: " + g.errors.join(" | ")); await g.page.close();
  }
  { // the secret ending, from a save with the clues and the coat
    const visits = ["pub", "bank", "baths", "enough"].map(id => ({ id, v: "before", pick: 0 })).concat(["pub", "bank", "common"].map(id => ({ id, v: "after", pick: 0 })));
    const g = await open({ width: 1366, height: 768, dsf: 1 }, seed({ day: 5, visits, ally: "guild", phase: "hearing", picks: { mid: 0, climax: 0 } }, { clues: ["receipt", "wax", "quilt", "letter"], coat: true }));
    await g.click("Continue Friday"); await g.talk(); await g.click("Take off your coat"); await sleep(50);
    ok((await g.text("#sheet h1")) === "The Third Column", "the coat leads to The Third Column"); ok(g.errors.length === 0, "no errors in the secret ending: " + g.errors.join(" | ")); await g.page.close();
  }
  { // every hotspot can be hit with a real pointer somewhere inside it
    const g = await open({ width: 1366, height: 768, dsf: 1 });
    const { HOTSPOTS } = await import("../js/hotspots.js"), { LOCATIONS } = await import("../js/locations.js");
    const { ALLIES, objectsNow } = await import("../js/engine.js"), scenes = [];
    for (const l of LOCATIONS) for (const v of ["before", "after"]) scenes.push({ l, v, k: `loc_${String(l.n).padStart(2, "0")}_${l.id}_${v}` });
    ALLIES.forEach((ally, i) => { for (const p of ["mid", "climax"]) scenes.push({ ally, p, k: `track_${i + 1}_${ally}_${p === "mid" ? "midpoint" : p}` }); });
    for (const { l, v, k, ally, p } of scenes) {
      if (!HOTSPOTS[k]) continue;
      if (p) {
        const visits = ["pub", "bank", "baths", "enough"].map(id => ({ id, v: "before", pick: 0 })).concat((p === "mid" ? ["pub"] : ["pub", "bank", "common"]).map(id => ({ id, v: "after", pick: 0 })));
        const r = { day: p === "mid" ? 3 : 4, ally, phase: p, visits }; r.clicked = [objectsNow({ ...run, ...r })[0][0]];
        await hit(k, seed(r)); continue;
      }
      const visits = v === "before" ? [{ id: l.id, v, pick: null }] : [...["pub", "bank", "baths", "enough"].map(id => ({ id, v: "before", pick: 0 })), { id: l.id, v, pick: null }];
      await hit(k, seed({ day: v === "before" ? 1 : 3, ally: v === "before" ? null : "guild", phase: "loc", loc: l.id, visits, clicked: [l.before.objects[0][0]] }));
    }
    async function hit(k, save) {
      const h = await open({ width: 1366, height: 768, dsf: 1 }, save);
      await h.click("Continue"); await sleep(60);
      const blocked = await h.page.evaluate(() => [...document.querySelectorAll(".spot")].filter(b => { const r = b.getBoundingClientRect(); for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) if (document.elementFromPoint(r.left + r.width * i / 8, r.top + r.height * j / 8) === b) return false; return true; }).map(b => b.dataset.id));
      ok(blocked.length === 0, `${k}: hotspots buried under others: ${blocked}`);
      if (SHOTS) { await h.page.addStyleTag({ content: '.spot{border-color:#ff0!important}.spot[data-label]::after{opacity:1!important}.spot.secret{border-color:#f0f!important}' }); const e = await h.page.$("#stage"); await sleep(150); await e.screenshot({ path: path.join(SHOTS, `h-${k}.png`) }); }
      await h.page.close();
    }
    await g.page.close();
  }
} catch (e) { fail++; console.error("FAIL: the suite stopped:", e); }
await browser.close(); server.close();
console.log(`glutmas-audit browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
