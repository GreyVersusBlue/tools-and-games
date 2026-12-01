// Help's words, as data (spec 14, 3.15). Pure: it reads no DOM, so the Node
// test (test/engine/help.test.mjs) runs it against the real registries.
//
// What has a registry is read from it at run time and never copied here: the
// sections come from the rail (ui/app.js's SECTIONS), the shortcuts from the
// shell's list (shortcuts.list()), the numbers from the settings' defaults
// (engine/schema.js) and the engines' own constants. What has no registry is
// written here as plain sentences: what each section is for, a sentence for
// each group of shortcuts, the gestures, the words, and how load, travel time
// and late are worked out.
//
//   helpModel({ sections, shortcuts, settings, current }) -> {
//     current:   { id, name, purpose, first } | null   the section open now
//     sections:  [{ id, name, key, purpose, first, more, parts, here }]  rail order; `parts` are further paragraphs
//     keys:      { rows, groups: [{ group, says }] }   rows as shortcuts.list()
//     gestures:  [{ id, device, items }]
//     words:     [{ term, meaning }]
//     numbers:   [{ id, title, sentences, uses }]
//   }
//
// `sections` are the rail's section objects ({ id, name, key }), `shortcuts`
// is shortcuts.list(), `settings` the project's (the defaults when left out).
// A section, a shortcut group or a setting with no words here still shows,
// with a sentence saying Help has nothing for it; the Node test fails first.

import { defaultSettings, elevatorSettings, STUDENTS_PER_LANE_CELL, DOOR_SIDES, DAY_TYPES_MOST, DEFAULT_DAY_TYPE_NAMES, FEATURES_MOST, FEATURE_NAME_MOST, COMMON_FEATURES, PERIOD_NAME_MOST, PERIOD_WORD_MOST } from '../../engine/schema.js';
import { DEAD_END_CELLS, DEAD_END_FEET, DEAD_END_METRES } from '../../engine/building-checks.js';
import { CROSSING_WAIT_MAX, CAP_FACTOR, CAP_MINIMUM_SECONDS, columnLength, walkingSeconds } from '../../engine/crowd.js';
import { routingGraph } from '../../engine/routing.js';
import { CROWD_ROUNDS, CROWD_GROUPS, WAIT_FROM, DETOUR } from '../../engine/crowd-routes.js';
import { HEAVY_SHARE, HEAVY_MARGIN, BASIS_ROOMS } from '../../engine/exit-load.js';
import { LOAD_BANDS, bandEdges } from '../../engine/load.js';
import { MIN_ZOOM, MAX_ZOOM } from '../surface/viewport.js';
import { LONG_PRESS_MS, SLOP } from '../surface/input.js';
import { HANDLE_MARGIN } from '../surface/tools/select.js';
import { periodWords, count } from '../components/words.js';
import { periodWordForms } from '../../engine/bells.js';

export const NOTHING_WRITTEN = 'Help has nothing written for this yet.';

// The calendar's rule (ARCHITECTURE 17.4), in plain words.
export const ROTATION_RULE = 'The rotation moves on one step on every school day it decides. Days with no school, and weekdays that always have the same day type, do not move it. Setting a date to a day type in the rotation puts the rotation there, and the next school day follows on from it. Next in the rotation makes a date (a Saturday make-up day) take the next one. A snow day (No school) pushes every later day back by one; set the day after it to keep the old order instead.';

