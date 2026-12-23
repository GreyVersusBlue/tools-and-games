# board-check

Dev-only tooling. Nothing in here is linked from the board, and none of it runs
in a visitor's browser. It exists so a session can actually *render* the site
instead of reasoning about CSS and hoping.

```
npm install          # also vendors three.js 0.160.0 and 0.169.0
npm run check        # integrity sweep + collision guard, both exit non-zero on failure
npm run games        # regression suite for the games; opens real windows
npm run tools        # sweep of the Tools/ pages no game suite ever opens; headless
npm run shoot        # writes reviewable PNGs to ./shots/
npm run previews     # plays every quest, screenshots gameplay to ./candidates/
npm run hearth       # Hearth's one preview frame, headless (2D canvas, no GPU)
npm run promote      # candidates/chosen.json -> assets/previews/ + assets/og/
npm run social       # regenerate every page's favicon + og tags from the board
npm run social:check # ...or just report which pages have drifted
npm run ci:touched   # run the CI jobs your commits touched, here, before the PR
```

## Why this is (mostly) not Playwright

Playwright and Puppeteer both normally download their browser from a CDN at
install time, and those CDNs are unreachable from some sandboxes.
`@sparticuz/chromium` ships the Chromium binary *inside the npm tarball*, so
`npm install` is sufficient, and `puppeteer-core` drives it. That binary is
built for AWS Lambda's Linux runtime, though — there's no Windows or macOS
executable in the package at all.

So `harness.mjs`'s `launch()` picks per platform: Linux uses
`@sparticuz/chromium` + `puppeteer-core` as above; anywhere else it uses
`playwright-core` against whatever Chrome or Edge (`channel: 'chrome'` /
`'msedge'`) is already installed on the machine, so there's still no browser
download required. If neither channel is found, install Google Chrome or
Microsoft Edge, or run `npx playwright install chromium` inside
`Tools/board-check`. Every script (`check-inn.mjs`, `shoot-board.mjs`,
`capture-previews.mjs`) is written against `launch()`/`prepPage()` and doesn't
care which engine is actually driving the page.

`play-games.mjs` and `capture-previews.mjs` are the exceptions, and deliberate
ones: they call `launch({ headed: true })`, because the Pointer Lock API and
real GPU rendering both need a browser that is genuinely compositing frames to a
screen. A hidden or headless browser doesn't fire `requestAnimationFrame` at all
in some hosts, which means a WebGL render loop never runs and every
frame-dependent assertion hangs instead of failing usefully. So those scripts
open a visible window and visibly play the games. Don't "fix" them back to
headless.

**On a Linux box with no display** (a cloud container), give them one:

```
xvfb-run -a -s "-screen 0 1600x1000x24" node play-games.mjs golden-hour
xvfb-run -a -s "-screen 0 1600x1000x24" node capture-previews.mjs blue-hour
```

That is the same SwiftShader rasterizer `launch()` forces on Linux headed or
not; Xvfb only supplies the screen `requestAnimationFrame` and pointer lock
want. What it means for a result (2026-09-24, measured at about 0.8 fps):

- A beat that scrubs a clock or moves the walker by hand and then reads what
  changed is trustworthy either way. Golden Hour's `?debug` beats are all this
  kind.
