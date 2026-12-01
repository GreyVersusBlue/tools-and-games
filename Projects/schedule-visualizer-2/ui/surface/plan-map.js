// The plan map: every floor of the building on one canvas, with one zoom and
// one pan, a canvas of marks over it, the keyboard cursor, the zoom buttons
// and the top bar's row of floors. Movement draws its walks on it; Scenarios
// and Safety mount the same map with their own overlay (ARCHITECTURE 6.6).
//
//   const map = createPlanMap({ ctx, label, name, frame, floorsRow, keys })
//     ctx         the shell's section context
//     label       the map's accessible name ("The movement map")
//     name        required: the prefix of the ids ('movement': #movement-plan,
//                 #movement-keys); two maps on one page need two names
//     frame       required: the section around the map, an object or a
//                 function returning one, asked once (at the first
//                 setProject or remeasure, or straight after the code that
//                 made the map, whichever is first):
//                 { before, after, inside, head, line, foot, more, under },
//                 every one optional, so {} is a bare map. `before` and
//                 `after` are lists put above and under the stage in
//                 map.element, `inside` a list put on the stage under the
//                 zoom buttons; the rest are what the stage's room is
//                 measured with (stageRoom): `head` the box of the first line
//                 and the controls, `line` the first line (what the head
//                 folds to), `foot` the bar sticky at the section's foot,
//                 `more` what of the foot may grow over the map, `under` a
//                 line docked under the stage
//     floorsRow   { value(), change(value) }: which floors are on the map
//                 ('auto', 'side', 'stacked' or a floor's id) and choosing
//                 another; the map then puts its row of floors in the top
//                 bar's second row. Without it every floor is on the map, laid
//                 out as fits the window best, and there is no row.
//     keys        the sentence a screen reader is given for the map's keys
//     least       the stage's least in px in place of STAGE_LEAST (120):
//                 Safety asks 160, so a phone on its side keeps a map a
//                 finger can use (SV2-72c, W5); the section then scrolls
//                 its first line and its docked line away instead
//     namesOver   true: corridor names are drawn over the overlays, on a halo
//                 (Safety, whose routes run along the corridors; SV2-72c)
//
// A name or a frame left out is a TypeError naming it. The map makes its own
// root, map.root (div.mov, the section's scrolling element, with map.element
// in it): it loads movement.css, whose .mov-* rules style it, sets
// data-styled="true" on the root once the sheet is in, and measures itself
// then. While it is mounted the shell's layout element carries data-plan-map
// (the name), which is what puts the layout of a plan (ui/app.css, "The plan
// map's sections in the shell") on Scenarios and Safety. What a section that
// mounts it still has to do:
//   - put map.root (or something holding it) in the element it returns;
//   - call map.setProject(project, graph) from its update, which is also how
//     a change of theme is drawn (the theme is a setting of the project);
//   - call map.unmount() from its own unmount.
//
//   map.root                the section's scrolling element (div.mov)
//   map.element             the column the stage stands in (.mov-map)
//   map.stage               the stage (.mov-stage): the map's canvas, the marks' canvas, the zoom buttons
//   map.setProject(project, graph)   draw this project (the one the section's
//                           answer is for, which can be older than the store's)
//   map.overlays            [(g, view, floor, theme) => {}] drawn over each floor, in order
//   map.across              [(g, map) => {}] drawn on the map's canvas over every floor (stairs links)
//   map.marks               [(g, map) => {}] drawn on the marks' canvas, by `order`, the cursor last;
//                           map.point(floorId, cell) is a cell's middle in pixels, or null
//   map.paint()             draw the map again, at the next frame; the marks with it
//   map.paintMarks()        draw the marks again, now, and nothing else
//   map.show(floorId, cells)   bring cells to the middle of the map
//   map.fit(quiet)          fit the map to the stage
//   map.focus()             put the focus on the map; false when it is hidden
//   map.cellAt(floorId, cell)  a cell's middle in pixels, or null
//   map.onCell(fn)          fn({ kind, x, y, inside }) for what is done to a cell:
//                           'tap', 'hover', 'keyboard' (the cursor moved there),
//                           'enter' (Enter on the cursor's cell; SV2-72c),
//                           'escape' (fn returns true when it used the key),
//                           'view' (the map moved under the pointer) and
//                           'resize' (the stage changed size); x and y are in
//                           the map's cells
//   map.unmount()
//
// What Movement needed besides (SV2-65):
//   map.view, map.canvas, map.layer, map.cursor, map.world, map.fitted,
//   map.graph, map.project
//   map.theme()             the renderer's colours
//   map.hover(floorId, cell)   the cell drawn as hovered (null for none)
//   map.showFloors(shown)   put the row of floors in the top bar or take it
//                           away; true when the focus was in the row taken away
//   map.onLayout(fn)        fn() each time the floors are laid out, before
//                           a fitted map is fitted again; returns off(),
//                           which takes fn off again (SV2-31c)
//   map.remeasure()         measure the section again
//   map.fitAt(width, height)   where Fit would put the floors on a stage of
//                           that size, by the rule fit() takes (choose):
//                           { zoom, x, y, how, clear, in }, or null
//                           (Movement's legend asks it, SV2-72c2)
//   map.undockedGain()      how much taller the stage is with the docked
//                           line away (0 with none docked), as room() last
//                           measured it
//   map.undockedHeight()    the stage's height with the docked line away,
//                           measured now: what Movement's legend judges its
//                           card on (SV2-72c3, SV2-72h)
//   map.undockedStage()     { width, height }: that height and the stage's
//                           width, read in one look (SV2-72i)
//   map.dock()              measure again where a message may lie (the
//                           section's head moved with no change of size)
//   map.holdScroll()       the section stays where the reader put it: the stage is not
//                           scrolled clear of the foot again until armScroll (Movement's
//                           Change opening the controls, SV2-167c); a window of another
//                           size does not end it (SV2-173), nor does Fit, which then
//                           moves the zoom and the centring only (SV2-173b)
//   map.armScroll()        the foot-clearing scroll is armed again, from where the section is
//   map.setLabelScale(k)    every label drawn k times its size, caps
//                           included (1 by default; presentation mode's
//                           large type, SV2-31); map.labelScale reads it
//   map.setView({ zoom, x, y })   the map at that zoom and place, off Fit,
//                           with no 'view' said to onCell (presentation
//                           mode putting back a reader's zoom, SV2-31b);
//                           the zoom clamped and the place kept on the
//                           stage, a view that is no view refused (viewAt):
//                           true when the map was moved
//
// The rules of the stage (DESIGN 5.3; DECISIONS 2026-10-14 23:53,
// 2026-10-15 11:54 and 2026-10-16 01:15) are here, for every section: the
// stage is never under its least (stageLeast in ./plan-layout.js, never
// under what the zoom box needs as drawn), a section with less scrolls with
// the bar sticky at its foot, the zoom buttons and a docked line lift over
// the bar, no pan or zoom leaves under KEEP_ON_STAGE px of the floors, and a
// message of the shell lies above what is docked at the bottom
// (--toast-clear, owned by the map mounted last of those still mounted).

import { h } from '../components/dom.js';
import { choice as segmented } from '../components/choice.js';
import { singleKeyAllowed } from '../components/shortcuts.js';
import { createViewport, ZOOM_STEP, CELL } from './viewport.js';
import { createRenderer } from './renderer.js';
import { attachInput } from './input.js';
import { attachCursor } from './cursor.js';
import { layoutFloors, bestLayout, placeOf, stageLeast, keepShift, chooseFit, zoomCornerAt, liftOver, FIT_MARGIN } from './plan-layout.js';

