// main.js — boot, phase machine, HUD.
// DAY: walk the empty room, manage at the glowing stations, open the doors.
// NIGHT: the floor — patrons, tickets, your crew, and you.
// REPORT: box score, settle the books, tomorrow's ledger.

import * as THREE from "three";
import { NightEngine, hourName } from "./engine.js";
import { buildWorld, drawBroadcast, PASS_FOOD_SHELF, PASS_DRINK_SHELF, seats, currentLayout } from "./world.js";
import { cookSpot, crewHome, standPointsFor } from "./layout.js";
import { separate, Footfalls, PlayerSteps } from "./walk.js";
import { Patron, Server, itemMesh, personMesh } from "./patrons.js";
import { Player } from "./player.js";
import { DayPhase } from "./day.js";
import { DevPanel } from "./dev.js";
import * as C from "./campaign.js";
import * as LG from "./league.js";
import * as EV from "./events.js";
import * as STF from "./staff.js";
import { FloorMoment } from "./moments.js";
import * as audio from "./audio.js";
import { initTextures, textureStatus } from "./materials.js";
import { mountSaveBar } from "../../../assets/js/gvb-save.js";

const $ = s => document.querySelector(s);

// ---- renderer / scene ----
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const NIGHT_BG = new THREE.Color(0x0b0805), DAY_BG = new THREE.Color(0x232a33);
scene.background = DAY_BG.clone();
scene.fog = new THREE.Fog(0x0b0805, 12, 26);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 60);
scene.add(camera);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- world, campaign, phases ----
// The slot is the shared save system (assets/js/gvb-save.js). It owns the
// storage probe, so nothing here touches localStorage directly — see
// campaign.js's campaignSlot().
const slot = C.campaignSlot();
let campaign = slot.load() || C.newCampaign();
const save = () => slot.save(campaign);

// Textures: choose the tier once, before the first mat() call in buildWorld(),
// and keep the start overlay's line honest about how many of the 27 have
// landed. `?tex=1k` / `?tex=2k` forces a tier; tools/measure-load.mjs uses it.
const texTier = initTextures({
  renderer,
  override: new URLSearchParams(location.search).get("tex"),
  onProgress: st => {
    const el = $("#loadLine");
    if (!el) return;
    if (st.done) el.textContent = `Textures ${st.loaded - st.failed} / ${st.total} at ${st.tier}` + (st.failed ? ` — ${st.failed} missing, painted flat.` : " — ready.");
    else el.textContent = `Loading textures ${st.loaded} / ${st.total} at ${st.tier}…`;
  },
});

let { group: worldGroup, tvs, nightRig, dayRig } = buildWorld(scene, campaign.venue);

let phase = "day"; // day | night | report
let engine = null, patrons = [], patronsById = new Map(), servers = [], cookMeshes = [], passDisplays = new Map();
let broadcast = null, started = false, speed = 1;
let moment = null;        // the night's pending moment on the floor (moments.js), or null
let leavingMoments = [];  // ones answered, walking back out
let tonightAtOpen = null; // league.js's tonight() as it stood when the doors opened; the box score reads it

const player = new Player(camera, renderer.domElement, null);
const footfalls = new Footfalls();
const playerSteps = new PlayerSteps();
// the boss as walk.separate() sees them: a body that is there and is not moved
const bossBody = { get pos() { return player.pos; }, walking: false, fixed: true };
player.onInteract = () => {
  if (phase === "day") day.interact(player.pos);
  else if (phase === "night") {
    // a moment in reach comes before the taps, the pass and the regulars:
    // it is the one thing on the floor that is waiting on you
    if (moment && moment.near(player.pos) && engine && engine.moment && !day.panelOpen()) { openMomentPanel(); return; }
    const r = player.tryInteract(scene, patronsById);
    if (r && r.msg) flash(r.msg, r.good);
  }
};

// mountBar is a hoisted function declaration further down the file; DayPhase only
// calls it when the Tonight panel renders, long after both exist.
const day = new DayPhase(scene, () => campaign, { save, openDoors: beginNight, flash, onMove: rebuildVenue, closedNight, mountBar, resolveMoment, newRun: resetProgress });

/** The boss answers a moment: the panel's choice goes to the engine, the
 *  engine's events (the line, bodies leaving, a staffer walking) come back
 *  through handleEvents like any other, and the cursor goes back to the
 *  floor — still inside the click, so no extra click is needed. */
function resolveMoment(idx) {
  if (phase !== "night" || !engine || !engine.moment) return;
  handleEvents(engine.resolveMoment(idx));
  renderer.domElement.requestPointerLock();
}
/** The card's panel: title, body, one button per choice. The sim keeps
 *  running while it is up — the panel only freezes the boss (see the loop),
 *  which is the cost of the interruption. */
function openMomentPanel() {
  document.exitPointerLock();
  day.momentPanel(engine.moment.event, engine.view());
}

/** Put the camera on the room's own spawn point (layout.js `stations.spawn`),
 *  eye height 1.62 over the floor there — the literal (0, 1.62, 3.4) was the
 *  Corner Tap's, and a 28 m room's door is somewhere else. */
function spawnCamera() {
  const sp = standPointsFor(currentLayout()).spawn;
  camera.position.set(sp.x, sp.y + 1.62, sp.z);
}

function setLighting(night) {
  nightRig.visible = night; dayRig.visible = !night;
  scene.background.copy(night ? NIGHT_BG : DAY_BG);
}

/** Last night's settleSocial() report, kept across the box score so the next
 *  morning's ticker can say which way the End Zone moved. Null on a reload,
 *  where campaign.rivalLine() falls back to the standing line. */
let lastSocial = null;
/** The landlord's record from the last settlement, so the morning ticker can
 *  say what the box score said. Null on a reload — a strike count that survived
 *  a reload is read off the campaign instead, in enterDay(). */
let lastLease = null;
/** An eviction changes the room while the box score is up. The rebuild waits
 *  for Tomorrow's Ledger, because tearing the world down under a screen the
 *  player is still reading is how you get a black frame. */