// What each section is for, and what to do first. Keyed by the section's id
// in the rail; `more` is a line or two on its tabs.
export const SECTION_HELP = {
  building: {
    purpose: 'Draw the school once: each floor on a grid of cells, its corridors, its rooms with their numbers, other spaces, stairs between floors, and the exits. Every other section works from this drawing.',
    first: 'Draw a corridor with the Corridor tool (C), then rooms along it with the Room tool (R), and type each room’s number in the inspector. To draw over a photo of a floor plan, open the Floor tab and trace it.',
    more: 'The inspector has five tabs: Properties for what is selected, Rooms for this floor’s rooms, Floor for its name, size and traced image, Checks for what the building checks found, and Exits. Right-click a cell, or press and hold it, for what can be done there, a door included. Each stairs connection on the Floor tab has a Which way choice: Both ways, Up only or Down only. A one-way stair is walked only that way in passing time, so routes, walking times and the Movement view never send anyone against it, and a chevron beside the stairs’ letter shows the way on the plan and on the staff browser’s map. Evacuation ignores it: in an emergency every stair is used both ways. Checks warns when a one-way stair leaves part of the building that people can enter but cannot walk out of.',
    parts: [
      'The floor tabs have a ⋯ button on the selected floor, named for it (Floor 2 actions); a right-click, or the Menu key, on a tab opens the same menu: Rename…, Duplicate floor…, Move left, Move right and Delete…. Duplicate floor makes a copy that goes on top of the building, as the next floor, and never between others. Its dialog says before anything changes what the copy will have (the corridors, stairs, rooms and other spaces, counted) and takes a Name. It offers to renumber the copy’s rooms one by one, saying first what each becomes: a number that begins with the floor’s own level, such as 201 on Floor 2, takes the new level (201 becomes 401), and any other, such as Library, keeps its own with a 2 after it (Library 2, or Library 3 when that is taken). Or it leaves them all without numbers, if you choose that. Join the stairs and elevators joins the copy to the floor below it at the same cell, and says what it will do first; it never changes a letter. The dialog lists what is not copied: teachers in rooms, exits and the traced image. One Undo takes the whole copy away.',
      'Auto-number is a switch in the Room tool’s options row, under the floor tabs, with a Next number field beside it when it is on. A room drawn then has the next number already, and the number field in Properties takes the focus with the number selected, so typing replaces it and Enter keeps it (on a touch device the number simply appears, and the toast carries it). The sequence starts after the highest number on the floor and is moved on only by the room just drawn; a number already taken is skipped, and the status line says so once; Undo of a drawn room steps Next back. A Next number with no digits is refused (“Auto-number needs digits, such as 101”) and rooms are drawn without numbers until it is fixed. The device remembers the switch.',
      'A room’s Properties has Features under Capacity: its features as chips, each removable (Remove Lab from Room 104), and an Add a feature box that offers the school’s own list as you type, nearest spellings first, with Add ‘Kiln’ to the list for a new one. Edit the features list… renames, reorders (Move Lab up, Move Lab down) and deletes (a feature in use asks first, “Delete Sink? It is on 6 rooms.”); on an empty list Add common ones adds ' + COMMON_FEATURES.join(', ') + '. A list holds at most ' + FEATURES_MOST + ' features of ' + FEATURE_NAME_MOST + ' characters or fewer. The Rooms tab has a Features column that sorts by how many a room has, the room list and the batch room pages print them after Shared space, and the staff browser can filter free rooms by them.',
      'Stairs that join three or more floors can be one stairwell: one letter on every floor, one stop on each, and a flight for each pair of floors it joins. In the Properties of such stairs, Which way is set for the whole stairwell, each stop has Remove from stairwell, Connect another floor… adds a floor, and Split into separate stairs undoes it in one step. Stairwell through floors…, in a stair’s menu, joins the stairs to every floor you tick that has stairs or empty cells at the same row and column (this floor stays ticked). Make one stairwell, in the Properties of stairs whose flights already reach three floors, asks for a Letter and names every letter that will change. A stairwell stops once on each floor, so two parts that meet on one floor cannot be joined. A one-way mark shows on a stop, on screen and on paper alike, only when every flight there goes the same way, and each letter has its own.',
      'Checks has two more findings, each with Show me, which outlines the place and moves the plan to it. A dead end is a corridor that ends: it is a warning when it leads to no room, other space, stair or exit, whatever its length, and a note when it is longer than ' + DEAD_END_CELLS + ' cells, or longer than ' + DEAD_END_FEET + ' feet (' + DEAD_END_METRES + ' metres) when the floor’s Cell scale is set, and the note says that many fire codes limit dead-end corridors, often to about 20 feet, or to about 6 metres when the Cell scale is in metres, so check the local code. A dead end serves every room or other space its run reaches, with a door or without, and the thresholds are fixed. A split stairwell, one whose stops were pulled apart in a file edited elsewhere, has Join the parts beside Show me. When two of its parts stop on one floor, at different stairs, Join the parts is not offered: the finding says they cannot be joined, and to split the stairwell.',
    ],
  },
  schedule: {
    purpose: (w) => 'Enter the school day and who is where: the ' + w.many + ' and bells, the subjects, the teachers, and each group’s room for every ' + w.one + ' on every day type.',
    first: (w) => 'Add teachers under Teachers, then add a group under Groups and pick its room for each ' + w.one + '. Day sets how many ' + w.many + ' there are, what they are called, the day types and the bells.',
    more: (w) => 'Calendar says which day type, and which bells, each date of the year has, so the staff browser knows what today is. Make a calendar with its first and last day, the school weekdays, the rotation and the breaks; then choose any date to change it. ' + ROTATION_RULE + ' Grid is the whole schedule as a spreadsheet: changes there wait for Apply, and its Day type choice shows every day type or one. Checks lists what is wrong (a double-booking, a walk too long for the passing time) with Show, Fix… and Accept. Import reads groups, teachers or subjects from a CSV file. Day holds the day types, up to ' + DAY_TYPES_MOST + ': each has its own classes or is the same as another, and Change… turns one into the other. It also holds the regular bells of each day type, and other bell schedules, such as an early release, where the ' + w.many + ' ticked No class do not meet. When there are more day types of their own than fit side by side, the group editor’s Show chips choose which it shows. Day ends with Marked periods: Lunch, Advisory, Activity or No class on one ' + w.one + ' of the day, for the whole school, some grades or some groups. Any ' + w.one + ' marked No class does not meet for those groups, and it beats every other mark. A group at Lunch is not teaching, and a teacher with nothing in ' + w.many + ' the school has marked shows the mark instead of Planning. Under Marked periods, Day also holds Staggered dismissal: a rule that some groups leave a little after the bell, so the corridors clear. A rule names groups, a grade or a wing (the wing of the room the group is leaving), the ' + w.many + ' it follows and the day types; a rule for named groups beats a grade’s or a wing’s, and between a grade and a wing the grade’s wins. A group held back has less of the passing time to walk in, so Movement and Checks count that. Duties lists bus duty, lunch duty and standing meetings: when, which days, where and who, by teacher, by subject or all staff. They show on each teacher’s day, in the Grid’s Teachers table and on printed schedules, and Checks warns when a teacher’s duty falls when they are teaching.',
    parts: [
      (w) => 'The ' + w.one + ' word is a choice of Period, Mod, Block (A, B, C), Hour (1st, 2nd) and Other word…, on the Day tab’s first card and in Project › Settings alike. Other word… asks for a Word, its plural (shown, and editable, as the word and an s), and Count as 1, 2, 3, A, B, C or 1st, 2nd, 3rd, with a sample under them; the word is used as typed, in every sentence the planner says, in the staff browser and in prints. Choosing one of the four again takes the custom word out of the project, and Undo brings it back. A word is at most ' + PERIOD_WORD_MOST + ' characters.',
      (w) => 'Name periods (Lunch, Advisory)…, on the Day tab’s first card, gives a ' + w.one + ' a name of at most ' + PERIOD_NAME_MOST + ' characters. A name replaces the number on screens and in the staff browser, and reads like Period 5 (Lunch) wherever the number matters: the group editor’s row heads, the bell tables and the sentences of checks. The number stays in files and imports, and a name cannot be a bare number or another ' + w.one + '’s number name. A name does not mark anything: a ' + w.one + ' named Lunch is still a teaching or free ' + w.one + ' until Mark it as lunch for the whole school, offered by its name field, makes it a marked period.',
      'Grid’s Rows choice, Groups, Teachers or Rooms, reads the same schedule three ways, and all three are edited. Groups rows are the groups’ rooms, as before. Teachers rows show who is teaching what, and a Rooms row, who is in the room. A change made in any of the three waits for Apply with the rest, under the same Not applied yet bar, and Apply and Discard are one step each. Typing replaces who is there: in a Rooms cell it replaces the class in the room; to add a class, type both, as 7-3, 7-1. Delete takes the class out of the room, or away from the teacher. When a change leaves a class with no room it says so first, as “7-3 now has no room in Period 3 (was 204)”. Copy and paste go to and from a spreadsheet, and a paste that puts a group in two rooms in one period is refused whole, naming both rooms. Fill down, Ctrl+D (⌘D on a Mac), is for Groups rows: in Teachers and Rooms it says so and does nothing. Ctrl+Z takes back the last change here, and Ctrl+Shift+Z or Ctrl+Y puts it back again, step by step, while changes are still waiting; after Apply they are the planner’s own undo and redo. The teacher’s name in a Teachers row is a link to that teacher’s walks in Movement: click it, or press Enter on it.',
      'Teachers has a Part-time column: Full-time, or the words of its entries, such as Not in Thu, Fri. Its button opens an editor under the row with two choices: Only in school on… (tick the weekdays the teacher comes) and Not in school… (days of the week, day types and ' + 'periods, with Add another time for more). A teacher is not counted as free while not in school, and Checks flags a group scheduled with that teacher then; the teacher’s day shows Not in school, never Planning, and a weekday entry shows in a day type’s view as a note. Free right now, Common planning and Coverage in the staff browser leave the teacher out then. A note such as Mon/Wed only gets a one-time offer to set it as part-time.',
    ],
  },
  movement: {
    purpose: (w) => 'Watch every group walk between one ' + w.one + ' and the next: the routes, where the corridors fill, and who cannot make it in the passing time.',
    first: 'Read the first line: it says what is drawn and which routes failed. Change picks the groups, the day type and the transition. Play walks the groups second by second.',
    more: 'The inspector has four tabs: Hotspots ranks the busiest places, Travel time has every group’s walking and waiting, Summary has the figures and every route that failed, and Export prints or saves the picture and the tables.',
    parts: [
      (w) => 'A teacher’s day: in Change, Who has four choices: Every group, A grade, Chosen groups and A teacher. A teacher shows a picker (type to filter), and the map then draws that one teacher’s day, room to room, in the teacher’s subject colour: a solid line for a walk between ' + w.many + ' that follow each other, and a dashed one for a walk with a free period between. A marker on each room says where the teacher is, as P1 · 7-1. Nothing is coloured by load. The first line says how many walks, how long they take, and which do not fit; Show me chooses the first of them, moves the map to its walk and opens Travel time. In Travel time one table has the teacher’s walks, with Period, From, To, Walking, Passing time and Fits. Hotspots and Playback are about groups, and say so; Summary keeps the figures, and Export names the teacher in its heading. A teacher’s walking time is worked out with the corridors empty and is never slowed by a crowd, and a walk with a free period between is never called late. The ways in are the Movement button on each row of Schedule › Teachers (named Movement for, then the teacher), the teacher’s name in the Grid’s Teachers rows, and Show on a Checks finding about a teacher’s walk, which opens that teacher on the right day type and transition. Back returns to where you were: the tab as far down as you had it, and the control you pressed.',
      'Going to and Rooms of subject: under Who, Going to takes a room (type to filter; Any room comes first) and Rooms of subject takes a subject (Any subject, the school’s subjects in their order, or No subject), by the room’s subject and not the class’s. With either chosen only the walks into a matching room are drawn and counted, and the first line says so, as “Showing walks into Room 204 on A Day, all transitions: 6 groups, 9 walks.” The legend’s heading, the busiest place and Hotspots count those walks only; the delay in Hotspots is still everyone’s, because it comes from the whole school’s crowd. A group already in a room is not walking into it. While one is chosen the colour scale is relative to those walks, with Use the absolute scale beside it, and Clear the filter, or Clear, sets both back to any. On a phone, tapping a room on the map offers Show walks into that room in its card. Both choices are hidden while Who is A teacher.',
      'Usual and Crowd-aware routes: under Day type, Routes has Usual (quickest), which is how every visit starts, and Crowd-aware. Crowd-aware is a what-if: in each transition, the groups that waited ' + WAIT_FROM + ' seconds or more (at most ' + CROWD_GROUPS + ', the most waiting first) try a route that charges each lane and each flight of stairs for the waiting seen there, and take it only when it is at most ' + DETOUR.seconds + ' seconds, or a quarter, longer and the transition’s total time falls. That is tried for at most ' + CROWD_ROUNDS + ' rounds, the same way every time, and teachers are never rerouted. While the answer is worked out a quiet line says so and the map keeps the usual picture. The first line then says how many groups take another way, the waiting saved and the walking added, and the groups late before and after; groups late can rise, and it says so. With Going to or Rooms of subject chosen the line says which walks it is about, as “Crowd-aware routes for walks into Room 204 on A Day”. On a phone the line keeps the groups, the waiting and the walking, and leaves the sum’s note and the groups late to Summary. A cell’s card gives the busiest count on each routes, as 8 → 6 students. Summary marks a group on another way and its seconds saved, and its row can draw its usual route faint and dashed beside the new one. Travel time gains a Usual column, and Export, the print and the projector say crowd-aware routes (a what-if). A what-if: checks use the usual routes, and so do the staff browser and every finding. The sample school may well find that no group has a quicker way round, and says so. Where the controls fold, under 900 px, a link at the end of the first line, Try crowd-aware routes, chooses it when some place has waiting. If it cannot be worked out the map keeps the usual routes and Try again is offered.',
      'Keys on the map: arrows move the cursor, Space with the arrows moves the map, = and - zoom, 0 fits, Esc puts the cell card away, and P presents. Presenting has its own keys, listed under Movement in Keys. Choosing a teacher, a room or Routes is by the controls, so every choice is reachable by keyboard and by touch.',
    ],
  },
  scenarios: {
    purpose: 'Try changes to the schedule apart from the real one, and see what they do: travel times, the busiest places and the checks, before and after.',
    first: 'Start a scenario, then add a change by choosing its kind: move a group to another room, swap two of its periods, swap two groups’ rooms, or one of the four levers below. The map shows busier cells in red and quieter ones in blue-green. Apply puts the changes into the schedule as one step you can undo; Discard drops them.',
    more: 'A scenario can also come from another project file of the same building: every slot that differs becomes a change. A change that no longer fits the schedule is listed and left out of Apply. The four levers are: Bell times, which moves a period’s start and end for one day type (or one bell schedule) and shows the passing time before and after, with a row that lengthens the passing time before a period; Staggered dismissal, which lists the rules already in force and lets you try one (a trial rule for exactly the same groups, grade or wing, periods and day types replaces the real one in the trial); Stairs and corridors, where a stair can be made Both ways, Up only, Down only or Closed, and a corridor can be closed by choosing its name or by Pick on the map, then tapping or clicking a corridor (by keyboard, Tab to the plan, move its cursor with the arrow keys and press Enter or Space; Escape cancels, and picking a closed corridor opens it again); and Capacity and head counts, where a room’s seats change the findings, and a group’s head count changes crowding, walking times and findings. Closing a stair or a corridor is a trial only: Apply leaves it out and the building stays as it is, and the summary says so before you press the button, which then reads, for example, Apply 4 of 6 changes. Undo after Apply brings the whole scenario back, closures included.',
    parts: [
      'Other scenarios sits at the top of the lab once a scenario is kept. A project can keep several scenarios, not only the one open. Keep and start another keeps the open scenario and opens a new one; each kept scenario is a row with Switch to, Duplicate, Rename… and Delete…. Switch to makes it the open one (the one the lab edits and Apply writes), and the open one stays kept. A row says “already in the schedule” when its changes are already there and “no longer applies” when the schedule has moved on; the details show when it is switched to. Kept scenarios are saved in the project and travel in the project file.',
      'Compare with, at the head of the inspector, chooses what the open scenario is compared with: the real schedule, or any kept scenario by name. The first column and the difference map take its name, and the legend says busier than that scenario. The choice is only what you are looking at, never saved: it goes back to the real schedule when the scenario compared with is deleted or switched to.',
      'Compare the two buildings lets two different buildings be compared, such as this year’s and a proposed new wing. When another project file, or another project on this device, describes a different building, the lab offers Compare the two buildings. The band above the map says what is compared with and has Stop comparing; the map shows one building at a time, both on one scale, so the same colour means the same crowd, and a switch picks which. Groups and places are matched by name, and those only in one building are listed as only there, new or gone. The comparison is not saved: it ends when you leave the page or open another project, and Stop comparing returns the lab’s forms. To keep the other building, open it as a project.',
    ],
  },
  safety: {
    purpose: 'See the way out from every room to its nearest exit, try the building with an exit or stairs blocked, and print door cards, evacuation posters, lockdown maps and a map pack.',
    first: 'Mark the exits first: the Exit tool (X) in Building, on a corridor cell at the edge of a floor. Then pick a room on the map, or tick rooms under Door cards and print them.',
    more: 'The inspector has five tabs. Exits lists the rooms and people each exit serves and any room with no way out; when one exit serves far more than the others it says so in a warning, and evacuation still takes every room to its nearest way out. Door cards prints one or two pages a room (a second block when Step-free applies). Step-free shows the ways out that use no stairs and no step; blocked stairs do not change it, because it never uses stairs, and only blocked exits and corridors do. What if is a trial: tick the exits and stairs that cannot be used. To block a corridor, close it in a scenario and press Use the scenario’s closures (a corridor is closed in Scenarios, Stairs and corridors); the button also brings in the stairs the scenario closes. The map, Exits and Step-free show how every room would get out without them, with the rooms that have no way out, the rooms that go out another way and each exit’s rooms before and after. The trial survives moving between sections, is forgotten when the page closes or another project opens, and is never printed: every print is the building as built. Clear the trial puts everything back. Prints opens the evacuation posters (one per floor or one per named corridor), the lockdown maps and the map pack, each in the print preview; choose Save as PDF in the print dialog to keep the map pack as one file.',
  },
  staff: {
    purpose: 'Make the staff browser: a read-only lookup of where and when, for staff on their phones, published as one file.',
    first: 'Look at the preview, set a passcode, read Before you publish, then press Publish a file. Send the file to staff by mail or a shared drive: the planner sends nothing anywhere.',
    more: 'What is in it chooses the views the file carries. Below the form, batch printing makes every teacher’s schedule or every door sign at once.',
    parts: [
      'In the staff browser, Free right now shows the features the published rooms have as toggle chips under the seats field, each with the number of empty rooms it would give with the others chosen, as Lab (4); a chip that would give none is disabled, and with no features published there are no chips. The count line names the chips picked, such as 3 empty rooms have Lab and Sink · 2 other empty rooms lack one of them, and the chips are kept with the view’s other choices. A room’s page lists its features before Shared space and Wing. A part-time teacher’s page says when they are not in school, and their day cards show Not in school in those periods.',
    ],
  },
  project: {
    purpose: 'The project as a whole: where it is saved, project files, snapshots, recovery points, sending it to another device, the settings, clearing it, and the sample school.',
    first: 'Export a project file now and then, so a copy is kept off this device. Settings holds every number the planner works with, each with a line saying what it does.',
    more: 'A snapshot is a copy you name and keep on this device. A recovery point is taken by the planner before anything that replaces the project. Every change is saved on this device within about a second without asking.',
    parts: [
      'Projects on this device is the first card. A device keeps more than one project, up to 20, each with its own building, schedule, settings, scenarios and undo history. With one project the card says so and offers Start another project and Duplicate this project; with more it lists them, the open one first and marked Open, the rest by most recently opened.',
      'The Label is a project’s own name on this device, such as This year or Next year’s proposal, up to 60 characters. The school’s name stays in Settings. When more than one project is kept, the top bar and the browser tab show the label as well, so two windows are never mistaken for each other.',
      'Open switches to another project: the page reloads into it, and the one you left stays on this device. Rename… changes a label. Delete… takes a project off the device after keeping a recovery point of it, and offers Export it first; the open project cannot be deleted, so open another first. Its snapshots stay.',
      'Start another project keeps the open project and makes a new one from Empty, from The sample school or from a project file. Duplicate this project asks for a label for the copy (the default is the label and “(copy)”); Duplicate and open it then makes the copy, with a new identity of its own, and opens it. Clear’s Replace with a new empty project, by contrast, replaces the open project.',
      'A device keeps only one project for each identity. A project file, a project received from another device or a restored recovery point that is a copy of a project already kept is not put in silently: the dialog gives two choices, Open followed by that project’s label, such as Open Next year (then choose the file again to replace it) or Keep it as another project, which makes a separate copy with an identity of its own and opens it.',
      'Recovery points and Snapshots list the open project’s first. Of other projects (recovery points) and Of projects no longer on this device (snapshots) follow, with each project’s label; a row of a project kept on the device offers Open followed by that project’s label, and a row of a project no longer here offers Restore as a project, which keeps it on this device as another project and opens it. Items that cannot be read are listed under Cannot be read, where they can be exported as stored or deleted.',
      (w) => 'Import part of a project file brings in only the building, only the schedule or only the settings from another project file; the rest of the open project stays as it is. Step 1 reads the file and asks what to bring in. Step 2 says exactly what will change, for example how many classes keep their rooms and which room numbers are not in the new building, and that a snapshot is taken first. Nothing changes before Bring it in, and Undo brings it all back. Settings are taken as the schedule’s numbers (the school’s name, the ' + w.many + ' per day, the period word, times and the checks); the theme and paper belong to this device, and the cell size, walking and stair times and elevator times belong to the building, so none of those is taken.',
    ],
  },
};

