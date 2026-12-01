// Movement's filters and addresses, the pure parts (SV2-151; ARCHITECTURE 23.7
// and 23.12): ui/movement/filters.js (`walkMatches`, `filteredRoutes`,
// `destinationWords`) and ui/movement/address.js (`readMovementAddress`,
// `movementHash`, `movementRest`). No page: plain Node.
//
// The building is the two-halls fixture (test/fixtures/buildings/two-halls.mjs):
// eight groups crossing between a west hall of four rooms and an east hall of
// four, with subjects given to the rooms here so the filters have something to
// tell apart. The loads of a filtered result are checked against loads() of
// routes picked out by a second rule that reads the route objects themselves
// (where each route ends) and not the slots the filter reads.

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph } from '../../engine/graph.js';
import { loads } from '../../engine/load.js';
import { createPipeline, runResults } from '../../engine/worker.js';
import { emptySlot, findRoom } from '../../engine/schema.js';
import { routesOfRun, pictureOf, sentenceOf, defaultChoice, settleChoice } from '../../ui/movement/model.js';
import { comparisonParts } from '../../ui/movement/crowd-view.js';
import { walkMatches, filteredRoutes, destinationWords, articleFor } from '../../ui/movement/filters.js';
import { readMovementAddress, movementHash, movementRest, opened, MOVEMENT_HASH } from '../../ui/movement/address.js';
import { assertValid } from '../engine/helpers.mjs';
import { roomId } from '../fixtures/buildings/plans.mjs';
import { twoHalls } from '../fixtures/buildings/two-halls.mjs';

const VERSIONS = { geometry: 1, building: 1, schedule: 1 };

// Science in 1A and the east hall's 1E and 1F, Art in 1G, no subject in the rest
function withSubjects(project) {
  const [science, art] = project.subjects;
  const set = (number, subject) => { findRoom(project, roomId(number)).subjectId = subject.id; };
  set('1A', science);
  set('1E', science);
  set('1F', science);
  set('1G', art);
  project.subjects[0].name = 'Sci <i>& "Tech"</i>';
  return { project, science, art };
}

function plan(options) {
  const made = withSubjects(twoHalls({ periods: 4, ...(options || {}) }));
  assertValid(made.project);
  return made;
}

function textOf(parts) {
  return parts.map((part) => part.text).join('');
}

function slotIn(number) {
  return { ...emptySlot(), room: roomId(number) };
}

// ---- walkMatches

test('walkMatches: with neither filter every slot passes, the empty one and the missing room too', () => {
  const { project } = plan();
  for (const filter of [{}, { toRoomId: null, subjectId: null }, undefined, { toRoomId: '' }]) {
    assert.equal(walkMatches(project, slotIn('1A'), filter), true);
    assert.equal(walkMatches(project, emptySlot(), filter), true);
    assert.equal(walkMatches(project, { ...emptySlot(), roomText: '999' }, filter), true);
  }
});

test('walkMatches: a destination room passes only that room', () => {
  const { project } = plan();
  assert.equal(walkMatches(project, slotIn('1E'), { toRoomId: roomId('1E') }), true);
  assert.equal(walkMatches(project, slotIn('1F'), { toRoomId: roomId('1E') }), false);
  assert.equal(walkMatches(project, emptySlot(), { toRoomId: roomId('1E') }), false, 'a slot with no room');
  assert.equal(walkMatches(project, { ...emptySlot(), roomText: '999' }, { toRoomId: roomId('1E') }), false, 'a room not in the building matches no room');
});

test('walkMatches: a subject passes the rooms of that subject, and "" the rooms with none', () => {
  const { project, science, art } = plan();
  assert.equal(walkMatches(project, slotIn('1E'), { subjectId: science.id }), true);
  assert.equal(walkMatches(project, slotIn('1G'), { subjectId: science.id }), false);
  assert.equal(walkMatches(project, slotIn('1G'), { subjectId: art.id }), true);
  assert.equal(walkMatches(project, slotIn('1B'), { subjectId: '' }), true, '1B has no subject');
  assert.equal(walkMatches(project, slotIn('1E'), { subjectId: '' }), false, '1E has one');
  assert.equal(walkMatches(project, slotIn('1B'), { subjectId: science.id }), false);
});

test('walkMatches: a room not in the building passes the "" subject only, an empty slot passes neither', () => {
  const { project, science } = plan();
  const missing = { ...emptySlot(), roomText: '999' };
  assert.equal(walkMatches(project, missing, { subjectId: '' }), true);
  assert.equal(walkMatches(project, missing, { subjectId: science.id }), false);
  assert.equal(walkMatches(project, emptySlot(), { subjectId: '' }), false);
  assert.equal(walkMatches(project, emptySlot(), { subjectId: science.id }), false);
});

test('walkMatches: both filters together are both, a room and its subject', () => {
  const { project, science, art } = plan();
  const both = (number, subjectId) => walkMatches(project, slotIn(number), { toRoomId: roomId('1E'), subjectId });
  assert.equal(both('1E', science.id), true);
  assert.equal(both('1E', art.id), false, 'the room is Science');
  assert.equal(both('1F', science.id), false, 'the subject is right, the room is not');
  assert.equal(both('1E', ''), false);
});

