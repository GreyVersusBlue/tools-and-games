// mystery.js — the clue props that pin to the Mystery Board in the satchel.
// The three marked `key` are the ones the secret START choice requires
// (game/gates.json in the story repo); test/smoke.mjs checks the two agree.

export const CLUES = [
  { prop: "sealed-message-scroll", note: "A second note was stuck to the back of the steward's message. Who hid it there?" },
  { prop: "coded-charcoal-note", key: true, note: "\"Silver for silence.\" Someone is paying for secrets, and under the words is a strange little drawing." },
  { prop: "coded-journal", key: true, note: "The false merchants always came on the days the castle was expecting deliveries. Who knew the delivery days?" },
  { prop: "captains-map", note: "On the captain's map, the east gate is the weakest point in the walls." },
  { prop: "signal-lantern", note: "The spy signalled from inside the walls. He was not working alone." },
  { prop: "captured-spy-letters", key: true, note: "Every one of the spy's letters is marked with the same tiny drawing: an open hand." },
];

// What the board says, by how many key clues the player holds.
export function boardHint(keysHeld, keysTotal, solved) {
  if (solved) return "Case closed. The Hidden Hand has been caught.";
  if (keysHeld === keysTotal) return "You have enough proof. Begin a new journey and take your clues to the captain of the guard.";
  if (keysHeld >= 2) return "The pieces are starting to fit. One more clue and you could prove who is behind the plot.";
  if (keysHeld === 1) return "Someone inside the castle is behind all this. Keep looking for clues.";
  return "Something strange is going on in Blackthorn Castle...";
}