// A sentence for each group of shortcuts the shell's list uses.
export const SHORTCUT_GROUPS = {
  Sections: 'Open a section from anywhere. They are the digits in the corners of the rail.',
  Anywhere: 'Work on every screen.',
  Building: 'Work on the Building plan once it has the keyboard: Tab to it, or press F6 until it is reached.',
  'Schedule grid': 'Work in Schedule › Grid, with a slot chosen.',
  'Schedule calendar': 'Work in Schedule › Calendar, on a date of the year. A run of dates can also be chosen with Through in a date’s dialog, by touch or with a screen reader.',
  Movement: 'Work on the Movement map once it has the keyboard.',
  'Scenario lab': 'Work on the scenario lab’s map once it has the keyboard.',
  Safety: 'Work on the Safety map once it has the keyboard.',
  'Dialogs and menus': 'Work in any dialog or menu, this one included.',
  Fields: 'Work in any field you type in.',
};

export const GUARD = 'A single key does nothing while you are typing in a field, or while Ctrl, Alt or ⌘ is held. Inside a text field, undo and redo belong to the field.';

// The gestures of DESIGN 6 and spec 3.11 and 3.12, on every map.
export function gestures() {
  const zoom = Math.round(MIN_ZOOM * 100) + '% to ' + Math.round(MAX_ZOOM * 100) + '%';
  return [
    { id: 'mouse', device: 'Mouse', items: [
      'Left button: draw with the tool in hand, or pick what is under it.',
      'Right button: the menu of what can be done on that cell of the Building plan.',
      'Middle button, or Space held while you drag: move the map.',
      'Ctrl or ⌘ with the wheel: zoom about the pointer, from ' + zoom + '. The wheel alone moves the map.',
      'With the Select tool, a drag that starts on an empty cell moves the map.',
      'A drag that starts off the floor moves the map whatever the tool in hand, and so does one by a finger or a pen.',
      'A room drawn with the mouse, a pen or the keyboard puts you in its number field: type the number, and Enter keeps it and takes you back to the cursor on the plan.',
    ] },
    { id: 'touch', device: 'Touch', items: [
      'One finger: draw with the tool in hand, or tap to pick.',
      'Two fingers: move the map, and pinch to zoom. A second finger landing cancels what the first was drawing, and nothing changes.',
      'Press and hold for ' + (LONG_PRESS_MS / 1000) + ' seconds, moving less than ' + SLOP + ' px: on the Building plan, the menu for that cell.',
      'A selection can be grabbed up to ' + HANDLE_MARGIN + ' px outside its edge.',
      'A room drawn with a finger is selected, and the on-screen keyboard stays down: tap its number field to type.',
      'In Schedule › Calendar, tap a date to change it. To change a run of dates, set Through in its dialog to the last one.',
    ] },
    { id: 'pen', device: 'Pen', items: [
      'The tip draws, as one finger does.',
      'The barrel button held: move the map.',
      'While the pen is down, a hand resting on the screen does nothing.',
      'A room drawn with the pen puts you in its number field, as with the mouse.',
    ] },
    { id: 'keyboard', device: 'Keyboard', items: [
      'Tab to the plan or the map. The arrows move a cursor one cell; Enter does what a click would.',
      'Hold Shift and move with the arrows to drag; let go of Shift to finish.',
      'Space with the arrows moves the map. Escape cancels.',
      'On the Building plan the letters choose tools and Page Up and Page Down change floor. On every map = zooms in, - zooms out and 0 fits it to the window.',
      'Shift+F10 or the Menu key: on the Building plan, the menu for the cell under the cursor.',
      'A screen reader is told what is under the cursor and what each action did, in a sentence.',
    ] },
  ];
}

