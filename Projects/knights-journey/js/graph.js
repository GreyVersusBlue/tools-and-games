// graph.js — route-finding over the story, with no DOM, so Node can test it.

export function chapterOf(id) {
  return id === "START" ? "START" : id[0];
}

// Breadth-first from the start: for every reachable scene, the shortest list
// of scenes that leads to it (start first, the scene itself last).
export function shortestRoutes(story) {
  const prev = { [story.start]: null };
  const queue = [story.start];
  while (queue.length) {
    const id = queue.shift();
    for (const c of story.scenes[id].choices ?? []) {
      if (!(c.to in prev)) {
        prev[c.to] = id;
        queue.push(c.to);
      }
    }
  }
  const routes = {};
  for (const id of Object.keys(prev)) {
    const path = [];
    for (let n = id; n !== null; n = prev[n]) path.unshift(n);
    routes[id] = { path };
  }
  return routes;
}

// Scenes reachable from the start without any secret (gated) choice. An
// ending outside this set is a secret ending: the book keeps a mystery slot
// for it, and the totals players see count only the open ones.
export function openlyReachable(story) {
  const seen = new Set([story.start]);
  const queue = [story.start];
  while (queue.length) {
    for (const c of story.scenes[queue.shift()].choices ?? []) {
      if (c.requires || seen.has(c.to)) continue;
      seen.add(c.to);
      queue.push(c.to);
    }
  }
  return seen;
}