// The map's stylesheet: movement.css's .mov-* rules, for every section that
// mounts it. A page that links it (data-sheet="movement", as index.html does)
// is left alone; otherwise it is added here.
const SHEET = new URL('../movement/movement.css', import.meta.url).href;
function loadSheet() {
  let link = document.querySelector('link[data-sheet="movement"]');
  if (!link) {
    link = h('link', { rel: 'stylesheet', href: SHEET, data: { sheet: 'movement' } });
    document.head.append(link);
  }
  return new Promise((resolve) => {
    if (link.sheet) resolve();
    else {
      link.addEventListener('load', () => resolve());
      link.addEventListener('error', () => resolve());
    }
  });
}

// The maps mounted now, in the order they were made: { name, layout,
// surface, clear }. The surface's --toast-clear is the last one's; a map
// under it measures its own value and keeps it, and gets the surface back
// when the one over it is unmounted. The shell's layout keeps data-plan-map
// while any map mounted on it is.
const mounted = [];
function setClear(entry) {
  if (!entry || !entry.surface) return;
  if (entry.clear === null) entry.surface.style.removeProperty('--toast-clear');
  else if (entry.surface.style.getPropertyValue('--toast-clear') !== entry.clear) entry.surface.style.setProperty('--toast-clear', entry.clear);
}

// The keyboard cursor's ring is never smaller than this, in CSS pixels.
export const CURSOR_LEAST = 14;

// How much of the floors' box, in CSS pixels, a pan or a zoom always leaves
// on the stage each way.
export const KEEP_ON_STAGE = 48;

// A change of the window's height alone up to this many CSS pixels is not a
// new layout: the foot-clearing scroll is not armed again by it (SV2-72h).
// Chrome on Android's address bar is 56 px, Safari on an iPhone's bars
// together under 120 as they collapse; a phone turned changes the width, and
// a desktop window made lower by more than this is a new layout.
export const REARM_HEIGHT = 120;
// inputs that raise no keyboard: the rest, a text field's kind, hold the
// foot-clearing scroll unarmed while they have the focus (rearm)
const TYPED_NOT = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

// The map is never moved off the stage (SV2-52): a wheel meant for the
// section, a long drag or a zoom far in leaves at least KEEP_ON_STAGE px of
// the floors' box on screen each way (all of it, when it is smaller), so the
// stage is never a blank field with nothing to say where the floors went.
// The keep is capped by the stage's own size (keepShift), and it is applied
// after the stage changes size as well (SV2-55). True when the map moved.
export function keepOnStage(view, world) {
  if (!world || view.width === 0) return false;
  const { dx, dy } = keepShift(view, world, KEEP_ON_STAGE);
  if (dx !== 0 || dy !== 0) view.panBy(dx, dy);
  return dx !== 0 || dy !== 0;
}

