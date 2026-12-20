/* =========================================================
   CORNER & KETTLE — coffee shop sim
   ========================================================= */
// ui.js — the page. index.html loads this and nothing else.
//
// Builds one sim, hands it real frame deltas from requestAnimationFrame, and
// draws what it did: the topbar, the queue, the counter's stations, the
// day-end modal and the toasts, plus the save bar and boot. The station panel
// is stations.js and the Menu Board is chalkboard.js; both are handed what
// they need from here. None of the three owns a rule: every number the shop
// moves is moved by sim.js (see js/README.md for the map).

// Persistence lives in save.js, on top of the shared gvb-save module: file
// export/import, a memory fallback when the browser blocks storage, and a
// validator that refuses a corrupt blob instead of booting on it.
import { mountSaveBar } from "../../../assets/js/gvb-save.js";
import { buildCatalog, createCornerKettleSlot, toSaveData, applyToState } from "./save.js";
// The shop itself. content.js is the tables; sim.js is everything that
// happens to them, with no DOM in it, so test/smoke-sim.mjs can run a shift
// in Node with a seed.
import * as CONTENT from "./content.js";
import { createSim, freshState, freshDayStats } from "./sim.js";
import { makeSpriteSvg, orderIconsHtml, orderDescriptionHtml, customerLabel, orderWords, cupWords, plateWords, cupSvg, foodSvg, regularMoodEmoji, SHEET_URL } from "./draw.js";
import { createSound } from "./sound.js";
import { STATION_TAB_DEFS, createStations } from "./stations.js";
import { createChalkboard } from "./chalkboard.js";
import { createGuide, CUES } from "./guide.js";
import { patchRows } from "./patch.js";

const {
  MILKS, SYRUPS, TOPPINGS, BASE_COLORS, RECIPES, FOODS, PHASES, SHIFT_MS,
  EQUIPMENT_UPGRADES, AMBIANCE_UPGRADES, BUSINESS_UPGRADES, MARKETING_COST,
  DAILY_MODIFIERS, RANDOM_EVENTS, STARTING_UNLOCKS, BARISTA_NAMES, PRESET_MAX,
  META_UPGRADES, SHOP_LAYOUTS, PACES,
} = CONTENT;

/* ---------- STATE + SIM ---------- */
// `state` is one plain object the sim mutates, the page renders from and
// save.js reads.
const state = freshState(CONTENT);

// What the sim wants shown. Inside gameLoop() redraws are coalesced into one
// per frame; from anywhere else (a click, the debug hook) they happen at once.
let batching = false;
let pendingRender = null;
function notify(ev){
  if(ev.type==='toast'){ toast(ev.text); return; }
  if(ev.type==='shiftEnd'){ sound.dayEnd(); showDaySummary(ev.summary); return; }
  if(ev.type==='arrive'){ sound.doorBell(); return; }
  if(ev.type==='render'){
    if(batching){
      pendingRender = (ev.scope==='all' || pendingRender==='all') ? 'all' : 'queue';
    } else if(ev.scope==='all') renderAll();
    else renderQueue();
  }
}
const sim = createSim({ content: CONTENT, rng: Math.random, state, notify });

/* ---------- SAVE SLOT ---------- */
// The catalog is derived from the tables rather than written out again, so
// the ids repairSave() accepts cannot drift from the ids the game renders.
const CATALOG = buildCatalog({
  recipes: RECIPES.map(r=>r.id),
  foods: FOODS.map(f=>f.id),
  syrups: SYRUPS.map(s=>s.id),
  toppings: TOPPINGS.map(t=>t.id),
  milks: MILKS.map(m=>m.id),
  bases: Object.keys(BASE_COLORS),
  upgrades: [...EQUIPMENT_UPGRADES, ...AMBIANCE_UPGRADES, ...BUSINESS_UPGRADES].map(u=>u.id),
  modifiers: DAILY_MODIFIERS.filter(Boolean).map(m=>m.id),
  baristaNames: BARISTA_NAMES,
  starting: STARTING_UNLOCKS,
  shiftMs: SHIFT_MS,
  presetMax: PRESET_MAX,
  metaUpgrades: META_UPGRADES.map(m=>m.id),
  layouts: SHOP_LAYOUTS.map(l=>l.id),
  paces: PACES.map(p=>p.id),
});
const saveSlot = createCornerKettleSlot(CATALOG);
const SAVE_KEY = saveSlot.key;

