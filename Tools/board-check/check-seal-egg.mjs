// check-seal-egg.mjs: the Anathema Archive card's wax seal plays its clip, stops
// it on the next activation, and is reachable and usable from the keyboard.
//
// The seal (#p-seal) sits INSIDE the card's <a class="notice">, so the test is
// as much about what must not happen: no activation may follow the card's link.
// The audio element is stubbed (play and pause are recorded, paused is a flag),
// because the browser the suite runs in has no mp3 decoder and a real play()
// would reject; what is asserted is the page's own handler, not the codec.
// Covered: volume 0.4; play then pause over two activations by mouse and by
// Enter and by Space; the end of the clip resets the state; a rejected play()
// is caught (the harness hides unhandledrejection events, so the stub's promise
// records whether anything attached a handler); the seal is a focusable button reached by Tab, with a label and no
// aria-hidden, and a visible focus ring; the page never navigates.
//
// Exit code 1 on any failure (#13).

import { serve, launch, prepPage, settle } from './harness.mjs';

const PORT = 8174;
const BASE = `http://127.0.0.1:${PORT}`;
const server = await serve(PORT);
const browser = await launch();
let checks = 0, failures = 0;
const ok = (cond, what, detail = '') => {
  checks++;
  if (!cond) failures++;
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`);
};
const calls = page => page.evaluate(() => window.__egg.calls.slice());
const reset = page => page.evaluate(() => { window.__egg.calls.length = 0; window.__egg.paused = true; window.__egg.reject = false; window.__egg.handled = false; });

try {
  for (const [width, height, mobile] of [[1280, 900, false], [375, 800, true]]) {
    console.log(`\n${width} x ${height}`);
    const page = await prepPage(browser, BASE, { width, height, dsf: 1, mobile });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await settle(page, 1000);
    const start = page.url();
    await page.evaluate(() => {
      window.__egg = { calls: [], paused: true, reject: false, handled: false };
      const a = document.getElementById('easter-egg-audio');
      Object.defineProperty(a, 'paused', { get: () => window.__egg.paused });
      a.play = () => { window.__egg.calls.push('play'); if (window.__egg.reject) { const p = Promise.reject(new Error('NotAllowedError')); const catchIt = p.catch.bind(p), thenIt = p.then.bind(p); p.catch = f => { window.__egg.handled = true; return catchIt(f); }; p.then = (f, g) => { if (g) window.__egg.handled = true; return thenIt(f, g); }; return p; } window.__egg.paused = false; return Promise.resolve(); };
      a.pause = () => { window.__egg.calls.push('pause'); window.__egg.paused = true; };
    });

    const info = await page.evaluate(() => {
      const s = document.getElementById('p-seal'), a = document.getElementById('easter-egg-audio');
      return { tab: s.getAttribute('tabindex'), role: s.getAttribute('role'), label: s.getAttribute('aria-label') || '',
        hidden: s.hasAttribute('aria-hidden'), volume: a.volume, inLink: !!s.closest('a.notice') };
    });
    ok(info.inLink, 'the seal is inside a link card (so the card must be kept out of it)');
    ok(info.tab === '0' && info.role === 'button', 'the seal is tabindex 0 and role button', `${info.tab} ${info.role}`);
    ok(info.label.length > 3 && !info.hidden, 'the seal has an aria-label and no aria-hidden', JSON.stringify(info.label));
    ok(Math.abs(info.volume - 0.4) < 1e-9, 'the clip plays at volume 0.4', String(info.volume));

    // Reached by Tab (not focus()): count the presses from the top of the page.
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
    let reached = -1;
    for (let i = 1; i <= 600; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement && document.activeElement.id === 'p-seal')) { reached = i; break; }
    }
    ok(reached > 0, 'Tab reaches the seal', `after ${reached} presses`);
    const ring = await page.evaluate(() => { const c = getComputedStyle(document.getElementById('p-seal')); return [c.outlineStyle, parseFloat(c.outlineWidth)]; });
    ok(ring[0] !== 'none' && ring[1] >= 2, 'a focus ring shows on the seal after Tab', ring.join(' '));

    // Keyboard: Enter plays, Enter stops; Space plays, Space stops.
    for (const key of ['Enter', ' ']) {
      await reset(page);
      await page.keyboard.press(key);
      await page.keyboard.press(key);
      const c = await calls(page);
      ok(c.join() === 'play,pause', `${key === ' ' ? 'Space' : 'Enter'} twice: play then pause`, c.join());
    }
    ok(page.url() === start, 'the keyboard never followed the card link', page.url());

    // Mouse: a real click at the seal's middle.
    await page.evaluate(() => document.getElementById('p-seal').scrollIntoView({ block: 'center' }));
    await settle(page, 400);
    const pt = await page.evaluate(() => { const r = document.getElementById('p-seal').getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const on = document.elementFromPoint(x, y); return { x, y, hit: !!(on && on.closest('#p-seal')) }; });
    ok(pt.hit, 'the seal is what a click at its middle lands on');
    await reset(page);
    await page.mouse.click(pt.x, pt.y);
    await page.mouse.click(pt.x, pt.y);
    await new Promise(r => setTimeout(r, 150));
    const c2 = await calls(page);
    ok(c2.join() === 'play,pause', 'a mouse click twice: play then pause', c2.join());
    ok(page.url() === start, 'the click never followed the card link', page.url());

    // The end of the clip resets: after "ended" the next activation plays again.
    await reset(page);
    await page.mouse.click(pt.x, pt.y);
    await page.evaluate(() => { window.__egg.paused = true; document.getElementById('easter-egg-audio').dispatchEvent(new Event('ended')); });
    await page.mouse.click(pt.x, pt.y);
    const c3 = await calls(page);
    ok(c3.join() === 'play,play', 'after the clip ends the next activation plays again', c3.join());

    // A rejected play() is caught and leaves the seal usable.
    await reset(page);
    await page.evaluate(() => { window.__egg.reject = true; });
    await page.mouse.click(pt.x, pt.y);
    await new Promise(r => setTimeout(r, 150));
    const handled = await page.evaluate(() => window.__egg.handled);
    ok(handled, 'a rejected play() is caught (the promise gets a handler)');
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(`\n${checks} checks, ${failures} failed`);
process.exit(failures ? 1 : 0);
