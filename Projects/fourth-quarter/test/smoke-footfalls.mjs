// smoke-footfalls.mjs — node test/smoke-footfalls.mjs
//
// walk.js's Footfalls (TG-37): which walking bodies are heard taking a step.
// audio.playSfx() clones an <audio> element per play, so a full floor must not
// start one per stride per body. Pure logic on synthetic bodies: no scene, no
// audio, no decoder. Nobody has heard what it lets through.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Footfalls, PlayerSteps, PLAYER_STEP_VOL, STRIDE, STEP_EARSHOT, STEP_NEAREST, STEP_RATE, STEP_BURST } from "../js/walk.js";
import { STEP_TAKES, pickTake, nextStepTake } from "../js/audio.js";

const SRC = (f) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "js", f), "utf8");

let pass = 0, fail = 0;
const ok = (cond, name) => { cond ? pass++ : (fail++, console.error("FAIL:", name)); };

const me = { x: 0, z: 0 };
// the listener walks with the crowd, so nobody leaves earshot in a long run
const body = (x, z, over = {}) => ({ pos: { x, z }, walking: true, ...over });
// walk every body `speed` m/s along +x for `seconds`, calling update every 1/60 s; returns the steps heard
function run(f, bodies, seconds, { speed = 1.5, listener = { ...me }, follow = true, dt = 1 / 60, realDt = dt } = {}) {
  const heard = [];
  for (let t = 0; t < seconds; t += dt) {
    // each body a little faster than the last so their strides do not land in lockstep
    bodies.forEach((b, i) => { b.pos.x += speed * (1 + 0.03 * (i % 11)) * dt; });
    if (follow) listener.x += speed * dt;
    for (const s of f.update(bodies, listener, realDt)) heard.push({ ...s, t });
  }
  return heard;
}

// ---- one body: a step per stride walked ----
{
  const b = body(2, 0), heard = run(new Footfalls(), [b], 10);
  const metres = 1.5 * 10, want = Math.floor(metres / STRIDE);
  ok(Math.abs(heard.length - want) <= 1, `a body walking ${metres} m is heard ${heard.length} times, one per ${STRIDE} m (${want})`);
}
{
  const b = body(2, 0, { walking: false }), heard = run(new Footfalls(), [b], 10);
  ok(heard.length === 0, "a body that is not walking is silent even if it is moved");
}
{
  const f = new Footfalls(), b = body(2, 0);
  f.update([b], me, 1 / 60);
  let heard = 0;
  for (let i = 0; i < 600; i++) heard += f.update([b], me, 1 / 60).length; // held still by separate()
  ok(heard === 0, "a body that is walking but not getting anywhere makes no sound");
}
{
  const f = new Footfalls(), b = body(2, 0);
  f.update([b], me, 1 / 60);
  b.pos.x = 7; // put back on its post: not a stride
  ok(f.update([b], me, 1 / 60).length === 0, "a jump of more than a stride is not a step");
}
{
  const bs = [body(1, 0, { fixed: true }), body(1, 1, { solid: false })], heard = run(new Footfalls(), bs, 5);
  ok(heard.length === 0, "the boss (fixed) and a body with solid:false are never heard");
}

// ---- earshot and volume ----
{
  const near = body(2, 0), far = body(STEP_EARSHOT + 3, 0);
  const heard = run(new Footfalls(), [near, far], 6);
  ok(heard.length > 0 && heard.every((s) => s.body === near), "a body beyond earshot is never heard");
  const vols = heard.map((s) => s.vol);
  ok(vols.every((v) => v > 0 && v <= 1), `every volume is over 0 and at most 1 (${Math.min(...vols).toFixed(2)} to ${Math.max(...vols).toFixed(2)})`);
}
{
  const f = new Footfalls(), a = body(1, 0), z = body(7, 0);
  const s = run(f, [a, z], 6);
  const va = s.filter((x) => x.body === a)[0], vz = s.filter((x) => x.body === z)[0];
  ok(va && vz && va.vol > vz.vol, `a nearer step is louder (${va?.vol.toFixed(2)} at ${va?.d.toFixed(1)} m, ${vz?.vol.toFixed(2)} at ${vz?.d.toFixed(1)} m)`);
}