test('walkMatches: a room with a subject id the list does not hold is a room of that id, and is not "no subject"', () => {
  const { project } = plan();
  findRoom(project, roomId('1B')).subjectId = 'sgone00000';
  assert.equal(walkMatches(project, slotIn('1B'), { subjectId: 'sgone00000' }), true);
  assert.equal(walkMatches(project, slotIn('1B'), { subjectId: '' }), false);
});

// ---- filteredRoutes

function runOf(project, bellsId) {
  const results = createPipeline().run(project, VERSIONS);
  const found = runResults(results, project.dayTypes[0].id, bellsId || null);
  return { results, entry: found.routes };
}

// Which routes end in a room that passes, read off the route objects: the
// second rule the filter is held to. A walk is a route that goes somewhere.
function endsIn(project, choice) {
  const subjectOf = (id) => {
    const room = findRoom(project, id);
    return typeof room.subjectId === 'string' ? room.subjectId : '';
  };
  return (found) => {
    if (!found || found.same === true) return false;
    if (found.ok === false) return found.reason === 'room-missing' && found.end === 'to' && choice.toRoomId === undefined && choice.subjectId === '';
    if (choice.toRoomId !== undefined && found.toRoomId !== choice.toRoomId) return false;
    if (choice.subjectId !== undefined && subjectOf(found.toRoomId) !== choice.subjectId) return false;
    return true;
  };
}

function picked(entry, matches) {
  return entry.groups.map((group) => ({ ...group, routes: group.routes.map((found) => (matches(found) ? found : null)) }));
}

function asserted(project, run, choice) {
  const graph = buildGraph(project);
  const result = filteredRoutes(project, run, run.groups, choice);
  assert.equal(result.days.length, 1);
  const kept = result.days[0];
  const rule = endsIn(project, choice);
  kept.groups.forEach((group, g) => {
    group.routes.forEach((found, t) => {
      const was = run.groups[g].routes[t];
      if (rule(was)) assert.equal(found, was, 'a route that passes is the run\'s own object');
      else assert.equal(found, null, 'group ' + g + ' transition ' + t + ' does not pass');
    });
  });
  const dayTypeId = run.dayTypeId;
  assert.deepEqual(loads(project, result, dayTypeId, graph), loads(project, routesOfRun(run, picked(run, rule)), dayTypeId, graph), 'the loads are those of the matching routes alone');
  return { result, graph, count: kept.groups.reduce((n, group) => n + group.routes.filter(Boolean).length, 0) };
}

test('filteredRoutes: a destination room keeps the walks into it, the run\'s own route objects, and loads() counts only them', () => {
  const { project } = plan();
  const { entry } = runOf(project);
  const { count } = asserted(project, entry, { toRoomId: roomId('1E') });
  // West 1 walks into 1E in the first and third transitions (1A, 1E, 1A, 1E) and East 1, whose own room it is, in the second
  assert.equal(count, 3);
});

test('filteredRoutes: a subject keeps the walks into rooms of it, "" the walks into rooms with none', () => {
  const { project, science, art } = plan();
  const { entry } = runOf(project);
  const into = (choice) => asserted(project, entry, choice).count;
  const everyWalk = entry.groups.reduce((n, group) => n + group.routes.filter((found) => found && found.ok && found.same !== true).length, 0);
  const sci = into({ subjectId: science.id });
  const arts = into({ subjectId: art.id });
  const none = into({ subjectId: '' });
  assert.ok(sci > 0 && arts > 0 && none > 0, 'each kind has walks: ' + [sci, arts, none]);
  assert.equal(sci + arts + none, everyWalk, 'every walk goes into a room of exactly one of the three');
});

test('filteredRoutes: both filters are both', () => {
  const { project, science } = plan();
  const { entry } = runOf(project);
  assert.equal(asserted(project, entry, { toRoomId: roomId('1E'), subjectId: science.id }).count, asserted(project, entry, { toRoomId: roomId('1E') }).count);
  assert.equal(asserted(project, entry, { toRoomId: roomId('1G'), subjectId: science.id }).count, 0, '1G is Art');
});

test('filteredRoutes: a room that is not in the building (a deleted one) keeps nothing, and the loads are empty', () => {
  const { project } = plan();
  const { entry } = runOf(project);
  const { result, graph, count } = asserted(project, entry, { toRoomId: 'rgone000000' });
  assert.equal(count, 0);
  assert.equal(loads(project, result, entry.dayTypeId, graph).max.busiest, 0);
});

test('filteredRoutes: a group already in the room is not walking into it', () => {
  const { project } = plan({ pattern: 'hhhh' });
  const { entry } = runOf(project);
  assert.ok(entry.groups.every((group) => group.routes.every((found) => found.same === true)), 'nobody walks');
  assert.equal(asserted(project, entry, { toRoomId: roomId('1A') }).count, 0);
});