let pendingRebuild = false;

/** Tear down the current room and build the new venue's — called right after
 *  a successful moveVenue(). Only ever fires during the day phase (moves
 *  happen at the Real Estate desk), so there's no active night sim/patrons
 *  to clean up here. */
function rebuildVenue() {
  scene.remove(worldGroup);
  const built = buildWorld(scene, campaign.venue);
  worldGroup = built.group; tvs = built.tvs; nightRig = built.nightRig; dayRig = built.dayRig;
  setLighting(false); // still day phase right after a move
  day.rebuildStations();
  spawnCamera();
}

/** A closed "moving in" night: bills land, no patrons, day counter advances.
 *  Stays in the day phase throughout — there's no night sim to run. */
function closedNight() {
  const books = C.settleDarkNight(campaign);
  lastSocial = books.social;
  save();
  const billed = Math.round(books.wages + books.rent + books.upgFees + books.account + books.walkin);
  tick(`Closed for the move. −$${billed} in bills, doors stay shut tonight.`, "b");
  const spoiled = Object.values(books.spoilage.byItem).reduce((a, b) => a + b, 0);
  if (spoiled) tick(books.spoilage.dated
    ? `${spoiled} serving${spoiled === 1 ? "" : "s"} went past the date while the doors stayed shut.`
    : `${spoiled} serving${spoiled === 1 ? "" : "s"} spoiled in the walk-in while the doors stayed shut.`, "b");
  if (campaign.darkNightsLeft === 0) tick(`Ready to open at ${C.venueDef(campaign).name} tomorrow.`, "hl");
  // A move can bankrupt you mid-move: bills land on a closed night and no
  // revenue does. The room can therefore change here, in the day phase, where
  // rebuilding it right away is safe.
  tickTerms();
  tickLease(books.lease);
  if (books.lease.evicted) {
    if (books.lease.evicted.to) rebuildVenue(); // nothing moved on the bottom rung
    refreshStartTag();
  }
  updateHUD();
}

/** Season terms' week of notice (#911): the rent or the wages move within
 *  seven nights. Read off the campaign, so a reload says it too; nothing
 *  month to month. */
function tickTerms() {
  const line = C.termsNoticeLine(campaign);
  if (line) tick(line, "hl");
}

/** The landlord's lines, in the ticker, from one settlement's record. Called
 *  from the day phase (a closed night) and from the morning after a played one,
 *  so it never writes into a ticker the night is about to clear. */
function tickLease(lease) {
  if (!lease) return;
  if (lease.warned) {
    tick(lease.left === 1
      ? `NOTICE ON THE DOOR: ${lease.strikes} nights in the red. One more and the lease is gone.`
      : `Notice from the landlord: ${lease.strikes} of ${C.LEASE_STRIKES} nights in the red.`, "b");
  }
  if (lease.cleared) tick("Back in the black. The landlord's notice comes off the door.", "g");
  const ev = lease.evicted;
  if (!ev) return;
  if (!ev.to) { tick(`EVICTED FROM ${ev.fromName.toUpperCase()}. There is no smaller room. The run is over.`, "b"); return; }
  tick(`Evicted from ${ev.fromName}. The keys to ${ev.toName} are what's left — debt settled against the deposit, $${Math.round(campaign.cash)} in the till.`, "b");
  if (ev.stripped.length) tick(`${ev.stripped.map(id => C.UPGRADES[id].name).join(", ")} came off the wall — no room for it here.`, "b");
  if (ev.lost.length) tick(`${ev.lost.join(", ")} won't be following you over.`, "b");
}

function enterDay() {
  phase = "day";
  audio.stopLoop("barBed", 1.2);
  audio.setMusic("musicDay"); // the bar band, crossfaded in from the night's TV bed (AU03)
  setLighting(false);
  day.setVisible(true);
  spawnCamera();
  player.clearCarry();
  const tn = C.tonight(campaign);
  broadcast = { gameNight: false, started: false, finished: false, flicker: 0, tick: 0, us: 0, them: 0, clockText: "",
    headline: dayHeadline(tn), standings: leagueTable(), week: tn.week, showStandings: false };
  $("#boxOverlay").style.display = "none";
  $("#ticker").innerHTML = "";
  tick(`Day ${campaign.day}, ${C.weekday(campaign)}. Quiet room, full to-do list.`, "hl");
  // the season's two turning points, on the morning each lands
  const L = campaign.league;
  if (tn.phase === "offseason" && tn.week === LG.SEASON_WEEKS && C.weekday(campaign) === "Mon" && L.champion) {
    const champ = LG.teamDef(L.champion);
    tick(champ.id === LG.MULES
      ? `THE MULES ARE MAFA CHAMPIONS. Season ${L.season} ends with a banner in Fairview.`
      : `The ${champ.short} take the MAFA title. Season ${L.season} is over; the league goes dark for two weeks.`, champ.id === LG.MULES ? "g" : "b");
  }
  if (tn.phase === "regular" && tn.week === 0 && C.weekday(campaign) === "Mon" && L.season > 1) {
    tick(`Fresh schedules on the corkboard — MAFA Season ${L.season} kicks off.`, "hl");
  }
  tick(tn.mules ? `${tn.label}. Stock the beer and staff up.` : `${tn.label}. A theme can still fill some stools.`, "");
  // one line about the bar across town, and never a panel: the End Zone is a
  // pressure on the door, not a screen you can go look at
  const drag = C.rivalLine(campaign, lastSocial ? lastSocial.dBuzz : 0);
  tick(drag, lastSocial && lastSocial.dBuzz >= 2 ? "b" : lastSocial && lastSocial.dBuzz <= -2 ? "g" : "");
  const inTonight = C.regularsIn(campaign);
  if (inTonight.length) tick(`${inTonight.map(r => r.name.split(" ")[0]).join(", ")} ${inTonight.length === 1 ? "is" : "are"} good for tonight.`, "g");
  // last, because it is the line that matters most on a morning that has one.
  // A reload has no record to print, so a standing notice is read off the
  // campaign's own strike count instead of being lost with lastLease.
  tickTerms();
  if (lastLease) tickLease(lastLease);
  else if (campaign.strikes > 0) tick(`Notice on the door: ${campaign.strikes} of ${C.LEASE_STRIKES} nights in the red.`, "b");
  lastLease = null;
  updateHUD();
}

