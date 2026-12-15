// engine.js — Knight's Journey's rules, with no DOM, so Node can test them.
//
// The story itself is data (story.js, generated from the canon scene files in
// the separate knights-journey repo). This file only knows how to move through
// it: where you are, the path that got you there, the props in your satchel and
// the endings in your book. The book and satchel outlive a single journey;
// that is the reason to play again.

export const SAVE_VERSION = 1;

export function freshState() {
  // oath: this journey was sworn under the Iron Oath (no going back).
  // oathEndings: endings ever reached under the oath; the book seals them in gold.
  return { current: null, path: [], props: [], endings: [], seen: [], oath: false, oathEndings: [] };
}

// repair runs on every load (#37): anything malformed is dropped rather than
// trusted, and ids the story no longer has are filtered out.
export function repair(raw, story) {
  const s = freshState();
  if (!raw || typeof raw !== "object") return s;
  const isScene = id => typeof id === "string" && Object.hasOwn(story.scenes, id);
  const propIds = new Set(story.props.map(p => p.id));
  const uniq = arr => [...new Set(arr)];
  s.path = Array.isArray(raw.path) ? raw.path.filter(isScene) : [];
  s.current = isScene(raw.current) ? raw.current : null;
  if (s.current && s.path[s.path.length - 1] !== s.current) s.path.push(s.current);
  if (!s.current) s.path = [];
  s.props = Array.isArray(raw.props) ? uniq(raw.props.filter(id => propIds.has(id))) : [];
  s.endings = Array.isArray(raw.endings)
    ? uniq(raw.endings.filter(id => isScene(id) && story.scenes[id].ending))
    : [];
  s.seen = Array.isArray(raw.seen) ? uniq(raw.seen.filter(isScene)) : [];
  s.oath = raw.oath === true && s.current !== null;
  s.oathEndings = Array.isArray(raw.oathEndings)
    ? uniq(raw.oathEndings.filter(id => s.endings.includes(id)))
    : [];
  return s;
}

// Arrive at a scene: record it, pick up its prop, and file its ending.
// Returns what is new, so the page can announce it.
function arrive(state, story, id) {
  const scene = story.scenes[id];
  const news = { prop: null, ending: null, first: !state.seen.includes(id) };
  state.current = id;
  state.path.push(id);
  if (news.first) state.seen.push(id);
  if (scene.prop && !state.props.includes(scene.prop)) {
    state.props.push(scene.prop);
    news.prop = story.props.find(p => p.id === scene.prop) ?? null;
  }
  if (scene.ending && !state.endings.includes(id)) {
    state.endings.push(id);
    news.ending = id;
  }
  if (scene.ending && state.oath && !state.oathEndings.includes(id)) {
    state.oathEndings.push(id);
    news.oathEnding = id;
  }
  return news;
}

// A choice with `requires` (a secret, from game/gates.json) is open only
// while the player carries every prop it names.
export function isOpen(choice, state) {
  return !choice.requires || choice.requires.every(id => state.props.includes(id));
}

// The choices the player can see right now, with their index in the scene.
export function openChoices(state, story) {
  return (story.scenes[state.current]?.choices ?? [])
    .map((choice, index) => ({ choice, index }))
    .filter(c => isOpen(c.choice, state));
}

export function begin(state, story, { oath = false } = {}) {
  state.path = [];
  state.oath = oath === true;
  return arrive(state, story, story.start);
}

export function choose(state, story, index) {
  const scene = story.scenes[state.current];
  const choice = scene?.choices?.[index];
  if (!choice) throw new Error(`no choice ${index} in ${state.current}`);
  if (!isOpen(choice, state)) throw new Error(`choice ${index} in ${state.current} is still locked`);
  return arrive(state, story, choice.to);
}

// One step back along this journey. The prop and the ending stay found:
// a satchel is not emptied by changing your mind.
export function undo(state) {
  if (state.oath || state.path.length < 2) return false;
  state.path.pop();
  state.current = state.path[state.path.length - 1];
  return true;
}

// The journey so far, step by step: at each scene on the path, which choice
// was taken and which roads were not. A road is "seen" when the player has
// reached that scene on any journey, so the ending screen can say which
// alternatives are still a mystery.
export function journey(state, story) {
  return state.path.map((id, i) => {
    const choices = story.scenes[id].choices ?? [];
    const next = state.path[i + 1];
    const taken = next === undefined ? -1 : choices.findIndex(c => c.to === next);
    const others = choices
      .map((c, index) => ({ index, text: c.text, to: c.to, seen: state.seen.includes(c.to) }))
      .filter(c => c.index !== taken && isOpen(choices[c.index], state));
    return { step: i, id, taken, others: next === undefined ? [] : others };
  });
}

// Go back to step `step` of this journey and take a different road from it.
// Like undo, it never empties the satchel or the book.
export function retake(state, story, step, index) {
  if (state.oath) throw new Error("bound by the Iron Oath: no going back");
  if (!Number.isInteger(step) || step < 0 || step >= state.path.length - 1) {
    throw new Error(`no step ${step} to go back to`);
  }
  // check the road exists before cutting the path, so a bad call changes nothing
  const road = story.scenes[state.path[step]].choices?.[index];
  if (!road || !isOpen(road, state)) {
    throw new Error(`no choice ${index} at step ${step}`);
  }
  state.path = state.path.slice(0, step + 1);
  state.current = state.path[step];
  return choose(state, story, index);
}

export function endingIds(story) {
  return Object.keys(story.scenes).filter(id => story.scenes[id].ending);
}