test('filteredRoutes: a slot whose room is not in the building matches the "" subject only, and its failed route is kept for route health', () => {
  const { project, science } = plan({ pattern: 'hahh' });
  project.groups[0].days[project.dayTypes[0].id][1] = { ...emptySlot(), roomText: '999' };
  const { entry } = runOf(project);
  const failed = entry.groups[0].routes[0];
  assert.equal(failed.reason, 'room-missing');
  const keep = (choice) => filteredRoutes(project, entry, entry.groups, choice).days[0].groups[0].routes[0];
  assert.equal(keep({ subjectId: '' }), failed, 'a room with no subject');
  assert.equal(keep({ subjectId: science.id }), null);
  assert.equal(keep({ toRoomId: roomId('1E') }), null);
});

test('filteredRoutes: a period with no room is nothing walked out of or into', () => {
  const { project } = plan({ pattern: 'hahh' });
  project.groups[0].days[project.dayTypes[0].id][1] = emptySlot();
  const { entry } = runOf(project);
  assert.equal(entry.groups[0].routes[0].reason, 'no-room');
  for (const choice of [{ subjectId: '' }, { toRoomId: roomId('1A') }]) {
    assert.deepEqual(filteredRoutes(project, entry, entry.groups, choice).days[0].groups[0].routes.slice(0, 2), [null, null]);
  }
});

test('filteredRoutes: groups left out are left out, and the project\'s group objects are read by id', () => {
  const { project } = plan();
  const { entry } = runOf(project);
  const choice = { subjectId: '' };
  const some = filteredRoutes(project, entry, entry.groups.slice(0, 2), choice).days[0].groups;
  assert.deepEqual(some.map((group) => group.groupId), [entry.groups[0].groupId, entry.groups[1].groupId]);
  const byProject = filteredRoutes(project, entry, [project.groups[1], project.groups[0]], choice).days[0].groups;
  assert.deepEqual(byProject.map((group) => group.groupId), [project.groups[1].id, project.groups[0].id]);
  assert.deepEqual(byProject[0].routes, some[1].routes);
});

test('filteredRoutes: with no filter the run\'s own entries come back, and the run\'s fields with them', () => {
  const { project } = plan();
  const { entry } = runOf(project);
  const result = filteredRoutes(project, entry, entry.groups, { toRoomId: null, subjectId: null });
  assert.equal(result.days[0].groups[0], entry.groups[0]);
  assert.equal(result.days[0].dayTypeId, entry.dayTypeId);
});

test('filteredRoutes: a bell schedule\'s run is { days: [], bells: [entry] }, and a walk over a period that does not meet is judged by the period it reaches', () => {
  const { project } = plan({ pattern: 'hhah' });
  const dayType = project.dayTypes[0];
  project.bellSchedules = [{ id: 'bplan000as', name: 'Assembly', short: '', bells: dayType.bells.map(() => null), off: [1] }];
  assertValid(project);
  const { entry } = runOf(project, 'bplan000as');
  assert.equal(entry.bellsId, 'bplan000as');
  const west1 = entry.groups[0];
  assert.equal(west1.routes[0].toRoomId, roomId('1E'), 'West 1 walks from period 0 to period 2, over the one that does not meet');
  const result = filteredRoutes(project, entry, entry.groups, { toRoomId: roomId('1E') });
  assert.deepEqual(result.days, []);
  assert.equal(result.bells.length, 1);
  const routes = result.bells[0].groups[0].routes;
  assert.equal(routes[0], west1.routes[0], 'into 1E, kept');
  assert.equal(routes[1], null, 'out of the period that does not meet is no walk');
  assert.equal(routes[2], null, 'period 2 to 3 is into 1A');
  assert.deepEqual(loads(project, result, entry.dayTypeId, buildGraph(project), 'bplan000as').transitions, 3);
});

// ---- destinationWords

test('destinationWords: nothing without a filter', () => {
  const { project } = plan();
  assert.deepEqual(destinationWords(project, {}), []);
  assert.deepEqual(destinationWords(project, { toRoomId: null, subjectId: null }), []);
});

test('destinationWords: a room, a subject, no subject; the names typed are marked and given as typed', () => {
  const { project, science } = plan();
  const room = destinationWords(project, { toRoomId: roomId('1E') });
  assert.equal(textOf(room), 'into Room 1E');
  assert.deepEqual(room.filter((part) => part.name).map((part) => part.text), ['1E']);
  const subject = destinationWords(project, { subjectId: science.id });
  assert.equal(textOf(subject), 'into Sci <i>& "Tech"</i> rooms');
  assert.deepEqual(subject.filter((part) => part.name).map((part) => part.text), ['Sci <i>& "Tech"</i>']);
  assert.equal(textOf(destinationWords(project, { subjectId: '' })), 'into rooms with no subject');
});

test('destinationWords: a room named by a word is given as typed, and one with no number says so', () => {
  const { project } = plan();
  findRoom(project, roomId('1E')).number = 'Gym';
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1E') })), 'into Gym');
  findRoom(project, roomId('1E')).number = '';
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1E') })), 'into a room with no number');
  findRoom(project, roomId('1E')).number = 'Room 204';
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1E') })), 'into Room 204', 'typed whole, never "Room Room 204"');
});

