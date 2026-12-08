// Every clickable prop that game.js maps to a render must have a box in art.js and a cut-out on disk,
// and every photo room must have its background. Exits may be off-camera (they fall back to arrows).
// Run: node Projects/bruisers-bone/test/art.mjs   (exits 1 on any failure)
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { window: {} };
vm.runInNewContext(readFileSync(join(root, "art.js"), "utf8"), ctx);
const ART = ctx.window.ART;
const game = readFileSync(join(root, "game.js"), "utf8");
const m = game.match(/const ARTKEY = (\{[\s\S]*?\n\});/);
const ARTKEY = m ? vm.runInNewContext("(" + m[1] + ")") : null;
const fails = [];
if (!ARTKEY) fails.push("could not find ARTKEY in game.js");
let checked = 0;
for (const [room, pairs] of Object.entries(ARTKEY || {})) {
  if (!ART[room]) { fails.push(`${room}: no entry in art.js`); continue; }
  if (!existsSync(join(root, "img/rooms", room + ".webp"))) fails.push(`${room}: img/rooms/${room}.webp missing`);
  for (const [, key] of pairs) {
    if (key.startsWith("exit_")) continue;
    checked++;
    const box = ART[room].props[key];
    if (!box) { fails.push(`${room}.${key}: no box in art.js (prop not in camera view?)`); continue; }
    const [x, y, w, h] = box;
    if (!(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 100.01 && y + h <= 100.01)) fails.push(`${room}.${key}: box out of frame ${box}`);
    if (!existsSync(join(root, "img/props", `${room}-${key}.webp`))) fails.push(`${room}.${key}: cut-out missing`);
  }
}
if (fails.length) { console.error(fails.map(f => "FAIL " + f).join("\n")); process.exit(1); }
console.log(`ok: ${Object.keys(ARTKEY).length} rooms, ${checked} props`);
