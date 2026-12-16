// virtues.js — what each choice says about the knight you are becoming.
// Hand-written, not generated: the story text stays Devon's canon, and this
// file only tags choices, keyed "FROM>TO" (a scene's choices never share a
// target, so the pair names one choice). An untagged choice is neutral: a
// choice made for glory or mastery alone shows no virtue. test/smoke.mjs
// checks every key against story.js.
//
// The virtues are counted over one journey (the path in the save), so they
// need nothing new stored. The ending screen turns the count into a crest.

export const VIRTUES = {
  courage:  { name: "Courage",  epithet: "the Bold",     motto: "Bold of heart",          about: "facing danger and stepping up" },
  wisdom:   { name: "Wisdom",   epithet: "the Wise",     motto: "Think, then act",        about: "careful plans, patience and learning" },
  loyalty:  { name: "Loyalty",  epithet: "the Faithful", motto: "Faithful to the end",    about: "standing by your friends, your team and your word" },
  kindness: { name: "Kindness", epithet: "the Kind",     motto: "Strength in kindness",   about: "helping people who need it" },
  humility: { name: "Humility", epithet: "the Humble",   motto: "Serve without boasting", about: "letting others shine and serving quietly" },
  honesty:  { name: "Honesty",  epithet: "the True",     motto: "Truth above all",        about: "telling the truth, even when it is hard" },
};

export const TAGS = {
  "START>S1": ["courage", "honesty"],
  "B1>C1": ["courage"], "B1>C2": ["wisdom"],
  "B2>C3": ["honesty"], "B2>C4": ["kindness"],
  "B3>C5": ["courage"], "B3>C6": ["loyalty"],
  "C1>D2": ["loyalty"],
  "C2>D3": ["courage"], "C2>D4": ["loyalty"],
  "C3>D6": ["kindness"],
  "C4>D7": ["kindness", "loyalty"], "C4>D8": ["honesty"],
  "C5>D9": ["courage"], "C5>D10": ["wisdom"],
  "C6>D11": ["courage"], "C6>D12": ["humility"],
  "D1>E1": ["courage"], "D1>D2": ["humility"],
  "D2>E2": ["courage"], "D2>E3": ["humility"],
  "D3>E4": ["courage"], "D3>E5": ["humility"],
  "D4>G7": ["courage"], "D4>G8": ["wisdom"],
  "D5>E6": ["kindness", "humility"],
  "D6>G1": ["loyalty", "courage"],
  "D7>E8": ["courage"], "D7>E9": ["wisdom"],
  "D8>E11": ["honesty"],
  "D9>E12": ["honesty"], "D9>E13": ["wisdom"],
  "D10>E15": ["humility"],
  "D11>G9": ["courage"], "D11>G10": ["wisdom"],
  "D12>F5": ["wisdom"],
  "E1>F1": ["courage"],
  "E3>F3": ["loyalty"],
  "E5>F5": ["wisdom"],
  "E8>F6": ["courage"], "E8>F7": ["wisdom"],
  "E9>F8": ["kindness"], "E9>F9": ["wisdom"],
  "E10>F10": ["courage"], "E10>F11": ["honesty", "humility"],
  "E11>F12": ["courage"], "E11>F13": ["loyalty"],
  "E12>F14": ["honesty", "courage"], "E12>F15": ["wisdom"],
  "E13>F16": ["honesty"], "E13>F17": ["wisdom"],
  "E14>F19": ["humility"],
  "E15>F20": ["courage"], "E15>F21": ["humility"],
  "F2>D3": ["courage"], "F2>D4": ["loyalty"],
  "F3>G1": ["loyalty"],
  "F4>G4": ["wisdom"],
  "F5>G5": ["wisdom"], "F5>G6": ["humility"],
  "F7>F5": ["wisdom"],
  "F9>G7": ["courage"], "F9>G8": ["loyalty", "kindness"],
  "F11>D3": ["courage"], "F11>D4": ["loyalty"],
  "F13>G1": ["loyalty"],
  "F17>E4": ["courage"], "F17>E5": ["humility"],
  "F19>G7": ["courage"], "F19>G8": ["humility"],
  "F21>G9": ["courage"], "F21>G10": ["wisdom"],
  "G2>D2": ["loyalty"],
  "G4>D2": ["humility"],
  "G8>E2": ["courage"], "G8>E3": ["humility"],
  "G9>H1": ["courage"], "G9>H2": ["wisdom"],
  "G10>H3": ["courage"], "G10>H4": ["wisdom"],
  "H2>F5": ["wisdom"],
  "H4>G7": ["courage"], "H4>G8": ["loyalty"],
  "S1>S2": ["wisdom"], "S1>S3": ["courage"],
};

export const tagsFor = (from, to) => TAGS[`${from}>${to}`] ?? [];

// Count the virtues shown along a path. Returns every virtue with its count,
// strongest first; a tie goes to the virtue shown most recently, so the last
// big choice decides a close journey.
export function tally(path) {
  const counts = Object.fromEntries(Object.keys(VIRTUES).map(v => [v, 0]));
  const last = Object.fromEntries(Object.keys(VIRTUES).map(v => [v, -1]));
  for (let i = 1; i < path.length; i++) {
    for (const v of tagsFor(path[i - 1], path[i])) { counts[v]++; last[v] = i; }
  }
  return Object.keys(VIRTUES)
    .map(id => ({ id, ...VIRTUES[id], count: counts[id], last: last[id] }))
    .sort((a, b) => b.count - a.count || b.last - a.last);
}