/** What the screens say on a night the Mules are not playing. */
function dayHeadline(tn) {
  if (tn.games.length) return tn.label.replace(/ on the screens$/, "").toUpperCase() + " — MAFA TONIGHT";
  if (tn.phase === "offseason") return "MAFA OFF-SEASON — HIGHLIGHTS";
  return "MAFA TONIGHT — HIGHLIGHTS";
}
/** The standings as the TVs draw them: the league's order with the short names on. */
function leagueTable() {
  return LG.standings(campaign.league).map(r => ({ ...r, short: LG.teamDef(r.id).short }));
}

function beginNight() {
  phase = "night";
  setLighting(true);
  day.setVisible(false);
  const tn = C.tonight(campaign);
  tonightAtOpen = tn;
  engine = new NightEngine({
    crowdTarget: C.forecast(campaign),
    gameNight: C.isGameNight(campaign),
    // league.js says who is at home and what the Mules' form is worth, so the
    // result the room sees is drawn from the same odds the standings use
    home: tn.mules ? tn.home : undefined,
    winProb: C.mulesWinProb(campaign),
    hourLenSec: 45,
    // The physical room's own seat count, not the venue tier's — world.js fills
    // `seats` from the venue's layout.js description (every tier the Corner
    // Tap's 30 until Phase 2 authors the rest; see campaign.js's VENUES
    // comment), so this is the one true cap. Reading it straight from `seats`
    // (imported from world.js, already used below to reset occupancy) means the
    // engine's arrival gate can never drift from the room a player can see.
    seats: seats.length,
    stock: campaign.stock,        // shared — the night eats the shelves
    promo: C.promoDef(campaign).id,
    foodMult: C.roleMult(campaign, "cook"),
    drinkMult: C.roleMult(campaign, "bartender"),
    beerMult: C.beerMult(campaign),
    plateMult: C.plateMult(campaign),
    // who is in tonight, by the day's coin; each comes through the door as a
    // spawn of their own during hours 1-3, so the seat cap and the crowd
    // number keep agreeing with the room
    regulars: C.regularsIn(campaign),
    // the night's moments: a budget off the chaos roll, the books' view and
    // the picker over the save's cooldowns (campaign.js's nightMoments())
    moments: C.nightMoments(campaign),
  });
  player.engine = engine;
  seats.forEach(s => (s.taken = false));
  patrons = []; patronsById = new Map();
  // idle spots and the cook line come from the room's description (layout.js
  // crewHome()/cookSpot()), which validate() has checked are walkable and
  // reachable — the old literals were the Corner Tap's and put a cook inside
  // the Fieldhouse's prep counter
  const room = currentLayout();
  // who is on shift, at tonight's skill: the whole payroll with no rota
  const crewTonight = C.shiftCrew(campaign);
  const floorStaff = crewTonight.filter(s => s.role !== "cook");
  servers = floorStaff.map((s, i) => new Server(scene, engine, s.name.split(" ")[0], crewHome(room, i), s.speed * C.speedMult(campaign, s.role), s.role));
  cookMeshes = crewTonight.filter(s => s.role === "cook").map((s, i) => {
    const m = personMesh(0x8a6a42, true);
    const c = cookSpot(room, i);
    m.position.set(c.x, c.y, c.z);
    m.rotation.y = Math.PI;
    scene.add(m);
    return m;
  });
  // Warm these now, at the top of the night, rather than the first time
  // playSfx()/startLoop() builds their Audio element mid-event — the storm-out
  // clip in particular used to start fetching the moment a patron first gave up,
  // and be asked to play before it had buffered.
  audio.preload("footstepA", "footstepB", "footstepC", "footstepD", "footstepE", "footstepF", "stormOut", "stingerKickoff", "stingerFinal", "crowdGroan", "crowdCheer", "sizzle", "pour");
  passDisplays = new Map();
  broadcast = { gameNight: engine.gameNight, started: false, finished: false, win: null, us: 0, them: 0, clockText: "Q1 15:00", flicker: 0, tick: 0,
    usName: "MULES", themName: tn.opp ? tn.opp.short.toUpperCase() : "", home: tn.home,
    headline: dayHeadline(tn), standings: leagueTable(), week: tn.week, showStandings: false };
  $("#ticker").innerHTML = "";
  tick(`Doors open. ${engine.gameNight ? `${tn.label} — kickoff 7 PM.` : tn.games.length ? `${tn.label}.` : "No game — just the regulars and the jukebox."}`, "hl");
  const pd = C.promoDef(campaign);
  if (pd.id !== "none") tick(`Tonight's theme: ${pd.name}.`, "hl");
  // After the ticker is cleared for the night, not before it: these two lines
  // were written above the clear until #908 and no night ever showed them.
  const calledOut = C.duty(campaign).out;
  if (calledOut.length) tick(`${calledOut.map(n => n.split(" ")[0]).join(", ")} called out tonight. Burnt out.`, "b");
  if (!C.hasCook(campaign)) tick("No cook on shift — the kitchen's closed tonight.", "b");
  if (!C.hasBartender(campaign)) tick("No bartender — servers are covering the taps, badly.", "b");
  audio.startLoop("barBed");
  audio.setMusic("musicNight"); // the screens' broadcast bed, crossfaded from the day's band
  save();
  renderer.domElement.requestPointerLock(); // still inside the click gesture — no extra click needed
}

// ---- HUD ----
function flash(msg, good) {
  const el = $("#prompt-flash");
  el.textContent = msg;
  el.className = good ? "good" : "";
  el.style.opacity = 1;
  clearTimeout(flash.t);
  flash.t = setTimeout(() => (el.style.opacity = 0), 2200);
}
function tick(txt, cls) {
  const el = $("#ticker");
  const d = document.createElement("div");
  const stamp = phase === "night" && engine ? hourName(Math.min(7, engine.hour)) : "DAY";
  d.innerHTML = `<span class="t">[${stamp}]</span><span class="${cls || ""}">${txt}</span>`;
  el.appendChild(d);
  while (el.children.length > 7) el.removeChild(el.firstChild);
}