test('destinationWords: both together, and ids that are gone are said so and never skipped', () => {
  const { project, science, art } = plan();
  // SV2-173 (3): a room that is of the subject asked for is said so plainly, not hedged ("if it is" is for a room that may not be)
  assert.equal(findRoom(project, roomId('1E')).subjectId, science.id, 'the plan has 1E as a science room');
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1E'), subjectId: science.id })), 'into Room 1E (a Sci <i>& "Tech"</i> room)');
  findRoom(project, roomId('1A')).subjectId = art.id;
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1A'), subjectId: science.id })), 'into Room 1A, if it is a Sci <i>& "Tech"</i> room', 'a room of another subject keeps "if it is"');
  assert.doesNotMatch(textOf(destinationWords(project, { toRoomId: roomId('1E'), subjectId: science.id })), /if it is/);
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1E'), subjectId: '' })), 'into Room 1E, if it is a room with no subject');
  findRoom(project, roomId('1E')).subjectId = '';
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1E'), subjectId: '' })), 'into Room 1E (a room with no subject)');
  assert.equal(textOf(destinationWords(project, { toRoomId: 'rgone000000' })), 'into a room that is no longer in the building');
  assert.equal(textOf(destinationWords(project, { subjectId: 'sgone00000' })), 'into rooms of a subject that is no longer listed');
});

// ---- addresses

function teacherProject() {
  const { project } = plan();
  project.teachers = [{ id: 'tplan00001', name: 'Ms. Okafor', subjectId: null, roomIds: [], notes: '' }, { id: 'tplan/2 ?#', name: 'Mx. Tarn', subjectId: null, roomIds: [], notes: '' }];
  return project;
}

test('opened: a teacher\u2019s address with nothing but the teacher is the first day type on the regular bells (DESIGN 17.2); any other is left as it reads', () => {
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  const bare = readMovementAddress(project, 'teacher/tplan00001');
  assert.deepEqual(opened(project, 'teacher/tplan00001', bare), { who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, bellsId: null });
  const named = readMovementAddress(project, 'teacher/tplan00001/' + project.dayTypes[1].id);
  assert.equal(opened(project, 'teacher/tplan00001/' + project.dayTypes[1].id, named), named, 'a day type named is the link\u2019s own');
  const room = readMovementAddress(project, 'to/' + roomId('1E'));
  assert.equal(opened(project, 'to/' + roomId('1E'), room), room, 'a room\u2019s address is not a teacher\u2019s');
  assert.equal(opened(project, 'teacher/tgone000000', null), null);
});

test('address: a teacher, with a day type, with a period; the transition out of the period', () => {
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  assert.deepEqual(readMovementAddress(project, 'teacher/tplan00001'), { who: 'teacher', teacherId: 'tplan00001' });
  assert.deepEqual(readMovementAddress(project, 'teacher/tplan00001/' + day), { who: 'teacher', teacherId: 'tplan00001', dayTypeId: day });
  assert.deepEqual(readMovementAddress(project, 'teacher/tplan00001/' + day + '/2'), { who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, transition: 2 });
});

test('address: a room to go to', () => {
  const project = teacherProject();
  assert.deepEqual(readMovementAddress(project, 'to/' + roomId('1E')), { toRoomId: roomId('1E') });
});

test('address: unknown ids read as null; an unknown day type or period is left out and the teacher is still read', () => {
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  assert.equal(readMovementAddress(project, 'teacher/tgone000000'), null);
  assert.equal(readMovementAddress(project, 'teacher/'), null);
  assert.equal(readMovementAddress(project, 'to/rgone000000'), null);
  assert.equal(readMovementAddress(project, 'to/'), null);
  assert.deepEqual(readMovementAddress(project, 'teacher/tplan00001/dgone000000/1'), { who: 'teacher', teacherId: 'tplan00001' }, 'a day type that is gone takes its period with it');
  for (const period of ['3', '7', '-1', 'x', '1.5', '']) {
    assert.deepEqual(readMovementAddress(project, 'teacher/tplan00001/' + day + '/' + period), { who: 'teacher', teacherId: 'tplan00001', dayTypeId: day }, 'period ' + JSON.stringify(period) + ' has no walk out of it (4 periods)');
  }
});