// renderAll() used to write the save on every call: every station click,
// every serve and every barista step, a synchronous JSON.stringify and
// setItem each time. It marks the save dirty now, and a dirty save is written
// at most once every AUTOSAVE_MS (#346). The moments a reload must not lose
// are written at once: a serve, a purchase, the end of a shift and the start
// of the next, a preset, the mute switch, an import and New Game. What a
// close can lose is the last few seconds of the shift clock.
//
// Not gvb-save's autosave(), which is the same timer plus a flush on
// `pagehide`. That flush writes the page's copy over whatever storage holds at
// the moment the page goes away, and the old page never wrote on unload: a
// wipe or a hand-edited save followed by a reload (drive-save.mjs sections 7,
// 10 and 12, and anyone clearing site data) came back as the shop that was
// just thrown away, six checks red.
const AUTOSAVE_MS = 4000;
let saveTimer = null;
function markDirty(){
  if(saveTimer) return;
  saveTimer = setTimeout(()=>{ saveTimer = null; saveNow(); }, AUTOSAVE_MS);
}
function saveNow(){
  saveSlot.save(toSaveData(state));
}

/* ---------- UTIL ---------- */
function fmtMoney(n){return n.toFixed(0);}
function toast(msg){
  const el = document.createElement('div');
  el.className='toast';
  el.textContent = msg;
  document.getElementById('toastWrap').appendChild(el);
  setTimeout(()=>el.remove(), 2300);
}

const sound = createSound(() => state.muted);
// The first tap, click or key wakes the audio (rule 7 of the audio wishlist:
// nothing plays before a gesture, and the gesture calls resume()) and starts
// the café loop unless the shop is muted.
function unlockAudio(){
  sound.unlock();
  for(const ev of ['pointerdown','keydown','touchend']) document.removeEventListener(ev, unlockAudio, true);
}
for(const ev of ['pointerdown','keydown','touchend']) document.addEventListener(ev, unlockAudio, true);

/* ---------- RENDER: QUEUE ---------- */
// Markup for attributes: a regular's name or an order's words in a label.
const attr = s => String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');

// The queue is patched in place (#969), the way the Menu Board is: it used to
// be emptied and rebuilt on every redraw, and during a shift it redraws on
// every patience tick, so a customer the keyboard was on was a new element
// within a second. Each customer is a row keyed by their id, so the one the keyboard
// is on stays the same button while patience drains and others come and go.
// A customer taken to a station or gone is a row that goes, and the keyboard
// with it. One click handler on the row stands in for one per button.
function queueHtml(){
  return state.queue.slice(0,sim.queueMax()).map((c)=>{
    let cls = 'customer';
    if(c._servedAnim) cls+=' served';
    if(c.isRegular) cls += ' regular';
    const pct = Math.max(0, (c.patience/c.patienceMax))*100;
    const rec = c.isRegular ? state.regulars[c.regularName] : null;
    return `<button type="button" class="${cls}" data-row="c${attr(c.id)}" data-cust="${attr(c.id)}" aria-label="${attr(customerLabel(c))}" title="${attr(`Wants: ${orderWords(c)}`)}">
      ${c.isRegular ? `<div class="regularName">${c.regularName} ${rec ? regularMoodEmoji(rec.satisfaction) : ''}
        ${rec ? `<small>(${rec.visits} visit${rec.visits===1?'':'s'})</small>` : ''}</div>` : ''}
      <div class="bubble">${orderIconsHtml(c)}</div>
      ${makeSpriteSvg(c.sprite)}
      <div class="patience"><div class="patience-fill" style="width:${pct}%"></div></div>
    </button>`;
  }).join('');
}
function renderQueue(){
  patchRows(document.getElementById('queueRow'), queueHtml());
}
document.getElementById('queueRow').addEventListener('click', (e)=>{
  const b = e.target.closest('[data-cust]');
  if(!b) return;
  const c = state.queue.find(q=>String(q.id)===b.dataset.cust);
  if(c) tryAcceptCustomer(c.id);
});