function updateHUD() {
  $("#hDay").textContent = `Day ${campaign.day} · ${C.weekday(campaign)}`;
  $("#hCash").textContent = "$" + Math.round(campaign.cash + (phase === "night" && engine ? engine.revenue + engine.tips + engine.eventNet : 0));
  $("#hCash").classList.toggle("hurt", campaign.cash < 0);
  // Reputation sits beside cash because it is the other running total: cash is
  // what tonight paid, this is what every night before it bought.
  $("#hRep").textContent = Math.round(campaign.rep);
  $("#hRep").classList.toggle("hurt", campaign.rep < 30);
  if (phase === "night" && engine) {
    $("#hHour").textContent = engine.done ? "CLOSE" : hourName(Math.min(7, engine.hour));
    $("#hCrowd").textContent = engine.inBar;
    const pct = Math.round(engine.mood * 100);
    $("#hMoodFill").style.width = pct + "%";
    $("#hMoodFill").style.background = pct >= 60 ? "var(--green)" : pct >= 40 ? "var(--amber)" : "var(--red)";
    $("#hMood").textContent = pct >= 80 ? "Electric" : pct >= 60 ? "Good" : pct >= 40 ? "Restless" : "Ugly";
    $("#prompt").textContent = day.panelOpen() ? ""
      : moment && engine.moment && moment.near(player.pos) ? `E — ${engine.moment.event.title}`
      : player.promptText(patronsById);
  } else {
    $("#hHour").textContent = "DAY";
    $("#hCrowd").textContent = "—";
    $("#hMoodFill").style.width = "0%";
    $("#hMood").textContent = "—";
    $("#prompt").textContent = (phase === "report" || day.panelOpen()) ? "" : day.prompt(player.pos);
  }
}

// ---- broadcast score theater (visual only; engine decides the winner) ----
function updateBroadcast(dt) {
  broadcast.flicker += dt * 30;
  broadcast.tick += dt;
  if (broadcast.started && !broadcast.finished && broadcast.tick > 1 && engine) {
    broadcast.tick = 0;
    const q = broadcast.q4 ? 4 : Math.min(3, 1 + Math.floor((engine.hour - 2) / 1.2));
    const clockMin = 15 - Math.floor(((engine.t / engine.hourLenSec) % 1.2) / 1.2 * 15);
    broadcast.clockText = `Q${q} ${String(Math.max(0, clockMin)).padStart(2, "0")}:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}`;
    if (Math.random() < 0.06) {
      const pts = Math.random() < 0.55 ? 7 : 3;
      if (Math.random() < 0.5) broadcast.us += pts; else broadcast.them += pts;
    }
  }
  // halftime: the first third of the hour after Q2 is the standings screen
  broadcast.showStandings = !!engine && broadcast.started && !broadcast.finished
    && engine.hour === 5 && (engine.t - 5 * engine.hourLenSec) < engine.hourLenSec / 3;
  // "Screen Goes Dark", left dark: the biggest screen is black for the night
  if (engine && engine.flags.tvBroken && tvs.length) {
    const [dead, ...rest] = tvs;
    dead.ctx.fillStyle = "#000"; dead.ctx.fillRect(0, 0, dead.canvas.width, dead.canvas.height); dead.tex.needsUpdate = true;
    drawBroadcast(rest, broadcast);
  } else drawBroadcast(tvs, broadcast);
}
function settleScore(win) {
  if (win && broadcast.us <= broadcast.them) broadcast.us = broadcast.them + (Math.random() < 0.5 ? 3 : 7);
  if (!win && broadcast.them <= broadcast.us) broadcast.them = broadcast.us + (Math.random() < 0.5 ? 3 : 7);
}

// ---- pass counter displays ----
function syncPassDisplays() {
  for (const tk of engine.tickets) {
    if (tk.state === "ready" && !passDisplays.has(tk.id)) {
      const m = itemMesh(tk.itemId);
      const shelf = tk.kind === "food" ? PASS_FOOD_SHELF : PASS_DRINK_SHELF;
      const n = [...passDisplays.values()].filter(x => x.userData.kind === tk.kind).length;
      m.position.set(shelf.x + (n % 4) * 0.38 - 0.57, shelf.y, shelf.z);
      m.userData.kind = tk.kind;
      scene.add(m);
      passDisplays.set(tk.id, m);
    } else if (tk.state !== "ready" && passDisplays.has(tk.id)) {
      scene.remove(passDisplays.get(tk.id));
      passDisplays.delete(tk.id);
    }
  }
}

