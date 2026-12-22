# Where the Fourth Quarter's sounds came from

Every file under `audio/` is vendored; the game makes no offsite request for
sound. The measurements of each file are `levels.json`, written by
`tools/measure-audio.mjs`.

## Recorded with their source

| File | Key in `js/audio.js` | Source | Author | Licence | What was done to it |
| --- | --- | --- | --- | --- | --- |
| `sfx/events/crowd-cheer.ogg` | `crowdCheer` | "Well Done", <https://opengameart.org/content/well-done>, file `Well Done CCBY3.flac` | qubodup | CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>) | Fetched 2026-11-04 (TG-36). The 96 kHz mono FLAC, resampled to 44.1 kHz and encoded to Vorbis at quality 0.5 with GStreamer (`decodebin ! audioconvert ! audioresample ! audio/x-raw,rate=44100,channels=1 ! vorbisenc quality=0.5 ! oggmux`). Not trimmed or edited. |
| `sfx/footsteps/step-wood-a.ogg` | `footstepA` | "Different steps on wood, stone, leaves, gravel and mud", <https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud>, archive `[kdd]DifferentSteps_0.zip`, file `wood01.ogg` | TinyWorlds (the page is dated 2011-08-03) | CC0 (the page's licence field reads "CC0") | Fetched 2026-11-06 (TG-37). Copied unchanged, no re-encode: 44.1 kHz stereo Vorbis, 0.24 s, 8,569 bytes. The archive's other files (a third wood step, stone, gravel, leaves, mud) were not vendored. |
| `sfx/footsteps/step-wood-b.ogg` | `footstepB` | the same page and archive, file `wood03.ogg` | TinyWorlds | CC0 | Fetched 2026-11-06 (TG-37). Copied unchanged: 0.32 s, 9,832 bytes. `wood02.ogg` was skipped as a near twin of `wood01.ogg` (same 0.2446 s length). |
| `sfx/events/crowd-groan.ogg` | `crowdGroan` | Not recorded: the file came in as `crowd-groan.mp3` before sources were kept | unknown | unknown | Re-encoded from that MP3 on 2026-11-04 (TG-36): stereo, 44.1 kHz, Vorbis quality 0.5, the same GStreamer chain. It measures within 0.05 dB of the MP3 (loudest 400 ms -19.82 to -19.80 LUFS), so its trim did not move. |

The "Well Done" page says: "Congratulations win success sound. People
clapping. Own recording made at a hackathon then mixed." and "Changed to CC0
on 2024-10-05. Feel free to ignore the "CCBY3" in the filename now." Its tags
are win, success, applause, congratulations. It is a group clapping and
celebrating, not a stadium. Credit is not required under CC0; the author's
suggested line is "Well Done" by qubodup.

**Nobody has heard it in the game.** It was picked, levelled and wired on a
machine with no speakers. If it reads wrong at a Mules win, the CC0
alternative found the same day is "Cheers" by AuraVoice,
<https://opengameart.org/content/cheers-0> (2 s, a group of voices yelling,
CC0, "use however you like! No credit required"). The best-sounding cheering
pack on opengameart.org, Gregor Quendel's "Free Crowd Cheering Sounds", is
CC-BY 4.0, not CC0, so it was not used.

**Nobody has heard the footsteps in the game either.** The two takes were
picked by length and by the page's tags (step, footstep, wood), not by ear;
the archive's `stone01.ogg` or the third wood take are the swaps if they read
wrong. They are levelled by measurement to -44.6 LUFS (loudest 400 ms), far
under every cue.

## Derived footstep takes (AU28, TG-128, 2026-12-21)