/* ---------- SLOTS ---------- */
// The stations row is patched in place too (#969). A station is a row keyed by
// its number and the order on it, so its buttons stay the same elements while
// the cup is made up and a barista comes and goes; an order taken, released or
// served makes it a new row, and a button the keyboard was on goes with it.
// The barista line is always one node, a comment when nobody is on it, so the
// buttons after it keep their places. Clicks are read on the row.
function slotsHtml(){
  return state.slots.map((slot, idx)=>{
    const cls = 'slot' + (idx===state.focusedSlot? ' focused':'') + (!slot? ' empty':'') + (slot && slot.serving? ' serving':'');
    // Which station the keys go to is a border colour and a faint ring; the
    // corner mark in index.html and this say it without either (#916).
    const cur = idx===state.focusedSlot ? ' aria-current="true"' : '';
    if(!slot){
      return `<div class="${cls}" data-row="s${idx}" data-slot="${idx}"${cur}>Station ${idx+1}<br><small>tap a waiting customer</small></div>`;
    }
    const order = slot.customer;
    const worker = state.baristas.find(b=>b.targetSlot===idx);
    return `<div class="${cls}${worker ? ' baristaWorking' : ''}" data-row="s${idx}-c${attr(order.id)}" data-slot="${idx}"${cur}>
      ${worker ? `<div class="baristaChip">🧑‍🍳 ${worker.name} is on it…</div>` : '<!---->'}
      <button class="clearbtn" data-act="release" title="release order back to queue">release</button>
      <div class="ticket">${orderDescriptionHtml(order, sim.getOrderRequirements(order), slot)}</div>
      <div class="cupwrap">${ slot.food ? foodSvg(order.foodId, 64) : cupSvg(slot.cup) }</div>
      <div class="cupnote">${ slot.food ? plateWords(slot.foodPlated) : cupWords(slot.cup) }</div>
      <div class="slotbtnrow">
        <button class="discardbtn" data-act="dump" title="dump the cup and start over">🗑️ Dump</button>
        ${serveButtonHtml(slot)}
      </div>
    </div>`;
  }).join('');
}
function renderSlots(){
  patchRows(document.getElementById('slots'), slotsHtml());
}
document.getElementById('slots').addEventListener('click', (e)=>{
  const s = e.target.closest('[data-slot]');
  if(!s) return;
  const idx = Number(s.dataset.slot), act = e.target.closest('[data-act]');
  if(act && act.dataset.act==='release') releaseSlot(idx);
  else if(act && act.dataset.act==='dump') discardCup(idx);
  else if(act && act.dataset.act==='serve') serveSlot(idx);
  else { state.focusedSlot = idx; renderAll(); }
});

// The Serve button reads the ticket (#341). A complete cup says "Serve". A
// short one says "Serve 3/5", is styled as a warning and names what is missing,
// because partial credit is a designed mechanic and the only thing wrong with
// it was that the price of the click was invisible. A cup with nothing real in
// it is disabled, and says what it needs first, so it is never mute.
function serveButtonHtml(slot){
  const r = sim.serveReadiness(slot);
  const esc = s => s.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  let text = 'Serve', cls = 'servebtn', label;
  if(!r.canServe){
    label = `Nothing to serve yet. Still needs: ${r.missing.join(', ')}.`;
  } else if(r.complete){
    label = 'Serve this order. Every ticket line is done.';
  } else {
    text = `Serve ${r.done}/${r.total}`;
    cls += ' short';
    label = `Serve now for partial credit, ${r.done} of ${r.total} done. Still missing: ${r.missing.join(', ')}.`;
  }
  return `<button class="${cls}" data-act="serve" aria-keyshortcuts="s" aria-label="${esc(label)}" title="${esc(label)} Shortcut: S" ${r.canServe? '':'disabled'}>${text}</button>`;
}