// ---- night events from the engine ----
function handleEvents(evts) {
  for (const e of evts) {
    switch (e.type) {
      case "log": tick(e.txt, e.cls); break;
      case "spawn": {
        const p = new Patron(scene, engine, e.mulesFan, e.regular || null);
        patrons.push(p); patronsById.set(p.id, p);
        if (e.regular) tick(`${e.regular.name.split(" ")[0]}'s in. ${p.seat && p.seat.kind === "bar" ? "The usual stool." : "The bar's full — a table, then."}`, "g");
        break;
      }
      case "ready": audio.playSfx("ticketReady"); break;
      case "kickoff": broadcast.started = true; audio.playSfx("stingerKickoff"); break;
      case "fourthQuarter": broadcast.q4 = true; audio.playSwell(); break;
      case "final": {
        broadcast.finished = true; broadcast.win = e.win;
        settleScore(e.win);
        audio.playSfx("stingerFinal");
        // the room answers the whistle: a cheer on a Mules win, a groan on a loss
        audio.playSfx(e.win ? "crowdCheer" : "crowdGroan");
        if (e.win) for (const p of patrons) if (p.state !== "gone" && p.mulesFan) p.cheer = 2.5;
        break;
      }
      case "impatient": {
        const p = patronsById.get(e.ticket.patronId);
        if (p && p.state === "waiting") {
          p.stormOut(); // plays its own sound — see Patron.stormOut()
          tick("A table gave up waiting and walked. That stings.", "b");
        }
        break;
      }
      case "moment": {
        // the card arrives as a person at the door or a lit prop, marked;
        // the ticker's ⚠ line is the log event before this one
        if (moment) moment.remove();
        moment = new FloorMoment(scene, e.event, engine.view());
        audio.playSfx("orderDing");
        break;
      }
      case "momentClosed": {
        if (moment) { moment.close(); leavingMoments.push(moment); moment = null; }
        if (day.panelOpen() && day.momentOpen) day.closePanel();
        if (e.auto) tick(`${e.event.title} — nobody answered it; it ran its course.`, "b");
        break;
      }
      case "clearOut": {
        // bodies leave now, on the card's word: not walkouts (nobody was
        // stood up), not happy departures either — they just go
        const room = patrons.filter(p => ["settling", "deciding", "waiting", "consuming"].includes(p.state));
        for (let i = 0; i < e.n && room.length; i++) {
          const p = room.splice(Math.floor(Math.random() * room.length), 1)[0];
          if (p.bubbleMesh) { p.mesh.remove(p.bubbleMesh); p.bubbleMesh = null; }
          if (p.ticket) { engine.tickets.forEach(t => { if (t.patronId === p.id && (t.state === "prep" || t.state === "ready")) t.state = "dead"; }); p.ticket = null; }
          p.releaseSeat(); engine.depart(); p.state = "leaving";
        }
        break;
      }
      case "staffQuits": {
        // off the floor now: a server's body walks, a cook's or bartender's
        // side of the ticket slows to what the rest of the crew can do;
        // the books take them off the payroll at settlement
        const sv = servers.find(x => x.name === e.name.split(" ")[0]);
        if (sv) { sv.dropCarry(); scene.remove(sv.mesh); servers = servers.filter(x => x !== sv); }
        const rest = { ...campaign, staff: campaign.staff.filter(x => x.name !== e.name) };
        engine.foodMult = C.roleMult(rest, "cook");
        engine.drinkMult = C.roleMult(rest, "bartender");
        break;
      }
      case "lastCall": setTimeout(showBoxScore, 2500); break;
    }
  }
}

// ---- box score & settlement ----
function showBoxScore() {
  phase = "report";
  const s = engine.summary();
  const books = C.settleNight(campaign, s);
  lastSocial = books.social;
  lastLease = books.lease;
  // the room may have changed under the box score; enterDay() picks this up
  pendingRebuild = !!(books.lease.evicted && books.lease.evicted.to);
  save();
  const empt = patrons.filter(p => p.emptyShelves).length;
  const spoiled = Object.values(books.spoilage.byItem).reduce((a, b) => a + b, 0);
  $("#boxTitle").textContent = `Night ${campaign.day - 1} — Box Score`;
  $("#boxBody").innerHTML = `
    <div class="row"><span>Food & drink</span><span class="money">$${s.revenue}</span></div>
    <div class="row"><span>Tips</span><span class="money">$${s.tips.toFixed(2)}</span></div>
    <div class="row"><span>Wages</span><span class="bad">−$${books.wages}</span></div>
    <div class="row"><span>Rent</span><span class="bad">−$${books.rent}</span></div>
    ${books.promoCost ? `<div class="row"><span>Theme</span><span class="bad">−$${books.promoCost}</span></div>` : ""}
    ${books.upgFees ? `<div class="row"><span>Upgrade upkeep</span><span class="bad">−$${books.upgFees}</span></div>` : ""}
    ${books.account ? `<div class="row" id="boxAccount"><span>Supply account (weekly)</span><span class="bad">−$${books.account}</span></div>` : ""}
    ${books.walkin ? `<div class="row" id="boxWalkin"><span>Walk-in power</span><span class="bad">−$${books.walkin}</span></div>` : ""}
    <div class="row total"><span>Net</span><span class="${books.net >= 0 ? "good" : "bad"}">${books.net >= 0 ? "+" : "−"}$${Math.abs(books.net)}</span></div>
    <div class="row"><span>Cash</span><span class="${campaign.cash >= 0 ? "money" : "bad"}">$${Math.round(campaign.cash)}</span></div>
    <div class="sec">The Floor</div>
    <div class="row"><span>Orders served</span><span>${s.served}</span></div>
    <div class="row"><span>Run by the boss</span><span class="${s.bossServes ? "good" : ""}">${s.bossServes}</span></div>
    <div class="row"><span>Cooked/poured by hand</span><span class="${s.crafted ? "good" : ""}">${s.crafted}</span></div>
    <div class="row"><span>Walkouts</span><span class="${s.walkouts ? "bad" : ""}">${s.walkouts}${empt ? ` (${empt} found bare shelves)` : ""}</span></div>
    <div class="row"><span>Service rate</span><span class="${s.serviceRate >= 90 ? "good" : s.serviceRate >= 70 ? "warn" : "bad"}">${s.serviceRate}%</span></div>
    <div class="row" id="boxSpoiled"><span>${books.spoilage.dated ? "Past the date at close" : "Spoiled overnight"}</span><span class="${spoiled ? "bad" : ""}">${spoiled} serving${spoiled === 1 ? "" : "s"}${spoiled ? ` (~$${books.spoilage.value.toFixed(2)} wholesale)` : ""}</span></div>
    ${momentRows(books.moments, s.moments)}
    ${engine.gameNight ? `<div class="sec">The Game</div>
    <div class="row"><span>Final</span><span class="${s.game.win ? "good" : "bad"}">${gameLine(s.game.win)}</span></div>` : ""}
    ${socialRows(books.social)}
    ${crewRows(books.crew)}
    ${leaseRows(books.lease)}
    ${campaign.failed ? runSummaryRows() : ""}`;
  // The one screen in the game that offers to erase a campaign, and it only
  // offers it when the campaign is already over. The save bar's comment below
  // says why "start over" is off the other three mounts; a run that has failed
  // is the case that argument does not cover.
  $("#nextDayBtn").textContent = campaign.failed ? "Start a New Campaign" : "Tomorrow's Ledger";
  $("#boxOverlay").style.display = "flex";
  document.exitPointerLock();
}

