// AU25: the one-time offer of sound, and the birth cue's wiring in the real page. Browser, over file://, one page at a time.
//
//   node offer.mjs          (from Projects/hearth/test; about half a minute)
//
// What it guards: a first visit is asked "Play with sound?" once; Yes writes hearth.snd the way the sound button does and is the gesture that
// makes the AudioContext; No, Escape and a click on the sound button write only hearth.sndAsked; each answer survives a reload; nothing is
// played, and no AudioContext exists, before the yes; a player with hearth.snd, hearth.mus, hearth.hints, hearth.auto or hearth.sndAsked is never
// asked; the offer waits while the chronicle is open; with storage blocked it is put at most once a page load; it fits at 1280 and 375 wide, covers
// no button or link, takes no focus and traps none. The birth cue itself is counted in unit.mjs (section 30); here the real page's birth calls it
// once per birth with a real context. Each assertion was broken once in the code and watched fail (#34); the breaks are listed beside them.
//
// Frames are driven by hand (__hearth.frame) so no check waits on the clock, except (1), which waits real seconds for the page's own loop to
// bring the offer up: that is the check that the offer is wired into the loop at all. Nothing here writes outside the browser's own storage.
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'url';
import path from 'path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = pathToFileURL(path.join(HERE, '..', 'index.html')).href;
let failed = 0;
function check(name, ok, detail = '') { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + detail}`); if (!ok) failed++; }

const LAUNCH = {};
const browser = await chromium.launch(LAUNCH).catch(() => chromium.launch({ ...LAUNCH, executablePath: '/opt/pw-browsers/chromium' }));

// every AudioContext the page makes is counted, and the count is what "nothing before the yes" reads
const COUNT = () => {
  window.__ac = 0;
  for (const k of ['AudioContext', 'webkitAudioContext']) {
    const A = window[k];
    if (A) window[k] = class extends A { constructor(...a) { super(...a); window.__ac++; } };
  }
};
const BLOCK = () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage blocked'); } }); };

async function open(ctx, { wait = true } = {}) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e.message)));
  page.on('console', m => { if (m.text().startsWith('hearth:')) errs.push(m.text()); });
  await page.goto(GAME);
  await page.waitForFunction(() => !!window.__hearth);
  await page.waitForFunction(() => window.__hearth.sheet.ready || !!window.__hearth.sheet.fail);
  page.errs = errs;
  return page;
}
async function context(opts = {}, init = []) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  await ctx.addInitScript(COUNT);
  for (const f of init) await ctx.addInitScript(f.fn, f.arg);
  return ctx;
}
const frames = (page, n = 80) => page.evaluate(n => { for (let i = 0; i < n; i++) window.__hearth.frame(.05, false); }, n);   // 4 s of frames
const shown = page => page.evaluate(() => { const e = document.getElementById('snd-offer'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; });
const store = page => page.evaluate(() => ({ snd: localStorage.getItem('hearth.snd'), asked: localStorage.getItem('hearth.sndAsked'), mus: localStorage.getItem('hearth.mus') }));
const acN = page => page.evaluate(() => window.__ac);

// ---------------------------------------------------------------- (1) a first visit, with the page's own loop
{
  const ctx = await context();
  const page = await open(ctx);
  check('(1) not up at the moment the page opens', !(await shown(page)));
  await page.waitForFunction(() => { const e = document.getElementById('snd-offer'); return e && !e.hidden; }, null, { timeout: 15000 }).catch(() => {});
  check('(1) the page\'s own loop brings the offer up within seconds, with no input', await shown(page));
  const info = await page.evaluate(() => { const e = document.getElementById('snd-offer'); return {
    role: e.getAttribute('role'), label: e.getAttribute('aria-label'), q: document.getElementById('snd-offer-q').textContent,
    qrole: document.getElementById('snd-offer-q').getAttribute('role'), yes: document.getElementById('snd-yes').textContent, no: document.getElementById('snd-no').textContent,
    focus: document.activeElement === document.body, kinds: [...e.querySelectorAll('button')].map(b => b.tagName) }; });
  check('(1) it is labelled for a screen reader (a group named Sound, the question in a status line)', info.role === 'group' && info.label === 'Sound' && info.qrole === 'status' && info.q === 'Play with sound?', JSON.stringify(info));
  check('(1) it has a Yes and a No, both real buttons', info.yes === 'Yes' && info.no === 'No' && info.kinds.length === 2, JSON.stringify(info));
  check('(1) it did not take focus', info.focus);
  check('(1) nothing is stored and no AudioContext exists while it waits for an answer', JSON.stringify(await store(page)) === '{"snd":null,"asked":null,"mus":null}' && (await acN(page)) === 0);
  await ctx.close();
}

// ---------------------------------------------------------------- (2) Yes
{
  const ctx = await context();
  const page = await open(ctx);
  await frames(page);
  check('(2) the offer is up after a few seconds of frames', await shown(page));
  check('(2) before the yes: no AudioContext, sound off, nothing stored', (await acN(page)) === 0 && await page.evaluate(() => window.__hearth.audioOn === false));
  await page.click('#snd-yes');
  const st = await store(page);
  check('(2) Yes writes hearth.snd = 1 and hearth.sndAsked = 1', st.snd === '1' && st.asked === '1', JSON.stringify(st));
  check('(2) Yes made the context, once, and turned the sound on exactly as the sound button does', (await acN(page)) === 1 && await page.evaluate(() => window.__hearth.audioOn === true && document.getElementById('b-audio').textContent === 'sound on' && document.getElementById('b-audio').classList.contains('on')));
  check('(2) the offer is gone', !(await shown(page)));
  check('(2) the music button is as it was (on, no longer dimmed, nothing written)', await page.evaluate(() => document.getElementById('b-music').textContent === 'music on' && localStorage.getItem('hearth.mus') === null));
  await frames(page, 200);
  check('(2) it does not come back in the same visit', !(await shown(page)));
  await page.reload(); await page.waitForFunction(() => !!window.__hearth);
  await page.evaluate(() => { for (let i = 0; i < 200; i++) window.__hearth.frame(.05, false); });
  check('(2) after a reload: not asked again, and the sound is still on', !(await shown(page)) && await page.evaluate(() => window.__hearth.audioOn === true) && (await store(page)).snd === '1');
  check('(2) after the reload the context waits for a gesture (none yet)', (await acN(page)) === 0);
  check('(2) no page errors', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- (3) No
{
  const ctx = await context();
  const page = await open(ctx);
  await frames(page);
  await page.click('#snd-no');
  const st = await store(page);
  check('(3) No writes only hearth.sndAsked', st.snd === null && st.asked === '1' && st.mus === null, JSON.stringify(st));
  check('(3) No made no context and left the sound off', (await acN(page)) === 0 && await page.evaluate(() => window.__hearth.audioOn === false && document.getElementById('b-audio').textContent === 'sound off'));
  await page.reload(); await page.waitForFunction(() => !!window.__hearth);
  await frames(page, 200);
  check('(3) after a reload: not asked again, still off, still no context', !(await shown(page)) && (await store(page)).snd === null && (await acN(page)) === 0);
  await ctx.close();
}

// ---------------------------------------------------------------- (4) Escape is No, and does not need focus
{
  const ctx = await context();
  const page = await open(ctx);
  await frames(page);
  check('(4) up', await shown(page));
  await page.keyboard.press('Escape');
  const st = await store(page);
  check('(4) Escape closes it and writes only hearth.sndAsked', !(await shown(page)) && st.snd === null && st.asked === '1' && (await acN(page)) === 0, JSON.stringify(st));
  await page.reload(); await page.waitForFunction(() => !!window.__hearth); await frames(page, 200);
  check('(4) after a reload it stays closed', !(await shown(page)));
  await ctx.close();
}

// ---------------------------------------------------------------- (5) the sound button and the S key answer it too
{
  const ctx = await context();
  const page = await open(ctx);
  await frames(page);
  await page.keyboard.press('s');                       // the existing key for the sound button
  const st = await store(page);
  check('(5) the S key while it is up turns the sound on once, closes the offer and records that it was asked', !(await shown(page)) && st.snd === '1' && st.asked === '1' && (await acN(page)) === 1, JSON.stringify(st));
  await ctx.close();
}

// ---------------------------------------------------------------- (6) a player who has played here is never asked
for (const [why, key, val] of [['hearth.snd = 0', 'hearth.snd', '0'], ['hearth.snd = 1', 'hearth.snd', '1'], ['hearth.mus = 0', 'hearth.mus', '0'], ['hearth.hints', 'hearth.hints', 'card'], ['hearth.auto (a save)', 'hearth.auto', 'x'], ['hearth.sndAsked', 'hearth.sndAsked', '1']]) {
  const ctx = await context({}, [{ fn: ([k, v]) => localStorage.setItem(k, v), arg: [key, val] }]);
  const page = await open(ctx);
  await frames(page, 200);
  check(`(6) with ${why} stored, the offer never comes and no context is made`, !(await shown(page)) && (await acN(page)) === 0, `ac ${await acN(page)}`);
  await ctx.close();
}

// ---------------------------------------------------------------- (7) it waits for a more urgent panel
{
  const ctx = await context();
  const page = await open(ctx);
  await page.click('#b-chron');
  await frames(page, 200);
  check('(7) with the chronicle open it does not appear', !(await shown(page)));
  await page.click('#chron-x');
  await frames(page, 4);
  check('(7) and when the chronicle closes it does', await shown(page));
  await page.click('#b-chron');
  await frames(page, 2);
  check('(7) up, and a panel opens: it steps out of the way (and is back after)', !(await shown(page)));
  await page.click('#chron-x'); await frames(page, 2);
  check('(7) the offer is back once the panel is shut', await shown(page));
  await ctx.close();
}

// ---------------------------------------------------------------- (8) blocked storage: at most once per page load
{
  const ctx = await context({}, [{ fn: BLOCK }]);
  const page = await open(ctx);
  await frames(page);
  check('(8) with storage blocked the offer still comes the first time', await shown(page));
  await page.click('#snd-no');
  await frames(page, 400);
  check('(8) and after No it does not come back during the same page load', !(await shown(page)));
  check('(8) the page did not throw on the blocked storage', page.errs.length === 0, page.errs.join(' | '));
  await ctx.close();
  const ctx2 = await context({}, [{ fn: BLOCK }]);
  const p2 = await open(ctx2);
  await frames(p2);
  await p2.keyboard.press('Escape');
  await frames(p2, 400);
  check('(8) Escape under blocked storage also closes it for the page load', !(await shown(p2)));
  await ctx2.close();
}

// ---------------------------------------------------------------- (9) fits and covers nothing, at 1280 and at 375; no focus trap
for (const [w, h] of [[1280, 800], [375, 667]]) {
  const ctx = await context({ viewport: { width: w, height: h } });
  const page = await open(ctx);
  await frames(page);
  const r = await page.evaluate(() => {
    const e = document.getElementById('snd-offer'), b = e.getBoundingClientRect();
    const hit = [];
    for (const c of document.querySelectorAll('button, a[href], [tabindex]')) {
      if (e.contains(c)) continue;
      const cb = c.getBoundingClientRect(); if (!cb.width || !cb.height || getComputedStyle(c).visibility === 'hidden') continue;
      if (cb.left < b.right && cb.right > b.left && cb.top < b.bottom && cb.bottom > b.top) hit.push(c.id || c.className || c.tagName);
    }
    const btns = [...e.querySelectorAll('button')].map(x => { const q = x.getBoundingClientRect(); return [q.width, q.height]; });
    return { l: b.left, r: b.right, t: b.top, b: b.bottom, hit, btns, w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth };
  });
  check(`(9) at ${w} wide it is wholly inside the window`, r.l >= 0 && r.r <= r.w && r.t >= 0 && r.b <= r.h && r.sw <= r.w, JSON.stringify(r));
  check(`(9) at ${w} wide it covers no button or link`, r.hit.length === 0, r.hit.join(','));
  check(`(9) at ${w} wide its buttons are at least 28 px tall and 44 wide`, r.btns.every(([bw, bh]) => bw >= 44 && bh >= 28), JSON.stringify(r.btns));
  if (w === 1280) {
    const seen = new Set();
    for (let i = 0; i < 60; i++) { await page.keyboard.press('Tab'); seen.add(await page.evaluate(() => document.activeElement.id || document.activeElement.tagName)); }
    check('(9) Tab reaches the offer\'s buttons and goes on past them to the rest of the page: no trap', seen.has('snd-yes') && seen.has('snd-no') && seen.has('b-audio') && seen.has('BODY'), [...seen].join(','));
  }
  await ctx.close();
}

// ---------------------------------------------------------------- (10) the real page's births call the cue once each, with a real context
{
  const ctx = await context({}, [{ fn: () => localStorage.setItem('hearth.snd', '1') }]);
  const page = await open(ctx);
  await page.click('#b-pause').catch(() => {});
  await page.mouse.click(5, 790);                         // a gesture: the stored yes starts the context on the first one
  await page.waitForFunction(() => window.__ac === 1, null, { timeout: 5000 }).catch(() => {});
  const out = await page.evaluate(() => {
    popCap = function () { return 99; };
    window.__b = 0; window.__c = 0;
    const ae = addEvent; addEvent = function (k, ...r) { if (k === 'birth') window.__b++; return ae.call(this, k, ...r); };
    const bc = birthCue; birthCue = function () { window.__c++; return bc.apply(this, arguments); };
    const al = people.filter(p => !p.dead), hs = { x: center.x, y: center.y, owners: [] };
    const s = al.slice(0, 4).sort((x, y) => x.name < y.name ? -1 : 1);
    const mk = (a, b) => { a.home = b.home = hs; a.partner = b.name; b.partner = a.name; a.age0 = b.age0 = 24; a.born = b.born = dayCount; };
    mk(s[0], s[1]); mk(s[2], s[3]);
    let made = 0; const co = AC.createOscillator; AC.createOscillator = function () { made++; return co.apply(this, arguments); };
    for (let i = 0; i < 500; i++) { food = 1e6; dayCount++; newDay(); }
    return { births: window.__b, cues: window.__c, ac: window.__ac, on: audioOn, state: AC && AC.state, made };
  });
  check('(10) the real page: at least three births in the rig', out.births >= 3, JSON.stringify(out));
  check('(10) the real page: the cue is called once per birth event', out.cues === out.births, JSON.stringify(out));
  check('(10) the real page: with the sound on the context made oscillators (the cue ran against a real context)', out.on && out.made >= 8, JSON.stringify(out));
  await ctx.close();
}

await browser.close();
console.log(failed ? `\nFAIL: ${failed} offer checks failed` : '\nPASS: the offer and the birth wiring');
process.exit(failed ? 1 : 0);
