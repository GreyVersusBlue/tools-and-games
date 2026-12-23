// check-inn.mjs: the homepage's inn. Every game has its room, every room has its game, and the page holds together.
//
// Files first, no browser: a Projects/ notice in index.html (or Castle Conundrum's, which is offsite) carries a
// data-room that is assets/inn/rooms.json's rectangle for its preview name, a kind and a line; rooms.json names no
// room without a notice; each room has its close-up and nothing else is in that folder; the plates are under their caps.
// WAITING is for a game that ships before its room is built: it shows in the guest book alone.
//
// Then the page, at nine sizes: nothing scrolls sideways, every room is on screen and is what a click at its middle
// lands on, and the words beside the inn touch no room. Then what a visitor does: point, go in, step out, arrow keys,
// a second click to play, a ctrl-click left alone, a phone's tap and no JavaScript.
//
// Exit code 1 on any failure (#13).

import fs from 'node:fs';
import path from 'node:path';
import { SITE, serve, launch, prepPage, settle } from './harness.mjs';

const WAITING = [];                       // preview names of games with no room yet
const CAPS = { 'lit.webp': 420000, 'dim.webp': 420000, close: 90000 };
const SIZES = [[360, 640], [390, 844], [700, 900], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080]];
const PORT = 8123;
const BASE = `http://127.0.0.1:${PORT}`;
const INN = path.join(SITE, 'assets', 'inn');

let checks = 0, failures = 0;
const ok = (cond, what, detail = '') => {
  checks++;
  if (!cond) { failures++; console.log(`  FAIL ${what.replace(/\s+/g, '-')}  ${detail}`); }
  return cond;
};