/* ---------- ACCEPT / RELEASE / SERVE ---------- */
function tryAcceptCustomer(custId){
  const idx = sim.acceptCustomer(custId);
  if(idx===-1){ toast('All stations are busy!'); return; }
  if(idx===null) return;
  state.focusedSlot = idx;
  state.stationTab = state.slots[idx].food ? 'food' : 'base';
  renderAll();
}

function releaseSlot(idx){
  if(sim.releaseSlot(idx)) renderAll();
}

function discardCup(idx){
  if(!sim.discardCup(idx)) return;
  toast('Dumped it — starting fresh');
  renderAll();
}

// The money comes from scoreServe() in sim.js, which also marks the slot as
// serving and lets the clock clear it half a second later. This keeps the
// toast and the sound. The gate is checked here, not only by the button's
// `disabled`: the S key calls this directly and used to serve an empty cup the
// button refused.
function serveSlot(idx){
  const slot = state.slots[idx];
  if(!slot || !sim.serveReadiness(slot).canServe) return;
  const r = sim.scoreServe(slot);
  if(!r) return;
  let msg = r.happy? `Served! +${r.earned}` : `Served (not quite right) +${r.earned}`;
  const extras = [];
  if(r.comboBonus>0) extras.push(`+${r.comboBonus} combo bonus`);
  if(r.regularBonus>0) extras.push(`+${r.regularBonus} regular bonus`);
  const order = slot.customer;
  if(order.isCritic && r.happy) extras.push('critic loved it 🎩');
  if(order.isBirthday && r.happy) extras.push('birthday bonus 🎂');
  if(r.shieldUsed) extras.push('streak shield used 🛡️');
  if(extras.length) msg += ` (${extras.join(', ')})`;
  if(r.happy) msg += ' 🔥';
  toast(msg);
  sound.serve(r.happy);
  sound.coin();
  renderAll();
  saveNow();
}

/* ---------- THE CHALKBOARD'S PURCHASES ---------- */
// Everything a Menu Board button does. The rule is sim.purchase(); asking
// before a reopen, the toast, the save and the redraw are the page's. A
// refusal says why: the old doUnlock() said "Unlocked!" for anything it
// refused, including a purchase it could not afford (#344).
function buy(type, id, extra){
  // The reopen row opens the ledger instead of buying anything; the modal's
  // own layout buttons come back through here with a layout id, which is what
  // sim.purchase('prestige', layoutId) reopens into (Phase 7, #360). The
  // window.confirm this replaced said "most upgrades" and named nothing.
  if(type==='prestige' && id==null){ showReopenLedger(); return; }
  if(type==='prestige') closeReopenLedger();
  const r = sim.purchase(type, id, extra);
  if(r.ok){
    if(r.text) toast(r.text);
    saveNow();
  } else {
    toast(r.reason);
  }
  renderAll();
}

/* ---------- STATIONS AND CHALKBOARD ---------- */
const stations = createStations({ state, sim, toast, sound, renderAll, saveNow });
// The pace switch on the Menu Board. The rule and the words are the sim's; a
// refusal (the pace already on) is said and changes nothing.
function setPace(id){
  const r = sim.setPace(id);
  toast(r.ok ? r.text : r.reason);
  if(r.ok) saveNow();
}
const chalkboard = createChalkboard({ state, sim, buy, setPace });

