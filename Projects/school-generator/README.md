# School Generator

Draw a school in plan, then walk through it — or open one of the three
finished schools on the front door and be inside it in a click.

Storeys, rooms, walls, doors and windows, stairs and ramps and lifts, a graded
site, a roof. Draw four walls, then cut the doors and windows into them; the
eraser deletes anything you click, whichever tool placed it. The walkthrough
has collision, gravity, footsteps, room acoustics, a positioned sun, a start
point you choose, and a school's worth of people walking their timetable. It
reads what you have drawn — occupant load, travel distance, common path,
accessible route, whether a wheelchair can turn at each door and reach each
counter, glazing ratio, daylight factor, reverberation time — against the code edition you
name, citing the table each number came from and answering with a range
where its input was a guess — and it will generate a whole building from a
student count and a sentence.

A single page, no build step, no dependencies beyond a vendored three.js. It
installs, it runs with the network off, and it saves to `.school` files on
your own disk — Ctrl+S writes back to the one you opened.

## Running it

It has to be **served**, not opened from disk: the tool is ES modules and a
browser refuses those over `file://`. Any static server will do.

```
cd Projects/school-generator
npx serve            # or: python3 -m http.server
```

Then open the address it prints. If something has gone wrong, the page says so
in words rather than showing you a toolbar that doesn't work — see
`js/bootcheck.js`.

The optional `server/` directory is a different thing: a design store and a
session relay, for keeping designs somewhere other than a browser and for
drawing with somebody else. It has its own README and needs no dependencies
either.

## Tests

Three passes, plus a short sound check, below. The first needs nothing but Node; the other two need a browser
and are optional tooling — a machine without Playwright loses those, not the
suite.

```
node --test 'test/*.test.mjs'      # 2,000+ assertions over every pure module
node test/visual/run.mjs           # the printed sheets and the editor chrome
node test/tools/run.mjs            # the drawing tools and the walk, on the real page — and what the boot costs
node test/tools/sound.mjs          # the saved walk's remembered volume and the editor's optional tick (AU27)
```

The glob in the first one is not decoration: `node --test test/` resolves the
path as a module on Node 22 and dies with `MODULE_NOT_FOUND` before it runs
anything.

All three run on every pull request that touches this directory — see
`.github/workflows/school-generator-ci.yml`.

## Where things are

```
index.html      the page: chrome, styles, and the boot guard
sw.js           the service worker — three listeners over js/offline.js
manifest.webmanifest, icon.svg    what makes it installable
js/             the tool — one module per question, ~100 of them
libs/           vendored three.js and the addons it uses
test/           one suite per pure module, plus visual/ and tools/
server/         the optional design store and session relay
tools/          the walkthrough exporter, the gallery baker, and tools/blender/ (the model pack's Blender scripts and validator)
assets/         textures, imported models, and the 15 built-in models in assets/models/
```

`js/gallerystock.js` is generated, not written: it holds the front door's
three schools as `share.js` payloads, and `node tools/make-gallery.mjs`
rebuilds it from the recipes in `js/gallery.js`. The suite fails if the
committed file has drifted from what those recipes make.

The architecture, the conventions that were learned the hard way, and the
standing backlog are all in **[WISHLIST.md](WISHLIST.md)** — read the
conventions section before your first edit. Every entry in it is a mistake
somebody made once.

The most recent audit of the whole thing, including what is and isn't
covered by tests, is
[the August 2026 audit](../../HISTORY.md)
at the repository root.

## The one rule

**Add a pure module and its test suite together.** No exceptions. The geometry
never touches three.js; the tools never do geometry. Everything else in the
WISHLIST's conventions section follows from that one.
