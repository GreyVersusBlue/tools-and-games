// booklet-numbers.js — the section numbers of the printed gamebook, with no
// DOM, so Node can test them. START is always section 1; every other scene
// gets a number from a fixed shuffle, so the next scene is never just the
// next number (no reading ahead) and the same story always prints the same
// book. Adding a scene to the story renumbers the book; that is fine, since
// it is printed fresh each time.

const SEED = 1214;

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Returns { byId: { START: 1, ... }, byNumber: [null, "START", ...] }.
export function numbering(story) {
  const rest = Object.keys(story.scenes).filter(id => id !== story.start).sort();
  const rand = mulberry32(SEED);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  const byNumber = [null, story.start, ...rest];
  const byId = Object.fromEntries(byNumber.slice(1).map((id, i) => [id, i + 1]));
  return { byId, byNumber };
}