// Spec 2's words, with the school's period word where it is the school's.
export function words(settings) {
  const w = periodWords(settings);
  // No article before the school's word: "a hour" and "an mod" are both wrong.
  // The word forms are the engine's (periodWordForms): a custom word is its own.
  const forms = periodWordForms(settings);
  const own = forms.one === 'Period' ? '' : ' This school’s word for it is ' + w.one + ', and the planner says ' + w.one + ' everywhere.';
  return [
    { term: 'Project', meaning: 'One school: its building, its schedule and its settings.' },
    { term: 'Floor', meaning: 'One level of the building, drawn on its own grid.' },
    { term: 'Cell', meaning: 'The smallest piece of a floor’s grid. Everything on a floor is drawn in cells.' },
    { term: 'Room', meaning: 'A space a group can be scheduled into. It has a room number.' },
    { term: 'Other space', meaning: 'A space nobody is scheduled into: a bathroom, an office, storage, a courtyard. It is shown and labelled, and routes do not pass through it.' },
    { term: 'Corridor', meaning: 'Hallway cells people walk along. A corridor can be named, such as North Corridor.' },
    { term: 'Stairs', meaning: 'A connection between two points, normally on different floors. It can be made one way, up only or down only; evacuation ignores that.' },
    { term: 'Elevator', meaning: 'A step-free connection between floors. Ordinary routes use it only when it is quicker and not staff only; step-free routes always may; an evacuation never does.' },
    { term: 'Exit', meaning: 'A point on a corridor that leads outside. It can have a door name and an assembly point.' },
    { term: 'Door', meaning: 'Where a room opens onto a corridor. A room with no door opens onto every corridor cell beside it.' },
    { term: w.One, meaning: 'One slot of the school day. The school picks the word: Period, Mod, Block, Hour or Other word.' + own },
    { term: 'Day type', meaning: 'A named pattern of the day: which classes meet. A day type has its own classes, or is the same as another (“same as ' + DEFAULT_DAY_TYPE_NAMES[0] + '”) and follows it in everything. A new project has ' + DEFAULT_DAY_TYPE_NAMES.join(' and ') + ', and a project can have up to ' + DAY_TYPES_MOST + '.' },
    { term: 'Passing time', meaning: 'The gap between the end of one ' + w.one + ' and the start of the next.' },
    { term: 'Transition', meaning: 'The movement between two ' + w.many + ' that follow each other.' },
    { term: 'Group', meaning: 'A set of students who travel together all day. It has a name, and can have a grade and a head count.' },
    { term: 'Teacher', meaning: 'A named member of staff, with a subject and one or more rooms.' },
    { term: 'Subject', meaning: 'A department. It has a code, a name and a colour. The school keeps its own list.' },
    { term: 'Load', meaning: 'How many students (or groups) cross a corridor cell.' },
    { term: 'Scenario', meaning: 'A set of trial changes to the schedule, kept apart from the real schedule until it is applied.' },
    { term: 'Finding', meaning: 'Something a check has noticed: a problem, a warning or a note.' },
    // DESIGN 11.1's words
    { term: 'Bell schedule', meaning: 'Which times ring: a start and end for each ' + w.one + '. An early release or an assembly day is another bell schedule for the same classes.' },
    { term: 'Regular bells', meaning: 'A day type’s own bell schedule, the one it has when the calendar says nothing else.' },
    { term: 'Calendar', meaning: 'Which day type, and which bells, each date of the school year has, so the staff browser knows what today is.' },
    { term: 'Rotation', meaning: 'The order the day types come round in, such as A Day, B Day, A Day. It moves on one step on each school day it decides.' },
    { term: 'No school', meaning: 'A date with no classes at all: a weekend, a holiday, a break or a snow day.' },
    { term: 'No class', meaning: 'Said of ' + w.many + ' that do not meet on a day that has school, such as the afternoons of an early release.' },
    { term: 'Marked period', meaning: 'Lunch, Advisory, Activity or No class, set on one ' + w.one + ' of the day for the whole school, some grades or some groups. A marked slot keeps its room, and No class beats every other mark.' },
    { term: 'Duty', meaning: 'Something a teacher does beside teaching: bus duty, hall duty, lunch duty. It has a time, days, a place and who is on it, and it shows on their day without moving any group.' },
    { term: 'Meeting', meaning: 'A standing meeting, such as the Wednesday science department meeting. It is listed with the duties and shows on each teacher’s day.' },
    { term: 'Their own lunch', meaning: 'A teacher’s lunch, put in their day so it is not read as planning time.' },
    { term: 'Next in the rotation', meaning: 'What a date set this way takes: the day type that comes next, as a Saturday make-up day does.' },
    // DESIGN 12.1's words (SV2-94)
    { term: 'Staggered dismissal', meaning: 'A rule that some groups leave a little after the bell, such as “7th grade leaves 2 min after the bell”, so the corridors clear. The group has that much less of the passing time to walk in.' },
    // DESIGN 13.1's words (SV2-106)
    { term: 'Step-free', meaning: 'A route with no stairs and no step. A corridor cell, a door or an exit can be marked as having a step, and a step-free route goes round it or finds no way.' },
    { term: 'Area of refuge', meaning: 'A place to wait for help in an evacuation, for someone who cannot use the stairs. Mark one in Building; Safety shows which rooms would wait at it.' },
    { term: 'Route sheet', meaning: 'One person’s day, printed: each transition’s step-free route, its time for one person and whether it fits the passing time.' },
    // DESIGN 14.1's words (SV2-112)
    { term: 'Blocked', meaning: 'An exit or stairs Safety’s What if tab leaves out, to see how every room would get out without it. A trial only: nothing is saved.' },
    { term: 'Lockdown map', meaning: 'A plain map of one floor with a reference grid and an index of its rooms, exits and stairs, for the emergency plan and for responders. It shows places, never people.' },
    { term: 'Evacuation poster', meaning: 'A sheet to put up on a floor or in a named corridor, with every way out drawn in its exit’s colour and numbered.' },
    { term: 'Map pack', meaning: 'The floor plans, lockdown maps, evacuation posters and the exits and assembly points as one document, which Save as PDF in the print dialog keeps as one file.' },
    // DESIGN 15.1's words (SV2-124)
    { term: 'Label', meaning: 'A project’s own name on this device, such as This year or Next year’s proposal, which tells it from the other projects kept here.' },
    { term: 'Kept scenario', meaning: 'A scenario that is saved in the project but not open, so it can be switched to, duplicated, deleted or compared with.' },
    { term: 'Building comparison', meaning: 'Two different buildings, this project’s and another file’s or project’s, compared by crowds, travel times and findings, matched by group and room names and not saved, and the map shows one building at a time, both on one scale, with a switch between them.' },
    // DESIGN 16.1's words (SV2-136)
    { term: 'Feature', meaning: 'A tag on a room, such as Lab or Sink, taken from the school’s own list of at most ' + FEATURES_MOST + ', which the staff browser can filter free rooms by.' },
    { term: w.One + ' name', meaning: 'A name for one ' + w.one + ' of the day, such as Lunch or Advisory, shown in place of its number on screens and in the staff browser while files and imports keep the number.' },
    { term: 'Not in school', meaning: 'The times a part-time teacher is away, when that teacher is not counted as free and a group scheduled with them is flagged.' },
    { term: 'Stairwell', meaning: 'Stairs joined through several floors as one, with a single letter and a stop on every floor it reaches.' },
    { term: 'Flight', meaning: 'The stairs between two floors of a stairwell.' },
    { term: 'Dead end', meaning: 'A corridor that ends: a warning when it leads to no room, other space, stair or exit, and a note when it is longer than ' + DEAD_END_CELLS + ' cells, or ' + DEAD_END_FEET + ' feet (' + DEAD_END_METRES + ' metres) when the Cell scale is set.' },
    // DESIGN 17.1's words (SV2-156)
    { term: 'Going to', meaning: 'A choice in Movement that keeps only the walks into one room, or into the rooms of one subject, so the map and the figures are about who arrives there.' },
    { term: 'Crowd-aware routes', meaning: 'A what-if in Movement in which groups that wait in a jam try a slightly longer way, shown beside the usual routes and never used by Checks.' },
  ];
}