// ---- the crowd: sixty bodies all walking in earshot ----
{
  const crowd = Array.from({ length: 60 }, (_, i) => body(-3 + (i % 10) * 0.5, -3 + Math.floor(i / 10) * 0.6)); // within ~5 m of me
  // every body strides 2 times a second, so the unthrottled count is ~7,200 over a minute
  const heard = run(new Footfalls(), crowd, 60, { speed: 1.5 });
  const perSec = heard.length / 60;
  ok(perSec <= STEP_RATE + 0.1, `60 walkers in earshot are heard ${perSec.toFixed(2)} times a second, at most ${STEP_RATE}`);
  ok(perSec >= STEP_RATE - 1, `and the room is not silent: ${perSec.toFixed(2)} a second`);
  const byFrame = new Map();
  for (const s of heard) byFrame.set(s.t, (byFrame.get(s.t) || 0) + 1);
  ok(Math.max(...byFrame.values()) <= STEP_NEAREST, `never more than ${STEP_NEAREST} in one frame (${Math.max(...byFrame.values())})`);
  // a burst on the first frame is the bucket's size and no more
  const f = new Footfalls(), c2 = Array.from({ length: 60 }, (_, i) => body(-3 + (i % 10) * 0.5, -3 + Math.floor(i / 10) * 0.6));
  f.update(c2, me, 1 / 60);
  for (const b of c2) b.pos.x += STRIDE;
  ok(STEP_BURST > STEP_NEAREST, "the bucket holds more than the nearest-few rule lets through, so each limit can bind alone");
  ok(f.update(c2, me, 1 / 60).length === STEP_NEAREST, `60 strides landing on one frame with a full bucket let through ${STEP_NEAREST}`);
}
{
  // of those due the nearest are the ones heard
  const f = new Footfalls();
  const bs = [body(8, 0), body(6, 0), body(1, 0), body(2, 0), body(4, 0), body(3, 0)];
  f.update(bs, me, 1 / 60);
  for (const b of bs) b.pos.x += STRIDE;
  f.tokens = STEP_BURST; // a full bucket (4 tokens), so the nearest-N rule is the one under test
  const got = f.update(bs, me, 1 / 60).map((s) => s.body.pos.x - STRIDE).sort((p, q) => p - q);
  ok(got.length === STEP_NEAREST && got.join() === "1,2,3", `with six due, the ${STEP_NEAREST} nearest are heard (${got.join(",")})`);
}
{
  // the clock is the wall clock, not the sim's: a speed-up cannot raise the cap
  const crowd = Array.from({ length: 60 }, (_, i) => body(-3 + (i % 10) * 0.5, -3 + Math.floor(i / 10) * 0.6));
  const heard = run(new Footfalls(), crowd, 30, { speed: 1.5 * 4, dt: 1 / 60, realDt: 1 / 60 }); // fourfold sim speed: bodies cover four times the ground per real second
  ok(heard.length / 30 <= STEP_RATE + 0.1, `at four times sim speed it is still at most ${STEP_RATE} a second (${(heard.length / 30).toFixed(2)})`);
}
{
  // a quiet floor gets every step: the cap only bites on a crowd
  const lone = body(3, 0), heard = run(new Footfalls(), [lone], 20, { speed: 1.5 });
  ok(heard.length >= Math.floor(30 / STRIDE) - 1, `one walker loses none of its steps to the cap (${heard.length})`);
}