/** The crew on the box score, once there is a rota: who had the night off,
 *  who did not show, who earned a level and who is gone. Nothing without one,
 *  and nothing on a night where none of that happened. */
function crewRows(crew) {
  if (!crew || !crew.rota) return "";
  const first = a => a.map(n => n.split(" ")[0]).join(", ");
  const rows = [];
  if (crew.off.length) rows.push(`<div class="row"><span>Night off</span><span>${first(crew.off)}</span></div>`);
  if (crew.out.length) rows.push(`<div class="row"><span>Called out</span><span class="bad">${first(crew.out)}</span></div>`);
  if (crew.leveled.length) rows.push(`<div class="row"><span>Earned a skill level (+$${STF.LEVEL_RAISE}/night)</span><span class="good">${first(crew.leveled)}</span></div>`);
  const walked = crew.quit.filter(n => !crew.poached.includes(n));
  if (walked.length) rows.push(`<div class="row"><span>Quit</span><span class="bad">${first(walked)}</span></div>`);
  if (crew.poached.length) rows.push(`<div class="row"><span>Gone to ${C.RIVAL.name}</span><span class="bad">${first(crew.poached)}</span></div>`);
  return rows.length ? `<div class="sec" id="boxCrew">The Crew</div>${rows.join("")}` : "";
}

/** The landlord on the box score: the notice, or the eviction and what it cost.
 *  Nothing at all on an ordinary night in the black, which is most of them. */
function leaseRows(lease) {
  if (!lease) return "";
  const rows = [];
  if (lease.warned) rows.push(`<div class="row"><span>Notice from the landlord</span><span class="bad">${lease.strikes} of ${C.LEASE_STRIKES} nights in the red — ${lease.left} more and the lease is gone</span></div>`);
  if (lease.cleared) rows.push(`<div class="row"><span>Back in the black</span><span class="good">the notice comes off the door</span></div>`);
  const ev = lease.evicted;
  if (ev) {
    rows.push(`<div class="row"><span>Evicted from</span><span class="bad">${ev.fromName}</span></div>`);
    rows.push(ev.to
      ? `<div class="row"><span>Down to</span><span>${ev.toName} — ${campaign.darkNightsLeft} closed night${campaign.darkNightsLeft === 1 ? "" : "s"} to move in</span></div>`
      : `<div class="row"><span>Nowhere left to go</span><span class="bad">there is no smaller room</span></div>`);
    if (ev.to) rows.push(`<div class="row"><span>Debt settled against the deposit</span><span class="money">$${Math.round(campaign.cash)}</span></div>`);
    if (ev.stripped.length) rows.push(`<div class="row"><span>Came off the wall</span><span class="bad">${ev.stripped.map(id => C.UPGRADES[id].name).join(", ")}</span></div>`);
    if (ev.lost.length) rows.push(`<div class="row"><span>Not following you over</span><span class="bad">${ev.lost.join(", ")}</span></div>`);
  }
  if (!rows.length) return "";
  return `<div class="sec">The Lease</div>${rows.join("")}`;
}

/** The run, once it is over: the four numbers the wishlist asked for, plus what
 *  the room was worth to the street when it closed. */
function runSummaryRows() {
  const r = C.runSummary(campaign);
  const rows = [
    ["Nights survived", `${r.nights}`],
    ["Best night", `$${Math.round(r.bestNight)}`],
    ["Lifetime net", `${r.lifetimeNet >= 0 ? "+" : "−"}$${Math.abs(Math.round(r.lifetimeNet))}`],
    ["Furthest you got", r.tier],
    ["Evictions", `${r.evictions}`],
    ["Reputation at the end", `${r.rep} / 100`],
    ["Regulars still on the board", `${r.regulars}`],
  ].map(x => `<div class="row"><span>${x[0]}</span><span>${x[1]}</span></div>`).join("");
  return `<div class="sec">The Run</div>${rows}`;
}
/** The night's moments on the box score: each card by name and the hour,
 *  what nobody answered, and what they cost or paid all told. */
function momentRows(mo, sm) {
  if (!mo || !sm || !sm.resolved.length) return "";
  const rows = sm.resolved.map(m => {
    const card = EV.eventDef(m.id);
    return `<div class="row"><span>${card ? card.title : m.id}<span class="hint"> · ${hourName(m.hour)}</span></span><span class="${m.auto ? "bad" : ""}">${m.auto ? "ran its course" : "answered"}</span></div>`;
  });
  if (mo.net) rows.push(`<div class="row"><span>Moments, in the till</span><span class="${mo.net > 0 ? "money" : "bad"}">${mo.net > 0 ? "+" : "−"}$${Math.abs(mo.net)}</span></div>`);
  if (mo.quit.length) rows.push(`<div class="row"><span>Walked mid-shift</span><span class="bad">${mo.quit.join(", ")}</span></div>`);
  if (mo.account) rows.push(`<div class="row"><span>Standing with the supply house</span><span class="bad">−$${Math.abs(mo.account)} of loyalty spend</span></div>`);
  if (mo.raised.length) rows.push(`<div class="row"><span>Raise, from tomorrow</span><span>${mo.raised.join(", ")}</span></div>`);
  return `<div class="sec">The Night's Moments</div>${rows.join("")}`;
}

/** The box score's half-dozen lines on people rather than money: which way your
 *  name moved and why, who was in, who got 86'd, who left and who was earned.
 *  The rival is not here on purpose — it gets one line in the morning ticker. */
