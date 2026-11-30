// What the two long sweeps share (a11y/axe.mjs, browser/no-offsite.mjs): which
// of screens.mjs's screens to visit, and how many pages visit them at a time.
//
//   SV2_SWEEP_PAGES=1   pages at a time; 3 when it is not set, and never more
//                       than one for every two CPUs this process may use. 1 is
//                       one page in the browser's default context, a screen
//                       after a screen, in screens.mjs's order.
//   SV2_SWEEP_ONLY=grid,print-
//                       only the screens whose id has one of these words in it
//                       (a run of part of the sweep, for work on it; a screen
//                       not visited is not checked). A word no screen's id has
//                       fails the run.
//
// With more than one page, every page has a browser context of its own in the
// one browser, so IndexedDB, localStorage, Web Locks and the cache are its own,
// and the screens go to whichever page is free. A screen then must not see what
// the screen before it on its page left, since which one that was is chance:
// fresh() empties localStorage and sessionStorage and puts the pointer back in
// the corner before each (visit() empties IndexedDB). With one page they are
// left as they always were.
//
// The cases are reported as with one page: each in screens.mjs's order, under
// its own name, with the error its screen threw. A case waits for its screen's
// turn to finish, so its duration is that wait, not the screen's own time.

import { availableParallelism } from 'node:os';

import { serve } from '../../../Tools/board-check/harness.mjs';
import { baseFromArgs, clearSaved, launch, openPlanner, startServer } from './browser/harness.mjs';

export const DEFAULT_PAGES = 3;

export function sweepPages(env = process.env, cpus = availableParallelism()) {
  const given = env.SV2_SWEEP_PAGES;
  if (given && !/^[1-9]\d*$/.test(given)) throw new Error('SV2_SWEEP_PAGES is a number of pages, 1 or more; it is ' + JSON.stringify(given));
  return Math.max(1, Math.min(given ? Number(given) : DEFAULT_PAGES, Math.floor(cpus / 2)));
}

export function sweepScreens(screens, env = process.env) {
  if (!env.SV2_SWEEP_ONLY) return screens;
  const words = env.SV2_SWEEP_ONLY.split(',').map((word) => word.trim()).filter(Boolean);
  for (const word of words) if (!screens.some((screen) => screen.id.includes(word))) throw new Error('SV2_SWEEP_ONLY: no screen has ' + JSON.stringify(word) + ' in its id');
  const chosen = screens.filter((screen) => words.some((word) => screen.id.includes(word)));
  if (chosen.length === 0) throw new Error('SV2_SWEEP_ONLY names no screen: ' + JSON.stringify(env.SV2_SWEEP_ONLY));
  return chosen;
}

// The server of a sweep that may cache: startServer()'s, and with more than
// one page it also lets the browser keep a file it has been given (the site's
// server says nothing about caching, so every load asked for the same 200
// files again, a third of axe.mjs's CPU time). The files do not change during
// a run. no-offsite.mjs counts requests and does not use it.
export async function sweepServer(count) {
  if (count === 1 || baseFromArgs()) return startServer();
  const server = await serve(0);
  server.prependListener('request', (request, response) => response.setHeader('Cache-Control', 'max-age=3600'));
  return {
    base: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    }),
  };
}

// The pages of one sweep: `count` of openPlanner's sessions, opened with
// `options`. One page is openPlanner(options) and nothing else. More than one
// page is launched into one browser and served by one server: `options`'s, or
// this call's own, closed with the pages.
export async function openPages(count, options) {
  if (count === 1) {
    const session = await openPlanner(options);
    return { sessions: [session], close: () => session.close() };
  }
  let server = options.server || null;
  let browser = options.browser || null;
  const contexts = [];
  const sessions = [];
  // everything is closed, whatever one of them throws; the first error goes on
  const close = async () => {
    const errors = [];
    const step = (work) => work().catch((error) => errors.push(error));
    for (const session of sessions) await step(() => session.close());
    for (const context of contexts) await step(() => context.close());
    if (!options.browser && browser) await step(() => browser.close());
    if (!options.server && server) await step(() => server.close());
    if (errors.length > 0) throw errors[0];
  };
  try {
    if (!server) server = await startServer();
    if (!browser) browser = await launch();
    // Playwright's pages have a context each already (harness.mjs plainPage, the site harness's prepPage)
    const contextOf = async () => {
      if (browser.__engine === 'playwright') return browser;
      const context = await browser.createBrowserContext();
      contexts.push(context);
      context.__engine = browser.__engine;
      return context;
    };
    const opened = await Promise.allSettled(Array.from({ length: count }, async () => {
      sessions.push(await openPlanner({ ...options, server, browser: await contextOf() }));
    }));
    const failed = opened.find((each) => each.status === 'rejected');
    if (failed) throw failed.reason;
    // a page the browser took for hidden would have its frames throttled and no focus, and the
    // screens on it would not be what a person sees
    for (const { page } of sessions) {
      const state = await page.evaluate(() => ({ visibility: document.visibilityState, focus: document.hasFocus() }));
      if (state.visibility !== 'visible' || !state.focus) throw new Error('one of the ' + count + ' pages is not in front: ' + JSON.stringify(state));
    }
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
  return { sessions, close };
}

// Before a screen, when its page has had another screen on it: no localStorage,
// no sessionStorage, the pointer in the corner with no button down.
async function fresh({ page, base }) {
  if (page.url().startsWith(base + '/')) await page.evaluate(() => sessionStorage.clear());
  await page.goto('about:blank');
  await clearSaved(page, base); // makes the CDP session the next line uses
  await page.__storageSession.send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'local_storage' });
  if (page.mouse.reset) await page.mouse.reset();
  else await page.mouse.move(0, 0);
}

// Run `check(session, screen, say, ready)` for each screen, and give back what
// a case calls: run.screen(screen, say), which ends as that screen's check
// did. `ready` is called by the check once it can take a throw from it; it
// resolves to true when the page was emptied. With one page the check runs
// when its case does; with more, all of them begin at the first case. done()
// begins no more screens and waits for those begun.
export function sweep(sessions, screens, check) {
  if (sessions.length === 1) return { screen: (screen, say) => check(sessions[0], screen, say, async () => false), done: async () => {} };
  const outcomes = new Map();
  for (const screen of screens) {
    let settle;
    const settled = new Promise((resolve) => {
      settle = resolve;
    });
    outcomes.set(screen, { settled, settle });
  }
  let workers = null;
  let next = 0;
  const work = async (session) => {
    while (next < screens.length) {
      const screen = screens[next];
      next += 1;
      const said = [];
      let thrown = null;
      try {
        await check(session, screen, (text) => said.push(text), async () => {
          await fresh(session);
          return true;
        });
      } catch (error) {
        thrown = { error };
      }
      outcomes.get(screen).settle({ said, thrown });
    }
  };
  return {
    async screen(screen, say) {
      if (!workers) workers = Promise.all(sessions.map(work));
      const { said, thrown } = await outcomes.get(screen).settled;
      for (const text of said) say(text);
      if (thrown) throw thrown.error;
    },
    async done() {
      next = screens.length;
      await workers;
    },
  };
}