// The view at a zoom and place asked (setView, below): the zoom clamped to
// 25 % to 300 % as viewport.restore clamps a saved one, then kept on the
// stage (keepOnStage), so no value puts the floors off it. A zoom or place
// that is not a finite number (Infinity, NaN, a string), a zoom of 0 or
// under, or no floors laid out yet is refused: false, and the view is not
// touched. True when the view was set.
export function viewAt(view, world, asked) {
  const { zoom, x, y } = asked || {};
  if (!world || typeof zoom !== 'number' || typeof x !== 'number' || typeof y !== 'number') return false;
  if (!Number.isFinite(zoom) || !(zoom > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  view.restore({ zoom, x, y });
  keepOnStage(view, world);
  return true;
}

// What the section has for the map (DESIGN 5.3; SV2-52): its height less the
// first line, as it is with the controls folded, and less what is docked
// under the map (the foot's own height without what may grow over the map,
// and the docked line). The stage's floor of 45 % and 320 px is never more
// than that (--mov-room), so in a short window the first line, the map and
// the bar are all on screen and nothing scrolls until the controls are
// shown. What the stage gets is never under its least (stageLeast, SV2-55
// and SV2-57): a section with less scrolls, rather than the map becoming a
// strip with the zoom over it. Nor is the least more than the section has
// over the foot and the docked line, so with the first line scrolled away
// the whole stage is on screen (110 px at 844 by 390 on a touch screen).
//
//   m = { world, width, zoomRoom, height, line, foot, docked, gap, bar, least }
//     world, width, zoomRoom   the floors' layout, the stage's width, the zoom box's need
//     height        the section's height (with an open sheet's height given back)
//     line          the first line with the head's padding and edge
//     foot          the foot as it is docked plus the docked line
//     docked        the docked line alone
//     gap           the foot's gap over what may grow over the map
//     bar           the foot's whole height
//     least         a section's own least (createPlanMap's option), which
//                   may leave the docked line to be scrolled to under it
//   -> { room, more, bar }   --mov-room, --mov-more and --mov-bar, in px
export function stageRoom(m) {
  const has = Math.max(0, Math.floor(m.height - m.line - m.foot));
  const least = Math.min(stageLeast(m.world, m.width, m.zoomRoom, m.least), Math.max(0, Math.floor(m.height - (m.least > 0 ? m.foot - m.docked : m.foot))));
  return {
    room: Math.max(has, least),
    // what may grow over the map takes the map's height and the docked line, never the first line's
    more: Math.max(0, has + m.docked - m.gap),
    // a control brought into view is brought clear of the foot (scroll-padding-bottom)
    bar: Math.ceil(m.bar),
  };
}

// Which floors a choice puts on the map: one floor by its id, else all.
// Movement's picture has the same rule as shownFloors (ui/movement/model.js),
// which reads the choice whole; a change to one is a change to the other.
export function floorsShown(project, value) {
  const one = project.building.floors.find((floor) => floor.id === value);
  return one ? [one] : project.building.floors.slice();
}

// The window's choice of layout for 'auto', as arrange() makes it: judged
// once on the stage as last measured with no foot, `onMap` kept unless the
// other is clearly larger (bestLayout); that one taken (`take(how)`, which
// sets the stage's room and scrolls the section clear of the foot, and
// returns the stage as that leaves it, { width, height, foot, corner }, or
// null on a stage not measured yet); then judged once more against what
// Fit will draw (SV2-32a): with the sticky foot as it lies once the section
// is scrolled clear of it and the zoom box where it is lifted to, the
// layout taken kept as the one on the map. Whether a layout is on the
// stage at all is the same either way (chooseFit), so this turns only to a
// layout drawn whole above the foot, and larger, where the one taken lies
// under it; the turn is made once, before anything is told of the layout.
// `onMap` is the layout on the map before this arrange when the window
// chose it for these floors on a measured stage, else undefined. Returns
// the layout taken last.
export function windowLayout(floors, layouts, onMap, width, height, take) {
  const how = bestLayout(floors, width, height, onMap, layouts);
  const stage = take(how);
  if (!stage || !(stage.width > 0) || !(stage.height > 0)) return how;
  // the tie with none on the map is judged by `onMap`, not by the first choice (SV2-32j)
  const again = bestLayout(floors, stage.width, stage.height, how, layouts, { foot: stage.foot, corner: stage.corner, held: onMap !== undefined });
  if (again !== how) take(again);
  return again;
}

export function createPlanMap(asked) {
  const options = asked || {};
  if (typeof options.name !== 'string' || options.name === '') throw new TypeError('createPlanMap needs a name: the prefix of the map\'s ids (\'movement\' gives #movement-plan).');
  const frameOption = options.frame;
  if (frameOption === null || (typeof frameOption !== 'function' && typeof frameOption !== 'object')) throw new TypeError('createPlanMap needs a frame: the section around the map, { before, after, inside, head, line, foot, more, under } or a function returning it ({} for a bare map).');
  const ctx = options.ctx;
  const name = options.name;
  const floorsChoice = options.floorsRow || null;
  let project = null;
  let graph = null;
  let world = null;
  let worldKey = '';
  let floorsValue = null;
  let fitted = true;
  let queued = false;
  let gone = false;
  let hovered = null;
  let parts = null;
  const cellFns = [];
  const layoutFns = [];

  const view = createViewport();
  const canvas = h('canvas', { class: 'mov-plan', id: name + '-plan', tabindex: '0', role: 'application', 'aria-label': options.label, 'aria-describedby': name + '-keys' });
  const renderer = createRenderer(canvas);
  const g = canvas.getContext('2d');
  // The marks' canvas: over the map's own, the same size, letting every
  // pointer through. It is this map's, made once and never moved, so a
  // paint of the map changes nothing in the document.
  const layer = h('canvas', { class: 'mov-marks', 'aria-hidden': 'true', data: { layer: 'marks', drawn: '0' } });
  const pen = layer.getContext('2d');
  const zoomText = h('span', { class: 'mov-zoom__text', 'aria-live': 'off' });
  const zoomBox = h('div', { class: 'mov-zoom', role: 'group', 'aria-label': 'Zoom' },
    h('button', { type: 'button', class: 'mov-zoom__btn', 'aria-label': 'Zoom out', title: 'Zoom out (-)', data: { action: 'zoom-out' }, on: { click: () => zoomBy(1 / ZOOM_STEP) } }, '−'),
    zoomText,
    h('button', { type: 'button', class: 'mov-zoom__btn', 'aria-label': 'Zoom in', title: 'Zoom in (=)', data: { action: 'zoom-in' }, on: { click: () => zoomBy(ZOOM_STEP) } }, '+'),
    h('button', { type: 'button', class: 'mov-zoom__btn mov-zoom__btn--fit', title: 'Fit the map to the window (0)', data: { action: 'fit' }, on: { click: () => fit() } }, 'Fit'));
  const stage = h('div', { class: 'mov-stage' }, canvas, layer, h('p', { class: 'vh', id: name + '-keys' }, options.keys || ''), zoomBox);
  const element = h('div', { class: 'mov-map' }, stage);
  // the section's scrolling element, hidden (movement.css) until its sheet is in
  const root = h('div', { class: 'mov', data: { styled: 'false' } }, element);

  // this map in the list of those mounted, and the shell's layout marked as holding one
  const layout = document.querySelector('.surface__layout');
  const me = { name, layout, surface: null, clear: null };
  mounted.push(me);
  if (layout) layout.dataset.planMap = name;

  const overlays = [];
  const across = [];
  const marks = [];

  function emit(event) {
    let used = false;
    for (const fn of cellFns) if (fn(event) === true) used = true;
    return used;
  }

  // ---- the top bar's second row: which floors, and how they are laid out
  const floorsRow = h('div', { class: 'mov-floors' });
  let floorsKey = '';
  function drawFloors() {
    if (!floorsChoice) return;
    const floors = ctx.store.project.building.floors;
    const value = floorsChoice.value();
    const next = JSON.stringify(floors.map((floor) => [floor.id, floor.name]));
    if (next !== floorsKey) {
      floorsKey = next;
      const which = segmented({
        name: name + '-floors',
        labelledBy: name + '-floors-label',
        value,
        onChange: (chosen) => floorsChoice.change(chosen === 'all' ? 'auto' : chosen),
        options: [{ value: 'all', label: floors.length === 1 ? 'The floor' : 'All ' + floors.length + ' floors' }, ...(floors.length > 1 ? floors.map((floor) => ({ value: floor.id, label: floor.name })) : [])],
      });
      const how = segmented({
        name: name + '-arrange',
        labelledBy: name + '-arrange-label',
        value: 'side',
        onChange: (chosen) => floorsChoice.change(chosen),
        options: [{ value: 'side', label: 'Side by side' }, { value: 'stacked', label: 'Stacked' }],
      });
      floorsRow.replaceChildren(
        h('span', { class: 'mov-floors__label', id: name + '-floors-label' }, 'Floors'), which.element,
        h('span', { class: 'vh', id: name + '-arrange-label' }, 'How the floors are laid out'), how.element);
      floorsRow.which = which;
      floorsRow.how = how;
    }
    const one = floors.some((floor) => floor.id === value);
    floorsRow.which.set(one ? value : 'all');
    floorsRow.how.element.hidden = one || floors.length < 2;
    floorsRow.how.set(world ? world.how : 'side');
  }
  let floorsOn = null;
  function showFloors(shown) {
    if (!floorsChoice || shown === floorsOn) return false;
    const held = !shown && floorsRow.contains(document.activeElement);
    floorsOn = shown;
    ctx.setSecondRow(shown ? floorsRow : null);
    return held;
  }

  // ---- where the floors sit
  function arrange() {
    if (!project) return;
    const value = floorsChoice ? floorsChoice.value() : 'auto';
    const floors = floorsShown(project, value);
    // another choice of floors is fitted to the window again
    const chosenBefore = floorsValue === value;
    if (floorsValue !== null && value !== floorsValue) fitted = true;
    floorsValue = value;
    // the arrangement on the map is kept unless the other is clearly larger
    // (bestLayout's LAYOUT_MARGIN; SV2-72h), when the window chose it for
    // these floors on a measured stage, not at the 0 by 0 a map has before
    // it is measured, nor by the reader's Side by side or Stacked
    const same = chosenBefore && world && world.measured && world.slots.length === floors.length && world.slots.every((slot, at) => slot.floor.id === floors[at].id);
    // both arrangements laid out once, for bestLayout and the one taken
    const both = { side: layoutFloors(floors, 'side'), stacked: layoutFloors(floors, 'stacked') };
    const chosen = value === 'side' || value === 'stacked';
    const take = (each) => {
      const next = both[each];
      next.measured = view.width > 0 && view.height > 0;
      const nextKey = JSON.stringify([next.how, next.slots.map((slot) => [slot.floor.id, slot.x, slot.y, slot.w, slot.h, slot.box.x, slot.box.y])]);
      // the floors' views are kept by the slot, for the renderer
      for (const slot of next.slots) if (!slot.view) slot.view = createViewport();
      if (nextKey !== worldKey) {
        // a map of another shape: an arrangement the window chose is fitted again
        if (worldKey === '' || value === 'auto') fitted = true;
        worldKey = nextKey;
      }
      world = next;
      // the stage's least follows the floors' box (stageLeast): the room is
      // set first, so the scroll below, the section's judgement and the fit
      // are all of the stage this layout is given, and a change of project
      // scrolls the section once, not once for the old stage and again when
      // the new one is measured (SV2-72i)
      if (parts) room();
      // the section scrolled clear of the foot, where it is to be
      // (clearFoot), so a section's judgement of the fit (Movement's legend)
      // and the fit itself are of the section as the reader will see it, not
      // of its top before the map's own scroll (SV2-72h: at 900 by 500 with
      // touch the legend docked at the top and undocked once scrolled)
      clearFoot();
      if (!next.measured) return null;
      // the stage as room() and the scroll leave it, measured here: its
      // width and height, the foot over it and the zoom box's corner all of
      // that one stage (SV2-32j). view's size is the last measure's, and
      // room() can resize the stage before the next: the second judgement
      // weighed the last measure's height against the foot and the lift of
      // the stage as resized
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      return { width, height, foot: footOver(height), corner: zoomCorner(height) };
    };
    if (chosen) take(value);
    else windowLayout(floors, both, same ? world.how : undefined, view.width, view.height, take);
    // the layout on the map, for a test to count its turns
    stage.dataset.layout = world.how;
    for (const fn of layoutFns) fn();
    if (fitted) fit(true);
  }

  function setProject(next, nextGraph) {
    framed();
    project = next;
    graph = nextGraph || null;
    arrange();
    drawFloors();
    queuePaint();
  }

  // Where the zoom buttons are drawn on a stage `height` tall, in its
  // pixels: their bottom left corner, lifted as lift() lifts them over a
  // sticky foot with the section as it is scrolled now (SV2-72c2: Fit had
  // cleared them only where they rest, and Movement's playback bar lifts
  // them 24 px on a phone on its side, over 100 in a short desktop window,
  // until the section is scrolled); null before the sheet has given them a box.
  // `lift` in place of the lift now: where they would be with the section
  // scrolled otherwise (clearFoot)
  function zoomCorner(height, lift = liftNow()) {
    const w = zoomBox.offsetWidth;
    const h = zoomBox.offsetHeight;
    if (w === 0 || h === 0) return null;
    return zoomCornerAt(height, { w, h }, parseFloat(getComputedStyle(zoomBox).left) || 0, lift);
  }

  // Where Fit puts the floors on a stage `width` by `height` with `foot` px
  // of a sticky foot over its foot, the zoom box lifted by `lift` (by the
  // foot as it lies now when left out): chooseFit in ./plan-layout.js, which
  // has the rule. fit() and fitAt both ask this, so Movement's legend judges
  // the layout the map shows (SV2-72f2: fitAt had asked fitClear on the
  // whole stage alone). { zoom, x, y, how, clear, in }, `in` 'shown' or 'stage'.
  function choose(width, height, foot, margin, lift) {
    return chooseFit(world, width, height, foot, zoomCorner(height, lift), margin);
  }

  // Fit leaves the zoom buttons' corner clear of every painted cell (choose, fitClear in ./plan-layout.js)
  function fit(quiet) {
    if (!world || view.width === 0) return;
    // Fit pressed brings the stage clear of the foot again (clearFoot): where
    // the section is now is where the map's own scrolling starts from, so a
    // scroll of the reader's before it does not turn it off at once (SV2-72f2)
    // Even with a text field focused (SV2-72j): a tap on Fit moves no focus
    // on iOS, and the reader who pressed it asked for the scroll.
    // Not where the section's scroll is held (holdScroll: Movement's controls opened by Change): Fit then changes the zoom and the
    // centring only and the section stays where the reader had it (SV2-173b)
    if (!quiet && !held) {
      keepClear = true;
      ownScroll = parts && parts.root ? Math.round(parts.root.scrollTop) : null;
      asideTyping(clearFoot);
    }
    const place = choose(view.width, view.height, footOver(), FIT_MARGIN);
    view.zoom = place.zoom;
    view.x = place.x;
    view.y = place.y;
    // 'whole', 'above' or 'beside' the zoom buttons, and whether they lie
    // clear of every painted cell, for a test to read
    stage.dataset.fit = place.how;
    stage.dataset.fitClear = String(place.clear !== false);
    // and whether the floors were fitted above the foot or on the whole stage (choose)
    stage.dataset.fitIn = place.in;
    // and the zoom it took, for a test to count its turns
    stage.dataset.zoom = place.zoom.toFixed(4);
    fitted = true;
    shownLast = null;
    if (!quiet) {
      emit({ kind: 'view' });
      queuePaint();
    }
  }

  function zoomBy(factor) {
    view.zoomAbout(view.zoom * factor, view.width / 2, view.height / 2);
    keepOnStage(view, world);
    fitted = false;
    shownLast = null;
    emit({ kind: 'view' });
    queuePaint();
  }

  // Bring cells of a floor onto the map, in the middle of the window. They
  // stay in the middle if the window then changes size (the inspector's
  // sheet shut over them, the bar grew), until the reader moves the map.
  let shownLast = null;
  function centre(floorId, cells) {
    const places = (cells || []).map((cell) => placeOf(world, floorId, cell)).filter(Boolean);
    if (places.length === 0) return false;
    const x = places.reduce((sum, place) => sum + place.x + 0.5, 0) / places.length;
    const y = places.reduce((sum, place) => sum + place.y + 0.5, 0) / places.length;
    const at = view.toScreen(x, y);
    view.panBy(view.width / 2 - at.x, view.height / 2 - at.y);
    fitted = false;
    return true;
  }
  function show(floorId, cells) {
    if (!world) return;
    if (floorsChoice && !world.slots.some((slot) => slot.floor.id === floorId)) floorsChoice.change(floorId);
    if (!centre(floorId, cells)) return;
    shownLast = { floorId, cells: cells.slice() };
    queuePaint();
  }

  function pixel(floorId, cell) {
    const place = world ? placeOf(world, floorId, cell) : null;
    return place ? view.toScreen(place.x + 0.5, place.y + 0.5) : null;
  }

  // ---- the canvas
  // every label's size times this: presentation mode's large type (setLabelScale, SV2-31)
  let labelScale = 1;
  function paint() {
    queued = false;
    if (gone || !world || !project || view.width === 0 || element.hidden) return;
    const theme = renderer.theme();
    const ratio = window.devicePixelRatio || 1;
    const size = view.size;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = theme.paper;
    g.fillRect(0, 0, view.width, view.height);
    for (const slot of world.slots) {
      const left = Math.round(view.x + slot.x * size);
      const topEdge = Math.round(view.y + slot.y * size);
      const right = Math.round(view.x + (slot.x + slot.w) * size);
      const bottom = Math.round(view.y + (slot.y + slot.h) * size);
      // the floor's name, over its top left corner
      const nameSize = Math.max(11, Math.min(18 * labelScale, Math.round(size * 0.7 * labelScale)));
      g.font = '600 ' + nameSize + 'px ' + theme.font;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillStyle = theme.ink;
      g.fillText(slot.floor.name, left, topEdge - Math.max(4, Math.round(size * 0.3)));
      if (right < 0 || bottom < 0 || left > view.width || topEdge > view.height) continue;
      const floorView = slot.view;
      floorView.resize(view.width, view.height);
      floorView.zoom = view.zoom;
      floorView.x = view.x + (slot.x - slot.box.x) * size;
      floorView.y = view.y + (slot.y - slot.box.y) * size;
      g.save();
      g.beginPath();
      g.rect(left, topEdge, right - left, bottom - topEdge);
      g.clip();
      renderer.draw({
        project,
        floor: slot.floor,
        view: floorView,
        selection: [],
        hover: hovered && hovered.floorId === slot.floor.id ? hovered.cell : null,
        cursor: null,
        preview: null,
        overlays: overlays.slice(),
        // a door name the slot would cut goes inside its dash (SV2-72c, W6)
        clip: { x: slot.box.x, y: slot.box.y, w: slot.box.w, h: slot.box.h },
        namesOver: options.namesOver === true,
        labelScale,
      });
      g.restore();
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.strokeStyle = theme.line;
      g.lineWidth = 1;
      g.strokeRect(left + 0.5, topEdge + 0.5, right - left - 1, bottom - topEdge - 1);
    }
    const given = { view, theme, point: pixel };
    for (const draw of across) {
      g.save();
      draw(g, given);
      g.restore();
    }
    paintMarks();
    zoomText.textContent = Math.round(view.zoom * 100) + '%';
    canvas.dataset.drawn = String(Number(canvas.dataset.drawn || 0) + 1);
  }

  // ---- the marks: what moves or changes without the map changing under it
  // (playback's markers, the hotspot rings and their pulse, the keyboard
  // cursor), drawn in that order on their own canvas.
  function paintMarks() {
    if (gone || !world || !project || view.width === 0 || element.hidden) return;
    const theme = renderer.theme();
    const ratio = window.devicePixelRatio || 1;
    // the same pixels as the map's canvas, whatever the renderer rounded them to
    if (layer.width !== canvas.width) layer.width = canvas.width;
    if (layer.height !== canvas.height) layer.height = canvas.height;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, layer.width, layer.height);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const given = { view, theme, point: pixel };
    for (const mark of marks.slice().sort((a, b) => (a.order || 0) - (b.order || 0))) {
      pen.save();
      mark(pen, given);
      pen.restore();
    }
    drawCursor(pen, theme);
    layer.dataset.drawn = String(Number(layer.dataset.drawn) + 1);
  }

  // The keyboard cursor (DESIGN 5.3): a ring round its cell, never under
  // CURSOR_LEAST px across however far the map is zoomed out, a 2 px line in
  // the focus colour between two 1 px lines of the surface's, so it reads
  // on a corridor, on a lane, on a marker and on a hotspot's ring alike.
  function drawCursor(c, theme) {
    delete layer.dataset.cursor;
    if (!cursor.showing || document.activeElement !== canvas) return;
    const at = view.toScreen(cursor.x + 0.5, cursor.y + 0.5);
    const side = Math.max(CURSOR_LEAST, Math.round(view.size) - 2);
    const x = Math.round(at.x - side / 2);
    const y = Math.round(at.y - side / 2);
    c.lineJoin = 'round';
    c.strokeStyle = theme.card;
    c.lineWidth = 4;
    c.strokeRect(x + 1, y + 1, side - 2, side - 2);
    c.strokeStyle = theme.accent;
    c.lineWidth = 2;
    c.strokeRect(x + 1, y + 1, side - 2, side - 2);
    layer.dataset.cursor = [x, y, side].join(',');
  }

  function queuePaint() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  }

  // ---- the pointer and the keyboard cursor
  const worldFloor = { get width() { return world ? Math.ceil(world.width) : 1; }, get height() { return world ? Math.ceil(world.height) : 1; } };
  const host = {
    view,
    floor: () => worldFloor,
    // nothing is drawn here: a drag moves the map
    down: () => 'pan',
    move() {},
    up() {},
    cancel() {},
    tap: (ev) => emit({ ...ev, kind: 'tap' }),
    hover: (ev) => emit({ ...(ev || { inside: false }), kind: 'hover' }),
    hasMenu: () => false,
    menu() {},
    spaceHeld: () => cursor.spaceHeld,
    viewChanged() {
      keepOnStage(view, world);
      fitted = false;
      shownLast = null;
      emit({ kind: 'view' });
      queuePaint();
    },
    moved(ev) {
      emit({ ...ev, kind: 'keyboard' });
      queuePaint();
    },
    escape: () => emit({ kind: 'escape' }),
    // Enter on the cursor's cell: a press here would be a pan, so it is said as itself
    enter: (ev) => emit({ ...ev, kind: 'enter' }),
    shown: () => queuePaint(),
  };
  const input = attachInput(canvas, host);
  const cursor = attachCursor(canvas, host);

  function onKey(event) {
    if (!singleKeyAllowed(event)) return;
    if (event.key === '=' || event.key === '+') zoomBy(ZOOM_STEP);
    else if (event.key === '-') zoomBy(1 / ZOOM_STEP);
    else if (event.key === '0') fit();
    else return;
    event.preventDefault();
  }
  canvas.addEventListener('keydown', onKey);
  // the cursor comes and goes with the focus: the marks alone are drawn again
  canvas.addEventListener('focus', paintMarks);
  canvas.addEventListener('blur', paintMarks);

  // ---- the window
  function measure() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (gone || width === 0 || height === 0) return;
    // the window compared before the stage: a window that changed with the
    // stage the same size still arms the scroll (rearm)
    rearm();
    if (width === view.width && height === view.height && canvas.dataset.ratio === String(window.devicePixelRatio || 1)) return;
    view.resize(width, height);
    renderer.resize(width, height, window.devicePixelRatio || 1);
    canvas.dataset.ratio = String(window.devicePixelRatio || 1);
    arrange();
    // what was brought to the middle is still in the middle of the window as it is now
    if (shownLast && !fitted && world) centre(shownLast.floorId, shownLast.cells);
    // and a map the reader moved is still on the stage at its new size
    if (!fitted) keepOnStage(view, world);
    // a card under the pointer goes with the old size; one tapped open is put back (the section's)
    emit({ kind: 'resize' });
    if (floorsRow.how) floorsRow.how.set(world ? world.how : 'side');
    queued = false;
    paint();
  }
  const watcher = new ResizeObserver(() => {
    measure();
    dock();
  });
  watcher.observe(stage);

  // A stage that changes size with the window (a rotation, a resize) is a
  // layout the reader's scroll was not made for, and a scroll the window
  // clamped is none of theirs: the stage is brought clear of the foot again
  // (clearFoot; SV2-72f2). One that changes size within the same window
  // (the legend docked, the controls folded) leaves the reader's scroll be;
  // so does a change of the window's height alone up to REARM_HEIGHT, a
  // touch browser's bar coming or going (SV2-72h), measured from the
  // window the scroll was last armed in, so a window dragged lower a few
  // pixels at a time is armed again once it has gone that far.
  //
  // Compared on every resize of the window, not only when the stage changes
  // size with it (SV2-72i: a stage held at its least is the same size in a
  // window 130 px lower, and measure() returned before it looked). And never
  // while a text field has the focus (SV2-72i): an on-screen keyboard takes
  // far more than REARM_HEIGHT (about 200 px of a phone on its side), and
  // the scroll it armed moved the lab's scenario fields from under the
  // reader typing in them. Any text field, not only one in the section: the
  // keyboard is the same whichever field raised it, and the section is what
  // the scroll moves. The window the scroll was armed in is kept, so the
  // keyboard going away is no change either.
  //
  // A field that takes no typing (readonly, disabled) raises no keyboard and
  // holds nothing (SV2-72j).
  function textField(el) {
    if (!el || el === document.body) return false;
    if (el.isContentEditable) return true;
    if (el.tagName !== 'TEXTAREA' && el.tagName !== 'INPUT') return false;
    if (el.readOnly || el.disabled) return false;
    return el.tagName === 'TEXTAREA' || !TYPED_NOT.has((el.type || 'text').toLowerCase());
  }
  let typingAside = false;
  function typing() {
    return !typingAside && textField(document.activeElement);
  }
  // `fn` run as if no text field had the focus
  function asideTyping(fn) {
    typingAside = true;
    try {
      fn();
    } finally {
      typingAside = false;
    }
  }
  // `released`: the comparison held while the reader typed, made as the
  // focus leaves the field (onFocusOut)
  function rearm(released) {
    if (gone) return;
    const windowNow = { width: window.innerWidth, height: window.innerHeight };
    if (windowSeen === null) windowSeen = windowNow;
    else if (!typing()) {
      const wider = windowNow.width !== windowSeen.width;
      // a change of height alone made while the reader typed is taken for
      // the keyboard, which may still be up as the field lets the focus go
      // (SV2-72i: leaving the name with the keyboard up moves nothing); it
      // stays measured from the window armed before, so the keyboard going
      // away is no change either. A change of width (a rotation) is armed.
      const taller = Math.abs(windowNow.height - windowSeen.height) > REARM_HEIGHT && released !== true;
      if (wider || taller) {
        // a window of another size arms the foot-clearing scroll again, unless the reader's own move is held (holdScroll): Movement's
        // controls opened by Change stay in view as the window's height changes and changes back (SV2-173 item 1)
        if (!held) {
          keepClear = true;
          ownScroll = parts && parts.root ? Math.round(parts.root.scrollTop) : null;
        }
        windowSeen = windowNow;
      }
    }
    // the window last compared, for a test to wait on
    root.dataset.window = windowNow.width + 'x' + windowNow.height;
  }
  const onResize = () => rearm();
  window.addEventListener('resize', onResize);
  // The next look after typing (SV2-72j): while a text field had the focus
  // the foot-clearing scroll and the window's comparison were held, and
  // nothing else may come to make them (a click on the map moves no window
  // and scrolls nothing): they are made as the focus leaves for anything but
  // another text field. dock() is the look: the lift, then clearFoot.
  function onFocusOut(event) {
    if (gone || textField(event.relatedTarget)) return;
    asideTyping(() => {
      rearm(true);
      dock();
    });
  }
  document.addEventListener('focusout', onFocusOut);
  // The focus's own scroll (SV2-72k): a field given the focus is scrolled
  // into view by the browser, and that is no scroll of the reader's. Start a
  // scenario by its button at 1280 by 300 with a mouse: the map scrolled the
  // section to 72 to clear the foot, start() put the focus in the scenario
  // name, the browser scrolled back to 40 to show it, and clearFoot took that
  // for the reader's and turned the clearing off, so the foot stayed 32 px
  // over the stage after the focus left. A scroll that comes while a text
  // field has the focus and before the next frame after the focus moved into
  // it is the focus's: the clearing stays armed, held while typing, and is
  // made as the focus leaves (onFocusOut). One that comes later is the
  // reader's, as before.
  let focusFrame = 0;
  function onFocusIn(event) {
    if (gone || !textField(event.target)) return;
    const frame = ++focusFrame;
    requestAnimationFrame(() => {
      if (frame === focusFrame) focusFrame = 0;
    });
  }
  document.addEventListener('focusin', onFocusIn);

  // ---- where a message of the shell may lie (DESIGN 5.3): above what is
  // docked at the bottom of the surface, the foot and the zoom buttons. How
  // far that reaches up from the surface's bottom edge is --toast-clear on
  // the surface, measured as it is on screen now: when the stage changes
  // size (the foot under it grew or shrank, the window changed) and when
  // either of them is scrolled.
  // The frame's foot as it is on screen: none when it has no box (not
  // rendered, or a section's bar laid out as display: none), whose
  // getBoundingClientRect() would read 0 everywhere, as if the foot stood
  // at the window's top and lay over the whole stage (SV2-68's review)
  function footShown() {
    const foot = parts && parts.foot;
    return foot && foot.getClientRects().length > 0 ? foot : null;
  }

  let dockHost = null;
  function dock() {
    if (gone || !parts) return;
    const surface = dockHost || parts.root.closest('.surface');
    if (!surface) return;
    dockHost = surface;
    lift();
    // where the section was scrolled to when this was measured, for a test to wait on
    parts.root.dataset.dockedAt = String(Math.round(parts.root.scrollTop));
    const edge = surface.getBoundingClientRect();
    const foot = edge.top + surface.clientTop + surface.clientHeight;
    let top = foot;
    for (const each of [zoomBox, footShown()]) {
      if (!each) continue;
      const box = each.getBoundingClientRect();
      if (box.height > 0 && box.bottom > edge.top && box.top < foot) top = Math.min(top, box.top);
    }
    me.surface = surface;
    me.clear = Math.max(0, Math.round(foot - top)) + 'px';
    // the surface's value is the last map's mounted (mounted, above)
    if (mounted[mounted.length - 1] === me) setClear(me);
  }
  // ---- the zoom buttons (and a card of the section's) stand above the foot
  // (SV2-55). Where the section scrolls (a short window, the controls shown)
  // the foot, sticky at the section's foot, lies over the stage's foot until
  // the section is at its end. How far it reaches up into the stage is
  // --mov-under on the stage, and they lift by that much, but never out of
  // the stage's top.
  // How far the foot lies over the stage now, in px of the stage, from 0 to
  // the stage's height.
  //   height   optional, in CSS px: the answer for a stage that tall in
  //            place of this one, with its top where this one's is and its
  //            bottom moved by the difference, the foot left where it is on
  //            screen (fitAt: the stage with the docked line away, which
  //            comes down by what the stage gains while the sticky foot
  //            stays). Left out, the stage as it is laid out now.
  function footOver(height) {
    const foot = footShown();
    if (!foot || element.hidden) return 0;
    const shown = stage.getBoundingClientRect();
    // against the stage as it is laid out now, not as it was last measured
    // (view.height): the two differ between a docked line shown and the
    // stage's next measure (SV2-72h)
    const extra = height === undefined ? 0 : height - shown.height;
    return Math.max(0, Math.min(shown.height + extra, Math.ceil(shown.bottom + extra - foot.getBoundingClientRect().top)));
  }
  // How far the foot reaches up into the stage now, never lifting the
  // buttons out of the stage's top; 0 with no frame yet.
  function liftNow() {
    if (!parts || element.hidden) return 0;
    const shown = stage.getBoundingClientRect();
    const foot = footShown();
    const footTop = foot ? foot.getBoundingClientRect().top : shown.bottom;
    return liftFor(shown.bottom - footTop);
  }
  // the lift with the foot `over` px over the stage
  function liftFor(over) {
    return liftOver(stage.getBoundingClientRect().height, zoomBox.offsetHeight, parseFloat(getComputedStyle(zoomBox).left) || 0, over);
  }
  // A lift that changes with the section where it was (the foot grew, the
  // window changed, the section was measured) moves the buttons over a
  // fitted map, which is fitted again round them; one that changes because
  // the section was scrolled leaves the map where it is, as any control does.
  let liftScroll = null;
  function lift() {
    if (element.hidden) return;
    clearFoot();
    const under = liftNow() + 'px';
    const scrolled = parts && parts.root ? Math.round(parts.root.scrollTop) : 0;
    const moved = stage.style.getPropertyValue('--mov-under') !== under;
    if (moved) stage.style.setProperty('--mov-under', under);
    if (moved && (liftScroll === null || scrolled === liftScroll) && fitted && world) {
      // The stage measured first, so the fit is of one stage: a lift seen
      // before the stage's own watcher has measured its new size (the zoom
      // box's watcher, or the section's dock, ran first) weighed the last
      // measure's height against the foot and the corner of the stage as
      // resized. At 1280 by 460 with a mouse Movement's legend docked, the
      // stage went from 245 to 217 px, and the fit judged 245 against a foot
      // of 103 ("above"); the measure then judged 217 and turned it back
      // ("whole"): three fit turns where two is the bound (SV2-32b). measure()
      // does nothing when the stage is the size the view has.
      measure();
      // the section asks again where the fitted floors lie (Movement's legend)
      for (const fn of layoutFns) fn();
      fit(true);
      queuePaint();
    }
    liftScroll = scrolled;
  }

  // ---- the stage clear of the foot (SV2-72f). Where the section scrolls
  // (a phone on its side: Movement's stage held at its least, the docked line
  // under it) the sticky foot lay over the stage's foot at the section's top,
  // over the floors Fit had put there (24 px of Movement's 110 at 844 by
  // 390). Until the reader scrolls the section, and again on Fit, the section
  // is scrolled the least that puts the stage whole above the foot, never so
  // far that the first line's own box (frame.line) or the stage's top leaves
  // the section's top; the head's padding over the line goes first. Where
  // the floors cannot be whole above the foot with the first line kept, the
  // line goes too, as far as the stage's top (SV2-72g: from 900 px wide
  // Movement's controls are open, 224 px of them under the first line, and
  // at 900 by 500 the foot lay 171 px over a 216 px stage, the floors under
  // it); the reader scrolls back to the line, and Tab brings it.
  let keepClear = true;
  let ownScroll = null;
  // the window's size the foot-clearing scroll was last armed in (measure)
  let windowSeen = null;
  function clearFoot() {
    const root = parts && parts.root;
    if (!root || gone || element.hidden || root.dataset.styled !== 'true') return;
    const top = Math.round(root.scrollTop);
    // a scroll the map did not make is the reader's, and is left alone
    // (one the focus made as a text field took it is the focus's, SV2-72k)
    if (ownScroll !== null && top !== ownScroll) {
      if (focusFrame !== 0 && typing()) ownScroll = top;
      else keepClear = false;
    }
    if (!keepClear) return;
    // nor is the section moved under a reader typing (SV2-72i): still armed
    // from opening, the lab at 1280 by 720 with a finger scrolled its
    // scenario name 73 px up and out of view when a 400 px keyboard came up
    // under it. The scroll stays armed, and is made as the field lets the
    // focus go (onFocusOut; SV2-72j), or on Fit.
    if (typing()) {
      ownScroll = top;
      return;
    }
    const foot = footShown();
    if (!foot) return;
    const shown = stage.getBoundingClientRect();
    const edge = root.getBoundingClientRect();
    const over = Math.ceil(shown.bottom - foot.getBoundingClientRect().top);
    const line = parts.line && parts.line.getClientRects().length > 0 ? parts.line.getBoundingClientRect().top : shown.top;
    const rest = root.scrollHeight - root.clientHeight - top;
    let most = Math.floor(Math.min(line - edge.top, shown.top - edge.top, rest));
    if (over > most && world && view.width > 0) {
      // the fit with the line kept, the foot over the stage by what is left (choose)
      const left = over - Math.max(0, most);
      if (choose(view.width, view.height, left, FIT_MARGIN, liftFor(left)).in !== 'shown') most = Math.floor(Math.min(shown.top - edge.top, rest));
    }
    const by = Math.min(over, most);
    if (by <= 0) {
      ownScroll = top;
      return;
    }
    root.scrollTop = top + by;
    ownScroll = Math.round(root.scrollTop);
    // the lift that follows is a change of where the section was, not the reader's scroll (lift)
    liftScroll = ownScroll;
  }

  // The reader's own move of the section, made by a control of the page (Movement's Change opened the controls and brought them into
  // view, SV2-167c): the foot-clearing scroll that opening started would take the first line and the controls out of view again. It
  // is held until armScroll.
  // The hold lasts through a window of another size (rearm) and through Fit, which then changes the zoom and the centring only
  // (SV2-173, SV2-173b); armScroll ends it.
  let held = false;
  function holdScroll() {
    keepClear = false;
    held = true;
  }
  function armScroll() {
    held = false;
    keepClear = true;
    ownScroll = parts && parts.root ? Math.round(parts.root.scrollTop) : null;
  }

  // what the zoom box needs of the stage: its height and its margin above
  // and below (SV2-57), as drawn: 70 px under a finger, 62 under a mouse
  function zoomRoom() {
    const margin = parseFloat(getComputedStyle(zoomBox).left) || 0;
    return zoomBox.offsetHeight + margin * 2;
  }
  // ---- the stage's room (stageRoom). Two things lie over the section for a
  // while and take nothing from the map: the inspector's sheet (under 900 px;
  // the section scrolls under it with the map's top showing above it) and
  // what of the foot may grow (playback's More grows up over the map's foot).
  // The section is measured as with both shut.
  // How much taller the stage is with the docked line (`under`) away, as
  // room() last measured it: the line's height while the stage is over its
  // least, less where the least holds it (SV2-72c3: at 844 by 390 with a
  // finger the stage was 70 px docked and 72 undocked, and Movement's legend,
  // judged on 70 + the line's 45 px, undocked and docked again each frame).
  let roomAway = 0;
  function room() {
    const root = parts && parts.root;
    if (gone || !root || element.hidden || root.clientHeight === 0) return;
    let height = root.clientHeight;
    const sheet = document.getElementById('inspector');
    if (sheet && !sheet.hidden && sheet.dataset.mode === 'sheet' && sheet.dataset.open === 'true') {
      const handle = sheet.querySelector('.inspector__bar');
      height += sheet.getBoundingClientRect().height - (handle ? handle.getBoundingClientRect().height : 0);
    }
    // boxes as drawn, not rounded: whole pixels taken apart again can be one out
    const tall = (el) => (el ? el.getBoundingClientRect().height : 0);
    let line = 0;
    if (parts.line) {
      const shape = parts.head ? getComputedStyle(parts.head) : null;
      line = tall(parts.line) + (shape ? (parseFloat(shape.paddingTop) || 0) + (parseFloat(shape.paddingBottom) || 0) + (parseFloat(shape.borderBottomWidth) || 0) : 0);
    }
    const foot = footShown();
    const gap = foot ? parseFloat(getComputedStyle(foot).rowGap) || 0 : 0;
    const more = foot && parts.more && !parts.more.hidden ? tall(parts.more) + gap : 0;
    const docked = parts.under && !parts.under.hidden ? tall(parts.under) : 0;
    const bar = tall(foot);
    const measured = { world, width: stage.clientWidth, zoomRoom: zoomRoom(), height, line, foot: bar - more + docked, docked, gap, bar, least: options.least };
    const next = stageRoom(measured);
    // and what the stage would have with the docked line away (undockedGain)
    roomAway = docked > 0 ? Math.max(0, stageRoom({ ...measured, foot: bar - more, docked: 0 }).room - next.room) : 0;
    const set = (key, value) => {
      if (root.style.getPropertyValue(key) !== value) root.style.setProperty(key, value);
    };
    set('--mov-room', next.room + 'px');
    set('--mov-more', next.more + 'px');
    set('--mov-bar', next.bar + 'px');
    // the foot's height this was measured with, for a test to wait on
    root.dataset.measuredBar = String(foot ? foot.offsetHeight : 0);
    // and the zoom box's need, the same
    root.dataset.zoomRoom = String(zoomRoom());
  }
  // The stage's height with the docked line away, as the section is now.
  // The room is measured first and the stage read as laid out after it, so
  // the stage's height and the line's gain are of one measure: between a
  // line shown or hidden and the observers' next round, view.height was the
  // last measure's and undockedGain() the last room()'s, and Movement's
  // legend, judging on their sum, asked a stage of 241 or 151 px where the
  // stage without the line is 196 (900 by 500 with touch: 5 dock and 5 fit
  // turns as it opened; SV2-72h).
  //
  // undockedStage() is that height with the stage's width read in the same
  // look, { width, height }: the legend judged the fresh height beside
  // view.width, the last measure's, and the two could be of two stages
  // (SV2-72h's review). The room() in it changes nothing inside arrange(),
  // which has set the room before it asks the section (SV2-72i); called from
  // anywhere else it is what makes the height the one the stage is about to
  // take, and without it the legend would judge the last room()'s stage.
  function undockedStage() {
    if (gone || element.hidden) return { width: view.width, height: view.height };
    room();
    const shown = stage.getBoundingClientRect();
    return { width: shown.width, height: shown.height + (parts && parts.under && !parts.under.hidden ? roomAway : 0) };
  }
  function undockedHeight() {
    return undockedStage().height;
  }
  // and where a message may lie, which moves with the foot's height whether
  // or not the stage changes size. The zoom box is watched too: its size is
  // the stage's least (zoomRoom) and the corner Fit keeps clear, and it
  // changes with the pointer (44 px buttons under a finger) and the root's
  // font (SV2-72c, the SV2-57 review's gap)
  const roomWatcher = new ResizeObserver(() => {
    room();
    dock();
  });
  roomWatcher.observe(zoomBox);
  let zoomSize = '';
  const onZoomBox = new ResizeObserver(() => {
    const size = zoomBox.offsetWidth + 'x' + zoomBox.offsetHeight;
    if (size === zoomSize) return;
    const first = zoomSize === '';
    zoomSize = size;
    // a fitted map is fitted again round the box as it is now
    if (!first && fitted && world) {
      fit(true);
      queuePaint();
    }
  });
  onZoomBox.observe(zoomBox);
  // A pointer of another kind (a mouse plugged into a tablet) needs no
  // listener of its own: every rule of the sheets under (pointer: coarse)
  // changes the size of a box watched here (the zoom box, the section, its
  // first line and its foot), so the watchers measure again. SV2-72c2 took
  // the listener out: the SV2-72c item 9 case in test/browser/plan-map.mjs
  // passes without it, and with the zoom box unwatched fails at the root
  // font's step, where no other box changes size.

  // A wheel over the map scrolls the section while the section has some way
  // to go that way and the map is not all on screen (the controls are shown
  // in a short window); after that it moves the map, as it does everywhere
  // else. Ctrl or Cmd with the wheel always zooms the map.
  function sectionTakes(event) {
    const root = parts && parts.root;
    if (!root || event.ctrlKey || event.metaKey || event.deltaY === 0) return false;
    const most = root.scrollHeight - root.clientHeight;
    if (most <= 0) return false;
    const edge = root.getBoundingClientRect();
    const shown = stage.getBoundingClientRect();
    // the foot lies over the map's foot until the section is at its end; the
    // map's foot is the docked line under it when it is there, so the wheel
    // brings that line above the foot too (SV2-55)
    const shownFoot = footShown();
    const foot = shownFoot ? Math.min(edge.bottom, shownFoot.getBoundingClientRect().top) : edge.bottom;
    const mapFoot = !parts.under || parts.under.hidden ? shown.bottom : Math.max(shown.bottom, parts.under.getBoundingClientRect().bottom);
    if (event.deltaY > 0) return root.scrollTop < most - 1 && mapFoot > foot + 1;
    return root.scrollTop > 0 && shown.top < edge.top - 1;
  }
  function onStageWheel(event) {
    // the map's own handler (ui/surface/input.js) is not reached, and the browser scrolls the section
    if (sectionTakes(event)) event.stopPropagation();
  }
  stage.addEventListener('wheel', onStageWheel, { capture: true, passive: true });

  // the surface scrolls down to Getting started, and the section inside
  // itself on a small window: the dock moves with both
  const onSurfaceScroll = (event) => {
    if (event.target === dockHost) dock();
  };
  document.addEventListener('scroll', onSurfaceScroll, { passive: true, capture: true });
  const dark = matchMedia('(prefers-color-scheme: dark)');
  dark.addEventListener('change', queuePaint);
  // The pixels a CSS pixel is made of change with no change of size (the
  // window moved to another screen, the browser's zoom): the canvases are
  // made again at the new ratio. A query matches one ratio, so it is asked
  // again each time.
  let ratioQuery = null;
  function onRatio() {
    watchRatio();
    measure();
  }
  function watchRatio() {
    if (ratioQuery) ratioQuery.removeEventListener('change', onRatio);
    ratioQuery = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    ratioQuery.addEventListener('change', onRatio);
  }
  watchRatio();

  // ---- the section around the map (the frame option), asked for once
  function framed() {
    if (parts || gone) return;
    const around = (typeof frameOption === 'function' ? frameOption() : frameOption) || {};
    parts = { root, head: around.head || null, line: around.line || null, foot: around.foot || null, more: around.more || null, under: around.under || null };
    if (around.before) element.prepend(...around.before);
    if (around.after) element.append(...around.after);
    if (around.inside) for (const each of around.inside) stage.insertBefore(each, zoomBox);
    root.addEventListener('scroll', dock, { passive: true });
    for (const each of [root, parts.line, parts.foot, parts.under]) if (each) roomWatcher.observe(each);
  }
  // the code that made the map has the rest of its section made by then
  queueMicrotask(framed);

  function remeasure() {
    framed();
    room();
    measure();
    dock();
  }
  loadSheet().then(() => {
    if (gone) return;
    root.dataset.styled = 'true';
    // the section's scroll as it is styled is where the map's own scrolling starts from (clearFoot)
    if (ownScroll === null) ownScroll = Math.round(root.scrollTop);
    remeasure();
  });

  return {
    root,
    element,
    stage,
    view,
    canvas,
    layer,
    cursor,
    overlays,
    across,
    marks,
    get world() { return world; },
    get fitted() { return fitted; },
    get graph() { return graph; },
    get project() { return project; },
    setProject,
    paint: () => queuePaint(),
    paintMarks: () => paintMarks(),
    show,
    fit: (quiet) => fit(quiet === true),
    focus() {
      // with nothing to draw there is no map: the shell takes the region
      if (element.hidden) return false;
      // no scroll: the shell, a dialog's close and the start asking for the
      // surface leave the page where it is, as Building's plan does (SV2-32r)
      if (root.dataset.styled === 'true') {
        canvas.focus({ preventScroll: true });
        return true;
      }
      // Until the sheet is in the map is not visible and cannot take the
      // focus, and a section opened by its key put the keyboard on the
      // page's body (SV2-32h1): the map takes it once styled, unless the
      // focus went somewhere other than the page or the region meanwhile.
      // A map hidden in that time (the project emptied under it) has the
      // shell's answer for no map, the region, which the shell cannot give
      // itself: this call said yes already (SV2-32r).
      loadSheet().then(() => {
        const now = document.activeElement;
        if (gone || !(now === null || now.contains(root))) return;
        if (!element.hidden) canvas.focus({ preventScroll: true });
        else {
          const region = root.closest('main');
          if (region) region.focus({ preventScroll: true });
        }
      });
      return true;
    },
    cellAt: pixel,
    onCell(fn) {
      cellFns.push(fn);
    },
    // returns its unregister: off() takes fn off the list (true when it was on it)
    onLayout(fn) {
      layoutFns.push(fn);
      return () => {
        const at = layoutFns.indexOf(fn);
        if (at !== -1) layoutFns.splice(at, 1);
        return at !== -1;
      };
    },
    theme: () => renderer.theme(),
    hover(floorId, cell) {
      hovered = floorId === null || floorId === undefined ? null : { floorId, cell };
    },
    showFloors,
    // every label of the map (rooms, corridors, doors, floor names, the
    // overlays' pills) drawn k times its size, caps included; 1 is as ever
    setLabelScale(k) {
      const next = k > 0 ? k : 1;
      if (next === labelScale) return;
      labelScale = next;
      queuePaint();
    },
    get labelScale() { return labelScale; },
    // the map at a zoom and place given, off Fit, as a reader left it
    // (presentation mode putting it back, SV2-31b): nothing is said to the
    // section, so a card open on a cell stays open (the section puts it
    // back on its cell). viewAt's guards: false, and nothing moved, for a
    // view that is no view
    setView(asked) {
      if (!viewAt(view, world, asked)) return false;
      fitted = false;
      shownLast = null;
      queuePaint();
      return true;
    },
    remeasure,
    dock,
    holdScroll,
    armScroll,
    // what the stage gains in px when the docked line goes away: never more
    // than the line's height, and less where the stage is held at its least
    undockedGain: () => roomAway,
    undockedHeight,
    undockedStage,
    // where Fit would put the floors on a stage of this size, round the zoom
    // buttons as they are drawn and above the sticky foot as fit() puts
    // them: { zoom, x, y, how, clear, in } (choose), or null
    fitAt(width, height, margin) {
      if (!world || !(width > 0) || !(height > 0)) return null;
      return choose(width, height, footOver(height), margin === undefined ? FIT_MARGIN : margin);
    },
    unmount() {
      if (gone) return;
      gone = true;
      if (parts) root.removeEventListener('scroll', dock);
      document.removeEventListener('scroll', onSurfaceScroll, { capture: true });
      // the surface's --toast-clear: this map's goes, and the map mounted
      // before it, if one still is, has its own back
      const at = mounted.indexOf(me);
      const last = at === mounted.length - 1;
      if (at !== -1) mounted.splice(at, 1);
      if (last && me.surface) {
        const under = mounted[mounted.length - 1];
        if (under && under.surface === me.surface) setClear(under);
        else me.surface.style.removeProperty('--toast-clear');
      }
      if (layout) {
        const still = mounted.filter((each) => each.layout === layout);
        if (still.length === 0) delete layout.dataset.planMap;
        else layout.dataset.planMap = still[still.length - 1].name;
      }
      watcher.disconnect();
      roomWatcher.disconnect();
      onZoomBox.disconnect();
      stage.removeEventListener('wheel', onStageWheel, { capture: true });
      window.removeEventListener('resize', onResize);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('focusin', onFocusIn);
      dark.removeEventListener('change', queuePaint);
      if (ratioQuery) ratioQuery.removeEventListener('change', onRatio);
      input.detach();
      cursor.detach();
      canvas.removeEventListener('keydown', onKey);
    },
  };
}