test('address: the bell schedule is the fifth part, read only after a period with a walk; an unknown or missing one is left out, and it is written only when set', () => {
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  project.bellSchedules = [{ id: 'bplan000as', name: 'Assembly', short: '', bells: project.dayTypes[0].bells.map(() => null), off: [1] }];
  const base = 'teacher/tplan00001/' + day + '/2';
  assert.deepEqual(readMovementAddress(project, base + '/bplan000as'), { who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, transition: 2, bellsId: 'bplan000as' });
  assert.equal('bellsId' in readMovementAddress(project, base + '/bgone000000'), false, 'bells that are gone are left out');
  assert.equal('bellsId' in readMovementAddress(project, base + '/'), false);
  assert.equal('bellsId' in readMovementAddress(project, base), false, 'a 4-part address names no bells, so the remembered ones stay');
  assert.equal('bellsId' in readMovementAddress(project, 'teacher/tplan00001/' + day), false, 'a 3-part address names no bells');
  for (const period of ['3', 'x', '-1', '']) {
    assert.equal('bellsId' in readMovementAddress(project, 'teacher/tplan00001/' + day + '/' + period + '/bplan000as'), false, 'no walk out of period ' + JSON.stringify(period) + ', so its fifth part is not read');
  }
  for (const rest of ['teacher/tplan00001', 'teacher/tplan00001/' + day, base, base + '/', base + '/bplan000as', base + '/bgone000000', 'teacher/tplan00001/' + day + '/3/bplan000as', 'teacher/tplan00001/' + day + '/x/bplan000as', 'teacher/tplan00001/dgone000000/2/bplan000as', 'teacher/tplan%2F2%20%3F%23/' + day + '/1/bplan000as', 'to/' + roomId('1E')]) {
    const once = readMovementAddress(project, rest);
    assert.deepEqual(readMovementAddress(project, movementRest(movementHash(once))), once, 'read, write, read is the same for ' + JSON.stringify(rest));
  }
  assert.equal(movementHash(readMovementAddress(project, base + '/bplan000as')), '#movement/teacher/tplan00001/' + day + '/2/bplan000as', 'a round trip');
  assert.equal(movementRest(movementHash(readMovementAddress(project, base + '/bplan000as'))), base + '/bplan000as');
  assert.equal(movementHash(readMovementAddress(project, base + '/bgone000000')), '#movement/teacher/tplan00001/' + day + '/2', 'null is not written');
  assert.equal(movementHash({ who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, transition: null, bellsId: 'bplan000as' }), '#movement/teacher/tplan00001/' + day, 'bells need the period before them');
  // `regular` says the regular bells outright (SV2-157): bellsId null, round trips, and a 4-part address still names none
  assert.deepEqual(readMovementAddress(project, base + '/regular'), { who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, transition: 2, bellsId: null });
  assert.equal(movementHash(readMovementAddress(project, base + '/regular')), '#movement/teacher/tplan00001/' + day + '/2/regular');
  assert.deepEqual(readMovementAddress(project, movementRest(movementHash(readMovementAddress(project, base + '/regular')))), readMovementAddress(project, base + '/regular'));
  assert.equal('bellsId' in readMovementAddress(project, base), false, 'a 4-part address still names no bells');
  assert.equal('bellsId' in readMovementAddress(project, 'teacher/tplan00001/' + day + '/3/regular'), false, 'no walk out of the last period, so regular is not read');
  assert.equal(movementHash({ who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, transition: 2 }), '#movement/teacher/tplan00001/' + day + '/2', 'a choice that names no bells writes none');
});

test('Show on a teacher-walk finding keeps the first bell schedule its walk is on', async () => {
  const { showFinding } = await import('../../ui/schedule/checks.js');
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  const shown = (where) => {
    let went = null;
    showFinding({ ctx: { navigate: (hash) => { went = hash; }, announce: () => {} }, view: {} }, { id: 'teacher-walk:x', text: 'x', where: { groupIds: [], teacherId: 'tplan00001', roomId: null, dayTypeId: day, period: 1, ...where } });
    return went;
  };
  assert.equal(shown({ bellsIds: [null, 'bplan000as', 'bplan000bs'] }), '#movement/teacher/tplan00001/' + day + '/1/bplan000as', 'the first that is not the regular one');
  assert.equal(shown({ bellsIds: ['bplan000as'] }), '#movement/teacher/tplan00001/' + day + '/1/bplan000as');
  assert.equal(shown({ bellsIds: [null] }), '#movement/teacher/tplan00001/' + day + '/1/regular', 'a finding on the regular bells says so, since other bells may be remembered');
  assert.equal(shown({}), '#movement/teacher/tplan00001/' + day + '/1/regular', 'a finding with no bellsIds is on the regular bells (the check leaves them out then), and says so');
});

test('address: nothing else is an address of the view', () => {
  const project = teacherProject();
  for (const rest of ['', 'groups', 'teacher', 'to', 'who/tplan00001', 'Teacher/tplan00001']) assert.equal(readMovementAddress(project, rest), null, JSON.stringify(rest));
  assert.equal(readMovementAddress(project, undefined), null);
  assert.equal(readMovementAddress(project, null), null);
});

test('address: a day type that is the same as another gives the day it copies', () => {
  const project = teacherProject();
  const follower = project.dayTypes.find((dayType) => !dayType.own);
  assert.ok(follower, 'the fixture has one');
  assert.equal(readMovementAddress(project, 'teacher/tplan00001/' + follower.id).dayTypeId, project.dayTypes[0].id);
});

test('address: movementHash writes them, and a read written and read again is the same', () => {
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  const cases = [
    ['teacher/tplan00001', '#movement/teacher/tplan00001'],
    ['teacher/tplan00001/' + day, '#movement/teacher/tplan00001/' + day],
    ['teacher/tplan00001/' + day + '/0', '#movement/teacher/tplan00001/' + day + '/0'],
    ['teacher/tplan00001/' + day + '/2', '#movement/teacher/tplan00001/' + day + '/2'],
    ['to/' + roomId('1E'), '#movement/to/' + roomId('1E')],
  ];
  for (const [rest, hash] of cases) {
    const read = readMovementAddress(project, rest);
    assert.equal(movementHash(read), hash);
    assert.equal(movementRest(hash), rest);
    assert.deepEqual(readMovementAddress(project, movementRest(movementHash(read))), read);
  }
});

