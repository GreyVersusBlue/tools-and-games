// drama.js — where the game adds tension on top of the story. Hand-written,
// not generated: the story text stays Devon's canon, and this file only says
// which scenes are timed, which feel dangerous, and which open with a card.
// test/smoke.mjs checks every id and fallback here against story.js.

// Split-second moments. Once the choices are on screen, a candle burns for
// `seconds`; if it goes out, the player hesitates and the story takes the
// `fallback` choice (always the cautious one). Players can turn timers off.
export const TIMED = {
  B1: { seconds: 30, fallback: 1, why: "The stallion is charging. You freeze, then shout for help." },
  C4: { seconds: 30, fallback: 1, why: "The footsteps reach the door before you decide." },
  E8: { seconds: 30, fallback: 1, why: "You hesitate, and the moment to strike first passes." },
  G9: { seconds: 25, fallback: 1, why: "You hesitate in the dark, and the spy slips ahead. You follow." },
  H4: { seconds: 30, fallback: 1, why: "You hesitate, and your team gathers round to help." },
};

// Scenes that feel dangerous: a darker vignette on the picture, the text
// arriving a paragraph at a time, and a heartbeat when sound is on.
export const DANGER = new Set([
  "B1", "C1", "C4", "C5", "D9", "D11", "E8", "F6", "F7", "F21", "G9", "H1", "H2", "H4",
]);

// A full-screen card before a big scene, the first time a player reaches it.
export const CARDS = {
  B1: "The stables. Every knight begins here, and today trouble is already galloping in.",
  B2: "The kitchen. Everyone in the castle eats. Not everyone pays.",
  B3: "The messengers. Every secret in Blackthorn passes through their hands.",
  C5: "A message was never meant for your eyes.",
  E1: "The summer tournament. Every eye in the castle is watching.",
  E8: "The night before the bandits come.",
  D11: "A secret mission. Tell no one.",
  G9: "Night falls on Blackthorn. Someone inside the walls is lying.",
};

// The tone of each ending, for the sting that plays when the player reaches
// it (sound.js: victory, bittersweet or sad). The story data has no tone, so
// each was read from the ending's own last paragraphs (AU09, 2026-12-20).
// test/smoke.mjs checks that every ending has one and nothing else does.
export const ENDING_TONE = {
  E2: "victory",      // friends carry the new captain off the yard, laughing
  E4: "victory",      // the courtyard erupts: proven worthy of knighthood
  E6: "victory",      // a shared win, bread passed round the pot
  F1: "bittersweet",  // a gift found alone; the solitary road may open, not yet
  F6: "victory",      // the bandits beaten, the village singing
  F8: "victory",      // enemies turned allies; Red Jack salutes
  F10: "victory",     // the lords sign one page
  F12: "victory",     // a plain sword earned by your own road
  F14: "bittersweet", // the truth told at a cost: "not always an easy path"
  F15: "sad",         // a knight with darkness within, the truth kept hidden
  F16: "victory",     // trusted for wisdom; a young page is answered kindly
  F18: "victory",     // the medallion, and tomorrow's work met gladly
  F20: "victory",     // the courtyard fills, unasked, with people who respect you
  G1: "victory",      // twenty riders as one, an apple passed round
  G3: "victory",      // the Elite Knight teaching a first lesson
  G5: "victory",      // every skill together saved the village
  G6: "victory",      // the one they can always count on: "its own kind of mastery"
  G7: "victory",      // people follow whoever stays beside them
  H1: "victory",      // the trap sprung, a legend made
  H3: "victory",      // the perfect plan, not a drop of blood
  S4: "bittersweet",  // the castle saved, and almost no one will ever know
};
