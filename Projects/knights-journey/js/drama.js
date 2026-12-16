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