test('address: an id with a slash, a question mark or a hash in it is encoded and comes back whole', () => {
  const project = teacherProject();
  const hash = movementHash({ who: 'teacher', teacherId: 'tplan/2 ?#' });
  assert.equal(hash, '#movement/teacher/tplan%2F2%20%3F%23');
  assert.deepEqual(readMovementAddress(project, movementRest(hash)), { who: 'teacher', teacherId: 'tplan/2 ?#' });
});

test('address: a whole choice of the view is written as the teacher\'s address, or the room\'s, or the view\'s own', () => {
  const project = teacherProject();
  const day = project.dayTypes[0].id;
  assert.equal(movementHash({ who: 'teacher', teacherId: 'tplan00001', dayTypeId: day, transition: null, toRoomId: roomId('1E') }), '#movement/teacher/tplan00001/' + day, 'a teacher\'s day hides the destination');
  assert.equal(movementHash({ who: 'all', teacherId: null, toRoomId: roomId('1E'), dayTypeId: day }), '#movement/to/' + roomId('1E'));
  assert.equal(movementHash({ who: 'teacher', teacherId: null, toRoomId: roomId('1E') }), '#movement', 'who is teacher with nobody chosen: nothing to write');
  assert.equal(movementHash({ who: 'all', toRoomId: null }), MOVEMENT_HASH);
  assert.equal(movementHash({ who: 'teacher', teacherId: 'tplan00001', transition: 2 }), '#movement/teacher/tplan00001', 'a transition with no day type is not written');
  assert.equal(movementHash(null), MOVEMENT_HASH);
});

test('address: movementRest tells the section\'s addresses from the others', () => {
  assert.equal(movementRest('#movement'), '');
  assert.equal(movementRest('#movement/'), '');
  assert.equal(movementRest('#/movement/to/r1'), 'to/r1');
  assert.equal(movementRest('#movement/teacher/t1/d1/2'), 'teacher/t1/d1/2');
  assert.equal(movementRest('#schedule/groups'), null);
  assert.equal(movementRest('#movements'), null);
  assert.equal(movementRest(''), null);
});

// ---- the first line when a filter matches nothing (SV2-157; DESIGN 17.7 item 15)

function lineFor(project, patch) {
  const { results } = runOf(project);
  const graph = buildGraph(project);
  const choice = settleChoice(project, { ...defaultChoice(project), ...patch });
  const picture = pictureOf(project, results, graph, choice);
  return { picture, text: textOf(sentenceOf(project, picture, []).parts) };
}

test('articleFor: an before a vowel, a before the rest', () => {
  assert.equal(articleFor('English'), 'an');
  assert.equal(articleFor('Art'), 'an');
  assert.equal(articleFor('Science'), 'a');
  assert.equal(articleFor('  World Languages'), 'a');
});

test('articleFor: as the name is spoken (European, US, Unified, Honors, 8th, ESL)', () => {
  for (const word of ['European', 'US', 'U.S. History', 'Unified', 'Universal', 'Use of Tools', 'One-to-one']) assert.equal(articleFor(word), 'a', word);
  for (const word of ['Honors', 'Hour of Code', '8th', '8', '80s', '11th', '18th', 'ESL', 'SAT', 'MBA', 'FBLA', 'Underwater', 'Art', 'English']) assert.equal(articleFor(word), 'an', word);
  for (const word of ['Science', '7th', '9th', 'Band', 'PE', 'CTE', 'World Languages', '', 'Hall']) assert.equal(articleFor(word), 'a', word);
});

test('articleFor: a word typed in capitals is a word, not its letters (SV2-157c); an abbreviation is spoken by its letters', () => {
  for (const word of ['STEM', 'MATH', 'SCIENCE', 'HISTORY', 'SPANISH', 'PE', 'CTE', 'US']) assert.equal(articleFor(word), 'a', word);
  for (const word of ['ENGLISH', 'ART', 'ESL', 'ELL', 'ELA', 'FBLA', 'F.B.L.A.', 'MBA', 'AP', 'IB', 'ROTC', 'HR', 'SAT', 'SAT2']) assert.equal(articleFor(word), 'an', word);
});

test('articleFor: LAB, SCI and SEW are read as words; HVAC and LGBT are spelled out (SV2-164)', () => {
  for (const word of ['LAB', 'SCI', 'SEW']) assert.equal(articleFor(word), 'a', word);
  for (const word of ['HVAC', 'LGBT']) assert.equal(articleFor(word), 'an', word);
  for (const word of ['ESL', 'ELA']) assert.equal(articleFor(word), 'an', word);
});

test('destinationWords: "an English room", never "a English room"', () => {
  const { project, art } = plan();
  art.name = 'English';
  assert.equal(textOf(destinationWords(project, { toRoomId: roomId('1A'), subjectId: art.id })), 'into Room 1A, if it is an English room');
});

test('a room asked for as a subject it is not says so, and names nobody as being there (the sample case: Room 204 as an English room)', () => {
  const { project, art } = plan();
  art.name = 'English';
  const { picture, text } = lineFor(project, { toRoomId: roomId('1A'), subjectId: art.id });
  assert.equal(picture.emptyBecause, 'filter');
  assert.equal(text, 'Room 1A is not an English room, so no walk into it counts here.');
  assert.ok(!/ is there /.test(text) && !/Nobody walks/.test(text), 'nobody is said to be in the room, and the filter is not said to be nobody\'s walk');
});