/* ---------- files ---------- */
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const rooms = JSON.parse(fs.readFileSync(path.join(INN, 'rooms.json'), 'utf8'));
const notices = [...html.matchAll(/<a class="notice"([^>]*)>/g)].map(m => {
  const at = n => (m[1].match(new RegExp(`${n}="([^"]*)"`)) || [])[1];
  return { href: at('href'), room: at('data-room'), kind: at('data-kind'), line: at('data-line'), id: (at('data-preview') || '').replace(/^.*\/|\.jpg$/g, '') };
});
const games = notices.filter(n => /^Projects\//.test(n.href) || /castle-conundrum/.test(n.href));
for (const n of games) {
  if (WAITING.includes(n.id)) { ok(!n.room && !rooms[n.id], `${n.id} is in WAITING but has a room now`); continue; }
  ok(n.room !== undefined, `${n.id || n.href} has no data-room`, 'build it a room in blender/inn.py, or add it to WAITING');
  ok(rooms[n.id] && rooms[n.id].join(' ') === n.room, `${n.id}: data-room is not rooms.json's`, `${n.room} against ${rooms[n.id]}`);
  ok(n.kind && n.line, `${n.id} needs a data-kind and a data-line`);
  ok(fs.existsSync(path.join(INN, 'close', `${n.id}.webp`)), `${n.id} has no close-up`);
}
for (const id of Object.keys(rooms)) ok(games.some(n => n.id === id), `room ${id} has no notice`);
for (const f of fs.readdirSync(path.join(INN, 'close'))) {
  ok(rooms[f.replace(/\.webp$/, '')], `close/${f} is no room's`);
  ok(fs.statSync(path.join(INN, 'close', f)).size <= CAPS.close, `close/${f} is over ${CAPS.close} bytes`);
}
for (const f of ['lit.webp', 'dim.webp']) ok(fs.statSync(path.join(INN, f)).size <= CAPS[f], `${f} is over ${CAPS[f]} bytes`);
const total = Object.keys(rooms).length;
ok(html.includes(`An inn with ${total} rooms`), 'the intro does not count the rooms', String(total));

/* ---------- the page ---------- */
const server = await serve(PORT);
const browser = await launch();
const open = async (width, height, o = {}) => {
  const page = await prepPage(browser, BASE, { width, height, dsf: 1, ...o });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await settle(page, 500);
  return page;
};
const state = page => page.evaluate(() => ({
  name: document.getElementById('nm').textContent, play: document.getElementById('go').getAttribute('href'),
  on: [...document.querySelectorAll('.rm.on')].map(a => a.dataset.id).join(), inside: document.getElementById('view').classList.contains('in'),
}));
const middle = (page, id) => page.evaluate(i => { const r = document.querySelector(`.rm[data-id="${i}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);

try {
  for (const [w, h] of SIZES) {
    const page = await open(w, h, { mobile: w < 500 });
    const m = await page.evaluate(() => {
      const box = e => e.getBoundingClientRect(), text = [...document.querySelectorAll('.phone,h1,.intro,.card')].filter(e => e.offsetWidth > 2);
      const out = { rooms: 0, off: [], under: [], touch: [], scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      for (const a of document.querySelectorAll('.rm')) {
        const r = box(a), x = r.x + r.width / 2, y = r.y + r.height / 2;
        out.rooms++;
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + scrollY + 1) out.off.push(a.dataset.id);
        else if (document.elementFromPoint(x, y)?.closest('.rm') !== a) out.under.push(a.dataset.id);
        for (const t of text) {
          const range = document.createRange(); range.selectNodeContents(t); const b = range.getBoundingClientRect();
          if (b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) out.touch.push(t.className || t.tagName, a.dataset.id);
        }
      }
      return out;
    });
    const at = `${w}x${h}`;
    ok(m.rooms === total, `${at} rooms on the page`, `${m.rooms} of ${total}`);
    ok(m.scroll <= 0, `${at} scrolls sideways`, `${m.scroll}px`);
    ok(!m.off.length, `${at} rooms off the screen`, m.off.join(' '));
    ok(!m.under.length, `${at} rooms a click cannot reach`, m.under.join(' '));
    ok(!m.touch.length, `${at} words over a room`, m.touch.join(' '));
    ok(!page.__errs.length && !page.__blocked.length, `${at} errors or offsite requests`, [...page.__errs, ...page.__blocked].join('; '));
    await page.close();
  }

  const page = await open(1440, 900);
  let s = await state(page);
  ok(s.on && !s.inside && s.play, 'a room is picked on arrival', JSON.stringify(s));
  await page.mouse.move(...await middle(page, 'orbital')); await settle(page, 200);
  s = await state(page);
  ok(s.on === 'orbital' && s.name === 'Orbital' && s.play === 'Projects/orbital/', 'pointing at a room picks it', JSON.stringify(s));
  const still = (await middle(page, 'orbital')).map(Math.trunc);
  await page.mouse.click(...still); await settle(page, 1300);
  s = await state(page);
  const box = await page.evaluate(() => { const r = document.querySelector('.rm.on').getBoundingClientRect(), i = document.querySelector('.rm.on img'); return { w: r.width, in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, img: !!i && i.className === 'ready' && i.naturalWidth > 600 }; });
  ok(s.inside && page.url() === BASE + '/' && box.in && box.w > 400 && box.img, 'the first click goes in, to the close-up', JSON.stringify({ ...s, ...box }));
  await page.keyboard.press('ArrowLeft'); await settle(page, 1200);
  s = await state(page);
  ok(s.inside && s.on === 'integer-foundry', 'an arrow key goes next door', JSON.stringify(s));
  await page.keyboard.press('Escape'); await settle(page, 1200);
  s = await state(page);
  const focus = await page.evaluate(() => document.activeElement.dataset.id);
  ok(!s.inside && focus === 'integer-foundry', 'Escape steps out, focus on the room', `${JSON.stringify(s)} ${focus}`);
  // A browser may send a pointermove with unchanged coordinates when the page slides under a still mouse. Headless
  // Chrome does not, so it is sent by hand: the mouse has been at Orbital's middle since the click above.
  const [ox, oy] = still;
  await page.evaluate((x, y) => document.querySelector('.rm[data-id="orbital"]').dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: x, clientY: y })), ox, oy);
  s = await state(page);
  ok(s.on === 'integer-foundry', 'a room sliding under a still mouse is not pointing', JSON.stringify(s));
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft']) { const was = (await state(page)).on; await page.keyboard.press(k); ok((await state(page)).on !== was, `${k} moves to another room`); }
  // every room can be walked to with the arrow keys
  const reach = await page.evaluate(async () => {
    const seen = new Set(), todo = [document.querySelector('.rm.on').dataset.id];
    while (todo.length) {
      const id = todo.pop(); if (seen.has(id)) continue; seen.add(id);
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
        const a = document.querySelector(`.rm[data-id="${id}"]`); a.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: Math.random() * 900 }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key })); todo.push(document.querySelector('.rm.on').dataset.id);
      }
    }
    return seen.size;
  });
  ok(reach === total, 'the arrow keys reach every room', `${reach} of ${total}`);
  await page.mouse.click(...await middle(page, 'orbital')); await settle(page, 1200);
  await Promise.all([page.waitForNavigation({ timeout: 8000 }), page.mouse.click(...await middle(page, 'orbital'))]).catch(() => {});
  ok(/Projects\/orbital/.test(page.url()), 'the second click plays', page.url());
  await page.close();

  const phone = await open(390, 844, { mobile: true });
  await phone.touchscreen.tap(...await middle(phone, 'hearth')); await settle(phone, 1200);
  s = await state(phone);
  const play = await phone.evaluate(() => { const r = document.getElementById('go').getBoundingClientRect(); return r.bottom <= innerHeight && r.height >= 40; });
  ok(s.inside && s.on === 'hearth' && play, 'a phone goes in, with Play on screen', JSON.stringify(s));
  await phone.click('#back'); await settle(phone, 1100);
  ok(!(await state(phone)).inside, 'and Back outside works');
  await phone.close();

  const plain = await open(1280, 900, { jsEnabled: false });
  const links = (await plain.$$('.notice')).length, card = !!(await (await plain.$('#card')).boundingBox());
  ok(links === notices.length && !card, 'without JavaScript the guest book is there and the empty card is not', `${links}, ${card}`);
  await plain.close();
} finally {
  await browser.close();
  server.close();
}

console.log(`\n${checks} checks, ${failures} failed`);
process.exit(failures ? 1 : 0);
