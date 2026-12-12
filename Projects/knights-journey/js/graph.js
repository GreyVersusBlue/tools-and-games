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