test('"is there from Period 1 and stays" is said only of a group that does stay, and a group that leaves is said to be there for its periods only', () => {
  const { project } = plan();
  const day = project.dayTypes[0].id;
  // every group in 1H all day, except the first, which is in 1B in the first period and then in 1H too
  for (const group of project.groups) group.days[day] = group.days[day].map((slot) => ({ ...slot, room: roomId('1H') }));
  const first = project.groups[0];
  first.days[day] = first.days[day].map((slot, i) => (i === 0 ? { ...slot, room: roomId('1B') } : slot));
  const left = lineFor(project, { toRoomId: roomId('1B') });
  assert.equal(left.picture.emptyBecause, 'filter');
  assert.equal(left.text, 'Nobody walks into Room 1B on A Day: ' + first.name + ' is there in Period 1.', 'a group that leaves does not "stay"');
  // the first group alone walks into 1H in Period 2, so the filter is not empty and nothing is said of staying (SV2-157b: the case
  // used to leave Who at every group, and its assertion held whatever was said)
  const walks = lineFor(project, { who: 'groups', groupIds: [first.id], toRoomId: roomId('1H') });
  assert.notEqual(walks.picture.emptyBecause, 'filter', 'a group that walks into the room has a walk');
  assert.ok(!/stays/.test(walks.text), walks.text);
  // the second group is in 1H all day: it stays
  const second = project.groups[1];
  const stays = lineFor(project, { who: 'groups', groupIds: [second.id], toRoomId: roomId('1H') });
  assert.equal(stays.picture.emptyBecause, 'filter');
  assert.equal(stays.text, 'Nobody walks into Room 1H by ' + second.name + ' on A Day: ' + second.name + ' is there from Period 1 and stays.');
  // 1H is the one room every group is in from the first period to the last
  for (const group of project.groups) group.days[day] = group.days[day].map((slot) => ({ ...slot, room: roomId('1H') }));
  const all = lineFor(project, { toRoomId: roomId('1H') });
  assert.equal(all.text, 'Nobody walks into Room 1H on A Day: ' + project.groups[0].name + ' is there from Period 1 and stays.');
});

// ---- the same, with Who narrowed (SV2-157b, H2): the groups shown are the ones the sentence speaks of, never the project's

// every group in 1H all day; the first two in their own rooms all day (they never walk anywhere), the third walks into 1H in Period 3
function crowdedRoom(project, day) {
  const [a, b, c] = project.groups;
  for (const group of project.groups) group.days[day] = group.days[day].map((slot) => ({ ...slot, room: roomId('1H') }));
  a.days[day] = a.days[day].map((slot) => ({ ...slot, room: roomId('1B') }));
  b.days[day] = b.days[day].map((slot) => ({ ...slot, room: roomId('1C') }));
  c.days[day] = c.days[day].map((slot, i) => ({ ...slot, room: i < 2 ? roomId('1D') : roomId('1H') }));
  return { a, b, c };
}

test('Who narrowed: groups that never meet in the room are not said to be there, whoever else is', () => {
  const { project } = plan();
  const day = project.dayTypes[0].id;
  const { a, b, c } = crowdedRoom(project, day);
  const two = lineFor(project, { who: 'groups', groupIds: [a.id, b.id], toRoomId: roomId('1H') });
  assert.equal(two.picture.emptyBecause, 'filter');
  assert.equal(two.text, a.name + ' and ' + b.name + ' do not meet in Room 1H on A Day.');
  const one = lineFor(project, { who: 'groups', groupIds: [a.id], toRoomId: roomId('1H') });
  assert.equal(one.text, a.name + ' does not meet in Room 1H on A Day.');
  assert.ok(!/ is there | already there/.test(two.text + one.text), 'a group that is not in the room is said to be there');
  // the group that walks in at Period 3 is not said to be there, since its walk is a walk
  const walker = lineFor(project, { who: 'groups', groupIds: [c.id], toRoomId: roomId('1H') });
  assert.notEqual(walker.picture.emptyBecause, 'filter', 'a group that walks in has a walk');
});

test('Who narrowed, a subject filter: "do not meet in Science rooms", for a grade it is "Grade 7 does not meet"', () => {
  const { project, science } = plan();
  const day = project.dayTypes[0].id;
  const [a, b] = project.groups;
  for (const group of project.groups) group.days[day] = group.days[day].map((slot) => ({ ...slot, room: roomId('1A') }));
  a.days[day] = a.days[day].map((slot) => ({ ...slot, room: roomId('1H') }));
  b.days[day] = b.days[day].map((slot) => ({ ...slot, room: roomId('1H') }));
  a.grade = '7';
  b.grade = '7';
  for (const group of project.groups.slice(2)) group.grade = '8';
  const groups = lineFor(project, { who: 'groups', groupIds: [a.id, b.id], subjectId: science.id });
  assert.equal(groups.picture.emptyBecause, 'filter');
  assert.equal(groups.text, a.name + ' and ' + b.name + ' do not meet in ' + project.subjects[0].name + ' rooms on A Day.');
  const grade = lineFor(project, { who: 'grade', grade: '7', subjectId: science.id });
  assert.equal(grade.text, 'Grade 7 does not meet in ' + project.subjects[0].name + ' rooms on A Day.');
});