function socialRows(so) {
  if (!so) return "";
  const arrow = so.dRep > 0 ? "good" : so.dRep < 0 ? "bad" : "";
  const rows = [`<div class="row"><span>Reputation</span><span class="${arrow}">${so.dRep >= 0 ? "+" : "−"}${Math.abs(so.dRep)} → ${so.rep}</span></div>`];
  if (so.showing.length) rows.push(`<div class="row"><span>Regulars in</span><span>${so.showing.join(", ")}</span></div>`);
  if (so.snubbed.length) rows.push(`<div class="row"><span>Came in for the usual, and you were out</span><span class="bad">${so.snubbed.join(", ")}</span></div>`);
  if (so.lost.length) rows.push(`<div class="row"><span>Stopped coming</span><span class="bad">${so.lost.join(", ")}</span></div>`);
  if (so.comped && so.comped.length) rows.push(`<div class="row"><span>First round on the house</span><span class="good">${so.comped.join(", ")}</span></div>`);
  if (so.gained) rows.push(`<div class="row"><span>${so.gained.returning ? "Came back" : "New regular"}</span><span class="good">${so.gained.name}</span></div>`);
  return `<div class="sec">The Room's People</div>${rows.join("")}`;
}

/** The box score's one line on the game: who, the score the screens showed,
 *  and what it meant if it was a bracket night. */
function gameLine(win) {
  const tn = tonightAtOpen;
  const opp = tn && tn.opp ? tn.opp.short : "them";
  const score = `${broadcast.us}–${broadcast.them}`;
  if (tn && tn.kind === "final") return win ? `MULES WIN THE MAFA TITLE, ${score} — nobody's going home` : `Mules fall in the final, ${score} — the room files out quiet`;
  if (tn && tn.kind === "semi") return win ? `Mules beat the ${opp} ${score} — on to the final` : `Mules drop the semi to the ${opp}, ${score} — season's over`;
  return win ? `Mules beat the ${opp} ${score} — the room erupted` : `Mules dropped it to the ${opp}, ${score}`;
}
$("#nextDayBtn").addEventListener("click", () => {
  audio.playSfx("uiClick");
  if (campaign.failed) { $("#boxOverlay").style.display = "none"; resetProgress(); return; }
  teardownNightMeshes();
  // an eviction moved you into a smaller room while this screen was up
  if (pendingRebuild) { pendingRebuild = false; rebuildVenue(); refreshStartTag(); }
  enterDay();
});

/** Clear out patron/server/cook meshes and null the night engine — shared by
 *  the normal Tomorrow's Ledger flow and a dev-menu reset triggered mid-night. */
function teardownNightMeshes() {
  for (const p of patrons) if (p.state !== "gone") scene.remove(p.mesh);
  for (const sv of servers) { sv.dropCarry(); scene.remove(sv.mesh); }
  for (const m of cookMeshes) scene.remove(m);
  for (const m of passDisplays.values()) scene.remove(m);
  if (moment) moment.remove();
  for (const m of leavingMoments) m.remove();
  moment = null; leavingMoments = [];
  patrons = []; servers = []; cookMeshes = []; passDisplays = new Map();
  engine = null; player.engine = null;
}

/** Swap in a different set of books — a wipe, or a save imported from a file.
 *  Either can arrive from any venue tier and any day, so the room gets rebuilt
 *  and the day restarted rather than assuming a Day 1 Corner Tap. */
function adoptCampaign(c) {
  teardownNightMeshes();
  campaign = c;
  applySound();
  save();
  rebuildVenue();
  refreshStartTag();
  enterDay();
}

/** Full wipe — shared by the start-screen wipe button and the dev menu's reset. */
function resetProgress() {
  const sound = campaign.sound; // a wipe starts the books over, not the speaker
  const fresh = slot.reset();
  fresh.sound = C.repairSound(sound);
  adoptCampaign(fresh);
  flash("Fresh books. Day 1.", true);
}

const dev = new DevPanel(() => campaign, {
  save, flash, rebuild: rebuildVenue, resetProgress,
  /**
   * Dev only: shove the sim clock to last call.
   *
   * A night is eight sim hours at 45 real seconds each — six minutes at 1×, and
   * the speed buttons can't be clicked while pointer lock owns the mouse. That
   * made the box score the most expensive screen in the game to look at, which is
   * a bad property for the screen that now hosts a save bar. This runs the real
   * closing path rather than faking it: the next engine.update() rolls the hour
   * past 8, which fires lastCall, which schedules showBoxScore().
   */
  skipToClose: () => {
    if (phase !== "night" || !engine) return false;
    engine.t = engine.hourLenSec * 8 - 0.001;
    return true;
  },
  /** Dev only: put a named card on the floor now, budget and cooldown be
   *  damned, so a moment can be looked at without waiting on the coin. */
  fireMoment: id => {
    const card = EV.eventDef(id);
    if (phase !== "night" || !engine || !card || engine.moment) return false;
    const out = engine.openMoment(card);
    if (!out.length) return false;
    handleEvents(out);
    return true;
  },
});

// ---- speed buttons ----
document.querySelectorAll("[data-speed]").forEach(b => b.addEventListener("click", () => {
  audio.playSfx("uiClick");
  speed = +b.dataset.speed;
  document.querySelectorAll("[data-speed]").forEach(x => x.classList.toggle("on", x === b));
}));

// ---- mute toggle ----
// setMuted()/isMuted() have been exported from audio.js with no caller since they
// were added; this is the whole job, in the one control cluster that's visible in
// every phase of the game.
function syncMuteBtn() {
  const b = $("#muteBtn");
  b.textContent = audio.isMuted() ? "🔇" : "🔊";
  b.classList.toggle("on", audio.isMuted());
  b.title = audio.isMuted() ? "Unmute" : "Mute";
  b.setAttribute("aria-pressed", audio.isMuted() ? "true" : "false");
  $("#volSlider").value = Math.round(audio.getMasterVolume() * 100);
}
// The mute and the volume live in the save (campaign.sound, AU02 #1095), so
// they go through the same storage probe and a reload keeps them.
function applySound() {
  campaign.sound = C.repairSound(campaign.sound);
  audio.setMuted(campaign.sound.muted);
  audio.setMasterVolume(campaign.sound.volume);
  syncMuteBtn();
}
function keepSound() {
  campaign.sound = { muted: audio.isMuted(), volume: Math.round(audio.getMasterVolume() * 100) / 100 };
  save();
}
$("#muteBtn").addEventListener("click", () => {
  audio.setMuted(!audio.isMuted());
  audio.playSfx("uiClick"); // silent while muting, audible confirmation on unmute
  syncMuteBtn();
  keepSound();
});
$("#volSlider").addEventListener("input", (e) => {
  audio.setMasterVolume(e.target.value / 100);
  if (audio.isMuted() && e.target.value > 0) audio.setMuted(false); // dragging the slider up is asking to hear it
  syncMuteBtn();
  keepSound();
});
$("#volSlider").addEventListener("change", () => audio.playSfx("uiClick")); // a click at the new level
applySound();