- A real-time movement beat (hold W, wait for the sun) is inconclusive either
  way (#53). Six to eight of Golden Hour's fail under Xvfb from one run to the
  next (the walk, mouse look, the arrow keys, the sun and fog, the re-aim, the
  wade settle, the footprints); do not "fix" them from here.
- Engaging pointer lock under Xvfb can deliver one mousemove the size of the
  cursor's offset from the window centre, which throws the camera about 1.45
  rad of yaw and 0.88 of pitch. It came and went between runs. Anything that
  depends on where the camera points after the lock engages should put the view
  back itself, as the Blue Hour recipe does.
- A capture is a draft for a person with a real GPU to look at, not a frame to
  trust. Say so wherever it is promoted.

## The two shims

`harness.mjs` intercepts requests so a render is the real thing and not a
degraded approximation:

- **`fonts.googleapis.com/css2?...`** is answered with an `@font-face` sheet
  built from local `@fontsource` packages. Without this, every heading falls
  back to a system serif and any measurement of text width is fiction. The
  resolver maps a family name to its package (`Zilla Slab` to `zilla-slab`) and
  picks the nearest available weight, so adding a font to a project page usually
  just means `npm i @fontsource/<name>`.
- **`cdn.jsdelivr.net/npm/three@<ver>/...`** is rewritten to a vendored copy.

Anything else offsite is refused and recorded in `page.__blocked`, which is how
you find out what the site actually depends on at runtime. **That inventory is
not the whole picture on its own**: a Google Fonts request is fulfilled from the
font shim above, not refused, so it never reaches `page.__blocked` — a hotlinking
page reports empty `__blocked` regardless. `page.__shimmed` records what the font
shim satisfied, for exactly this reason. Fifteen pages hotlinked fonts for a
period of the site's history while `play-games.mjs` (the only suite that ever
asserted `page.__blocked`, and only across the games it drives) reported the
site clean. `check-integrity.mjs`'s static source sweep is the check
that actually closes this: no browser, and it covers every `.html` in the repo,
not just the ones a suite happens to drive.

`prepPage()` still takes an `allow` list of host substrings to let through. It was
written for the hotlinked texture — blocking it left `terrain.js` on its
procedural fallback and captured a beach nobody saw — and nothing passes it now.

## The scripts

### `check-integrity.mjs`

Parses every `.js`/`.mjs`, every inline `<script>`, and every `.json` on the
site. Exits 1 on any failure.

It also fails any `.html` or `.js` that makes the browser load a `.mjs`
(`<script src>`, `modulepreload`, `import`/`export ... from`, dynamic
`import()`, `new Worker`, `serviceWorker.register`). The live nginx serves
`.mjs` as `application/octet-stream`, which browsers refuse, and CI's server
does not, so only the live site showed it (TG-57/TG-58). Node-only `.mjs` is
fine. The detector is `mjs-guard.mjs`; it is proved on fixtures every run, and
a detector that stops flagging a known-bad case is itself a FAIL line.

It also fails any relative `<a href>` (or `<area>`) in an `.html` whose target
is not on the site: `?query` and `#fragment` stripped, `%20` decoded, a leading
`/` the site root, a directory needing an `index.html`. `http(s):`, `mailto:`,
`tel:`, `javascript:`, `data:`, `//host`, a bare `#fragment` and a template
placeholder are skipped, and so is anything inside an HTML comment. The
resolver is `link-guard.mjs`, proved on fixtures every run; its `EXEMPT` table
(page, href, reason) is empty, and an entry whose link is no longer broken is a
FAIL line. Pathfinder's campaigns and characters pages linked "Back to
greyversusblue.com" to a `Pathfinder/index.html` that never existed (TG-60).

