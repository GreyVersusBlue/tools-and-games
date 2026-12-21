// smoke-audio.mjs — Daredevil's sound (AU08) in the real page.
//
//   node Projects/daredevil/test/smoke-audio.mjs [--headed]
//
// Exits non-zero on any failure (#13). Real clicks (the browser's own input,
// so the first one is a user gesture) and the page's own js/audio.js. The cues
// are asserted by spying on `__dd.audio`, the object engine.js calls, not by
// listening (audio wishlist "Applies to every row"):
//   1. the first gesture makes the context and it runs
//   2. a stunt run ridden to three speeds raises the engine frequency each time
//   3. each of the four result bands, through the run's own result card, calls
//      its own sting; the Recovery's card calls none
//   4. a ridden landing thumps, a ridden crash crunches
//   5. a hub choice clicks
//   6. the theme plays on the hub and stops in a dialogue scene
//   7. every synthesized cue, rendered offline, peaks at -3 dBFS or below
//   8. the HUD mute takes the master to 0, is saved under its own key, leaves
//      the save alone, and survives a reload

import { boot, open, autopilot, wait, SAVE_KEY } from './drive-daredevil.mjs';

let pass = 0, fail = 0;
const ok = (cond, what) => {
  if (cond) { pass++; console.log('  ok   ' + what); }
  else { fail++; console.error('  FAIL ' + what); }
};
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what} (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`);

const headed = process.argv.includes('--headed');
const t = await boot({ headed, port: 8139 });
const { page, base } = t;
const ev = (fn, arg) => page.evaluate(fn, arg);
const until = async (fn, arg, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await ev(fn, arg)) return true; await wait(100); }
  return false;
};

try {
  await page.goto(base + '/Projects/daredevil/index.html', { waitUntil: 'load' });
  await ev(k => { localStorage.removeItem(k); localStorage.removeItem('daredevil-sound'); }, SAVE_KEY);
  await page.reload({ waitUntil: 'load' });
  await ev(() => document.fonts.ready);

  console.log('\n1. the first gesture');
  eq(await ev(() => !!window.__dd.audio.context), false, 'no AudioContext before any input');
  await page.click('#btn-begin');            // a real click: pointerdown, then click
  ok(await until(() => window.__dd.audio.context && window.__dd.audio.context.state === 'running'), 'the first click makes the context and it runs');
  eq(await ev(() => window.__dd.audio.isMuted()), false, 'sound starts ON (D2)');
  eq(await ev(() => document.getElementById('sound-toggle').getAttribute('aria-label')), 'Sound on', 'the HUD says Sound on');

  // Spies: wrap each cue on the object engine.js calls; the real cue still plays.
  await ev(() => {
    const a = window.__dd.audio;
    window.__cues = [];
    for (const k of ['sting', 'land', 'crash', 'click']) {
      const real = a[k];
      a[k] = (...args) => { window.__cues.push([k, ...args]); return real(...args); };
    }
  });
  const cues = () => ev(() => window.__cues.splice(0));
  // launchMinigame starts the new game on the next frame: wait for the new object
  const launch = async (id, scale) => {
    await ev(([i, sc]) => { window.__oldMg = window.__dd.mg; window.__dd.launchMinigame(i, sc, () => {}); }, [id, scale]);
    ok(await until(() => window.__dd.mg && window.__dd.mg !== window.__oldMg && window.__dd.mg.finish), `${id} launched`);
  };

  console.log('\n2. the engine at three speeds');
  const ride = async frac => {
    // launchMinigame starts the new run on the next frame, so wait for a new
    // run object whose first update has happened
    await ev(() => { window.__oldMg = window.__dd.mg; window.__dd.launchMinigame('run', 'cows', () => {}); });
    await until(() => window.__dd.mg && window.__dd.mg !== window.__oldMg && window.__dd.mg.tele && window.__dd.mg.tele.phase === 'approach');
    await ev(() => window.__dd.mg.onGas(true));
    const t0 = Date.now();
    let r = null;
    while (Date.now() - t0 < 20000) {
      r = await ev(() => ({ v: window.__dd.mg.tele.v, vmax: window.__dd.mg.tele.vmax, phase: window.__dd.mg.tele.phase,
        probe: window.__dd.audio.probe.engineHz }));
      if (r.v >= frac * r.vmax || r.phase !== 'approach') break;
      await wait(30);
    }
    await ev(() => window.__dd.mg.onGas(false));
    // the oscillator's own frequency, a moment after the last target
    await wait(150);
    r.param = await ev(() => window.__dd.audio.engine.a.frequency.value);
    return r;
  };
  const rides = [];
  for (const f of [0.3, 0.6, 0.9]) rides.push(await ride(f));
  console.log('    ' + rides.map(r => `v ${r.v}/${r.vmax}: target ${r.probe.toFixed(1)} Hz, oscillator ${r.param.toFixed(1)} Hz`).join('\n    '));
  ok(rides[0].v < rides[1].v && rides[1].v < rides[2].v, 'the three runs reached three rising speeds');
  ok(rides[0].probe < rides[1].probe && rides[1].probe < rides[2].probe, 'the engine target rises with each speed');
  ok(rides[0].param < rides[1].param && rides[1].param < rides[2].param, 'the running oscillator\'s frequency rises with each speed');
  ok(rides.every(r => r.param >= 59 && r.param <= 221), 'inside 60-220 Hz');

  console.log('\n3. four result bands, four stings, through the result card');
  const bands = [
    [{ result: 'SUCCESS', score: 91, details: 'test' }, 'perfect'],
    [{ result: 'SUCCESS', score: 70, details: 'test' }, 'messy'],
    [{ result: 'PARTIAL', score: 55, details: 'test' }, 'clipped'],
    [{ result: 'FAIL', score: 20, details: 'test' }, 'crash'],
  ];
  await cues();
  for (const [res, band] of bands) {
    await launch('run', 'cows');
    await ev(r => window.__dd.mg.finish(r), res);
    await until(() => document.getElementById('reporter').classList.contains('on'));
    const got = (await cues()).filter(c => c[0] === 'sting');
    eq(got, [['sting', band]], `${res.result} ${res.score} calls sting ${band}`);
    await ev(() => document.getElementById('reporter').classList.remove('on'));
  }
  await launch('recovery', null);
  await ev(() => window.__dd.mg.finish({ result: 'SUCCESS', score: 90, details: 'test' }));
  await until(() => document.getElementById('reporter').classList.contains('on'));
  eq((await cues()).filter(c => c[0] === 'sting'), [], 'the Recovery\'s result card plays no sting');
  await ev(() => document.getElementById('reporter').classList.remove('on'));

  console.log('\n4. a ridden landing and a ridden crash');
  await launch('run', 'cows');
  await autopilot(page, 'good');
  let c = await cues();
  ok(c.some(x => x[0] === 'land'), `the autopilot's landing thumps (${JSON.stringify(c.filter(x => x[0] !== 'sting'))})`);
  ok(!c.some(x => x[0] === 'crash'), 'and does not crunch');
  await ev(() => document.getElementById('reporter').classList.remove('on'));
  await launch('run', 'cows');
  await autopilot(page, 'crash');
  c = await cues();
  ok(c.some(x => x[0] === 'crash'), 'a crash crunches');
  ok(c.some(x => x[0] === 'sting' && x[1] === 'crash'), 'and its card stings crash');
  await ev(() => document.getElementById('reporter').classList.remove('on'));

  console.log('\n5. the hub: theme and a choice click');
  await ev(() => window.__dd.goToScene('_hub_fr1'));
  ok(await until(() => window.__dd.audio.playing, null, 15000), 'the theme plays on the hub');
  const src = await ev(() => { const a = window.__dd.audio; return a.context.state; });
  eq(src, 'running', 'the context is running under it');
  // Chromium drops the MP3's encoder delay, so the decoded file is the loop:
  // 32 bars at 132 bpm, and its first samples are music, not padding.
  const dec = await ev(async () => {
    const mod = await import('/Projects/daredevil/js/audio.js');
    const buf = await window.__dd.audio.context.decodeAudioData(await (await fetch(mod.THEME_URL)).arrayBuffer());
    const d = buf.getChannelData(0);
    let m = 0; for (let i = 0; i < 441; i++) m = Math.max(m, Math.abs(d[i]));
    return { dur: buf.duration, loop: mod.THEME_LOOP_SECONDS, first10ms: m, rate: buf.sampleRate };
  });
  ok(Math.abs(dec.dur - dec.loop) < 0.002, `the decoded theme is ${dec.dur.toFixed(4)} s against a ${dec.loop.toFixed(4)} s loop (${dec.rate} Hz)`);
  ok(dec.first10ms > 0.01, `its first 10 ms are music (peak ${dec.first10ms.toFixed(3)})`);
  await cues();
  const card = await ev(() => {
    const b = [...document.querySelectorAll('#screen-hub .hub-card')].find(x => x.onclick && !x.classList.contains('disabled') && !x.classList.contains('completed'));
    if (!b) return null;
    const label = b.textContent.trim().slice(0, 40);
    b.click();
    return label;
  });
  ok(!!card, `a hub card was clicked (${card})`);
  eq((await cues()).filter(x => x[0] === 'click').length, 1, 'the hub choice clicks once');
  await ev(() => window.__dd.goToScene('cold_open_02'));
  ok(await until(() => !window.__dd.audio.playing), 'a dialogue scene is silent: the theme stops');
  eq(await ev(() => window.__dd.audio.probe.engineGain), 0, 'and the engine is off');

  console.log('\n6. a story choice clicks');
  const choiceScene = await ev(() => Object.entries(window.__dd.SCENES).find(([, s]) => s.choices && s.choices.length >= 2 && !s._gateRoute && s.choices.every(ch => !ch._requires && !ch._gateCheck && !ch._needs))?.[0]);
  await ev(id => window.__dd.goToScene(id), choiceScene);
  for (let i = 0; i < 40; i++) {
    const more = await ev(() => { const b = document.querySelector('#panel-actions .panel-continue'); if (b) { b.click(); return true; } return false; });
    if (!more) break;
  }
  await cues();
  const picked = await ev(() => { const b = document.querySelector('#panel-actions .choice-btn:not(.disabled)'); if (!b) return null; b.click(); return b.textContent.slice(0, 40); });
  ok(!!picked, `a story choice in ${choiceScene} was clicked (${picked})`);
  eq((await cues()).filter(x => x[0] === 'click').length, 1, 'the story choice clicks once');

  console.log('\n7. every cue rendered offline peaks at -3 dBFS or below');
  const peaks = await ev(async () => {
    const mod = await import('/Projects/daredevil/js/audio.js');
    const out = {};
    const jobs = { land: a => a.land(false), 'land-rough': a => a.land(true), crash: a => a.crash(), click: a => a.click(),
      'sting-perfect': a => a.sting('perfect'), 'sting-messy': a => a.sting('messy'), 'sting-clipped': a => a.sting('clipped'), 'sting-crash': a => a.sting('crash'),
      engine: a => a.run({ phase: 'approach', speed: 600, vmax: 600 }), wind: a => a.run({ phase: 'air', speed: 600, vmax: 600, airT: 1.5 }) };
    for (const [name, fn] of Object.entries(jobs)) {
      const off = new OfflineAudioContext(1, 44100 * 2, 44100);
      const a = mod.createAudio({ makeContext: () => off, storage: null, unlocked: true });
      fn(a);
      const buf = await off.startRendering();
      const d = buf.getChannelData(0);
      let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
      out[name] = 20 * Math.log10(m || 1e-12);
    }
    return out;
  });
  for (const [name, db] of Object.entries(peaks)) ok(db <= -3 && db > -60, `${name} peaks at ${db.toFixed(1)} dBFS`);

  console.log('\n8. the mute');
  await ev(() => window.__dd.goToScene('_hub_fr1'));
  await wait(200);
  const saveBefore = await ev(k => localStorage.getItem(k), SAVE_KEY);
  const box = await ev(() => { const r = document.getElementById('sound-toggle').getBoundingClientRect(); return { w: r.width, h: r.height, visible: r.width > 0 && getComputedStyle(document.getElementById('sound-toggle')).visibility !== 'hidden' }; });
  ok(box.visible && box.h >= 44 && box.w >= 44, `the HUD mute is visible and at least 44x44 (${Math.round(box.w)}x${Math.round(box.h)})`);
  const top = await ev(() => { const b = document.getElementById('sound-toggle'); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
  ok(top, 'nothing covers it on the hub');
  await page.click('#sound-toggle');
  eq(await ev(() => window.__dd.audio.isMuted()), true, 'a click mutes');
  eq(await ev(() => document.getElementById('sound-toggle').getAttribute('aria-pressed')), 'true', 'aria-pressed follows');
  eq(await ev(() => window.__dd.audio.master.gain.value), 0, 'the master gain is 0');
  eq(await ev(() => localStorage.getItem('daredevil-sound')), '{"muted":true}', 'the mute is saved under daredevil-sound');
  ok(saveBefore && await ev(k => localStorage.getItem(k), SAVE_KEY) === saveBefore, 'the save (daredevil-save-v1) is untouched by the mute');
  await page.reload({ waitUntil: 'load' });
  await wait(200);
  eq(await ev(() => window.__dd.audio.isMuted()), true, 'muted after a reload');
  eq(await ev(() => document.getElementById('sound-toggle').getAttribute('aria-label')), 'Sound off', 'the HUD says Sound off after the reload');
  await page.click('#sound-toggle');
  eq(await ev(() => localStorage.getItem('daredevil-sound')), '{"muted":false}', 'unmuting is saved');
  await page.reload({ waitUntil: 'load' });
  await wait(200);
  eq(await ev(() => window.__dd.audio.isMuted()), false, 'and survives a reload');

  const errs = (page.__errs || []).filter(e => !/hub theme did not load/.test(String(e)));
  eq(errs, [], 'no page errors');
} catch (e) {
  fail++;
  console.error('  FAIL ' + (e.stack || e));
} finally {
  await t.done().catch(() => {});
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