// ---- start overlay ----
/** The line under the title. Two fixes over the version that shipped:
 *
 *  It reads the venue off the campaign rather than naming the Corner Tap, since
 *  an imported save — or any campaign past its first move — can open at any tier.
 *
 *  And it treats any day past the first as a campaign in progress. Keying that
 *  off `stats.nights` alone was wrong: `settleDarkNight()` advances the day for
 *  each closed night of a venue move without counting a night played, so a player
 *  who moved to the Fieldhouse on day one came back to "Day 1 at The Fieldhouse"
 *  on day two. */
function refreshStartTag() {
  const where = C.venueDef(campaign).name;
  const inProgress = campaign.day > 1 || campaign.stats.nights > 0;
  // A failed run is not a campaign in progress, and the start screen is the one
  // place it can be found again after a reload.
  $("#startTag").textContent = campaign.failed
    ? `${campaign.stats.nights} nights, and the landlord took the keys. Wipe to start again.`
    : inProgress
      ? `Day ${campaign.day} at ${where} — the books remember.`
      : `Day 1 at ${where}`;
}
refreshStartTag();

/**
 * The shared save bar, mounted the same way everywhere it appears.
 *
 * Three places: the start overlay, the box score, and the Tonight panel's footer.
 * One function rather than three call sites because the thing that would go wrong
 * is drift — the same button doing slightly different work depending on which
 * screen you found it on. Every mount gets the same two buttons and the same
 * setState, so there is one export affordance in this game, shown in three places.
 *
 * "Start over" is left off all three. #wipeBtn on the start screen already erases
 * a campaign, and the other two mounts are screens the player passes through every
 * single night — a campaign-eraser on the box score is a footgun you'd walk past
 * a hundred times a playthrough. The dev menu's "Reset all progress" covers the
 * developer case.
 */
function mountBar(container) {
  return mountSaveBar(container, slot, {
    buttons: ["export", "import"],
    getState: () => campaign,
    setState: c => {
      // An import can arrive while the Tonight panel is open, and that panel's
      // rows describe the campaign that just got replaced. adoptCampaign() puts
      // the player back in the day phase, so leaving a stale panel on top of it
      // is the one way this lands wrong.
      if (day.panelOpen()) day.closePanel();
      adoptCampaign(c);
      tick(`Save loaded — day ${campaign.day} at ${C.venueDef(campaign).name}.`, "hl");
    },
  });
}
mountBar($("#saveBar"));
mountBar($("#boxSaveBar"));

$("#startBtn").addEventListener("click", () => {
  audio.resume(); // the gesture that lets the audio context run
  audio.playSfx("uiClick");
  $("#startOverlay").style.display = "none";
  started = true;
  renderer.domElement.requestPointerLock();
});
$("#wipeBtn").addEventListener("click", () => {
  audio.playSfx("uiClick");
  resetProgress();
});

// ---- loop ----
enterDay();

// For tools/browser-check.mjs only: the camera and the day phase, so a check
// can ask where the spawn and the six rings landed after a rebuild, and the
// two crowds, so it can ask whether anybody is standing in a table. Getters
// because both arrays are replaced on every night. Nothing in the game reads
// this.
window.__fq = {
  camera, day, player, scene, texTier,
  get patrons() { return patrons; }, get servers() { return servers; }, get patronsById() { return patronsById; },
  get textures() { return textureStatus(); },
  get campaign() { return campaign; }, get engine() { return engine; }, get broadcast() { return broadcast; },
  get moment() { return moment; }, get leavingMoments() { return leavingMoments; },
  resolveMoment, openMomentPanel, dev,
};
let last = performance.now();
let hudT = 0;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (started) {
    if (phase === "night" && engine) {
      const simDt = dt * speed;
      handleEvents(engine.update(simDt));
      for (const p of patrons) if (p.state !== "gone") p.update(simDt);
      for (const sv of servers) sv.update(simDt, patronsById);
      if (moment) moment.update(simDt);
      for (const m of leavingMoments) m.update(simDt);
      // everybody has stepped; now nobody stands in anybody (#900). List order
      // is the right of way in a doorway: guests, then the crew, and the boss
      // is somebody the room walks round.
      separate(currentLayout(), [...patrons, ...(moment ? [moment] : []), ...leavingMoments, ...servers, bossBody], simDt);
      leavingMoments = leavingMoments.filter(m => !m.gone);
      // the crowd's feet: walk.js decides which few are heard (TG-37)
      for (const f of footfalls.update([...patrons, ...(moment ? [moment] : []), ...leavingMoments, ...servers], player.pos, dt)) audio.playStep(f.vol, f.body);
      syncPassDisplays();
    } else if (phase === "day") {
      day.update(dt);
    }
    if (!day.panelOpen() && !dev.isOpen()) player.update(dt);
    // your own feet (AU28): timed by the ground your keys covered, so standing, a push and a teleport are silent
    // (the report screen covers the room, so nobody sees themselves walk there: no steps, though the keys still move the camera)
    const walkedNow = player.takeWalked();
    if (phase !== "report") for (const f of playerSteps.update(walkedNow)) audio.playStep(f.vol, "player");
    hudT += dt;
    if (hudT > 0.12) { hudT = 0; updateHUD(); updateBroadcast(0.12 * (phase === "night" ? speed : 1)); }
  }
  renderer.render(scene, camera);
});
