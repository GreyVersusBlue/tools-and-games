// engine.js — Knight's Journey's rules, with no DOM, so Node can test them.
//
// The story itself is data (story.js, generated from the canon scene files in
// the separate knights-journey repo). This file only knows how to move through
// it: where you are, the path that got you there, the props in your satchel and
// the endings in your book. The book and satchel outlive a single journey;
// that is the reason to play again.

export const SAVE_VERSION = 1;

export function freshState() {
  return { current: null, path: [], props: [], endings: [], seen: [] };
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
  return s;
}

// Arrive at a scene: record it, pick up its prop, and file its ending.
// Returns what is new, so the page can announce it.
function arrive(state, story, id) {
  const scene = story.scenes[id];
  const news = { prop: null, ending: null };
  state.current = id;
  state.path.push(id);
  if (!state.seen.includes(id)) state.seen.push(id);
  if (scene.prop && !state.props.includes(scene.prop)) {
    state.props.push(scene.prop);
    news.prop = story.props.find(p => p.id === scene.prop) ?? null;
  }
  if (scene.ending && !state.endings.includes(id)) {
    state.endings.push(id);
    news.ending = id;
  }
  return news;
}

export function begin(state, story) {
  state.path = [];
  return arrive(state, story, story.start);
}

export function choose(state, story, index) {
  const scene = story.scenes[state.current];
  const choice = scene?.choices?.[index];
  if (!choice) throw new Error(`no choice ${index} in ${state.current}`);
  return arrive(state, story, choice.to);
}

// One step back along this journey. The prop and the ending stay found:
// a satchel is not emptied by changing your mind.
export function undo(state) {
  if (state.path.length < 2) return false;
  state.path.pop();
  state.current = state.path[state.path.length - 1];
  return true;
}

export function endingIds(story) {
  return Object.keys(story.scenes).filter(id => story.scenes[id].ending);
}