// "4 minutes", "4 minutes 30 seconds", "45 seconds".
export function duration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const parts = [];
  if (minutes > 0) parts.push(count(minutes, 'minute'));
  if (rest > 0 || minutes === 0) parts.push(rest + (rest === 1 ? ' second' : ' seconds'));
  return parts.join(' ');
}

// A number from the settings: the project's, saying the default beside it.
function setting(settings, defaults, read, say) {
  const now = read(settings);
  const was = read(defaults);
  return now === was || now === undefined ? say(was) + ' (the default)' : say(now) + ' (the default is ' + say(was) + ')';
}

// One flight of stairs, as the engines take it. The route is chosen on the
// search cost (routing.js: secondsPerStair × floors); the walking time counts
// the flight as whole cells (crowd.js's walkingSeconds). Both are asked of the
// engines on a route of two cells joined by one connection `levels` floors
// long, so a change to either rule changes Help with it.
export function stairsFlight(settings, levels) {
  const nodeOfCell = (node) => Int32Array.of(node);
  const base = {
    count: 2,
    floors: [{ id: 'low', level: 0, nodeOfCell: nodeOfCell(0) }, { id: 'high', level: levels, nodeOfCell: nodeOfCell(1) }],
    floorIndex: new Map([['low', 0], ['high', 1]]),
    nodeFloor: Int32Array.of(0, 1),
    neighbours: new Int32Array(8).fill(-1),
    links: [{ id: 'flight', a: 0, b: 1, direction: 'both', levels, sameFloor: false }],
  };
  const graph = routingGraph({ settings, building: { floors: [] } }, base);
  const found = {
    ok: true,
    cells: [{ floorId: 'low', cell: 0 }, { floorId: 'high', cell: 0 }],
    connections: ['flight'],
    connectionAt: [0],
    from: { side: DOOR_SIDES[0] },
    to: { side: DOOR_SIDES[0] },
  };
  const walking = walkingSeconds(graph, found);
  const seconds = walking - 2 * graph.secondsPerCell;
  return {
    secondsPerCell: graph.secondsPerCell,
    secondsPerStair: graph.secondsPerStair,
    routeSeconds: graph.secondsPerStair * levels,
    cells: seconds / graph.secondsPerCell,
    seconds,
  };
}

