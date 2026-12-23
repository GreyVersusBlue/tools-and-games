// shoot-board.mjs — render the homepage to PNGs you can actually look at.
//
// Writes into ./shots/ (gitignored). check-inn.mjs holds what can be measured;
// this is for the rest:
//
//   inn-<w>.png       the first screen at each breakpoint
//   inn-in-<w>.png    inside a room, wide and on a phone
//   book-1280.png     the whole page, guest book and all
//   nojs.png          JS disabled: the picture and the guest book, no card
//   tavern-<w>.png    the old tavern
//   404.png           served for a subpath, which is how Pages serves it
//
// Also prints any offsite URL a page tried to reach. Those are real runtime
// dependencies on somebody else's uptime.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch, prepPage, settle } from './harness.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots');
fs.mkdirSync(OUT, { recursive: true });
const PORT = 8123;
const BASE = `http://127.0.0.1:${PORT}`;

const server = await serve(PORT);
const browser = await launch();
const offsite = new Set();

const shot = async (name, width, height, { url = '/', before, full = false, ...o } = {}) => {
  const page = await prepPage(browser, BASE, { width, height, dsf: 1, mobile: width < 500, ...o });
  await page.goto(BASE + url, { waitUntil: 'load' });
  await settle(page, 2500);
  if (before) { await before(page); await settle(page, 1500); }
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
  page.__blocked.forEach(u => offsite.add(u));
  await page.close();
  console.log(`  ${name}.png`);
};
const enter = id => page => page.evaluate(i => document.querySelector(`.rm[data-id="${i}"]`).click(), id);

for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1440, 900], [2560, 1080]]) await shot(`inn-${w}`, w, h);
await shot('inn-in-1440', 1440, 900, { before: enter('golden-hour') });
await shot('inn-in-390', 390, 844, { before: enter('merchant') });
await shot('book-1280', 1280, 800, { full: true });
await shot('nojs', 1024, 1000, { jsEnabled: false, full: true });
await shot('tavern-1440', 1440, 900, { url: '/tavern.html' });
await shot('tavern-390', 390, 844, { url: '/tavern.html' });
await shot('404', 1024, 900, { url: '/Projects/nope/' });

console.log('\noffsite requests attempted:', offsite.size ? '\n  ' + [...offsite].join('\n  ') : 'none');
console.log('wrote to', OUT);
await browser.close();
server.close();
