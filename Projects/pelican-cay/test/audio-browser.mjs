// audio-browser.mjs — Pelican Cay's sound in real Chromium: what the page asks
// for on each click, and how loud each cue is (rendered offline, no ffmpeg).
//   node test/audio-browser.mjs
// Needs Tools/board-check's npm install. Lines and holds are in audio.mjs.

import { serve, launch, prepPage, settle } from "../../../Tools/board-check/harness.mjs";
import { openStudio, peakDb, rmsDb, lufs, SFX } from "../tools/render-cues.mjs";
import { TRACK_NAMES, STING_NAMES } from "../js/music.js";

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log("  ok   ", msg); }
  else { fail++; console.error("  FAIL:", msg); }
}
const server = await serve(0), base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();

// The page with every call to sfx, sting and play written down, arguments and all.
async function open(page) {
  await page.goto(`${base}/Projects/pelican-cay/index.html`, { waitUntil: "load" });
  await settle(page, 200);
  await page.evaluate(async () => {
    const { music } = await import("/Projects/pelican-cay/js/music.js");
    window.__log = [];
    window.__starts = 0;
    for (const k of ["sfx", "sting", "play"]) {
      const real = music[k];
      music[k] = function (...a) { window.__log.push([k, ...a]); return real.apply(this, a); };
    }
    for (const C of [OscillatorNode, AudioBufferSourceNode]) {
      const real = C.prototype.start;
      C.prototype.start = function (...a) { window.__starts++; return real.apply(this, a); };
    }
  });
}
// Click something and return the calls it caused, without the play() that
// every redraw makes unless asked for.
const click = (page, sel, { withPlay = false } = {}) => page.evaluate((sel, withPlay) => {
  window.__log.length = 0;
  const el = document.querySelector(sel);
  if (!el) throw new Error(`nothing matches ${sel}`);
  el.click();
  return window.__log.filter(x => withPlay || x[0] !== "play");
}, sel, withPlay);
const newGame = async page => {
  if (await page.$('[data-action="title"]')) await click(page, '[data-action="title"]');
  await click(page, '[data-action="new"]');
};
// Answer the Check on screen, strongly or not, whichever kind it is.
const answer = (page, strong) => page.evaluate(async strong => {
  const { SCENES, TIERS } = await import("/Projects/pelican-cay/js/story.js");
  const q = document.querySelector(".q").textContent.trim();
  const plain = s => s.replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1").trim();
  const ck = Object.values(SCENES).map(s => s.check).find(c => plain(c.prompt) === q);
  if (!ck) throw new Error(`no Check reads: ${q}`);
  if (ck.kind === "choice") {
    const i = ck.options.findIndex(o => TIERS[o.tier].strong === strong);
    document.querySelector(`[data-answer="${i}"]`).click();
  } else {
    document.querySelector("#typed-in").value = strong ? ck.answers.find(a => a.tier === "best").match[0] : "zzz";
    document.querySelector('[data-form="typed"]').requestSubmit();
  }
}, strong);