// The four loads at which absolute bands 2 to 5 begin, as load.js reads them
// (its fallback included), from its own legend.
function absoluteStarts(scale) {
  return bandEdges({ ...(scale || {}), mode: 'absolute' }, 0).slice(1).map((edge) => edge.from).join(', ');
}

// The head count load.js and crowd.js give a group that has none.
function headCountUsed(settings, defaults) {
  const value = settings ? settings.defaultHeadCount : undefined;
  return Number.isInteger(value) && value >= 1 ? value : defaults.defaultHeadCount;
}

// How load, travel time and late are worked out: ARCHITECTURE 6.1 to 6.3 in
// plain words. `uses` names every setting a sentence takes a number from, as
// a path into the settings, so the Node test can hold them to the engines.
export function numbers(settings) {
  const defaults = defaultSettings();
  const s = settings || defaults;
  const w = periodWords(s);
  const seconds = (n) => n + (n === 1 ? ' second' : ' seconds');
  const students = (n) => count(n, 'student');
  const head = headCountUsed(s, defaults);
  const mode = (scale) => (scale && scale.mode === 'absolute' ? 'absolute' : 'relative');
  const one = stairsFlight(s, 1);
  const two = stairsFlight(s, 2);
  const oneWas = stairsFlight(defaults, 1);
  const speeds = (x) => (x === s ? one : oneWas);
  const people = (n) => count(n, 'person', 'people');
  const trips = Math.ceil(head / elevatorSettings(s).perTrip);
  return [
    {
      id: 'load',
      title: 'Load',
      uses: ['defaultHeadCount', 'colourScale.mode', 'colourScale.bands'],
      sentences: [
        'Load is how many students cross a cell of corridor, or take a flight of stairs, between one ' + w.one + ' and the next. Every group that has a way through adds its head count to each cell on its way, once.',
        'A group with no head count counts as ' + setting(s, defaults, (x) => headCountUsed(x, defaults), students) + ': Default head count, in Project › Settings. When no group has a head count, load counts groups instead, each group as 1.',
        'Busiest is a cell’s load in its busiest transition of the day. Total adds up every transition.',
        'The map colours cells in ' + LOAD_BANDS + ' bands, quiet to busy. The colour scale is ' + setting(s, defaults, (x) => mode(x.colourScale), (v) => v) + '. Relative splits the busiest load on screen into fifths. Absolute starts bands 2 to 5 at the loads you set: ' + setting(s, defaults, (x) => absoluteStarts(x.colourScale), (v) => v) + '.',
        'Cells inside a Leave out zone are counted, but not coloured and not ranked among the hotspots.',
        'An exit is far more than the others when it serves at least ' + HEAVY_SHARE + ' times an even share of the building’s people and at least ' + HEAVY_MARGIN.people + ' people more than that share (' + HEAVY_MARGIN.rooms + ' rooms, when most rooms have no capacity set and rooms are compared instead).',
        'In Safety, people means each room’s capacity at full capacity. A room with no capacity set adds nothing, and when most rooms have none the figures compare rooms: ' + BASIS_ROOMS + ' An even share is the building’s people divided among the exits not blocked.',
        'The warning needs at least two open exits, and a blocked exit is never flagged. It comes with advice to check the door and the corridors to it, because the tool does not know door widths. A building with one exit gets a note instead.',
      ],
    },
    {
      id: 'travel',
      title: 'Travel time',
      uses: ['secondsPerCell', 'secondsPerStair', 'defaultHeadCount', 'elevatorWaitSeconds', 'elevatorSecondsPerFloor', 'elevatorPeoplePerTrip', 'cellScale'],
      sentences: [
        'A route is the quickest way from the door of one room to the door of the next. It is chosen on ' + setting(s, defaults, (x) => speeds(x).secondsPerCell, seconds) + ' for each cell of corridor (Seconds per corridor cell), and ' + setting(s, defaults, (x) => speeds(x).secondsPerStair, seconds) + ' on stairs for each floor climbed or descended (Seconds per stair connection). Between two equally quick ways, the one with fewer turns is taken, then the one with fewer stairs, so the same building always gives the same route.',
        'Walking time is that route with the corridors empty, and it counts each flight of stairs as whole cells: a flight of one floor is ' + count(one.cells, 'cell') + ', ' + seconds(one.seconds) + ', and a flight of two floors ' + count(two.cells, 'cell') + ', ' + seconds(two.seconds) + '. The crowd model then walks every group at once, one second at a time. A group walks as a column one cell long for every ' + students(STUDENTS_PER_LANE_CELL) + ', so a group of ' + head + ' is ' + count(columnLength(head), 'cell') + ' long.',
        'The Cell scale changes none of these times. The building checks use it only to say how long a dead end is in feet or metres: it is ' + setting(s, defaults, (x) => (x.cellScale ? x.cellScale.length + ' ' + x.cellScale.unit + ' to a cell' : 'not set'), (v) => v) + '. A dead end that leads to a room or another space is noted when it is longer than ' + DEAD_END_CELLS + ' cells, or, with a Cell scale, longer than ' + DEAD_END_FEET + ' feet (' + DEAD_END_METRES + ' metres), and the note gives its length; one that leads to no room, other space, stair or exit is always a warning. Any room or space the run reaches counts as served, with a door or without, and the thresholds are fixed: no setting changes them.',
        'An elevator costs its wait and its ride. Wait is ' + setting(s, defaults, (x) => elevatorSettings(x).wait, seconds) + ', from pressing the button to the doors opening; Ride per floor is ' + setting(s, defaults, (x) => elevatorSettings(x).perFloor, seconds) + ' for each floor it travels. Both are under Elevators in Project › Settings, and used only when the building has an elevator. An ordinary route uses an elevator only when it is quicker, and never one that is staff only; a step-free route always may; an evacuation never does.',
        'A whole class takes several trips: ' + setting(s, defaults, (x) => people(elevatorSettings(x).perTrip), (v) => v) + ' fit in one (People per trip), so a group of ' + head + ' takes ' + count(trips, 'trip') + ', each further trip a round trip. That is why a step-free class can be late where one person would not. A teacher, or one person on a route sheet, rides once.',
        'People keep right, so groups going opposite ways pass each other. A group waits while the cell ahead of it in its lane is taken, for as long as that takes. A left turn across oncoming walkers waits for a gap in them, but for no more than ' + seconds(CROSSING_WAIT_MAX) + ' at one crossing; after that it turns as soon as the cell ahead is free.',
        'Travel time is walking time plus waiting time. Each second of waiting is charged to the cell or the flight of stairs the group was trying to enter, which is the estimated delay Hotspots gives for a place. A group waiting for an elevator is charged to the elevator, a place of its own in Hotspots, and the time it spends in the car is Riding, shown beside Walking and Waiting when some group rides.',
        'A teacher’s walk between rooms is timed with the corridors empty, and the screen says so.',
        'Crowd-aware routes try again with the waiting seen on the usual routes charged to each lane and each flight of stairs. A group that waited ' + WAIT_FROM + ' seconds or more may take a different way that is at most ' + DETOUR.seconds + ' seconds, or a quarter, longer; the other way is kept only when the transition’s total time falls. It is a what-if, and the usual routes stay the ones Checks use.',
      ],
    },
    {
      id: 'late',
      title: 'Late',
      uses: ['defaultPassingSeconds', 'checks.passingMarginSeconds'],
      sentences: [
        'The passing time comes from the bells: from the end of one ' + w.one + ' to the start of the next. Where the bells give no gap, because a time is missing or the next ' + w.one + ' starts no later than this one ends, the default passing time is used: ' + setting(s, defaults, (x) => x.defaultPassingSeconds, duration) + ', in Project › Settings.',
        'A group is late when its travel time is more than the passing time plus the passing margin: ' + setting(s, defaults, (x) => (x.checks ? x.checks.passingMarginSeconds : undefined), seconds) + ', under Checks in Project › Settings.',
        'A group held back has less of the passing time to walk in, so it can arrive late. Where a held-back group is late, the screens say how long after the bell it left.',
        'A teacher’s walk is late the same way, from its own walking time, and a walk with a free period between is never late. Groups late counts groups, not walks: a group late twice is one.',
        'A group still walking at ' + CAP_FACTOR + ' times the passing time, or after ' + duration(CAP_MINIMUM_SECONDS) + ' if that is longer, is stopped, reported as did not arrive, and counted as late.',
      ],
    },
  ];
}

