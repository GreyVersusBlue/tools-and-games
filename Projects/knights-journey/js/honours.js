// honours.js — the game's achievements, called honours. Every one is worked
// out from the save that already exists (endings, props, scenes seen, Iron
// Oath seals), so there is nothing new to store and nothing to migrate: an old
// save earns its honours the moment it loads. No DOM, so Node can test it.

import { endingIds } from "./engine.js";
import { openlyReachable } from "./graph.js";
import { CLUES } from "./mystery.js";

// Each honour: id, name, the line shown in the book, and how far along the
// player is (have / need). `secret` honours stay hidden until earned or until
// the player has found a clue, the same rule the book uses for the secret ending.
export function honours(state, story) {
  const open = openlyReachable(story);
  const ends = endingIds(story);
  const openEnds = ends.filter(id => open.has(id));
  const secretEnds = ends.filter(id => !open.has(id));
  const openProps = story.props.filter(p => open.has(p.scene)).map(p => p.id);
  const openScenes = Object.keys(story.scenes).filter(id => open.has(id));
  const firstRoads = (story.scenes[story.start].choices ?? []).filter(c => !c.requires).map(c => c.to);

  const count = (list, have) => list.filter(x => have.includes(x)).length;
  const endsHad = count(openEnds, state.endings);
  const propsHad = count(openProps, state.props);
  const scenesHad = count(openScenes, state.seen);
  const clueIds = CLUES.map(c => c.prop);

  const row = (id, name, line, have, need, extra = {}) =>
    ({ id, name, line, have: Math.min(have, need), need, got: have >= need, ...extra });

  return [
    row("first-ending", "First Steps", "Reach your first ending.", endsHad, 1),
    row("three-trades", "Jack of All Trades", "Start a journey in the stables, the kitchen and with the messengers.", count(firstRoads, state.seen), firstRoads.length),
    row("five-endings", "Seasoned Squire", "Find 5 different endings.", endsHad, 5),
    row("ten-endings", "Veteran of Blackthorn", "Find 10 different endings.", endsHad, 10),
    row("all-endings", "Knight of Every Road", `Find all ${openEnds.length} endings.`, endsHad, openEnds.length),
    row("ten-props", "Sharp Eyes", "Find 10 props.", propsHad, 10),
    row("twenty-five-props", "Magpie", "Find 25 props.", propsHad, 25),
    row("all-props", "Keeper of Everything", `Find all ${openProps.length} props.`, propsHad, openProps.length),
    row("half-scenes", "Wanderer", `Discover ${Math.ceil(openScenes.length / 2)} scenes.`, scenesHad, Math.ceil(openScenes.length / 2)),
    row("all-scenes", "Castle Cartographer", `Discover all ${openScenes.length} scenes.`, scenesHad, openScenes.length),
    row("first-oath", "Iron Will", "Reach an ending under the Iron Oath.", state.oathEndings.length, 1),
    row("five-oaths", "Oathkeeper", "Reach 5 different endings under the Iron Oath.", state.oathEndings.length, 5),
    row("all-clues", "Detective", `Pin all ${clueIds.length} clues to the Mystery Board.`, count(clueIds, state.props), clueIds.length),
    row("secret-ending", "The Hidden Hand", "Find the secret ending.", count(secretEnds, state.endings), Math.max(1, secretEnds.length),
      { secret: true }),
  ];
}

// Which honours a player may see listed (secret ones only once hinted at).
export function visibleHonours(list, state) {
  const hinted = CLUES.some(c => state.props.includes(c.prop));
  return list.filter(h => !h.secret || h.got || hinted);
}

export function earnedIds(state, story) {
  return honours(state, story).filter(h => h.got).map(h => h.id);
}
