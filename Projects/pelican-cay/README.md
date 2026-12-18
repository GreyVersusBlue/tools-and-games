# Pelican Cay

A choose-your-own-adventure about economic systems for middle schoolers. Forty
castaways wash up on an island and have to decide how it works: share
everything, let families trade, or follow one master plan. It started as a
Schoology Conditional Release build kit Devon wrote for a Unit 2 extension;
this is the standalone web version, not tied to any class.

## How a game runs

Four chapters: Landfall, Spring, Summer, Winter. Each chapter is one scene:

1. **Decision.** Three options, one per system, shown in a random order with
   no system label or color, so players pick on the idea rather than the name
   (Devon, 2026-12-18). The order is shuffled once per visit and holds through
   re-renders. The pick decides which Spring or Summer scene comes next.
2. **Reactions.** Still unlabeled ("Your decision"). The island meters move, Dr. Okafor, Bash and Ana each react,
   and a "This really happened" card shows a real-world case of that system.
3. **Check.** A Unit 2 question with immediate feedback. A best or close answer
   opens the next scene's Dawn version (a better start); anything else opens
   Dusk. Only the opening line and the picture differ.

The ending is the Landfall pick plus the Winter pick: 9 endings. The ending
page shows the path summary (every pick with its system named, check result and meter change), the
cards from that run, and the endings found so far.

**Rewind:** once per game, right after a decision and before its Check, the
player can take it back. The meters roll back too; the path summary remembers
the first pick.

## Fairness rules (Devon's rewrite of 2026-12-18)

| Track | Advocate | System |
| --- | --- | --- |
| Shared | Dr. Okafor | Socialism |
| Market | Bash | Capitalism |
| Planned | Ana | Command economy, as communist countries ran theirs |

- Every decision option is written the way its own advocate would argue it.
- Every system shows its best case and its real cost in every chapter.
- **Meters balance by construction:** in each chapter, every system's meter
  changes add up to the same total (+1). `test/smoke.mjs` fails otherwise.
- Every reaction set has the pick's advocate first and the other two raising
  their best honest worry.
- Every card has one thing that worked and one catch.

Keep these when editing the story.

## Where things live

| File | What it is |
| --- | --- |
| `js/story.js` | The canon: scenes, decisions, checks and feedback, meters, reactions, cards, endings, glossary. Hand-written. `[[term]]` or `[[shown|term]]` marks a glossary word. |
| `js/engine.js` | The rules with no DOM: runs, routing, grading, rewind, `repair`. |
| `js/main.js` | The page. |
| `js/music.js` | Four original tunes and five sound effects, synthesized with Web Audio. No audio files. |
| `art/` | The scene and ending art (WebP, from Devon's generated PNGs) and six faces cropped from the character sheet. |
| `photos/` | The twelve card photos from Wikimedia Commons, all public domain or CC (licenses checked 2026-12-18; each card shows its credit and links its file page). |
| `fonts/` | Fraunces, Lora, Kalam, vendored (#17). |
| Saves | `pelican-cay-save` (the run, endings found, cards seen) and `pelican-cay-settings` (music on/off). Never change either key (#36). |
| `test/smoke.mjs` | Data shape, balanced meters, every file the story names, the glossary, typed-answer grading, all 1,296 pick and Check combinations routed to the right scene and ending, the rewind, and `repair`. In Site CI. |

## Notes

- Choice buttons render glossary words as plain text: a term button inside a
  choice button is invalid HTML and the browser splits the choice apart.
- The art draws Kalani as a man, while the kit said "she". The web text
  avoids pronouns for Kalani.
- The Schoology version is still Devon's to build later. If the story text here
  changes, the kit in his inbox needs the same change to stay in step.