It also fails a `Projects/` card in the root `index.html` whose page, or a script in
its folder, holds no link that resolves to the site root: a visitor from a
shared link needs a way back to the board (TG-97, #1084). `linksHome()` in
`link-guard.mjs` is proved on fixtures every run; `HOME_EXEMPT` there lists
Merchant and Schedule Visualizer 2 (their streams add their own), and an entry
whose page now links home is a FAIL line.

This is here because a game's `src/npc.js` contained JSON instead of
JavaScript, which meant `main.js` could not `import { NPC }` and the game hung
on its loading screen. (That was Castle Conundrum, which is its own repository
now (#491); the reason it left behind is still the reason this check exists.) It went unnoticed because the previous check verified
that files *resolved*, not that they *parsed*. Resolving is not enough.

### `check-inn.mjs`

The homepage is an inn with a room for each game (`npm run inn`). This holds
every `Projects/` notice in `index.html` to a room in `assets/inn/rooms.json`
and a close-up, and every room to a notice; then opens the page at nine sizes
and checks that each room is on screen, clickable and clear of the words, and
that pointing, going in, stepping out, the arrow keys, a phone's tap and no
JavaScript all work. A game that ships before its room goes in `WAITING`.

**Adding a game to the inn:** add its notice to a floor in the guest book, give
it a room in `blender/inn.py` (the header says how), run `npm run inn:render`
(about 70 minutes on huginn) and `npm run inn:plates`, and paste the
`data-room` values it prints. Until then, `WAITING`.

### `shoot-board.mjs`

Renders the states that are impossible to check by reading source: each
breakpoint, the four `data-new` cards together, the ledger filter active, the
suite cross-link lit, Town Services, JS disabled, and the 404 as served from a
subpath. Output lands in `./shots/`.

It also reports whether any `.unfurl` elements attached. Zero means no preview
JPEGs exist yet, which is currently expected.

### `tools.mjs`

Opens every page linked from the Town Services board — the six schoolhouse
tools — and asserts a non-empty title, no offsite requests, and no console
errors. Exists because `play-games.mjs` only ever opens the games: three
`cdnjs.cloudflare.com` hotlinks sat in
`Tools/final_grade_checker.html` for an unmeasured length of time for exactly
that reason. Headless, unlike the game suites — none of these pages need
pointer lock or WebGL, and running headless means it can run alongside a
headed suite without the two stealing each other's focus.

### `games.mjs`

One description per playable project: URL, frame size, the three.js specifier its
import map resolves, which overlays count as "intro", where it keeps its save, and
`open()` — the clicks that get from a blank page to the first frame of play.
`enter()` wraps that with "load it, wipe the save it left in this browser, play it
in". `capture-previews.mjs` and `play-games.mjs` both start here, so the way into a
game is written once. Add a game to the board, describe it here.

### `play-games.mjs`

The end-to-end regression suite for the games on the board:
build a real production line in Integer Foundry and watch the sink judge what
arrives, run a fortnight of Closing Time, build and open a Faire Weekend, walk
Golden Hour and Aphelion, put The Fourth Quarter's save through export, import,
a reload, a pre-versioning legacy blob and a real Real Estate lease, serve a
customer in Corner & Kettle and reload into the same shift, and Shelf-load
and import a committed save into Torchbearer to reach a real combat grid. Exits
non-zero on any missed beat, screenshots in `./shots/games/`. `npm run games` for
the current count — it grows with the board, so it isn't repeated here.

Four of these projects already have Node smoke suites, and this does not repeat
them. Those import the engine modules and drive them directly; they cannot see the
wiring. `day.rebuildStations` was the case in point — 122 campaign assertions
passing while "New Game" threw on the first click a player makes. Every beat here
is something that only breaks in a browser: a handler that was never attached, a
render that throws on empty state, a save that loads into a room nobody rebuilt.

### `drive.mjs`

Shared helpers for playing a first-person three.js game from a script: getting a
handle on the live scene and camera, aiming, and walking to a world coordinate.
Both driving scripts use it. Read its comments before writing a new driver — the
two non-obvious facts are that `renderer.render` is an own property so patching
`WebGLRenderer.prototype` captures nothing, and that every game here owns
`camera.rotation` and rewrites it every frame, so a driver needs
`turnBy`/`lookAt` rather than a direct write.

**Engine differences that aren't handled by `launch()`/`prepPage()` alone.**
Puppeteer and Playwright disagree on three call shapes this repo actually uses;
`page.__engine` (set by `prepPage`) is how the difference gets bridged. Use
these instead of the bare Playwright form, or a script that only ever ran on
Windows/macOS via Playwright will crash the instant it runs on Linux via
puppeteer-core (this happened: round 2 shipped with `waitForFunction(fn, null,
opts)` everywhere, worked fine wherever a real Chrome/Edge let Playwright
drive, and threw `Cannot read properties of null (reading 'polling')` on every
single Linux/puppeteer run until three independent threads had each rediscovered
it):

- `waitFor(page, fn, opts)` — in place of `page.waitForFunction(fn, null, opts)`.
- `textContent(page, selector)` — in place of `page.textContent(selector)`,
  which puppeteer-core doesn't have at all.
- `wait(ms)` — in place of `page.waitForTimeout(ms)`, which recent
  puppeteer-core versions dropped. This one needs no engine branch; a plain
  `setTimeout` promise works identically on both.
- `setFiles(page, file, trigger)` — answers the file chooser `trigger()` opens
  (`gvb-save.js`'s `promptImport()`), the two engines' event names differ.

All four are exported from here for that reason, even though `waitFor`/`wait`
have nothing to do with camera driving specifically — this file is the one
every headed script already imports, and a fifth near-identical helper file
was worse than a slightly misplaced export.

### `capture-previews.mjs`

Plays every project with a preview recipe into a real gameplay frame and screenshots it. Each
recipe drives its game with that game's own selectors and world coordinates, and
asserts it arrived: intro overlays gone, frame actually moving (for the games with
a clock), console clean. Exits non-zero on any miss.

Getting into each game lives in `games.mjs` now; what's left in each recipe is the
part that is about taking a *picture* — what to build, where to stand, which way
to look.

Runs headed, for the same reasons `play-games.mjs` does. Output goes to
`./candidates/`, and nothing there reaches `assets/` until it's named in
`candidates/chosen.json`.

### `promote-previews.mjs`

`candidates/chosen.json` → `assets/previews/<name>.jpg` (330x200, the board's
hover unfurl) and `assets/og/<name>.jpg` (1200x630, the share card). Crop, resize
and JPEG encode all happen in a canvas so this needs no image library. `--dry`
reports the sizes without writing.

### `sync-social-tags.mjs`

Regenerates the favicon, canonical + Open Graph block on every page linked from the board,
taking each page's title and description from its own `<a class="notice">` in
`index.html`. Reword a notice, re-run this, and the share card matches. Bounded by
`<!-- gvb:social:start -->` / `<!-- gvb:social:end -->` markers, so it's
idempotent. It also writes the root `sitemap.xml` (the board plus every onsite
notice page, minus `noindex` ones). `npm run social:check` reports drift, a
missing or mismatched canonical, a stale sitemap or a `robots.txt` that does not
name it, and exits non-zero without writing.

### `ci-touched.mjs`

`npm run check`, `social:check` and `ci-check.mjs` are the checks every session
runs, and none of them runs a project suite. CI does, in `site-ci.yml` and the
per-project workflows, so a change that trips one of those fails at the landing
(2026-11-05: TG-62 added a `@media (pointer: coarse)` rule to Aphelion and Site
CI's Aphelion entry failed `test/desktop-input.mjs`). This runs them first.

```
node ci-touched.mjs                  # diff origin/main...HEAD, run every job it touches
node ci-touched.mjs --list           # print the plan and run nothing
node ci-touched.mjs --base <ref> [--head <ref>]
node ci-touched.mjs --files a,b      # pretend these files changed
node ci-touched.mjs --only aphelion --skip hearth    # filter on "file / job [entry]"; both repeat
node ci-touched.mjs --dirty          # also count uncommitted and untracked files
node ci-touched.mjs --scheduled      # also run the schedule-only jobs the change touches
node ci-touched.mjs --verbose        # stream each command's output
node ci-touched.test.mjs             # the guard on all of this; Node only
```

It reads every `.github/workflows/*.yml` (`ci-yaml.mjs`, a reader for the shapes
those files use; it throws on anything else), picks the jobs the changed files
would start, and runs their commands in order from the directory CI runs them
in, with `CI=true`. Output is one line per job (`PASS`, `FAIL`, `KNOWN`, `SKIP`)
and the exit code is 1 if any job failed; the last 25 lines of a failed command
print under its job and the full output goes to a log file named on that line.

Which jobs a change touches:

- A workflow with `on.pull_request.paths` runs, all of it, when a changed file
  matches one of its globs. That covers absalom, corner-kettle, daredevil,
  fourth-quarter, fracture-cycle, hearth, numina, schedule-visualizer-2,
  school-generator and torchbearer.
- `site-ci.yml` has no filter, so CI runs it whole on every PR. Here an entry of
  its matrix runs when a changed file is under its `dir` or under the folder of
  a script its commands name (`Pathfinder`, `Numina`, `Projects/x`, `Tools/x`,
  otherwise the script's own folder), or is `harness.mjs`, `drive.mjs`,
  `package.json` or `package-lock.json` of `Tools/board-check` and the entry
  installs it. The `board-check` job has no folder and always runs, about three
  minutes.
- A changed workflow file selects that workflow. A changed `suite.yml` selects
  every job that calls it. Schedule-only jobs (Hearth's `deep` matrix) print
  one `SKIP` line and, under it, the command that runs them now. A PR never
  runs them and the nightly does, so a change that moves what a deep mode
  measures is red on `main` the next morning (TG-48 changed `js/life.js`; the
  nightly `decade` failed 2026-11-08). `--scheduled` runs them for the touched
  paths; Hearth's whole matrix is about an hour, so pair it with `--only`
  (`--scheduled --only "hearth-ci.yml / deep [decade]"`) when one mode is the
  question.
- A job runs after the jobs it `needs`; if one did not pass it prints `SKIP`.
  Every command of a job runs even after one fails, as `suite.yml` does.

What it never runs, and lists on the job's line and again at the end: `npm ci`
and `npm install` steps, `playwright install` steps (this machine has its
dependencies and browsers, and an install has deleted the cached browsers
before), `uses:` steps other than checkout, setup-node and upload-artifact, and
steps guarded by `if: failure()`. A job with an `install:` folder that has no
`node_modules` fails with that message; CI would have run `npm ci` there.
In a git worktree, symlink `Tools/board-check/node_modules` first.

**Browser commands** take `flock` on the suites lock, so one runs at a time
across every session on the machine, and get the Playwright 1.56.1 prefix and
the Chromium 1194 folder, which are what CI's screenshot baselines were made
with. Every command of a job with an `install:` folder or a Playwright step
counts as a browser command; in any other job, a command whose script file names
harness, playwright, puppeteer or chromium does. The recipe is huginn's. Each
part has an override and is left out, with a notice, where its folder is absent:

| Variable | Default |
| --- | --- |
| `CI_TOUCHED_LOCK` | `~/.cache/selector-locks/tools-and-games-suites.lock` |
| `CI_TOUCHED_PW_PREFIX` | `~/.cache/selector-scratch/selector/pwprefix` (sets `npm_config_prefix`) |
| `CI_TOUCHED_PW_BROWSERS` | `~/projects/.pw-1194` (sets `PLAYWRIGHT_BROWSERS_PATH`) |
| `CI_TOUCHED_KNOWN` | `ci-touched-known.json` |
| `CI_TOUCHED_LOGS` | `~/.cache/ci-touched/<timestamp>/` |

**`ci-touched-known.json`** lists commands that fail on huginn and pass in CI.
One entry per command (`workflow` file, `job` id, `command` exactly as the
workflow has it, `reason`). A listed failure prints `KNOWN` and does not fail
the run; a listed command that passes prints a note asking you to delete its
entry. Today it holds one line: School Generator's `node test/visual/run.mjs`,
whose `sheet-spec` capture is 7,813 px off here because `α` and `≈` fall back to
another font. An entry is a debt; do not add one to get a run green.

Not covered: a job reached only through a GitHub event this script cannot
imitate (`workflow_dispatch`, `schedule`), the `if:` and `needs:` expressions
beyond the two shapes above, and jobs on another OS. Browser jobs here run on
huginn's Chromium, and a real-time movement assertion that fails under software
rendering is inconclusive, not confirmed (#53).

## The ports

`serve()` binds a static server on a fixed port, and two suites on the same port
in the same shell is a silent cross-wire rather than an error. Several files say
"see `Tools/board-check/README.md` for the ports already in use" and this is the
list they meant; it did not exist until 2026-09-16. Grep for `const PORT` before
taking a new one.

| Port | Who |
| --- | --- |
| 8123 | `check-inn.mjs`, `shoot-board.mjs` |
| 8125 | `capture-previews.mjs` |
| 8126 | `play-games.mjs` |
| 8127 | `tools.mjs`, `Projects/integer-foundry/test/browser.mjs`, `capture-hearth.mjs` |
| 8129 | `Projects/integer-foundry/test/capture-legacy-save.mjs` |
| 8131 | `Projects/corner-and-kettle/test/drive-save.mjs` |
| 8137 | `Tools/schedule/test/publish.mjs`, `Projects/daredevil/test/drive-daredevil.mjs` (`boot()`'s default, for `smoke-page.mjs` and `transcript.mjs`) |
| 8138 | `Tools/schedule/test/smoke.mjs` |
| 8140 | `Pathfinder/tests/anathema.test.mjs` |
| 8146 | `Tools/seating-chart/test/drive-seating.mjs` |
| 8148 | `Tools/name-picker/test/browser.mjs` |
| 8151 | `Projects/daredevil/test/verify-touch-375.mjs` |
| 8153 | `assets/js/gvb-save.browser.mjs` |
| 8155 | `Projects/orbital/test/browser.mjs` |
| 8157 | `Projects/signal-city/test/browser.mjs` |
| 8161 | `Projects/golden-hour-beach/test/gltf-loader.mjs` |
| 8162 | `Projects/blue-hour-trail/test/gltf-loader.mjs` |
| 8163 | `Projects/fourth-quarter/test/gltf-loader.mjs` |
| 8164 | `Projects/aphelion/test/gltf-loader.mjs` |
| 8165 | `Projects/golden-hour-beach/test/animals.mjs` |
| 8166 | `Projects/blue-hour-trail/test/animals.mjs` |
| 8167 | `Projects/golden-hour-beach/test/props.mjs` |
| 8168 | `Projects/blue-hour-trail/test/props.mjs`, `blender/validate.mjs` |
| 8169 | `Projects/fourth-quarter/test/bar.mjs` |
| 8170 | `Projects/aphelion/test/ship.mjs` |
| 8171 | `Pathfinder/tests/converter.test.mjs`, `Projects/throneshard/test/browser.mjs` |
| 8172 | `Projects/skywings64/test/browser.mjs` |
| 8173 | `check-tavern-clicks.mjs`, `Projects/skywings64/tools/gpu-profile.mjs` |
| 8174 | `Projects/skywings64/test/draws.mjs` |
| 8175 | `Projects/the-fracture-cycle/test/browser.mjs` |
| 8176 | `Projects/torchbearer/test/sound-browser.mjs` |
| 8177 | `Projects/torchbearer/test/browser.mjs` |
| 8179 | `Projects/golden-hour-beach/test/bar.mjs` |
| 8178 | `Projects/Closing Time/tools/browser.mjs` |
| 8180 | `Projects/aphelion/test/mute.mjs` |
| 8183 | `Projects/the-fracture-cycle/test/audio-browser.mjs` |
| 8184 | `Projects/skywings64/test/audio.mjs` |
| 8191 | `Projects/throneshard/tools/scripts/vfx_measure.mjs` (`VFX_PORT` moves it) |
| 8190 | `Projects/Merchant/test/journey.mjs` |
| 8193 | `Projects/Merchant/test/layout.mjs` |
| 8198 | `Projects/absalom-inheritance/tools/render-cues.mjs` |
| 8199 | `Projects/torchbearer/tools/render-cues.mjs` |

8127 is doubled and always has been: `tools.mjs` and Integer Foundry's suite are
never run in the same process, and neither is in the other's CI job. It is on the
list as a fact, not as a pattern to copy.

## Adding a check

Keep the pattern: measure something a person would otherwise have to eyeball,
print the number, and exit non-zero. A check that only prints is a check that
gets ignored.