// Both hands on the keys (Phase 8). Digits switch station tabs, `[` and `]`
// move the focused station, "s" serves it, and everything inside the current
// tab answers to a letter from stations.js's own map — which is read off the
// buttons it just rendered and printed in the legend under the tabs, so no
// binding here is a secret. Every one of these was already reachable by Tab;
// this makes a rush playable at the speed a rush wants.
//
// The two modal overlays return early: the day-end summary and, since Phase 7,
// the reopen ledger. A digit pressed over either used to switch a tab behind
// the modal, which drive-save.mjs section 14 now watches for.
function moveFocusedSlot(delta){
  const n = state.slots.length;
  if(n<2) return;
  state.focusedSlot = (state.focusedSlot + delta + n) % n;
  renderAll();
}

document.addEventListener('keydown', (e)=>{
  if(e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if(tag==='INPUT' || tag==='TEXTAREA') return;
  if(document.getElementById('modalOverlay').classList.contains('show')) return;
  if(document.getElementById('reopenOverlay').classList.contains('show')) return;
  const tabIdx = STATION_TAB_DEFS.findIndex((t,i)=> String(i+1)===e.key);
  if(tabIdx!==-1){
    stations.selectTab(STATION_TAB_DEFS[tabIdx].id);
    return;
  }
  if(e.key==='[' || e.key===']'){
    moveFocusedSlot(e.key===']' ? 1 : -1);
    return;
  }
  if(e.key==='s' || e.key==='S'){
    if(stations.currentSlot()) serveSlot(state.focusedSlot);
    return;
  }
  // Last, so a letter the panel claims can never shadow one of the above.
  if(stations.pressKey(e.key)) e.preventDefault();
});

/* ---------- DAY / SHIFT ---------- */
function renderClock(){
  const idx = sim.currentPhaseIndex();
  const phase = PHASES[idx];
  document.getElementById('phaseLabel').textContent = phase.name;
  const pct = Math.min(100, (state.shiftElapsed/SHIFT_MS)*100);
  document.getElementById('clockbar-fill').style.width = pct+'%';
  document.getElementById('skystrip').style.background = `linear-gradient(180deg, ${phase.sky[0]}, ${phase.sky[1]})`;
}

// The page's only clock. Real frame deltas go into sim.advance(), which pays
// them out in fixed steps; anything the sim wants drawn arrives through
// notify() and is coalesced into one redraw per frame here.
let lastTick = null;
function gameLoop(ts){
  if(lastTick===null) lastTick = ts;
  const dt = ts - lastTick;
  lastTick = ts;
  const wasRunning = state.shiftRunning;
  batching = true; pendingRender = null;
  sim.advance(dt);
  batching = false;
  if(pendingRender==='all') renderAll();
  else if(pendingRender==='queue') renderQueue();
  if(wasRunning) renderClock();
  requestAnimationFrame(gameLoop);
}

// The day-end modal. The numbers are the sim's; endShift() in sim.js banked
// the wages and stopped the clock before this was called.
function showDaySummary(ds){
  document.getElementById('modalTitle').textContent = `Day ${ds.day} Complete!`;
  document.getElementById('modalBody').innerHTML = `
    <div>You earned</div>
    <div class="bigmoney">$${fmtMoney(ds.money)}</div>
    <div class="daysummary">
      <div>☕ Drinks served: <b>${ds.drinksServed}</b></div>
      <div>🍪 Food served: <b>${ds.foodServed}</b></div>
      <div>🎯 Avg. order accuracy: <b>${ds.avgAccuracy}%</b></div>
      <div>💵 Tips earned: <b>$${fmtMoney(ds.totalTips)}</b></div>
      ${ds.wages>0 ? `<div>🧑‍🍳 Staff wages paid: <b>-$${fmtMoney(ds.wages)}</b></div>` : ''}
      <div>🔥 Best streak: <b>${ds.bestCombo}</b></div>
      ${ds.bestTip>0 ? `<div>💰 Biggest tip: <b>$${ds.bestTip}</b> (${ds.bestTipName})</div>` : ''}
      ${ds.worstMiss ? `<div>😬 Worst miss: <b>${ds.worstMiss.name}</b> (${Math.round(ds.worstMiss.ratio*100)}% right)</div>` : ''}
      <div>⭐ Reputation: <b>${Math.round(ds.reputation)}/100</b> (${ds.repDelta>=0?'+':''}${ds.repDelta} today)</div>
      ${ds.events.length ? `<div>🔔 Events today: <b>${ds.events.join(', ')}</b></div>` : ''}
      ${ds.newRegulars && ds.newRegulars.length ? `<div>🎉 New regulars: <b>${ds.newRegulars.join(', ')}</b></div>` : ''}
      ${ds.lostRegulars && ds.lostRegulars.length ? `<div>💔 Stopped coming: <b>${ds.lostRegulars.join(', ')}</b></div>` : ''}
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('show');
  saveNow();
}

/**
 * The reopen ledger: what a reopening keeps, loses and earns, and which
 * layout to open in. Every line is sim.reopenPreview()'s, so the page is not
 * deciding what a reopening costs — the same reason the chalkboard's prices
 * come from sim.canBuy() (#344).
 */
function showReopenLedger(){
  const p = sim.reopenPreview();
  if(!p.ok){ toast(p.reason); return; }
  document.getElementById('reopenTitle').textContent = `Reopen after day ${p.day}?`;
  const list = (title, items) => items.length
    ? `<div><h3>${title}</h3><ul>${items.map(x=>`<li>${x}</li>`).join('')}</ul></div>` : '';
  document.getElementById('reopenBody').innerHTML = `
    <div class="reopen-ledger">
      ${list('✅ Kept', p.kept)}
      ${list('🫘 Earned', p.earnedList)}
      ${list('❌ Lost', p.lost)}
    </div>
    <div class="daysummary"><div>Beans after reopening: <b>🫘 ${p.beansAfter}</b>
      (${p.beansHeld} held ${p.beansEarned>=0?'+':''} ${p.beansEarned} earned)</div></div>
    <div style="margin-top:14px;font-weight:700;">Open as…</div>
  `;
  const box = document.getElementById('reopenLayouts');
  box.innerHTML = p.layouts.map(l=>`
    <button data-layout="${l.id}" ${l.available?'':'disabled'}>
      ${l.name}<small>${l.available ? l.desc : `Opens at reopening ${l.minPrestige}`}</small>
    </button>`).join('');
  box.querySelectorAll('[data-layout]').forEach(b=>{
    if(b.disabled) return;
    b.onclick = ()=> buy('prestige', b.dataset.layout);
  });
  document.getElementById('reopenOverlay').classList.add('show');
}
function closeReopenLedger(){
  document.getElementById('reopenOverlay').classList.remove('show');
}
document.getElementById('reopenCancel').onclick = closeReopenLedger;

document.getElementById('modalBtn').onclick = ()=>{
  document.getElementById('modalOverlay').classList.remove('show');
  sim.startNextDay();
  renderAll();
  saveNow();
};

/* ---------- CHALKBOARD TOGGLE ---------- */
document.getElementById('chalkToggle').onclick = ()=>{
  const open = document.getElementById('chalkboard').classList.toggle('open');
  guide.update({ boardOpen: open });
  renderGuide();
};

/* ---------- FIRST-SHIFT GUIDE (#1042) ---------- */
// guide.js decides which cue is up from the shop's own state; this draws it.
// The strip is a real button and a sentence. Nothing here moves focus except
// the one case where the button the keyboard is on is the thing that goes.
function renderGuide(){
  const strip = document.getElementById('guideStrip');
  const cue = guide.cue();
  const wasOn = !strip.hidden;
  if(!cue){
    if(wasOn && document.activeElement === document.getElementById('guideSkip')){
      (document.querySelector('#queueRow .customer') || document.getElementById('chalkToggle')).focus();
    }
    strip.hidden = true;
    return;
  }
  strip.hidden = false;
  const text = document.getElementById('guideText');
  if(text.textContent !== cue.text) text.textContent = cue.text;
  document.getElementById('guideCount').textContent = `${guide.step + 1} of ${CUES.length}`;
}
const guide = createGuide({
  state, sim,
  onChange: ()=> renderGuide(),
  onDone: ()=> saveNow(),
});
document.getElementById('guideSkip').onclick = ()=>{ guide.skip(); };
document.getElementById('guideBtn').onclick = ()=>{
  document.getElementById('chalkboard').classList.remove('open');
  guide.restart();
  saveNow();
};

/* ---------- MUTE TOGGLE ---------- */
document.getElementById('muteToggle').onclick = ()=>{
  state.muted = !state.muted;
  document.getElementById('muteToggle').textContent = state.muted ? '🔇' : '🔊';
  sound.refresh();
  saveNow();
};

/* ---------- NEW GAME ---------- */
// This button has always been here, so the save bar mounts export/import only
// — two controls that erase the shop, side by side, is the footgun the
// `buttons` option exists to prevent.
document.getElementById('newGameBtn').onclick = ()=>{
  if(window.confirm('Start a new game? This clears all saved progress (day, money, unlocks).')){
    // The pace is how the player wants to be leaned on, not progress: a new
    // shop opens on the one that was on, and the toast names it. Set on the
    // data, before adoptSave() seats the first three customers.
    const fresh = saveSlot.reset();
    fresh.pace = state.pace;
    adoptSave(fresh);
    sim.rollDailyModifier();   // a fresh state carries no modifier; day one rolls one
    renderAll();
    saveNow();
    toast(`New shop, day one ☕ (${sim.currentPace().name})`);
  }
};

/* ---------- SAVE / LOAD ---------- */
// Nothing below touches localStorage. gvb-save probes it once and falls back
// to memory when the browser blocks it — and in a browser configured to block
// storage, *reading the property* throws, not just setItem, so guessing from
// inside a try/catch here was never going to be enough.
function loadState(){
  const data = saveSlot.load();
  if(!data) return false;
  applyToState(state, data);
  return true;
}

// Take up a state that arrived from somewhere other than boot — an imported
// file, or Start Over. The queue has to be rebuilt because applyToState()
// empties it, and the whole UI redrawn because an import can be from any day.
function adoptSave(data){
  applyToState(state, data);
  state.dayStats = freshDayStats();
  for(let i=0;i<3;i++) state.queue.push(sim.generateOrder());
  sim.resetClock();
  guide.rewind();
  renderAll();
  renderClock();
  saveNow();
}

/* ---------- MASTER RENDER ---------- */
function renderAll(){
  // The music follows the mute wherever it changed: the button, an import,
  // New Game. A no-op when nothing did.
  sound.refresh();
  document.getElementById('dayNum').textContent = state.day;
  document.getElementById('moneyLabel').textContent = fmtMoney(state.money);
  document.getElementById('comboLabel').textContent = state.combo;
  const shieldStat = document.getElementById('shieldStat');
  if(shieldStat){
    shieldStat.style.display = state.comboShields>0 ? 'flex' : 'none';
    document.getElementById('shieldLabel').textContent = state.comboShields;
  }
  const repLabel = document.getElementById('repLabel');
  if(repLabel) repLabel.textContent = sim.reputationStars();
  const dmBanner = document.getElementById('dailyModifierBanner');
  if(dmBanner){
    const dm = sim.getActiveDailyModifier();
    if(dm){ dmBanner.style.display='block'; dmBanner.textContent = `📅 ${dm.name}: ${dm.desc}`; }
    else dmBanner.style.display = 'none';
  }
  renderQueue();
  renderSlots();
  stations.renderStationsAll();
  chalkboard.render();
  guide.update();
  renderGuide();
  markDirty();
}

/* ---------- SAVE BAR ---------- */
// Mounted in the chalkboard rather than the end-of-day modal. v7 §9 left an
// item open because the Fourth Quarter's bar lives only on its start screen,
// so exporting mid-campaign means reloading the page; the chalkboard is one
// click away at any point in a shift, and the modal only exists once a day.
function mountBar(){
  mountSaveBar(document.getElementById('save-bar'), saveSlot, {
    buttons: ['export', 'import'],
    getState: () => toSaveData(state),
    setState: data => adoptSave(data),
    onMessage: text => toast(text),
  });
}

/* ---------- INIT ---------- */
// The cups and plates are frames of one picture, and an <image> that cannot
// load draws nothing and says nothing. So the page loads it once itself: a
// sheet that fails is a toast and a console error, and `sheet` on the debug
// hook, which drive-save.mjs reads. The shop still runs without it; every
// ticket is words as well.
let sheetState = 'loading';
function loadSheet(){
  const img = new Image();
  img.onload = () => { sheetState = 'loaded'; };
  img.onerror = () => {
    sheetState = 'failed';
    console.error(`corner-and-kettle: the cup and food sheet did not load (${SHEET_URL})`);
    toast('The cup pictures did not load. Reload to try again.');
  };
  img.src = SHEET_URL;
}

function init(){
  loadSheet();
  const hadSave = loadState();
  if(!hadSave){
    applyToState(state, saveSlot.fresh());
    sim.rollDailyModifier();
  } else if(!state.shiftRunning){
    // Saved between endShift() banking the day and "Start Next Shift" being
    // clicked. Today's stats aren't persisted, so there's no summary left to
    // show — advance straight to the next day instead of leaving the shop
    // paused with no way to proceed.
    sim.startNextDay();
  }
  const muteBtn = document.getElementById('muteToggle');
  if(muteBtn) muteBtn.textContent = state.muted ? '🔇' : '🔊';
  mountBar();
  for(let i=0;i<3;i++) state.queue.push(sim.generateOrder());
  renderAll();
  renderClock();
  saveNow();
  requestAnimationFrame(gameLoop);
}
init();

// Debug/test hook only — not used by the game UI itself. The last thing this
// module assigns, which is why drive-save.mjs waits on it as the signal that
// the module actually ran.
if(typeof window !== 'undefined'){
  window.__CK_DEBUG__ = {
    get state(){ return state; },
    get sheet(){ return sheetState; },
    doUnlock: buy, fireRandomEvent: sim.fireRandomEvent, generateOrder: sim.generateOrder,
    setPace, tryAcceptCustomer, orderIsComplete: sim.orderIsComplete, serveReadiness: sim.serveReadiness,
    autoAssistStep: sim.autoAssistStep, serveSlot, saveState: saveNow, loadState, adoptSave,
    // A redraw on demand. The chalkboard only re-renders when something the
    // game did changed; a test that sets state.day by hand to reach a row
    // gated on the day needs to ask for the repaint itself.
    renderAll,
    // The sound player itself, so drive-save.mjs section 21 can spy on which
    // cue an event fires (AU04).
    sound,
    // The Menu Board's rows as a fresh build writes them, which the page check
    // holds the patched board to (#968).
    chalkboardHtml: () => chalkboard.html(),
    // The queue's, the stations row's and the station tab bar's, the same way (#969).
    queueHtml, slotsHtml, stationTabsHtml: () => stations.tabsHtml(),
    // The open station's panel, key letters and all, the same way (#972).
    stationsHtml: () => stations.panelHtml(),
    queueMax: sim.queueMax,
    slot: saveSlot, catalog: CATALOG, sim, guide,
    MARKETING_COST, SAVE_KEY, RANDOM_EVENTS, DAILY_MODIFIERS,
  };
}