try {
  const page = await prepPage(browser, base, { width: 1000, height: 800, dsf: 1 });
  await open(page);
  await page.evaluate(() => localStorage.clear());
  await open(page);
  ok(await page.evaluate(async () => (await import("/Projects/pelican-cay/js/music.js")).music.ctx === null), "no sound before the first click");
  await page.click('[data-action="new"]');

  // The tap. Every option of a decision and of a Check, wherever the shuffle
  // put it, asks for exactly one tap, first, and tells it nothing else.
  console.log("\nthe tap");
  const seen = [];
  for (const sys of ["shared", "market", "planned"]) for (const visit of ["new card", "seen card"]) {
    await newGame(page);
    const got = await click(page, `[data-pick="${sys}"]`);
    ok(JSON.stringify(got[0]) === '["sfx","tap"]' && got.filter(x => x[1] === "tap").length === 1, `picking ${sys} (${visit}) taps once, first (${JSON.stringify(got)})`);
    seen.push([visit, JSON.stringify(got)]);
  }
  for (const v of ["new card", "seen card"]) ok(new Set(seen.filter(x => x[0] === v).map(x => x[1])).size === 1, `all three picks sound the same (${v})`);
  for (const i of [0, 1, 2, 3]) {
    await newGame(page);
    await click(page, '[data-pick="market"]');
    await click(page, '[data-action="to-check"]');
    const got = await click(page, `[data-answer="${i}"]`);
    ok(JSON.stringify(got[0]) === '["sfx","tap"]' && got.filter(x => x[1] === "tap").length === 1, `Check answer ${i + 1} taps once, first (${JSON.stringify(got)})`);
  }

  // The stings: a whole game per tier, with different systems each time.
  console.log("\nthe ending stings");
  for (const [strong, want, sys] of [[4, "bright", "shared"], [3, "warm", "market"], [2, "warm", "planned"], [1, "gentle", "market"], [0, "gentle", "shared"]]) {
    await newGame(page);
    let end;
    for (let stage = 0; stage < 4; stage++) {
      await click(page, `[data-pick="${sys}"]`);
      await click(page, '[data-action="to-check"]');
      await answer(page, stage < strong);
      const got = await click(page, '[data-action="advance"]', { withPlay: true });
      if (stage < 3) { if (got.some(x => x[0] === "sting")) ok(false, `no sting before the end (stage ${stage + 1})`); } else end = got;
    }
    ok(JSON.stringify(end) === JSON.stringify([["sting", want], ["play", "home"]]), `${strong} strong Checks: the ${want} sting, then the home track (${JSON.stringify(end)})`);
  }

  // Mute: the old key, the old shape, and nothing at all starts.
  console.log("\nmute");
  await click(page, "#music-btn");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("pelican-cay-settings")));
  ok(saved && JSON.stringify(saved.data ?? saved.state ?? saved).includes('"music":false'), `the mute is saved under pelican-cay-settings (${JSON.stringify(saved)})`);
  await open(page);
  ok(await page.$eval("#music-btn", b => b.getAttribute("aria-pressed")) === "false", "it survives a reload");
  await newGame(page);
  for (let stage = 0; stage < 4; stage++) {
    await click(page, '[data-pick="planned"]');
    await click(page, '[data-action="to-check"]');
    await answer(page, true);
    await click(page, '[data-action="advance"]');
  }
  await settle(page, 300);
  ok(await page.evaluate(() => window.__starts) === 0, "a whole muted game, ending and all, starts no sound");
  await click(page, "#music-btn");
  await click(page, '[data-action="new"]');
  await click(page, '[data-pick="planned"]');
  ok(await page.evaluate(() => window.__starts) > 0, "unmuted, the same clicks do");
  await page.close();

  // Levels.
  console.log("\nlevels");
  const studio = await openStudio(browser, base);
  const peaks = {};
  for (const s of SFX) peaks[s] = peakDb((await studio.render({ sfx: s })).ch);
  const mid = Object.values(peaks).sort((a, b) => a - b)[2];
  console.log(`  the five older effects: ${SFX.map(s => `${s} ${peaks[s].toFixed(1)}`).join(", ")}; median ${mid.toFixed(1)} dBFS`);
  const tap = await studio.render({ sfx: "tap" }), again = await studio.render({ sfx: "tap", seed: 99 });
  ok(tap.ch.every((d, c) => d.every((x, i) => x === again.ch[c][i])) && peakDb(tap.ch) > -60, "every tap is the same samples, with nothing random in it");
  const near = (name, p) => ok(Math.abs(p - mid) <= 3 && p <= -3, `${name} peaks within 3 dB of the older effects' median (${p.toFixed(1)} dBFS)`);
  near("the tap", peakDb(tap.ch));
  // The page calls sting() and then play("home") in one click, and both fade the
  // night track. From the sting's first note (0.3 s) on, what is left of the
  // night, reverb and all, has to be out of its way. Two moments in the tune.
  const night = [];
  for (const at of [8, 11]) night.push([at, (await studio.render({ leave: "night", at, sting: "gentle" })).ch]);
  for (const s of STING_NAMES) {
    const { ch } = await studio.render({ sting: s });
    for (const [at, old] of night) {
      ok(rmsDb(old, at - 1, at) > -40, `the night track is sounding before the ending (${rmsDb(old, at - 1, at).toFixed(1)} dBFS)`);
      for (const [a, b] of [[0.3, 0.9], [0.9, 2.1]]) {
        const over = rmsDb(ch, a, b) - rmsDb(old, at + a, at + b);
        ok(over >= 20, `left at ${at} s, the night is 20 dB under the ${s} sting from ${a} to ${b} s (${over.toFixed(1)})`);
      }
    }
  }
  for (const s of STING_NAMES) {
    const { ch, hold } = await studio.render({ sting: s });
    near(`the ${s} sting`, peakDb(ch));
    ok(peakDb(ch, hold) < -50, `the ${s} sting has died away when the home track may start (${hold.toFixed(2)} s, ${peakDb(ch, hold).toFixed(0)} dBFS after)`);
  }
  for (const t of TRACK_NAMES) {
    const a = (await studio.render({ track: t, chorus: 0 })).ch, b = (await studio.render({ track: t, chorus: 1 })).ch;
    const la = lufs(a), lb = lufs(b);
    ok(la > -40 && Math.abs(la - lb) <= 2, `${t}: the variation is within 2 dB of the original (${la.toFixed(1)}, ${lb.toFixed(1)} LUFS)`);
    ok(peakDb(b) <= -3, `${t}: the variation peaks at or below -3 dBFS (${peakDb(b).toFixed(1)})`);
  }
  await studio.close();
} finally {
  await browser.close();
  server.close();
}
console.log(`\npelican-cay audio in a browser: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