| File | Key in `js/audio.js` | Derived from | Pitch | Trim | EQ | Gain | Loudest 400 ms vs its source |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `sfx/footsteps/step-wood-c.ogg`, `.mp3` | `footstepC` | `step-wood-a.ogg` (TinyWorlds wood01, CC0) | +40 cents (+2.3 %) | 4 ms off the front | peak +2 dB at 2.5 kHz, Q 1 | -0.21 dB | -0.10 dB |
| `sfx/footsteps/step-wood-d.ogg`, `.mp3` | `footstepD` | `step-wood-a.ogg` | -45 cents (-2.6 %) | 2 ms | dip -3 dB at 4 kHz, Q 1 | +0.12 dB | -0.16 dB |
| `sfx/footsteps/step-wood-e.ogg`, `.mp3` | `footstepE` | `step-wood-b.ogg` (TinyWorlds wood03, CC0) | +35 cents (+2.0 %) | 3 ms | high-pass 90 Hz | +1.93 dB | -0.03 dB |
| `sfx/footsteps/step-wood-f.ogg`, `.mp3` | `footstepF` | `step-wood-b.ogg` | -48 cents (-2.7 %) | 5 ms | peak +2 dB at 1.2 kHz, Q 1 | -0.34 dB | +0.01 dB |

Made by `tools/derive-steps.mjs` with sox (`pitch`, `trim`, `equalizer` or
`highpass`, `gain`) from the two CC0 recordings above: no new recording and no
new source, so the licence is theirs, CC0. Every pitch move is under 3 % (51
cents). Each file's gain was set so its loudest 400 ms matches its source's
within 0.1 dB (`audio/derived-steps.json` has the figures, and
`test/smoke-mix.mjs` holds them to 1 dB from `audio/levels.json`), then
written as Vorbis at quality 4 and given an MP3 sibling by `tools/make-mp3.mjs`
like every other file. Nobody has heard them.

## Not recorded

The other fourteen files were vendored before anyone wrote their sources
down, and this file does not guess at them.

## MP3 siblings (AU02, 2026-12-19)

Every OGG above has an MP3 beside it, made from the OGG by
`tools/make-mp3.mjs` (ffmpeg, libmp3lame): 96 kbps mono for the effects and the
two QTE loops, 128 kbps stereo for the pub bed. Same licence and source as the
OGG it came from. Each is within 0.3 dB of its OGG on the number the mix is
judged by; `audio/mp3-levels.json` has the measurements. `js/audio.js` asks for
the MP3 first and falls back to the OGG.

## The music (AU03, TG-111, 2026-12-20)

| File | Key in `js/audio.js` | Source | Author | Licence | What was done to it |
| --- | --- | --- | --- | --- | --- |
| `music/day-bar-band-loop.mp3`, `.ogg` | `musicDay` | original, this repo, CC0: `tools/music/compose.py`, `tools/music/day.mid` | written for this game (Claude, TG-111) | CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>) | Rendered with FluidSynth and FluidR3_GM, one loop cut out of a second pass on a rising zero crossing, gained to -21 LUFS, MP3 112 kbps stereo and Vorbis q3 (`tools/music/make-music.mjs`). |
| `music/night-tv-bed-loop.mp3`, `.ogg` | `musicNight` | original, this repo, CC0: `tools/music/compose.py`, `tools/music/night.mid` | written for this game (Claude, TG-111) | CC0 1.0 | The same, through `lowpass=f=3000,aecho` and down to mono, MP3 96 kbps and Vorbis q2. Its -21 LUFS is dual mono, the one channel counted on both speakers, which is how it is heard (`tools/loudness.mjs`); plain `ffmpeg -af ebur128` counts a mono file once and reads it -24.0 LUFS (the OGG -24.1). |
| `music/q4-swell.mp3`, `.ogg` | `musicSwell` | original, this repo, CC0: `tools/music/compose.py`, `tools/music/swell.mid` | written for this game (Claude, TG-111) | CC0 1.0 | Rendered, cut to 6.00 s with a 0.6 s fade, gained to -21 LUFS, MP3 128 kbps stereo and Vorbis q4. |

Every melody, chord progression and rhythm in the three pieces was written
from scratch for this game; none quotes, paraphrases or imitates a song, a game,
a film or a broadcast theme. `python3 -I tools/music/compose.py --list` prints
each piece bar by bar. FluidR3_GM is the soundfont the renders used (its own
licence is MIT; nothing of it is vendored here, only the rendered audio). The
measurements are `audio/music-levels.json`. **Nobody has heard them.**