test('an arrival from a place that has no room is no walk: the filter says "Nobody walks into" and names the period the group starts there (SV2-164)', () => {
  const { project } = plan();
  const day = project.dayTypes[0].id;
  // the first group has no room in Period 1 (nothing typed either) and is in 1H from Period 2 to the last; no other group is in 1H
  for (const group of project.groups) group.days[day] = group.days[day].map((slot) => ({ ...slot, room: roomId('1B'), roomText: '' }));
  const first = project.groups[0];
  first.days[day] = first.days[day].map((slot, i) => (i === 0 ? { ...slot, room: null, roomText: '' } : { ...slot, room: roomId('1H') }));
  const text = lineFor(project, { who: 'groups', groupIds: [first.id], toRoomId: roomId('1H') });
  assert.equal(text.picture.emptyBecause, 'filter', 'with no room to come from there is no walk to show');
  assert.equal(text.text, 'Nobody walks into Room 1H by ' + first.name + ' on A Day: ' + first.name + ' is there from Period 2 and stays.');
  // the same group, asked about with Who at every group
  const all = lineFor(project, { toRoomId: roomId('1H') });
  assert.equal(all.picture.emptyBecause, 'filter');
  assert.equal(all.text, 'Nobody walks into Room 1H on A Day: ' + first.name + ' is there from Period 2 and stays.');
});

test('Who narrowed, the group is there all day: "Nobody walks into ... by 7C" with the group named, in the transition too', () => {
  const { project } = plan();
  const day = project.dayTypes[0].id;
  const { a } = crowdedRoom(project, day);
  a.days[day] = a.days[day].map((slot) => ({ ...slot, room: roomId('1H') }));
  const all = lineFor(project, { who: 'groups', groupIds: [a.id], toRoomId: roomId('1H') });
  assert.equal(all.picture.emptyBecause, 'filter');
  assert.equal(all.text, 'Nobody walks into Room 1H by ' + a.name + ' on A Day: ' + a.name + ' is there from Period 1 and stays.');
  const step = lineFor(project, { who: 'groups', groupIds: [a.id], toRoomId: roomId('1H'), transition: 0 });
  assert.equal(step.text, 'Nobody walks into Room 1H by ' + a.name + ' in Period 1 to Period 2 on A Day.');
  // the project's other groups changed nothing: the same with only the shown one in the room
  const other = project.groups[3];
  other.days[day] = other.days[day].map((slot) => ({ ...slot, room: roomId('1E') }));
  assert.equal(lineFor(project, { who: 'groups', groupIds: [a.id], toRoomId: roomId('1H') }).text, all.text);
});

test('a group that is there, has a free period and is there again is said to be there for its periods, and no more (SV2-157c)', () => {
  const { project } = plan();
  const day = project.dayTypes[0].id;
  const { a } = crowdedRoom(project, day);
  a.days[day] = a.days[day].map((slot, i) => (i === 2 ? emptySlot() : { ...slot, room: roomId('1H') }));
  const { picture, text } = lineFor(project, { who: 'groups', groupIds: [a.id], toRoomId: roomId('1H') });
  assert.equal(picture.emptyBecause, 'filter');
  assert.equal(text, 'Nobody walks into Room 1H by ' + a.name + ' on A Day: ' + a.name + ' is there in Period 1, Period 2, Period 4.');
});

// ---- SV2-167c (B): a crowd-aware line that names a room, on a phone

function lens(filter, over) {
  const base = { waiting: 100, walking: 50, lateGroups: 0 };
  return { routesMode: 'crowd', dayTypeName: 'A Day', transition: null, elsewhere: 0, changed: [{ groupId: 'g1' }, { groupId: 'g2' }], compare: { usual: base, aware: { ...base, waiting: 40 } }, filter, ...over };
}

test('SV2-167c B: "for walks" goes first on a phone, then the day type, and only when a room is named', () => {
  const filter = { words: [{ text: 'into ' }, { text: 'Room 204', name: true }] };
  const named = comparisonParts(lens(filter));
  const level = (text) => named.filter((part) => part.text === text).map((part) => part.long);
  assert.deepEqual(level('for walks '), [3], '"for walks " is a third-level clause');
  assert.deepEqual(level(' on '), [4], 'the day type is a fourth-level clause, after it');
  assert.equal(named.find((part) => part.text === 'A Day').long, 4);
  assert.equal(named.find((part) => part.text === 'A Day').name, true, 'the day type is still marked as typed');
  assert.equal(named.map((part) => part.text).join('').slice(0, 52), 'Crowd-aware routes for walks into Room 204 on A Day:', 'a wide window says all of it');
  // with no room named the line is as it was: nothing of it is left out on a phone before the clauses it already had
  const plain = comparisonParts(lens(null));
  assert.equal(plain.find((part) => part.text === 'A Day').long, undefined);
  assert.equal(plain.some((part) => part.text === 'for walks '), false);
});