function says(entry, w) {
  return typeof entry === 'function' ? entry(w) : entry;
}

export function helpModel(options) {
  const settings = (options && options.settings) || defaultSettings();
  const w = periodWords(settings);
  const rail = (options && options.sections) || [];
  const rows = (options && options.shortcuts) || [];
  const currentId = options && options.current;
  const sections = rail.map((section) => {
    const help = SECTION_HELP[section.id];
    return {
      id: section.id,
      name: section.name,
      key: section.key,
      purpose: help ? says(help.purpose, w) : NOTHING_WRITTEN,
      first: help ? says(help.first, w) : '',
      more: help ? says(help.more, w) : '',
      parts: help && help.parts ? help.parts.map((part) => says(part, w)) : [],
      here: section.id === currentId,
      written: Boolean(help),
    };
  });
  const groups = [];
  for (const row of rows) if (!groups.includes(row.group)) groups.push(row.group);
  return {
    current: sections.find((section) => section.here) || null,
    sections,
    keys: {
      guard: GUARD,
      rows: rows.slice(),
      groups: groups.map((group) => ({ group, says: Object.hasOwn(SHORTCUT_GROUPS, group) ? SHORTCUT_GROUPS[group] : NOTHING_WRITTEN, written: Object.hasOwn(SHORTCUT_GROUPS, group) })),
    },
    gestures: gestures(),
    words: words(settings),
    numbers: numbers(settings),
  };
}