// ---- AU28: six takes, and no take twice running ----
{
  ok(STEP_TAKES.length === 6 && new Set(STEP_TAKES).size === 6, "there are six distinct footstep takes");
  // pickTake: any take but the last, whatever the dice say
  let bad = 0;
  for (let last = -1; last < 6; last++) for (let i = 0; i < 1000; i++) {
    const t = pickTake(last, i / 1000);
    if (!(t >= 0 && t < 6) || t === last) bad++;
  }
  ok(bad === 0, "pickTake never returns the take it was told was last, for any roll");
  const seen = new Set();
  for (let i = 0; i < 1000; i++) seen.add(pickTake(2, i / 1000));
  ok(seen.size === 5 && !seen.has(2), "and from a given last take it can reach each of the other five");
}
{
  // 200 steps for each of eight walkers drawn from a real Footfalls run, and 200 for the player
  const crowd = Array.from({ length: 8 }, (_, i) => body(1 + i * 0.4, 0.3 * (i % 3)));
  const heardBy = new Map(crowd.map((b) => [b, []]));
  const f = new Footfalls();
  f.tokens = STEP_BURST;
  for (let t = 0; t < 400 && [...heardBy.values()].some((l) => l.length < 200); t += 1 / 60) {
    crowd.forEach((b, i) => { b.pos.x += 1.5 * (1 + 0.03 * i) / 60; });
    me.x += 1.5 / 60;
    for (const s of f.update(crowd, me, 1 / 60)) heardBy.get(s.body).push(nextStepTake(s.body));
  }
  let worst = 0, repeats = 0, used = new Set();
  for (const [, takes] of heardBy) { worst = Math.max(worst, takes.length); for (let i = 1; i < takes.length; i++) if (takes[i] === takes[i - 1]) repeats++; takes.forEach((t) => used.add(t)); }
  ok(worst >= 40, `the walkers were heard ${worst} times each at most (a real run through Footfalls)`);
  ok(repeats === 0, `no walker hears the same take twice running (${repeats} repeats)`);
  ok(used.size === 6, `all six takes are used across the crowd (${used.size})`);
  me.x = 0;
  const player = Array.from({ length: 200 }, () => nextStepTake("player"));
  ok(player.every((t, i) => i === 0 || t !== player[i - 1]), "the player does not hear the same take twice running in 200 steps");
  ok(new Set(player).size === 6, "and the player uses all six");
  // walkers do not disturb one another: a second walker's steps between two of the first's change nothing
  const a = {}, b = {};
  const solo = Array.from({ length: 50 }, () => nextStepTake(a));
  ok(solo.every((t, i) => i === 0 || t !== solo[i - 1]), "a walker interleaved with another still never repeats");
  let mix = [];
  for (let i = 0; i < 50; i++) { mix.push(nextStepTake(b)); nextStepTake(a); nextStepTake("player"); }
  ok(mix.every((t, i) => i === 0 || t !== mix[i - 1]), "with other walkers' steps between its own");
}
{
  // choosing a take must not draw from the game's random numbers: no Math.random at all, and audio.js does not import the engine
  const real = Math.random; let draws = 0;
  Math.random = () => { draws++; return real(); };
  try { for (let i = 0; i < 500; i++) nextStepTake({}); } finally { Math.random = real; }
  ok(draws === 0, "picking takes draws nothing from Math.random (500 picks)");
  ok(!/from\s+["']\.\/engine\.js["']/.test(SRC("audio.js")) && !/\brnd\b|Math\.random/.test(SRC("audio.js").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), "and audio.js neither imports engine.js nor mentions rnd or Math.random in its code");
}

// ---- AU28: the player's own steps ----
{
  const ps = new PlayerSteps();
  let n = 0;
  for (let i = 0; i < 600; i++) n += ps.update(0).length;
  ok(n === 0, "standing still for ten seconds makes no step");
  n = 0; let t = 0;
  for (let i = 0; i < 600; i++) { const got = ps.update(3.1 / 60); n += got.length; if (got.length) t++; }
  const want = Math.floor(3.1 * 10 / STRIDE);
  ok(Math.abs(n - want) <= 1, `walking at 3.1 m/s for ten seconds is ${n} steps, one per ${STRIDE} m (${want})`);
  n = 0;
  for (let i = 0; i < 600; i++) n += ps.update(4.6 / 60).length;
  ok(Math.abs(n - Math.floor(4.6 * 10 / STRIDE)) <= 1, `a sprint at 4.6 m/s keeps the same metres per step (${n})`);
  ok(ps.update(25).length === 1, "a frame that covers 25 m (a hitch) is one step, not thirty");
  const q = new PlayerSteps();
  q.update(0.5);
  ok(q.update(0).length === 0 && q.run === 0, "stopping drops the stride in progress: standing is silent and a restart begins a new one");
  ok(new PlayerSteps().update(-3).length === 0 && new PlayerSteps().update(NaN).length === 0, "a negative or non-number distance is silent");
}
{
  ok(PLAYER_STEP_VOL > 0 && PLAYER_STEP_VOL <= 0.2, `the player's steps are at ${PLAYER_STEP_VOL}, under a crowd step`);
  // a patron four metres away is (1 - 4/9)^2 = 0.31, 3.9 dB over the player's 0.2; every patron within four metres is louder than the player
  const f = new Footfalls();
  const near = body(4, 0);
  f.update([near], me, 1 / 60); near.pos.x += STRIDE;
  const heard = f.update([near], me, 1 / 60);
  ok(heard.length === 1 && heard[0].vol > PLAYER_STEP_VOL, `a patron 4 m off is heard at ${heard[0] && heard[0].vol.toFixed(2)}, over the player's ${PLAYER_STEP_VOL}`);
}
{
  // what feeds PlayerSteps: only the ground the player's own keys covered. A push or a teleport moves pos and nothing else.
  const player = SRC("player.js"), main = SRC("main.js");
  const slide = player.slice(player.indexOf("  slide(move) {"), player.indexOf("  takeWalked()"));
  ok(/this\.walked \+= Math\.hypot\(p\.x - x0, p\.z - z0\)/.test(slide) && (player.match(/this\.walked \+=/g) || []).length === 1, "player.js adds to `walked` in one place, slide(), as the distance actually moved after the walls");
  ok(!/cam\.position\.(set|copy)|\.pos\.set|\.pos = /.test(slide), "and slide() sets no position outright");
  ok(/playerSteps\.update\(walkedNow\)/.test(main) && /const walkedNow = player\.takeWalked\(\)/.test(main), "main.js times the player's steps by player.takeWalked(), not by where the camera is");
  ok(/if \(phase !== "report"\) for \(const f of playerSteps\.update\(walkedNow\)\)/.test(main), "and plays none on the report screen, where nobody sees themselves walk, though the walked ground is still taken so it cannot pile up");
  ok(!/playerSteps\.update\([^)]*\bpos\b/.test(main), "and never by a position, which a teleport or a push would move");
  ok(/const bossBody = \{ get pos\(\) \{ return player\.pos; \}, walking: false, fixed: true \}/.test(main), "the crowd's separate() treats the player as fixed, so nobody pushes them (and a push could not make a step)");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
