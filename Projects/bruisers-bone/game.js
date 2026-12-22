/* =====================================================================
   BRUISER'S BONE HUNT: a point-and-click mystery hidden in the tracker.
   Starts from Bruiser's speech bubble (or click the logo once).
   The schedule tracker keeps working normally the whole time.
   ===================================================================== */
(() => {
const GM_KEY = "mhms-bruiser-hunt-v1";
const LOGO = document.querySelector(".logo").src;
const blank = () => ({v:1, started:false, done:false, flags:{}, items:[], seen:{}, herrings:{}, squirrels:{}, snoozed:"", last:"west", mute:false});
let S = (() => { try{ const s = JSON.parse(localStorage.getItem(GM_KEY) || "null"); if(s && s.v === 1) return Object.assign(blank(), s); }catch(e){} return blank(); })();
const saveG = () => { try{ localStorage.setItem(GM_KEY, JSON.stringify(S)); }catch(e){} };
const cnt = o => Object.keys(o).length;
const has = id => S.items.includes(id);
const give = id => { if(!has(id)){ S.items.push(id); saveG(); hud(); } };
const take = id => { S.items = S.items.filter(x => x !== id); saveG(); hud(); };
const F = S.flags;
const flag = k => { S.flags[k] = 1; saveG(); };
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pick = a => a[Math.floor(Math.random() * a.length)];
const todayIso = () => ymd(new Date());

/* ---------- sound (tiny, synthesized) ---------- */
let AC = null;
function ac(){ if(S.mute) return null; try{ AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if(AC.state === "suspended") AC.resume(); return AC; }catch(e){ return null; } }
function tone(f, dur = .35, type = "sine", vol = .15, when = 0){
  const a = ac(); if(!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + when;
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
const SND = window.BBSound;
const cues = [];                       // what was actually played, newest last (capped); the tests read it
const bufCache = new Map();
const playing = new Set();             // fanfare and bed sources, so mute can stop them
function cue(name, arg){ cues.push([name, arg]); if(cues.length > 80) cues.shift(); }
function buf(a, key, make){
  const k = key + "@" + a.sampleRate; let b = bufCache.get(k);
  if(!b){ const d = make(a.sampleRate); if(!d) return null; b = a.createBuffer(1, d.length, a.sampleRate); b.getChannelData(0).set(d); bufCache.set(k, b); }
  return b;
}
function playBuf(a, b, when = 0, loop = false, gainNode = null){
  const src = a.createBufferSource(); src.buffer = b; src.loop = loop;
  src.connect(gainNode || a.destination); src.start(a.currentTime + when);
  playing.add(src); src.onended = () => playing.delete(src);
  return src;
}
function stopSounds(){ playing.forEach(s => { try{ s.stop(); }catch(e){} }); playing.clear(); }
// The bark: two saw sweeps through a 1.8 kHz low-pass with a sine body, peak near bell and blip (sound.js).
function bark(){
  const a = ac(); if(!a || !SND) return;
  const b = buf(a, "bark", SND.renderBark); if(!b) return;
  playBuf(a, b); cue("bark");
}
// Talk blips: one per few typed characters, by speaker (table in sound.js); narration has none.
let lastBlip = 0;
function talk(who, text, prev, now){
  if(!SND || !SND.TALK[who]) return;
  const st = SND.talkStep(text, prev, now); if(st < 0) return;
  const a = ac(); if(!a) return;
  if(performance.now() - lastBlip < 40) return;
  const b = buf(a, "talk-" + who + "-" + st, r => SND.renderTalk(who, st, r)); if(!b) return;
  lastBlip = performance.now(); playBuf(a, b); cue("talk", who);
}
// The found-it fanfare: 8 bars, clarinet, tuba and woodblock, a beat after the bark.
function fanfare(){
  const a = ac(); if(!a || !SND) return;
  const b = buf(a, "fanfare", SND.renderFanfare); if(!b) return;
  playBuf(a, b, 0.5); cue("fanfare");
}
// The hallway bed: a hum and a clock at -40 dBFS in the two hallways, only after a gesture, only while the
// tab is visible and the sound is on.
let gesture = false, bed = null;
function wantBed(){ return gesture && !S.mute && !document.hidden && gmOpen() && (cur === "west" || cur === "east"); }
function syncBed(){
  if(wantBed()){
    if(bed) return;
    const a = ac(); if(!a || !SND) return;
    const b = buf(a, "bed", SND.renderBed); if(!b) return;
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.linearRampToValueAtTime(1, a.currentTime + 0.6); g.connect(a.destination);
    bed = {g, src: playBuf(a, b, 0, true, g)}; cue("bed", "on");
  } else if(bed){
    const x = bed; bed = null;
    try{ x.g.gain.cancelScheduledValues(0); x.g.gain.setValueAtTime(x.g.gain.value, AC.currentTime); x.g.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 0.25); x.src.stop(AC.currentTime + 0.3); }catch(e){}
    playing.delete(x.src); cue("bed", "off");
  }
}
const onGesture = () => { gesture = true; ["pointerdown","keydown","touchstart"].forEach(t => document.removeEventListener(t, onGesture, true)); syncBed(); };
["pointerdown","keydown","touchstart"].forEach(t => document.addEventListener(t, onGesture, true));
document.addEventListener("visibilitychange", syncBed);
function howl(){ const a = ac(); if(!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = "triangle"; o.frequency.setValueAtTime(300, t); o.frequency.linearRampToValueAtTime(620, t + .6); o.frequency.linearRampToValueAtTime(480, t + 1.6);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .1); g.gain.exponentialRampToValueAtTime(.0001, t + 1.8);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1.9); }
function bell(){ for(let i = 0; i < 10; i++) tone(i % 2 ? 1180 : 1320, .11, "square", .05, i * .085); }
function blip(){ tone(880, .08, "square", .04); }

/* ---------- cast ---------- */
const WHO = {
  bruiser:{n:"Bruiser", img:LOGO, c:"#fcf4e2"},
  dottie:{n:"Ms. Dottie", img:"img/people/dottie.webp", photo:true, c:"#fde2c8"},
  gus:{n:"Gus", img:"img/people/gus.webp", photo:true, c:"#d9e2ec"},
  pruitt:{n:"Mrs. Pruitt", img:"img/people/pruitt.webp", photo:true, c:"#f3dfe8"},
  hollis:{n:"Mr. Hollis", img:"img/people/hollis.webp", photo:true, c:"#e7e0f5"},
  vega:{n:"Ms. Vega", img:"img/people/vega.webp", photo:true, c:"#ffe9b8"},
  rizzo:{n:"Coach Rizzo", img:"img/people/rizzo.webp", photo:true, c:"#ffd6d1"},
  kay:{n:"Nurse Kay", img:"img/people/kay.webp", photo:true, c:"#dff3f0"},
  pell:{n:"Dr. Pell", img:"img/people/pell.webp", photo:true, c:"#e1f0ff"},
  squirrel:{n:"A Squirrel", img:"img/people/squirrel.webp", photo:true, c:"#f1e0c8"},
  nutz:{n:"NUTZ4BONEZ", img:"img/people/nutz.webp", photo:true, c:"#ffd27a"},
  principal:{n:"The Principal (voicemail)", e:"📞", c:"#e8e8e8"},
  pa:{n:"PA System", e:"📢", c:"#e8e8e8"},
  "":{n:""}
};
const ITEMS = {
  ticket:{e:"🎟️", img:"img/items/ticket.webp", n:"Claim ticket #314", d:[["bruiser","Claim ticket number 314. Gus gave it to us. Mrs. Pruitt in the Main Office won’t hand over a single mitten without one."]]},
  note:{e:"📝", img:"img/items/note.webp", n:"Squirrel note", d:[["","A tiny note in acorn ink: “TY 4 the snack. — NUTZ4BONEZ. See SquirrelNet 4 details.”"],["bruiser","Mrs. Pruitt said the Library computer can get on SquirrelNet. The Library is in the West Hall."]]},
  ladle:{e:"🥄", img:"img/items/ladle.webp", n:"Ms. Dottie’s ladle", d:[["bruiser","This is Ms. Dottie’s missing ladle. She’s in the Cafeteria. She’ll be SO happy. Happy lunch ladies give extra pudding."]]},
  pudding:{e:"🍮", img:"img/items/pudding.webp", n:"Pudding cup", d:[["bruiser","A pudding cup. I’m not supposed to have pudding. I’m going to hold it and think about it."]]},
  acorn:{e:"🌰", img:"img/items/acorn.webp", n:"Peace acorn", d:[["bruiser","The squirrels gave us a peace acorn. I don’t trust it. But I respect it."]]},
  bone:{e:"🦴", img:"img/items/bone.webp", n:"THE BONE", d:[["bruiser","My bone. Long. Beautiful. Smells like victory. I will never let it out of my sight again."],["bruiser","...Unless there’s pudding."]]}
};

/* ---------- JRPG dialogue box ---------- */
const dlgEl = document.createElement("div");
dlgEl.className = "gm-dlg"; dlgEl.setAttribute("role","dialog"); dlgEl.setAttribute("aria-label","Dialogue");
dlgEl.innerHTML = `<div class="gm-por" aria-hidden="true"></div><div class="gm-body"><div class="gm-name"></div><div class="gm-text" aria-live="polite"></div><div class="gm-choices"></div></div><div class="gm-more" aria-hidden="true">▼</div><button type="button" class="gm-skip" aria-label="Skip dialogue">Skip ⏭</button>`;
document.body.appendChild(dlgEl);
let talking = false;
function say(lines){
  if(!lines || !lines.length) return Promise.resolve();
  return new Promise(res => {
    talking = true; document.body.classList.add("gm-talking");
    const por = dlgEl.querySelector(".gm-por"), nm = dlgEl.querySelector(".gm-name"), tx = dlgEl.querySelector(".gm-text"), ch = dlgEl.querySelector(".gm-choices");
    let k = 0, timer = null, full = "", shown = 0, waiting = false, result;
    function show(){
      if(k >= lines.length) return close();
      const L = lines[k];
      const who = Array.isArray(L) ? L[0] : (L.who || ""), text = Array.isArray(L) ? L[1] : (L.text || "");
      const W = WHO[who] || WHO[""];
      dlgEl.classList.toggle("narr", !W.n);
      dlgEl.classList.remove("more");
      por.style.background = W.c || "";
      por.innerHTML = W.img ? `<img alt="" src="${W.img}">` : (W.e || "");
      por.classList.toggle("photo", !!W.photo);
      nm.textContent = W.n; ch.innerHTML = ""; full = text; shown = 0; tx.textContent = "";
      clearInterval(timer);
      if(reduce()) return done();
      timer = setInterval(() => { const was = shown; shown += 2; tx.textContent = full.slice(0, shown); talk(who, full, was, Math.min(shown, full.length)); if(shown >= full.length) done(); }, 20);
    }
    function done(){
      clearInterval(timer); timer = null; tx.textContent = full;
      const L = lines[k];
      if(L && L.choice){
        waiting = true;
        ch.innerHTML = L.choice.map((c, i) => `<button type="button" data-c="${i}">${esc(c[0])}</button>`).join("");
        ch.querySelector("button").focus();
      } else dlgEl.classList.add("more");
    }
    function adv(){ if(timer){ done(); return; } if(waiting) return; k++; show(); }
    function onClick(e){
      if(e.target.closest(".gm-skip")){ if(!lines.some(l => l.choice)){ k = lines.length; show(); } else { while(k < lines.length && !lines[k].choice) k++; show(); } return; }
      const b = e.target.closest("[data-c]");
      if(b){ result = lines[k].choice[+b.dataset.c][1]; waiting = false; k++; show(); return; }
      adv();
    }
    function onKey(e){
      if(e.key === " " || e.key === "Enter"){ if(waiting) return; e.preventDefault(); e.stopPropagation(); adv(); }
      else if(e.key === "Escape"){ e.stopPropagation(); }
    }
    function close(){
      clearInterval(timer);
      dlgEl.classList.remove("show","more");
      dlgEl.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey, true);
      talking = false; document.body.classList.remove("gm-talking");
      res(result);
    }
    dlgEl.addEventListener("click", onClick); document.addEventListener("keydown", onKey, true);
    dlgEl.classList.add("show"); show();
  });
}

/* ---------- speech bubble beside the logo ---------- */
const bub = document.createElement("div"); bub.className = "gm-bubble"; bub.setAttribute("role","status");
document.body.appendChild(bub);
let bubTimer;
function bubble(html, buttons = [], ms = 10000){
  if(gmOpen()) { chip(html.replace(/<[^>]+>/g, "")); return; }
  const r = document.querySelector(".logo").getBoundingClientRect();
  bub.style.left = Math.max(8, Math.min(innerWidth - 320, r.right + 16)) + "px";
  bub.style.top = Math.max(8, r.top) + "px";
  bub.innerHTML = `<div>${html}</div>` + (buttons.length ? `<div class="gm-bbtns">${buttons.map((b, i) => `<button type="button" data-b="${i}">${esc(b[0])}</button>`).join("")}</div>` : "");
  bub.onclick = e => { const b = e.target.closest("[data-b]"); if(b){ hideBubble(); buttons[+b.dataset.b][1](e); } };
  bub.classList.add("show");
  clearTimeout(bubTimer); if(ms) bubTimer = setTimeout(hideBubble, ms);
}
function hideBubble(){ bub.classList.remove("show"); }

/* ---------- the overlay world ---------- */
const gm = document.createElement("div"); gm.id = "gm";
gm.innerHTML = `<div class="gm-hud" role="toolbar" aria-label="Bone hunt controls">
  <img alt="" src="${LOGO}"><b class="gm-full">Bruiser’s Bone Hunt</b><span class="gm-where gm-full" id="gmWhere"></span>
  <span class="gm-sp gm-full"></span><span class="gm-stats gm-full" id="gmStats"></span><span class="gm-inv gm-full" id="gmInv"></span>
  <button type="button" class="gm-hb gold" data-hud="sniff" title="Ask Bruiser what to do next">👃 Sniff</button>
  <button type="button" class="gm-hb" data-hud="back" title="Go back">← Back</button>
  <button type="button" class="gm-hb" data-hud="hall" title="Go to the hallway">🏫 Halls</button>
  <button type="button" class="gm-hb gm-full" data-hud="mute" title="Sound on or off">🔊</button>
  <button type="button" class="gm-hb" data-hud="exit" title="Return to the schedule">✕ Schedule</button>
</div><div class="gm-view" id="gmView"></div><div class="gm-chip" id="gmChip" role="status"></div>`;
document.body.appendChild(gm);
const view = gm.querySelector("#gmView");
const gmOpen = () => gm.classList.contains("open");
let hist = [], cur = null, chipTimer;
function chip(msg){ const c = gm.querySelector("#gmChip"); c.textContent = msg; c.classList.add("show"); clearTimeout(chipTimer); chipTimer = setTimeout(() => c.classList.remove("show"), 2600); }

const D = (x, y, w, h, style, html = "") => [x, y, w, h, style, html];
/* ---------- photo rooms (Blender renders; see art.js) ---------- */
const ARTKEY = {
  west:[["main office","door_office"],["cafeteria","door_cafeteria"],["library","door_library"],["gymnasium","door_gym"],["trophy","trophy"],["bulletin","bulletin"],["fountain","fountain"],["east hall","to_east"]],
  east:[["west hall","to_west"],["lounge","door_lounge"],["art room","door_art"],["music","door_music"],["science","door_science"],["nurse","door_nurse"],["boiler","door_boiler"],["fire alarm","fire_alarm"],["wet floor","wet_floor"],["trash","trash"],["lockers","lockers"]],
  cafeteria:[["dottie","dottie"],["menu","menu"],["window sill","squirrel_caf"],["vending","vending"],["trash","trash"],["tray","tray"],["milk","milk"],["back to","exit_west"]],
  boiler:[["gus","gus"],["the boiler","boiler"],["shiny","ladle"],["mop","mop_bucket"],["do not open","door_dno"],["stairs","stairs"]],
  office:[["pruitt","pruitt"],["lost & found","lostfound"],["paperclip","paperclip"],["the phone","phone"],["sign-in","signin"],["principal","door_principal"],["back to","exit_west"]],
  principal:[["pa system","pa"],["phone","phone_p"],["fish","fish_tank"],["mug","mug"],["chair","big_chair"],["back to","exit_office"]],
  lounge:[["coffee pot","coffee"],["donut","donuts"],["notes on the fridge","fridge_notes"],["top of the fridge","squirrel_lounge"],["copier","copier"],["mailboxes","mailboxes"],["bulletin","lounge_board"],["laptop","laptop"],["couch","couch"],["back to","exit_east"]],
  library:[["hollis","hollis"],["computer","computer"],["bookshelf","bookshelf"],["bones","bones_book"],["top shelf","squirrel_lib"],["globe","globe"],["catalog","catalog"],["back to","exit_west"]],
  art:[["vega","vega"],["easel","easel"],["bone on the table","clay_bone"],["squirrel","squirrel_art"],["palette","palette"],["scissors","scissors"],["back to","exit_east"]],
  music:[["piano","piano"],["trumpet case","squirrel_music"],["trumpet","trumpet"],["drum","drums"],["sheet music","sheet_music"],["metronome","metronome"],["back to","exit_east"]],
  gym:[["rizzo","rizzo"],["scoreboard","scoreboard"],["hoop","hoop"],["rope","rope"],["rafters","squirrel_gym"],["foam","foam_ball"],["back to","exit_west"]],
  nurse:[["kay","kay"],["skeleton","skeleton"],["eye chart","eye_chart"],["ice pack","ice_pack"],["bandage","bandages"],["cot","cot"],["back to","exit_east"]],
  science:[["pell","pell"],["fossil","fossil"],["microscope","microscope"],["beaker","beaker"],["specimen","squirrel_sci"],["periodic","periodic"],["back to","exit_east"]],
  doghouse:[["the doghouse","doghouse"],["diary","diary"],["tennis","tennis"],["bowl","bowl"],["star","star"]],
  bellroom:[["bell button","bell_button"],["printout","printout"],["radio","radio"]]
};
const ART = window.ART || {};
function artKey(room, p){
  const t = ARTKEY[room]; if(!t || !ART[room]) return null;
  const lab = (p.label || "").toLowerCase();
  for(const [sub, key] of t) if(lab.includes(sub)) return ART[room].props[key] ? key : null;
  return null;
}
function photoRoomHTML(id, sc){
  const props = sc.props.map((p, i) => (!p.if || p.if()) ? photoPropHTML(id, p, i) : "").join("");
  return `<div class="gm-room gm-photo ${sc.cls || ""}" data-room="${id}">
    <img class="gm-bg" alt="" src="img/rooms/${id}.webp" draggable="false">
    ${props}${sc.dark ? `<div class="gm-torch"></div>` : ""}
    <div class="gm-line" aria-hidden="true">${esc(sc.title)}</div></div>`;
}
function photoPropHTML(id, p, i){
  if(p.squirrel && S.squirrels[p.squirrel]) return "";
  const key = artKey(id, p), lab = esc(p.label || "");
  if(!key){
    // exits and anything off-camera: a plain arrow button at the frame edge
    const left = (p.x ?? 50) < 50;
    return `<button type="button" class="gm-p gm-nav ${left ? "l" : "r"}" data-p="${i}" style="top:${p.y ?? 54}%" aria-label="${lab}"><span aria-hidden="true">${left ? "‹" : "›"}</span></button>`;
  }
  const [x, y, w, h] = ART[id].props[key];
  return `<button type="button" class="gm-p gm-cut" data-p="${i}" data-key="${key}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%" aria-label="${lab}"><img alt="" src="img/props/${id}-${key}.webp" draggable="false"></button>`;
}
/* Hit-test cut-outs by their alpha so overlapping boxes pick the prop actually under the pointer. */
const alphaCache = new Map();
function alphaAt(img, fx, fy){
  let c = alphaCache.get(img.src);
  if(!c){
    if(!img.complete || !img.naturalWidth) return 1;
    const cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const cx = cv.getContext("2d", {willReadFrequently:true}); cx.drawImage(img, 0, 0);
    try{ c = {cx, w:cv.width, h:cv.height}; cx.getImageData(0, 0, 1, 1); }catch(e){ c = {bad:true}; }
    alphaCache.set(img.src, c);
  }
  if(c.bad) return 1;
  const x = Math.min(c.w - 1, Math.max(0, Math.floor(fx * c.w))), y = Math.min(c.h - 1, Math.max(0, Math.floor(fy * c.h)));
  return c.cx.getImageData(x, y, 1, 1).data[3] / 255;
}
function pickCut(room, ev){
  let best = null, bestArea = Infinity;
  for(const b of room.querySelectorAll(".gm-cut")){
    const r = b.getBoundingClientRect();
    if(ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) continue;
    const a = alphaAt(b.firstElementChild, (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
    if(a < 0.3) continue;
    const area = r.width * r.height;
    if(area < bestArea){ best = b; bestArea = area; }
  }
  return best;
}
function roomHTML(sc){
  if(cur && ART[cur]) return photoRoomHTML(cur, sc);
  const h = sc.horizon ?? 64;
  const props = sc.props.map((p, i) => (!p.if || p.if()) ? propHTML(p, i) : "").join("");
  return `<div class="gm-room ${sc.cls || ""}" style="background:${sc.wall}">
    <div class="gm-floor" style="top:${h}%;background:${sc.floor}"></div>
    ${(sc.deco || []).map(d => `<div class="gm-deco" style="left:${d[0]}%;top:${d[1]}%;width:${d[2]}%;height:${d[3]}%;${d[4] || ""}">${d[5] || ""}</div>`).join("")}
    ${props}${sc.dark ? `<div class="gm-torch"></div>` : ""}
    <div class="gm-line" aria-hidden="true">${esc(sc.title)}</div></div>`;
}
function propHTML(p, i){
  if(p.squirrel && S.squirrels[p.squirrel]) return "";
  const lab = esc(p.label || "");
  if(p.door) return `<button type="button" class="gm-p gm-door ${p.cls || ""}" data-p="${i}" style="left:${p.x}%;top:${p.y ?? 41}%;${p.w ? `--w:${p.w};` : ""}" aria-label="${lab}"><span class="gm-plate">${esc(p.door)}</span><i class="gm-knob"></i></button>`;
  if(p.hot) return `<button type="button" class="gm-p gm-hot" data-p="${i}" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%" aria-label="${lab}"></button>`;
  return `<button type="button" class="gm-p ${p.cls || ""}" data-p="${i}" style="left:${p.x}%;top:${p.y}%;--s:${p.s || 6}" aria-label="${lab}">${p.e}</button>`;
}

function go(id, push = true){
  const sc = SCENES[id]; if(!sc) return;
  if(push && cur && cur !== id) hist.push(cur);
  cur = id;
  if(id !== "credits"){ S.last = id; }
  const fresh = !S.seen[id] && id !== "credits";
  if(fresh) S.seen[id] = 1;
  saveG();
  gm.className = "open" + (gm.classList.contains("reveal") ? " reveal" : "") + (sc.kind === "site" ? " site" : "") + " sc-" + id;
  view.innerHTML = sc.kind === "site" ? `<div class="gm-site gm-s-${id}">${sc.html()}</div>` : roomHTML(sc);
  const root = view.firstElementChild;
  root.classList.add("gm-in");
  view.scrollTop = 0;
  if(sc.dark){ root.addEventListener("pointermove", e => { const r = root.getBoundingClientRect(); root.style.setProperty("--mx", (e.clientX - r.left) + "px"); root.style.setProperty("--my", (e.clientY - r.top) + "px"); }); }
  sc.bind && sc.bind(root);
  hud(); syncBed();
  if(fresh && cnt(S.seen) > 1) chip(`🗺 New place found: ${sc.title} (${cnt(S.seen)}/${SCENE_TOTAL})`);
  if(sc.enter) setTimeout(() => { if(cur === id && !talking) sc.enter(fresh); }, 450);
}
function openGame(id, ev){
  hideBubble();
  const x = ev && ev.clientX != null ? ev.clientX : innerWidth / 2, y = ev && ev.clientY != null ? ev.clientY : 70;
  gm.style.setProperty("--cx", x + "px"); gm.style.setProperty("--cy", y + "px");
  gm.classList.add("open"); gm.classList.remove("reveal"); void gm.offsetWidth; gm.classList.add("reveal");
  setTimeout(() => gm.classList.remove("reveal"), 800);
  document.body.classList.add("gm-lock");
  hist = []; cur = null; go(id);
}
function closeGame(){
  gm.classList.remove("open","site"); document.body.classList.remove("gm-lock"); cur = null; hist = [];
  try{ speechSynthesis.cancel(); }catch(e){}
  syncBed();
  syncTracker();
}
function hud(){
  if(!cur) return;
  const sc = SCENES[cur];
  gm.querySelector("#gmWhere").textContent = sc ? "· " + sc.title : "";
  gm.querySelector("#gmStats").innerHTML =
    `<span title="Places discovered">🗺 ${cnt(S.seen)}/${SCENE_TOTAL}</span><span title="Red herrings found">🐟 ${cnt(S.herrings)}/${HERRING_TOTAL}</span><span title="Squirrels spotted">🐿️ ${cnt(S.squirrels)}/${SQ_TOTAL}</span>`;
  gm.querySelector("#gmInv").innerHTML = S.items.map(i => `<button type="button" data-item="${i}" title="${esc(ITEMS[i].n)}" aria-label="${esc(ITEMS[i].n)}">${ITEMS[i].img ? `<img alt="" src="${ITEMS[i].img}">` : ITEMS[i].e}</button>`).join("");
  gm.querySelector('[data-hud="back"]').hidden = !hist.length;
  gm.querySelector('[data-hud="mute"]').textContent = S.mute ? "🔇" : "🔊";
}

gm.querySelector(".gm-hud").addEventListener("click", async e => {
  if(talking) return;
  const it = e.target.closest("[data-item]"); if(it){ await say(ITEMS[it.dataset.item].d); return; }
  const b = e.target.closest("[data-hud]"); if(!b) return;
  const a = b.dataset.hud;
  if(a === "exit") closeGame();
  else if(a === "back"){ const p = hist.pop(); if(p) go(p, false); }
  else if(a === "hall") go(["east","art","music","science","nurse","lounge","boiler","doghouse","bellroom"].includes(cur) ? "east" : "west");
  else if(a === "mute"){ S.mute = !S.mute; saveG(); if(S.mute) stopSounds(); syncBed(); hud(); }
  else if(a === "sniff") await say([objective()]);
});
view.addEventListener("pointermove", e => {
  const room = view.querySelector(".gm-photo"); if(!room) return;
  const b = pickCut(room, e);
  room.querySelectorAll(".gm-cut.hot").forEach(x => { if(x !== b) x.classList.remove("hot"); });
  if(b) b.classList.add("hot");
  room.classList.toggle("over", !!b);
  const line = room.querySelector(".gm-line");
  if(line && SCENES[cur]) line.textContent = b ? SCENES[cur].props[+b.dataset.p].label : (e.target.closest(".gm-nav") ? SCENES[cur].props[+e.target.closest(".gm-nav").dataset.p].label : SCENES[cur].title);
});
view.addEventListener("pointerleave", () => { view.querySelectorAll(".gm-cut.hot").forEach(x => x.classList.remove("hot")); });
view.addEventListener("click", async e => {
  if(talking) return;
  const room = view.querySelector(".gm-photo");
  if(room && !e.target.closest(".gm-nav, [data-go]") && e.detail){
    const b = pickCut(room, e); if(!b) return;
    const sc = SCENES[cur]; if(!sc || !sc.props) return;
    await useProp(sc.props[+b.dataset.p], b); return;
  }
  const g = e.target.closest("[data-go]"); if(g){ blip(); go(g.dataset.go); return; }
  const b = e.target.closest("[data-p]"); if(!b) return;
  const sc = SCENES[cur]; if(!sc || !sc.props) return;
  await useProp(sc.props[+b.dataset.p], b);
});
view.addEventListener("mouseover", e => {
  const line = view.querySelector(".gm-line"); if(!line || !SCENES[cur] || !SCENES[cur].props) return;
  const b = e.target.closest("[data-p]");
  line.textContent = b ? SCENES[cur].props[+b.dataset.p].label : SCENES[cur].title;
});
document.addEventListener("keydown", e => { if(gmOpen() && !talking && e.key === "Escape") closeGame(); });

async function useProp(p, el){
  if(p.squirrel){
    el.classList.add("gm-flee"); tone(1400, .08, "square", .05); tone(1700, .08, "square", .05, .09);
    S.squirrels[p.squirrel] = 1; saveG(); hud();
    await say(p.say || [["squirrel", pick(["Chk-chk-chk!","CHK!","...chk?"])],["", `The squirrel bolts. (Squirrels spotted: ${cnt(S.squirrels)}/${SQ_TOTAL})`]]);
    if(cnt(S.squirrels) >= SQ_TOTAL && !F.acorn){
      flag("acorn");
      await say([["squirrel","Okay. OKAY. You found all of us. That has never happened."],["squirrel","The council has voted. Here is a peace acorn. It means we respect you. It does not mean we’re sorry."],["","You got: Peace acorn. 🌰"],["bruiser","...I hate how much I respect that."]]);
      give("acorn");
    }
    return;
  }
  if(p.to){ if(p.say) await say(typeof p.say === "function" ? p.say() : p.say); go(p.to); return; }
  if(p.act) await p.act(el);
  else if(p.says){ p._k = (p._k || 0); await say(p.says[p._k % p.says.length]); p._k++; }
  else if(p.say) await say(typeof p.say === "function" ? p.say() : p.say);
  if(p.herring && !S.herrings[p.herring]){
    S.herrings[p.herring] = 1; saveG(); hud();
    chip(`🐟 Red herring! (${cnt(S.herrings)}/${HERRING_TOTAL})`);
  }
}
function rerender(){ if(cur) go(cur, false); }

/* ---------- what to do next ---------- */
function objective(){
  if(S.done) return ["bruiser", `I have my bone! Now we’re just exploring. You’ve found ${cnt(S.seen)} of ${SCENE_TOTAL} places, ${cnt(S.herrings)} of ${HERRING_TOTAL} red herrings, and ${cnt(S.squirrels)} of ${SQ_TOTAL} squirrels. Some places only open from the schedule page itself...`];
  if(F.readPost) return ["bruiser","The squirrel said the TROPHY CASE. That’s in the West Hall! Go go GO!"];
  if(F.sawNote) return ["bruiser","SquirrelNet! Mrs. Pruitt said the computer in the Library can get on it. The Library is in the West Hall."];
  if(has("ticket")) return ["bruiser","Gus gave us a claim ticket. Take it to Mrs. Pruitt in the Main Office. West Hall, first door."];
  if(F.dottie) return ["bruiser","Ms. Dottie said Gus swept it up. Gus is always in the Boiler Room. It’s the gray door at the end of the East Hall."];
  return ["bruiser","Sniff sniff... I smell lunch. Start in the Cafeteria. It’s in the West Hall."];
}

/* ---------- reusable art ---------- */
const WALL = "repeating-linear-gradient(0deg,#ebe4d1 0 2.9cqw,#d9d1bb 2.9cqw 3.1cqw)";
const TILE = "repeating-conic-gradient(#cfc8b6 0 25%,#bcb4a0 0 50%) 0 0/6cqw 6cqw";
const STRIPE = [D(0,9,100,3,"background:#2f6e4f"), D(0,12,100,1,"background:#e0b04f")];
const LOCKERS = "background:repeating-linear-gradient(90deg,#5d7d92 0 4.6cqw,#3f5d70 4.6cqw 4.9cqw);box-shadow:inset 0 .5cqw 0 #8fb0c4";
const SHELF = "background:repeating-linear-gradient(0deg,transparent 0 9.4cqw,#5a3a22 9.4cqw 10.4cqw),repeating-linear-gradient(90deg,#b5452f 0 1.2cqw,#2f6f8f 1.2cqw 2cqw,#d9a441 2cqw 2.9cqw,#3d7a4c 2.9cqw 3.8cqw,#6b4c8a 3.8cqw 4.6cqw,#5a3a22 4.6cqw 4.9cqw);border:1cqw solid #5a3a22";
const WINDOW = "background:linear-gradient(#bfe3ff,#eef8ff);border:.8cqw solid #fff;box-shadow:0 0 0 .3cqw #99a9a9";
const CHALK = "background:#23392d;border:.8cqw solid #8a6a43;color:#f2f2e8;font:600 1.5cqw/1.3 'Comic Sans MS',cursive;padding:1cqw;text-align:center";
const CORK = "background:#c99a62;border:.6cqw solid #7a5532";
const DESK = "background:linear-gradient(#8a5a34,#5c3a20);border-radius:.4cqw";
const exitTo = (to, label, x = 96, e = "🚪") => ({e, x, y:54, s:5.5, label, to});

/* =========================== SCENES =========================== */
const SCENES = {

/* ---------------- HALLS ---------------- */
west:{title:"West Hall", wall:WALL, floor:TILE,
  deco:[...STRIPE,
    D(66,19,15,45,"background:linear-gradient(135deg,rgba(220,240,250,.55),rgba(255,255,255,.15));border:.8cqw solid #6b4a2b;box-shadow:inset 0 0 2cqw rgba(255,255,255,.6)",`<div style="position:absolute;left:0;right:0;top:46%;height:.6cqw;background:#6b4a2b"></div><div style="position:absolute;left:8%;top:52%;font-size:3cqw">🥈 🏅 🎖️</div>`),
    D(83,16,11,18,CORK,`<div style="background:#fff;margin:1cqw;padding:.4cqw;font:700 1cqw/1.2 'Comic Sans MS',cursive;color:#c00;transform:rotate(-4deg)">LOST: BONE 🦴<br><span style="color:#333;font-weight:400">answers to “bone”</span></div>`)],
  props:[
    {door:"Main Office", x:9, label:"Main Office", to:"office"},
    {door:"Cafeteria", x:23, label:"Cafeteria", to:"cafeteria"},
    {door:"Library", x:37, label:"Library", to:"library"},
    {door:"Gymnasium", x:53, w:13, label:"Gymnasium", to:"gym"},
    {e:"🏆", x:73, y:31, s:6, label:"Trophy case", act: trophyCase},
    {hot:true, x:88.5, y:25, w:11, h:18, label:"Bulletin board", says:[
      [["","A hand-drawn poster: LOST: BONE. Answers to “Bone.” Reward: one (1) lick."],["bruiser","I made that. I can’t hold a marker. It took four hours."]],
      [["","Another flyer: “CHESS CLUB: Now with 30% fewer pieces missing!”"]],
      [["","“Has anyone seen my ladle? — Dottie.” It’s been up here since September."]]]},
    {e:"🚰", x:88, y:55, s:4.5, label:"Water fountain", says:[[["","You press the button. Water arcs gracefully onto the floor, missing the drain completely."],["bruiser","Every fountain in this building is like that. It’s a design choice."]],[["bruiser","Sometimes it’s cold. Sometimes it’s hot. Once it was fizzy. Nobody talks about the fizzy day."]]]},
    {e:"➡️", x:97, y:76, s:4, label:"Walk to the East Hall", to:"east"}
  ]},
east:{title:"East Hall", wall:WALL, floor:TILE,
  deco:[...STRIPE, D(86,19,14,45,LOCKERS)],
  props:[
    {e:"⬅️", x:3, y:76, s:4, label:"Walk to the West Hall", to:"west"},
    {door:"Teachers’ Lounge", x:12, label:"Teachers’ Lounge", to:"lounge"},
    {door:"Art", x:25, label:"Art Room", to:"art"},
    {door:"Music", x:38, label:"Music Room", to:"music"},
    {door:"Science Lab", x:51, label:"Science Lab", to:"science"},
    {door:"Nurse", x:64, label:"Nurse’s Office", to:"nurse"},
    {door:"BOILER ROOM", x:78, cls:"dark", label:"Boiler Room (stairs down)", to:"boiler"},
    {e:"🚨", x:71, y:27, s:2.5, label:"Fire alarm", act: async () => {
      const r = await say([{who:"bruiser", text:"Don’t. Don’t do it. Do NOT pull the fire alarm.", choice:[["Pull it","pull"],["Leave it alone","no"]]}]);
      if(r === "pull") await say([["","You reach for it. Bruiser grabs your sleeve with his teeth."],["bruiser","I said DON’T. Do you know how many forms that is? Mrs. Pruitt would literally explode."]]);
      else await say([["bruiser","Good. Good human. Responsible human."]]);
    }},
    {e:"⚠️", x:44, y:80, s:4, label:"Wet floor sign", says:[[["","WET FLOOR. The floor is completely dry."],["bruiser","Gus puts these out so people walk slower past his secret snack drawer."]]]},
    {e:"🗑️", x:30, y:80, s:4.5, label:"Trash can", says:[[["","Empty. Spotless. Gus is thorough."],["bruiser","Too thorough. That’s how this whole mess started."]]]},
    {hot:true, x:93, y:41, w:13, h:44, label:"Lockers", says:[
      [["","Locker 1138 is covered in stickers. One says “I ❤️ MATH.” Someone has crossed out MATH and written NAPS."]],
      [["","You open a locker. It contains one sock, a calculator, and a deep, ancient smell."],["bruiser","I respect that smell."]],
      [["","A locker labeled “DO NOT OPEN — SCIENCE FAIR.” It is humming."]]]}
  ]},

/* ---------------- CAFETERIA ---------------- */
cafeteria:{title:"Cafeteria", wall:"#f6e7c8", floor:"repeating-conic-gradient(#e6dfcf 0 25%,#cdc4b0 0 50%) 0 0/5cqw 5cqw",
  deco:[D(6,9,24,24,CHALK,"TODAY’S MENU<br>★ Mystery Meat Monday ★<br><span style='font-size:1.1cqw'>(it is not Monday)</span>"),
    D(60,10,16,22,WINDOW), D(16,50,34,16,"background:linear-gradient(#c7cbcf,#8d939a);border-top:1.4cqw solid #e2e6e9"),
    D(80,20,11,44,"background:linear-gradient(90deg,#a82b25,#d9443a,#a82b25);border-radius:.6cqw;box-shadow:inset 0 0 0 .7cqw #7a1d19",`<div style="margin:2cqw 1.6cqw;height:55%;background:repeating-linear-gradient(0deg,#ffe9b0 0 2cqw,#555 2cqw 2.3cqw);border:.4cqw solid #222"></div>`),
    D(38,73,26,3.5,DESK), D(66,82,18,3.5,DESK)],
  props:[
    {e:"👩‍🍳", x:30, y:42, s:9, label:"Ms. Dottie, lunch lady", act: dottie},
    {hot:true, x:18, y:21, w:24, h:24, label:"Menu board", says:[[["","TODAY: Mystery Meat Monday. It is Tuesday."],["bruiser","It’s always Mystery Meat. Nobody has ever solved the mystery. Not even me, and I’ve tried."]]]},
    {e:"🐿️", x:68, y:24, s:3.5, squirrel:"caf", label:"Something on the window sill"},
    {e:"🍪", x:85.5, y:38, s:4.5, label:"Vending machine", act: vending},
    {e:"🗑️", x:72, y:76, s:5.5, label:"Trash can", herring:"chicken", say:[["","You peek in the trash. A chicken bone, licked clean."],["bruiser","That is NOT my bone. My bone is long and beautiful and smells like victory. That smells like Tuesday."]]},
    {e:"🍱", x:45, y:68, s:4.5, label:"Abandoned lunch tray", says:[[["","Someone left a whole lunch tray. Tater tots. A roll. Corn that nobody touched."],["bruiser","Don’t tempt me. I’m on a case. ...Okay ONE tater tot."]],[["bruiser","The tater tot is gone. I don’t know what happened to it. Let’s move on."]]]},
    {e:"🥛", x:55, y:69, s:3.5, label:"Milk carton", says:[[["","A chocolate milk carton, opened from the wrong side. A crime, but not this crime."]]]},
    exitTo("west","Back to the West Hall",4)
  ]},

/* ---------------- BOILER ROOM ---------------- */
boiler:{title:"Boiler Room", dark:true, wall:"repeating-linear-gradient(0deg,#4a3b33 0 2.4cqw,#2b221d 2.4cqw 2.6cqw)", floor:"#26201b",
  deco:[D(0,14,100,2.4,"background:linear-gradient(#9aa0a6,#5d6166)"), D(0,22,60,1.6,"background:linear-gradient(#b0703a,#7a4a24)"), D(20,0,2,64,"background:linear-gradient(90deg,#9aa0a6,#5d6166)"),
    D(30,24,26,42,"background:linear-gradient(90deg,#5b3a2a,#7a4d34,#5b3a2a);border-radius:2cqw 2cqw .5cqw .5cqw",`<div style="text-align:center;margin-top:2cqw;font-size:2.4cqw;color:#ddd">◉ ◉ ◉</div>`)],
  props:[
    {e:"👨‍🔧", x:65, y:50, s:9, cls:"gm-lit", label:"Gus, the custodian", act: gus},
    {e:"🔥", x:43, y:55, s:5, label:"The boiler", says:[[["","The boiler hums one low, steady note."],["bruiser","It’s singing to me. It sings to me every winter."]],[["","A sticker on the boiler: “INSTALLED 1962. DO NOT ASK QUESTIONS.”"]]]},
    {e:"🥄", x:16, y:80, s:3.5, if:() => !has("ladle") && !F.ladleBack, label:"Something shiny on the floor", act: async () => { await say([["","A big metal ladle, wedged behind a pipe."],["bruiser","Ms. Dottie’s ladle! She’s been looking for this since SEPTEMBER."],["","You got: Ms. Dottie’s ladle. 🥄"]]); give("ladle"); rerender(); }},
    {e:"🪣", x:76, y:80, s:5, label:"Mop bucket", says:[[["","The mop water is a color that doesn’t have a name yet."],["gus","That’s a three-year-old mop water. Don’t touch it. It has seniority."]]]},
    {door:"DO NOT OPEN", x:88, cls:"dark", label:"A door marked DO NOT OPEN", act: async () => {
      const r = await say([{who:"", text:"A heavy door with a hand-painted sign: DO NOT OPEN. Below that, smaller: “seriously.” Below that, even smaller: “ok fine.”", choice:[["Open it","y"],["Respect the sign","n"]]}]);
      if(r === "y"){ await say([["bruiser","Ooh. It smells like warm computers and old pizza."]]); go("terminal"); }
      else await say([["bruiser","Wise. Although I saw it say “ok fine.”"]]);
    }},
    {e:"⬆️", x:5, y:54, s:5, label:"Stairs up to the East Hall", to:"east"}
  ]},

/* ---------------- MAIN OFFICE ---------------- */
office:{title:"Main Office", wall:"#dfe8ef", floor:"repeating-linear-gradient(45deg,#6f8296 0 1cqw,#64788c 1cqw 2cqw)",
  deco:[D(22,50,48,16,"background:linear-gradient(#d9c7a5,#b79f76);border-top:1.4cqw solid #8a6a43"),
    D(47,8,6,10.6,"border-radius:50%;background:#fff;border:.6cqw solid #333;display:grid;place-items:center;font-size:2.5cqw","🕒"),
    D(10,12,9,14,"background:#c9d7e2;border:.7cqw solid #9b7b4a;display:grid;place-items:center;font-size:4cqw","🙂"),
    D(72,14,14,24,"background:repeating-linear-gradient(90deg,transparent 0 3.3cqw,#7d6240 3.3cqw 3.6cqw),repeating-linear-gradient(0deg,#a3845a 0 3.3cqw,#7d6240 3.3cqw 3.6cqw)")],
  props:[
    {e:"👩‍💼", x:45, y:42, s:9, label:"Mrs. Pruitt, the secretary", act: pruitt},
    {e:"📦", x:62, y:76, s:6, label:"Lost & Found bin", say:() => F.sawNote
      ? [["","Lost & Found: one glove, eleven water bottles, a trombone, and a strong smell of squirrel."],["bruiser","Still no bone. Still a trombone. Who loses a TROMBONE?"]]
      : [["","The Lost & Found bin. It has a lid with a padlock on it."],["pruitt","Hands off, sweetie. Lost & Found requires a claim ticket. Rules are rules."]]},
    {e:"📎", x:31, y:47, s:3, label:"A paperclip", herring:"paperclip", say:[["","A paperclip bent into the shape of a little bone."],["bruiser","Cute. Not edible. Not mine. Next."]]},
    {e:"☎️", x:58, y:46, s:4, label:"The phone", says:[
      [["","The phone rings. Mrs. Pruitt answers without looking."],["pruitt","Maple Hollow, this is Mrs. Pruitt. ...No. ...No, we are not having a snow day. ...Because it’s sunny, Tyler."]],
      [["pruitt","Maple Hollow. ...Yes, the lunch menu is online. ...Yes, it’s Mystery Meat. ...No, I don’t know what it is either."]],
      [["","The phone rings. Mrs. Pruitt lets it ring. She makes eye contact with you the entire time."]]]},
    {e:"📝", x:37, y:47, s:3.2, label:"Visitor sign-in sheet", say:[["","The sign-in sheet: “Bruiser (dog). 8:02. Reason: lives here.” Then: “A. Squirrel. 12:41. Reason: definitely a parent. Very normal human parent.”"],["bruiser","A. SQUIRREL. That’s not even a disguise!"]]},
    {door:"Principal", x:90, label:"Principal’s Office", to:"principal"},
    exitTo("west","Back to the West Hall",4)
  ]},
principal:{title:"Principal’s Office", wall:"#efe6d6", floor:"#7a2f2f",
  deco:[D(28,54,42,13,"background:linear-gradient(#7a4f2c,#5a381e);border-top:1.2cqw solid #4a2e18"), D(70,12,18,26,WINDOW),
    D(8,14,8,10,"background:#fff;border:.5cqw solid #b8962e;font:700 .9cqw/1.2 Georgia;color:#333;padding:.6cqw;text-align:center","Certificate of<br>Being in Charge")],
  props:[
    {e:"📢", x:20, y:42, s:6, label:"The PA system", say:[["bruiser","The PA system. The voice of the whole school. I’ve always wanted to touch it."]], to:"pa"},
    {e:"📞", x:60, y:50, s:4, label:"The principal’s phone (voicemail)", says:[[["principal","Hi, you’ve reached the principal. I’m currently in a meeting about scheduling a meeting. Please leave a message after the beep."],["","Beep."],["bruiser","Hi. It’s Bruiser. My bone was stolen by a squirrel. I’d like to file a complaint. ...Woof."]]]},
    {e:"🐠", x:79, y:50, s:5, label:"Fish tank", herring:"fish", say:[["","A small tank holds one bright red-orange fish. A label says: “HERRING.”"],["bruiser","A literal red herring. Somebody here thinks they’re very funny."]]},
    {e:"☕", x:40, y:50, s:3.5, label:"Coffee mug", say:[["","A mug: “I SURVIVED ANOTHER STAFF MEETING.” It is full of paperclips. No coffee. Just paperclips."]]},
    {e:"🪑", x:50, y:74, s:7, label:"The big chair", say:[["bruiser","I’m not allowed on this chair. I have been on this chair. Many times. It’s very comfortable."]]},
    exitTo("office","Back to the Main Office",4)
  ]},

/* ---------------- TEACHERS' LOUNGE ---------------- */
lounge:{title:"Teachers’ Lounge", wall:"#ead9c3", floor:"#8f7d66",
  deco:[D(4,48,26,16,"background:#b99c74;border-top:1.2cqw solid #7c6040"),
    D(35,18,11,46,"background:linear-gradient(90deg,#eef1f3,#cfd6db);border-radius:.8cqw;box-shadow:inset 0 -27cqw 0 -26.6cqw #9aa"),
    D(52,34,13,30,"background:linear-gradient(#d6d9dc,#9ea4aa);border-radius:.6cqw;box-shadow:inset 0 2cqw 0 #6b7177"),
    D(70,12,14,18,CORK), D(63,75,13,3,DESK)],
  props:[
    {e:"☕", x:11, y:43, s:4.5, label:"Coffee pot", says:[[["","The coffee pot. The coffee has been here since August. It has developed opinions."],["bruiser","It looked at me. The coffee looked at me."]],[["","A note taped to the pot: “WHOEVER FINISHES IT MAKES MORE.” Nobody has ever finished it."]]]},
    {e:"🍩", x:22, y:44, s:4, label:"Donut box", say:[["","One donut remains. Nobody will take the last donut. It has been here for nine days. It is now a historical artifact."]]},
    {hot:true, x:40.5, y:30, w:9, h:16, label:"Notes on the fridge", says:[
      [["","“IF YOU TAKE MY YOGURT AGAIN I WILL FIND YOU. — K.”"]],
      [["","“Whoever labeled the fridge shelves by GRADE LEVEL: we see you and we are scared.”"]],
      [["","“The thing in the blue container is NOT soup. Do not microwave. — Dr. Pell”"]]]},
    {e:"🐿️", x:44, y:14, s:3, squirrel:"lounge", label:"Something on top of the fridge"},
    {e:"🖨️", x:58.5, y:30, s:5, label:"The copier", say:[["bruiser","The copier. Teachers whisper about it. Some go in and never make copies again."]], to:"copier"},
    {e:"📬", x:77, y:44, s:5, label:"Teacher mailboxes", herring:"biscuit", say:[["","A teacher’s mailbox holds a bone-shaped dog treat with a sticky note: “For Biscuit 💕”"],["bruiser","Who is BISCUIT? ...Not my bone. But I will be finding out who Biscuit is."]]},
    {hot:true, x:77, y:21, w:14, h:18, label:"Lounge bulletin board", says:[[["","“Staff Wellness Challenge: Drink 8 glasses of water a day!” Someone wrote below it: “coffee is water with a plan.”"]],[["","“Teacher Appreciation Week Schedule: Monday — free coffee (see coffee pot). Tuesday — see Monday.”"]]]},
    {e:"💻", x:69.5, y:70, s:4, label:"Someone’s open laptop", say:[["","A laptop someone left open, with a pink website on the screen."],["bruiser","Oh no. Sniffr. Somebody’s been looking at Sniffr on school time."]], to:"sniffr"},
    {e:"🛋️", x:86, y:72, s:10, label:"The couch", say:[["bruiser","I have napped on this couch. Many times. Unauthorized. I regret nothing."]]},
    exitTo("east","Back to the East Hall",4)
  ]},

/* ---------------- LIBRARY ---------------- */
library:{title:"Library", wall:"#e8dcc4", floor:"repeating-linear-gradient(90deg,#7a5c3e 0 6cqw,#6e5236 6cqw 6.2cqw)",
  deco:[D(4,8,22,56,SHELF), D(29,8,22,56,SHELF), D(66,52,24,12,DESK), D(56,12,9,16,WINDOW)],
  props:[
    {e:"👴", x:58, y:44, s:8, label:"Mr. Hollis, the librarian", act: hollis},
    {e:"🖥️", x:76, y:42, s:6, label:"The library computer", act: async () => { await say([["","A beige computer hums to life. It sounds like a tiny jet taking off."],["hollis","That machine runs BulldogOS 98. Please be gentle with it. It’s older than most of the teachers."]]); go("desktop"); }},
    {e:"📚", x:15, y:34, s:5, label:"Bookshelf", says:[
      [["","Titles on the shelf: “So You Want to Be a Hall Monitor.” “The Very Long Bus Ride.” “Advanced Napping, 3rd Edition.”"]],
      [["","“Squirrels: Friend or Foe?” Somebody has scrawled FOE on the spine in crayon."],["bruiser","It wasn’t me. I can’t hold crayons. ...Paws are terrible."]],
      [["","“1,001 Ways to Say ‘Good Boy.’” Every page is dog-eared. Literally."]]]},
    {e:"📕", x:40, y:52, s:3.5, label:"A book called BONES", herring:"book", say:[["","A thick book titled BONES. You flip it open, hopeful."],["","It’s about the human skeleton."],["bruiser","206 bones and NOT ONE of them is mine. Put it back."]]},
    {e:"🐿️", x:40, y:11, s:3, squirrel:"lib", label:"Something on the top shelf"},
    {e:"🌍", x:84, y:76, s:5, label:"Globe", says:[[["","Bruiser spins the globe and slaps a paw down. It lands in the middle of the Pacific Ocean."],["bruiser","Too much water. Not enough bones."]]]},
    {e:"🗃️", x:52, y:78, s:5, label:"Card catalog", says:[[["","An old wooden card catalog. Under B: “Bone, Missing — see SQUIRREL, SUSPICIOUS.”"],["bruiser","Even the card catalog knows!"]]]},
    exitTo("west","Back to the West Hall",96)
  ]},

/* ---------------- ART ---------------- */
art:{title:"Art Room", wall:"radial-gradient(circle at 18% 28%,#f5b8a8 0 2cqw,transparent 2.1cqw),radial-gradient(circle at 72% 18%,#a8d5f5 0 3cqw,transparent 3.1cqw),radial-gradient(circle at 88% 48%,#f5e3a8 0 2.5cqw,transparent 2.6cqw),radial-gradient(circle at 40% 10%,#c7f5a8 0 1.5cqw,transparent 1.6cqw),#fff4dc",
  floor:"radial-gradient(circle at 30% 50%,#e57373 0 1cqw,transparent 1.1cqw),radial-gradient(circle at 70% 30%,#64b5f6 0 1.3cqw,transparent 1.4cqw),#b8a58a",
  deco:[D(6,12,12,16,"background:conic-gradient(#e57373,#ffd54f,#64b5f6,#81c784,#e57373);border:.8cqw solid #6b4a2b"),
    D(62,64,22,3,DESK), D(78,58,6,6,"background:#8a5a34;border-radius:.4cqw")],
  props:[
    {e:"👩‍🎨", x:30, y:46, s:8, label:"Ms. Vega, art teacher", says:[
      [["vega","Bruiser! Are you here to model again? You were wonderful in “Still Life With Dog Who Would Not Stay Still.”"],["bruiser","I’m on a case, Ms. Vega. Someone stole my bone."],["vega","Ooh, a mystery. How very... noir. Check my portfolio on the easel. My work has a lot of bones in it. Emotionally."]],
      [["vega","Art is about seeing what other people miss. Like that squirrel who sat for me this morning. Very still. Suspiciously still."]],
      [["vega","Don’t eat the clay. I’m saying that to everyone, but mostly to you."]]]},
    {e:"🖼️", x:52, y:44, s:8, label:"Easel with a portfolio", say:[["vega","That’s my portfolio site! The Museum of Very Modern Art. I’m the curator, the artist, AND the gift shop."]], to:"museum"},
    {e:"🦴", x:70, y:60, s:4.5, label:"A bone on the table!", herring:"clay", say:[["bruiser","MY BONE! MY BEAUTIFUL—"],["","Bruiser chomps down. There is a crunching sound."],["bruiser","...It’s clay. It’s a clay bone. I did this exact thing last year. I chipped the same tooth."]]},
    {e:"🐿️", x:81, y:51, s:4, squirrel:"art", label:"A squirrel posing on a stool", say:[["squirrel","Do you MIND? I am being PAINTED."],["","The squirrel huffs and storms off. Art is hard."]]},
    {e:"🎨", x:14, y:72, s:5, label:"Paint palette", says:[[["","Every color has been mixed into every other color. It’s all brown now. Art."]]]},
    {e:"✂️", x:64, y:58, s:3, label:"Scissors", say:[["","Rounded-tip safety scissors. They cannot cut paper. They can barely cut air."]]},
    exitTo("east","Back to the East Hall",96)
  ]},

/* ---------------- MUSIC ---------------- */
music:{title:"Music Room", wall:"repeating-linear-gradient(0deg,#e4e0f3 0 4cqw,#cfc8e6 4cqw 4.2cqw)", floor:"#5f5277",
  deco:[D(40,14,20,14,CHALK,"♪ Today: Scales ♪<br>Tomorrow: More Scales")],
  props:[
    {e:"🎹", x:28, y:54, s:13, label:"The piano", say:[["bruiser","A piano! I know a song. Well, I know it in my heart. My paws are another story."]], to:"piano"},
    {e:"🎺", x:60, y:46, s:5, label:"Trumpet", says:[[["","You look into the trumpet’s bell. Your reflection looks back, but stretched and worried."]],[["","You blow into it. It makes a sound like a goose with a secret."]]]},
    {e:"🐿️", x:65, y:40, s:3, squirrel:"music", label:"Something peeking out of the trumpet case"},
    {e:"🥁", x:76, y:68, s:6, label:"Drum set", herring:"drumstick", say:[["","A pair of drumsticks lies across the snare."],["bruiser","A drumstick. Not a CHICKEN drumstick. Disappointing in two completely different ways."]]},
    {e:"🎼", x:50, y:34, s:3.5, label:"Sheet music", say:[["","Sheet music titled “Ode to Nap Time.” It’s one whole note, held for forty measures."],["bruiser","A masterpiece."]]},
    {e:"⏱️", x:86, y:46, s:4, label:"Metronome", says:[[["","Tick. Tock. Tick. Tock."],["bruiser","I could watch this all day. I HAVE watched this all day."]]]},
    exitTo("east","Back to the East Hall",4)
  ]},

/* ---------------- GYM ---------------- */
gym:{title:"Gymnasium", wall:"#efe4cb", floor:"linear-gradient(90deg,transparent 49.6%,#fff 49.6% 50.4%,transparent 50.4%),repeating-linear-gradient(90deg,#c8955a 0 5cqw,#bd8a50 5cqw 5.2cqw)",
  deco:[D(0,0,100,5,"background:repeating-linear-gradient(90deg,#555 0 1cqw,transparent 1cqw 8cqw)"),
    D(38,8,24,16,"background:#111;color:#ffcf3a;font:800 2.4cqw/1.15 monospace;display:grid;place-items:center;text-align:center;border:.6cqw solid #444","BULLDOGS 0<br>SQUIRRELS 47"),
    D(6,10,22,9,"background:#2f6e4f;color:#f2c978;font:800 2.6cqw/1 'Barlow Condensed',sans-serif;display:grid;place-items:center;border:.4cqw solid #e0b04f","GO BULLDOGS!"),
    D(80,14,10,8,"background:#fff;border:.4cqw solid #c33")],
  props:[
    {e:"🧔", x:22, y:48, s:8, label:"Coach Rizzo", says:[
      [["rizzo","BRUISER! Give me twenty! ...Twenty barks. Whatever. Just give me something."],["bruiser","Coach, someone stole my bone."],["rizzo","Then you hustle, buddy! Hustle! A bone doesn’t find itself! Unless it’s a really good bone!"]],
      [["rizzo","You know what that scoreboard says? It says we’ve got ROOM TO GROW."],["bruiser","It says forty-seven to zero against squirrels."]],
      [["","Coach Rizzo blows his whistle at nothing in particular. He seems happier now."]]]},
    {hot:true, x:50, y:16, w:24, h:16, label:"Scoreboard", say:[["bruiser","Forty-seven to nothing. They cheat. They have tiny hands and no conscience."]]},
    {e:"🏀", x:85, y:30, s:5, label:"Basketball hoop", act: async () => {
      const r = await say([{who:"", text:"A basketball rests under the hoop.", choice:[["Take a shot","s"],["Leave it","n"]]}]);
      if(r === "s") await say(Math.random() < .5 ? [["","Swish. Nothing but net."],["bruiser","WOOF! Do it again! ...No, don’t, quit while you’re ahead."]] : [["","Clang. It bounces off the rim, off the bleachers, and off Coach Rizzo."],["rizzo","GOOD HUSTLE!"]]);
    }},
    {e:"🪢", x:64, y:30, s:5, label:"Climbing rope", say:[["bruiser","I cannot climb the rope. I have made peace with this. The rope and I have an understanding."]]},
    {e:"🐿️", x:72, y:5, s:3, squirrel:"gym", label:"Something up in the rafters"},
    {e:"🏐", x:46, y:78, s:4.5, label:"A weird foam ball", herring:"foam", say:[["","A squishy foam ball. If you squint, it’s kind of bone-shaped."],["bruiser","It is NOT bone-shaped. It’s potato-shaped. You’re squinting too hard."]]},
    exitTo("west","Back to the West Hall",4)
  ]},

/* ---------------- NURSE ---------------- */
nurse:{title:"Nurse’s Office", wall:"#eaf5f2", floor:"repeating-conic-gradient(#e2ebe9 0 25%,#cfdcd9 0 50%) 0 0/5cqw 5cqw",
  deco:[D(70,12,9,22,"background:#fff;border:.4cqw solid #999;font:800 1.8cqw/1.25 monospace;text-align:center;color:#222;padding-top:.6cqw","B<br>O N<br>E Z Z<br><span style='font-size:1cqw'>P L Z</span>")],
  props:[
    {e:"👩‍⚕️", x:28, y:46, s:8, label:"Nurse Kay", says:[
      [["kay","Hi Bruiser! Ice pack? Everyone gets an ice pack. Headache? Ice pack. Sad? Ice pack. Lost a bone? Believe it or not, ice pack."]],
      [["kay","The skeleton? That’s Mr. Bones. He’s been on staff longer than me. Don’t get any ideas."]],
      [["kay","Did you know an adult human has 206 bones and a dog has about 320? So technically you’re richer than all of us."],["bruiser","Then why do I only want ONE?"]]]},
    {e:"💀", x:56, y:32, s:6, label:"Skeleton model", herring:"skeleton", act: async () => {
      await say([["bruiser","A WHOLE SKELETON. HUNDREDS OF BONES. THIS IS THE BEST DAY OF MY—"],["","Bruiser sniffs it."],["bruiser","...Plastic. It’s all plastic. Every single one. This is the worst day of my life again."]]);
    }},
    {hot:true, x:74.5, y:23, w:9, h:22, label:"Eye chart", say:[["","The top line of the eye chart reads B-O-N-E."],["bruiser","Finally. Literature I can relate to."]]},
    {e:"🧊", x:45, y:72, s:4, label:"Ice pack", say:[["","An ice pack. Nurse Kay is right. You feel slightly better already."]]},
    {e:"🩹", x:16, y:74, s:3.5, label:"Bandage box", say:[["","The box says “ADVENTURE BANDAGES.” They have tiny dinosaurs on them. They are the most popular thing in the building."]]},
    {e:"🛏️", x:80, y:70, s:9, label:"The cot", say:[["bruiser","The nap cot. Strictly for sick kids. I have been very, very sick. On many afternoons."]]},
    exitTo("east","Back to the East Hall",96)
  ]},

/* ---------------- SCIENCE ---------------- */
science:{title:"Science Lab", wall:"#dcece6", floor:"#4f5f5a",
  deco:[D(8,10,22,16,"background:repeating-linear-gradient(90deg,#f6c8c8 0 1.2cqw,#c8e2f6 1.2cqw 2.4cqw,#d6f6c8 2.4cqw 3.6cqw,#f6eac8 3.6cqw 4.8cqw);border:.4cqw solid #555"),
    D(30,54,46,12,"background:#2e3a36;border-top:1.2cqw solid #111"),
    D(62,36,6,13,"border:.4cqw solid rgba(200,230,255,.9);border-radius:.6cqw .6cqw 1cqw 1cqw;background:rgba(200,230,255,.25)"),
    D(80,32,14,32,"background:#d9cdb6;border:.5cqw solid #8a7a5c")],
  props:[
    {e:"🧑‍🔬", x:22, y:46, s:8, label:"Dr. Pell, science teacher", says:[
      [["pell","Bruiser! Excellent. I need a test subject for my experiment: “Does a dog always find the food?”"],["bruiser","I’m on a case, Doc."],["pell","Hypothesis: yes. Data: pending. Good luck!"]],
      [["pell","Fun fact: squirrels forget where they bury most of their acorns. That’s how forests get planted. So, in a way, squirrels are bad at crime but good at trees."]],
      [["pell","Don’t touch the thing in the blue container in the lounge fridge. It’s for science. I think. I hope."]]]},
    {e:"🦖", x:87, y:48, s:8, label:"Dinosaur fossil display", herring:"fossil", say:[["","A fossilized dinosaur leg bone. Real. Enormous. Ancient."],["bruiser","Too big. Even for me. And I have THOUGHT about it. Many times."]]},
    {e:"🔬", x:40, y:46, s:5, label:"Microscope", say:[["","You peer through the microscope. The slide is labeled “BRUISER (HAIR).”"],["","Magnified, it is about 40% hair and 60% drool."]]},
    {e:"⚗️", x:51, y:46, s:5, label:"Bubbling beaker", say:[["","The beaker is bubbling and turning colors."],["pell","That’s probably fine! Probably. Step back a little. A little more."]]},
    {e:"🐿️", x:65, y:42, s:3.2, squirrel:"sci", label:"A jar labeled SPECIMEN #4", say:[["","The jar label says “SPECIMEN #4 (ALIVE, ANNOYED).” The lid pops off."],["squirrel","FREEDOM! CHK-CHK!"],["","The squirrel escapes out the window."]]},
    {hot:true, x:19, y:18, w:22, h:16, label:"Periodic table", say:[["","The periodic table has an extra element drawn in marker: “Bn — Bonium. Atomic weight: Delicious.”"],["bruiser","I contributed that."]]},
    exitTo("east","Back to the East Hall",4)
  ]},

/* ---------------- HIDDEN ROOMS (from the tracker page) ---------------- */
doghouse:{title:"Bruiser’s Doghouse (glow-in-the-dark paw prints led here)", wall:"radial-gradient(circle at 82% 22%,#fffbe0 0 3cqw,transparent 3.1cqw),radial-gradient(.3cqw .3cqw at 12% 18%,#fff,transparent),radial-gradient(.3cqw .3cqw at 30% 8%,#fff,transparent),radial-gradient(.25cqw .25cqw at 55% 25%,#fff,transparent),radial-gradient(.3cqw .3cqw at 68% 12%,#fff,transparent),radial-gradient(.25cqw .25cqw at 92% 40%,#fff,transparent),linear-gradient(#0d1b3a,#2a4373)", floor:"linear-gradient(#2f5d33,#1b3c1f)",
  deco:[D(33,22,30,44,"background:linear-gradient(#c0392b,#962d22);clip-path:polygon(50% 0,100% 32%,100% 100%,0 100%,0 32%);",`<div style="position:absolute;left:34%;right:34%;bottom:0;height:45%;background:#1a0f0a;border-radius:6cqw 6cqw 0 0"></div><div style="position:absolute;left:0;right:0;top:36%;text-align:center;font:800 2cqw 'Barlow Condensed';color:#fff">BRUISER</div>`)],
  props:[
    {hot:true, x:48, y:46, w:28, h:40, label:"The doghouse", say:[["bruiser","Welcome to my house. Nobody’s ever been in here. The paw prints only glow when it’s dark. Very exclusive."]]},
    {e:"📔", x:72, y:76, s:4, label:"Bruiser’s diary", says:[
      [["","DAY 1,402: The squirrel looked at me again. I looked back. Neither of us blinked. I think I won."]],
      [["","DAY 1,403: Got a bone today. Best day of my life. Named it Bone."]],
      [["","DAY 1,404: Someone said “good boy.” They were talking to me. I think about it constantly."]],
      [["","DAY 1,405: Lost Bone. If you are reading this, you are a very good friend. Or a squirrel. Squirrel, put this down."]]]},
    {e:"🎾", x:79, y:72, s:4.5, label:"Tennis ball collection", say:[["","Forty-one tennis balls, sorted by fuzziness."],["bruiser","My retirement fund."]]},
    {e:"🥣", x:20, y:78, s:5, label:"Food bowl", say:[["","The bowl says “BRUISER” on one side and “NO PUDDING” on the other."],["bruiser","Rude."]]},
    {e:"⭐", x:13, y:12, s:3, label:"A shooting star", act: async () => { await say([["","You make a wish on the star."],["bruiser", S.done ? "I already got my wish. You can have this one." : "I know what I’m wishing for. Rhymes with ‘phone.’ It’s bone. I’m wishing for bone."]]); }}
  ]},
bellroom:{title:"Bell Control Room (the clock was a door)", wall:"repeating-linear-gradient(90deg,#3b3f44 0 6cqw,#34383c 6cqw 6.2cqw)", floor:"#25282c",
  deco:[D(30,12,40,48,"background:linear-gradient(#5b6168,#41464c);border:.8cqw solid #2a2d31;border-radius:1cqw"),
    D(34,15,32,7,"background:#d9442f;color:#fff;font:800 2.2cqw/1 'Barlow Condensed';display:grid;place-items:center;letter-spacing:.3cqw","DO NOT RING"),
    D(8,30,14,22,"background:#1c1e21;border:.4cqw solid #555;color:#3f3;font:1cqw/1.4 monospace;padding:.6cqw","NEXT BELL:<br>SOON<br><br>LAST BELL:<br>EARLIER<br><br>STATUS:<br>BELL-Y")],
  props:[
    {e:"🔔", x:50, y:40, s:10, label:"THE BIG BELL BUTTON", act: async () => {
      F.bells = (F.bells || 0) + 1; saveG(); bell();
      const n = F.bells;
      const L = n === 1 ? [["","BRRRRRRRING! Somewhere above you, 700 kids stand up at once."],["bruiser","WHAT DID YOU DO. Sit down! Everybody sit down!"]]
        : n === 2 ? [["","BRRRRRRRING!"],["bruiser","Stop. Please. My ears are VERY sensitive. That’s the whole point of being a dog."]]
        : n === 3 ? [["","BRRRRRRRING!"],["pa","Attention. Will whoever is ringing the bell please stop ringing the bell. Thank you."]]
        : [["","BRRRRRRRING!"],["bruiser", pick(["I’m going to lie down.","I can hear colors now.","This is why the sign says DO NOT RING.","Mrs. Pruitt is coming. I can feel it."])]];
      await say(L);
    }},
    {e:"🧾", x:80, y:62, s:4, label:"A printout taped to the wall", say:[["","A printout of the bell schedule. Every bell has a note. 8:35: “ding.” 9:05: “ding.” 12:02: “DING (lunch).” 3:05: “DING!!!!!”"]]},
    {e:"📻", x:15, y:70, s:5, label:"An old radio", says:[[["","The radio plays static. Under the static, faintly, you hear: “...chk... chk... target acquired... chk...”"],["bruiser","Squirrel radio. They’re organized. I KNEW they were organized."]],[["","Static. Then a commercial: “Tired of dogs? Try Acorn Plus.” Then static."]]]}
  ]},

/* =========================== SITES =========================== */
desktop:{title:"Library computer (BulldogOS 98)", kind:"site",
  html:() => `<div class="dk-icons">
    <button data-go="squirrelnet"><i>🐿️</i>SquirrelNet</button><button data-go="bugle"><i>📰</i>Bulldog Bugle</button>
    <button data-go="sniffr"><i>🐶</i>Sniffr</button><button data-go="weather"><i>🌦️</i>Weather for Dogs</button>
    <button data-go="museum"><i>🖼️</i>MoVMA</button><button data-win="docs"><i>📁</i>My Documents</button>
    <button data-win="bin"><i>🗑️</i>Recycle Bin</button><button data-win="readme"><i>📄</i>READ_ME.txt</button></div>
    <div class="dk-win" hidden><div class="dk-tb"><span></span><button type="button" data-x aria-label="Close window">✕</button></div><div class="dk-body"></div></div>
    <div class="dk-menu" hidden><div class="side">BulldogOS 98</div><div class="items"><button data-m="prog">📂 Programs</button><button data-m="help">❓ Help</button><button data-m="off">⏻ Shut Down...</button></div></div>
    <div class="dk-bar"><button type="button" class="dk-start">🐾 Start</button><span class="dk-tasks">BulldogOS 98 — Library</span><span class="dk-clock"></span></div>`,
  bind(root){
    const W = {
      docs:["My Documents","📄 lesson_plans_FINAL.doc<br>📄 lesson_plans_FINAL_final.doc<br>📄 lesson_plans_FINAL_final_ACTUALLY.doc<br>📊 bone_locations.xls <i>(0 KB. Of course.)</i><br>📁 permission_slips_UNSIGNED<br>📄 why_is_the_copier_like_this.txt"],
      bin:["Recycle Bin","🗑️ homework (eaten).pdf — <i>Cannot restore. File has been digested.</i><br>🗑️ secret_hiding_spot.txt — <i>deleted by: NUTZ4BONEZ</i><br>&nbsp;&nbsp;&nbsp;&nbsp;contents: “shiny cup place. behind the old word-spelling cup.”<br>🗑️ mystery_meat_ingredients.txt — <i>Restore failed. Some things are meant to stay mysterious.</i>"],
      readme:["READ_ME.txt","THIS COMPUTER IS FOR RESEARCH ONLY.<br>NOT FOR SQUIRRELNET.<br>— Mr. Hollis<br><br>(We all know it’s for SquirrelNet.)<br>— everyone"],
      prog:["Programs","🎮 Minesweeper (Bone Edition) — <i>every square is a bone. You cannot lose. You cannot win.</i><br>🖌️ Paint — <i>last used to draw a squirrel with a mustache.</i>"],
      help:["Help","Have you tried barking at it?"],
      off:["Shut Down","BulldogOS is not ready to shut down.<br>BulldogOS is never ready to shut down.<br>BulldogOS has been on since 1998."]
    };
    const win = root.querySelector(".dk-win"), menu = root.querySelector(".dk-menu");
    const open = k => { win.querySelector("span").textContent = W[k][0]; win.querySelector(".dk-body").innerHTML = W[k][1]; win.hidden = false; menu.hidden = true; blip(); };
    root.addEventListener("click", e => {
      const w = e.target.closest("[data-win]"); if(w) open(w.dataset.win);
      const m = e.target.closest("[data-m]"); if(m) open(m.dataset.m);
      if(e.target.closest("[data-x]")) win.hidden = true;
      if(e.target.closest(".dk-start")) menu.hidden = !menu.hidden;
    });
    const ck = root.querySelector(".dk-clock"); const upd = () => { if(!ck.isConnected) return clearInterval(iv); const d = new Date(); ck.textContent = d.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}); };
    const iv = setInterval(upd, 5000); upd();
  }},

squirrelnet:{title:"SquirrelNet", kind:"site",
  html:() => `<div class="sn-wrap">
    <div class="sn-title">~*~ SquirrelNet ~*~</div>
    <div class="sn-marq"><span>WELCOME 2 SQUIRRELNET!!! the #1 site 4 squirrels BY squirrels ... NO DOGS ALLOWED ... NO DOGS ALLOWED ... ok cats are also not allowed ... acorn prices UP 3% ...</span></div>
    <div class="sn-uc"><b>🚧 UNDER CONSTRUCTION SINCE 1998 🚧</b></div>
    <div class="sn-post hot"><h3>🔥 got a HUGE snack today 🔥</h3><div class="m">posted by <span class="u">NUTZ4BONEZ</span> · 12:43 PM · mood: 😎 genius</div>
      <p>ok so i grabbed a bone from the lost n found box in the office (it was FREE. it was in a BOX. thats basically a buffet). left a thank u note bc i have manners.</p>
      <p>too big 2 carry up a tree tho!!! so i hid it in the <b>TROPHY CASE in the west hall</b>, behind the old spelling bee trophy. the dog will NEVER look there. dogs cant spell lol</p>
      <div class="sn-reply"><span class="u">acornqueen</span>: u r going to get caught</div>
      <div class="sn-reply"><span class="u">NUTZ4BONEZ</span>: impossible. i am a genius. the case isnt even locked thats how genius i am</div>
      <div class="sn-reply"><span class="u">acornqueen</span>: that is the opposite of genius</div></div>
    <div class="sn-post"><h3>TOP 10 ACORNS OF 2026 (#4 will SHOCK u)</h3><div class="m">posted by <span class="u">acornqueen</span></div><p>10. small acorn 9. medium acorn 8. acorn i found 7. acorn i stole 6. acorn i forgot about 5. pinecone (honorable mention) 4. THE BIG ONE 3–1. classified</p></div>
    <div class="sn-post"><h3>is the leaf blower a god</h3><div class="m">posted by <span class="u">tr33_fr0g</span></div><p>it roars. it moves the earth. it only appears in autumn. i have questions</p><div class="sn-reply"><span class="u">NUTZ4BONEZ</span>: it is a man named gus</div></div>
    <div class="sn-post"><h3>the dog suspects nothing (pt. 4)</h3><div class="m">posted by <span class="u">chk_chk_boom</span></div><p>day 1,405 of watching the dog. he barked at a leaf again. the leaf was me. i am very good at being a leaf</p></div>
    <div class="sn-post"><h3>4 SALE: 1 pinecone, slightly used</h3><div class="m">posted by <span class="u">bushytail_77</span></div><p>will trade 4 half a cracker or emotional support. no lowballs i know what i have</p></div>
    <div class="sn-post"><h3>✍️ Sign the guestbook!</h3><div class="sn-gb"><input id="snGb" maxlength="60" placeholder="write something (no dogs)" aria-label="Guestbook entry"> <button type="button" id="snSign">SIGN</button><div id="snGbOut" style="margin-top:8px"></div></div></div>
    <div class="sn-count">you are visitor #<span>00031415</span></div>
    <div class="sn-ring">🐿️ SquirrelRing: <button data-go="weather">« prev site</button> | <button data-go="bugle">random</button> | <button data-go="sniffr">next site »</button> 🐿️</div></div>`,
  bind(root){
    root.querySelector("#snSign").addEventListener("click", () => {
      const v = root.querySelector("#snGb").value.trim(); if(!v) return;
      const dog = /woof|bark|dog|bruiser|bone/i.test(v);
      root.querySelector("#snGbOut").innerHTML = dog ? `<span style="color:#f00">⛔ DOG DETECTED. ur entry has been eaten.</span>` : `<span style="color:#0f0">✔ thank u ${esc(v.slice(0,20))}... the council will review ur entry</span>`;
    });
  },
  async enter(){
    if(!F.readPost){ flag("readPost");
      await say([["bruiser","THE TROPHY CASE! In the West Hall! Behind the spelling bee trophy!"],["bruiser","“Dogs can’t spell.” I can spell. B-O-N-E. ...That’s the only word I can spell, but it’s the IMPORTANT one."],["bruiser","Let’s go! Hit the Halls button, or Back out of here."]]); }
  }},

bugle:{title:"The Bulldog Bugle", kind:"site",
  html:() => `<div class="bg-wrap"><div class="bg-mast"><h1>The Bulldog Bugle</h1></div>
    <div class="bg-meta"><span>Vol. XLII · No. 7</span><span>“All the News That’s Fit to Fetch”</span><span>FREE (please take one, we printed 4,000)</span></div>
    <div class="bg-lead"><h2>${S.done ? "Bone Recovered From Trophy Case; Dog Hailed as Hero" : "Bone Reported Missing; Dog “Devastated,” Squirrels “Unavailable for Comment”"}</h2>
    <p><i>${S.done ? "In a stunning turn, school mascot Bruiser recovered his bone from behind the 1987 Spelling Bee trophy with the help of an unnamed assistant. The squirrels released a one-word statement: “lol.”" : "School mascot Bruiser reported his bone missing shortly after lunch. When reached for comment, Bruiser said “WOOF” several times, then lay down."}</i></p></div>
    <div class="bg-cols">
      <article><h3>Cafeteria Debuts “Mystery Meat Monday”; Mystery Remains Unsolved</h3><p>Students report the meat is “brown,” “warm,” and “technically food.” Lunch staff declined to identify it, saying only that it is “a family recipe” and “the family does not want to be named.”</p></article>
      <article><h3>Bell Rings Seven Times a Day, Sources Confirm</h3><p>An investigation by this paper confirms the school bell rings at the start and end of class. Experts are calling it “consistent” and “the whole point of a bell.”</p></article>
      <article><h3>Squirrel Wins Class President in Write-In Upset</h3><p>Results are under review after it was discovered the squirrel is not enrolled, is not a student, and is a squirrel. The squirrel’s campaign slogan, “More Acorns,” was described as “very effective.”</p></article>
      <article><h3>Copier Achieves Self-Awareness, Immediately Jams</h3><p>The Teachers’ Lounge copier displayed the message “I AM TIRED” for six consecutive hours on Thursday. A service call has been scheduled for 2031.</p></article>
      <div class="bg-class"><h3>CLASSIFIEDS</h3>
        <p><b>LOST:</b> Bone. Long. Beautiful. Answers to “Bone.” Reward: one (1) lick. Contact: the logo.</p>
        <p><b>LOST:</b> Ladle. Very big. Very important. — Dottie</p>
        <p><b>FOUND:</b> One trombone. Inquire at the office. No, really. Please.</p>
        <p><b>FOR SALE:</b> Pinecone, slightly used. See SquirrelNet.</p>
        <p><b>WANTED:</b> Someone to finish the coffee in the lounge.</p></div>
      <article><h3>Weather</h3><p>Partly sunny with a 90% chance of squirrels. See <i>Weather for Dogs</i> for the full forecast.</p></article>
    </div>
    <div class="bg-strip"><div><i>🐕</i>“I wonder where my bone went.”</div><div><i>🐿️</i>“No idea. Definitely not in a shiny cup place.”</div><div><i>🐕❓</i>“...What’s a shiny cup place?”</div></div></div>`},

sniffr:{title:"Sniffr", kind:"site",
  html:() => {
    const P = [
      {img:LOGO, n:"Bruiser", st: S.done ? "FOUND IT 🦴🦴🦴" : "LOOKING FOR: my bone", b:"Maple Hollow’s finest. Likes: bones, naps, the word “walk.” Dislikes: squirrels, the vacuum, being told the bone is clay.", k:"bruiser"},
      {e:"🐩", n:"Biscuit", st:"got a treat in a teacher mailbox today 😋", b:"Teacher’s pet. Literally. Very fluffy. Has never been in trouble. Suspicious.", k:"biscuit"},
      {e:"🐕‍🦺", n:"Sir Barksalot", st:"on duty", b:"Professional good boy. Wears a vest. Takes his job very seriously. Will not play with you right now, sorry.", k:"sir"},
      {e:"🐶", n:"Princess Waffles", st:"nap mode", b:"5 lbs of attitude. Has bitten a mail carrier. Twice. Same mail carrier. They’re friends now.", k:"waffles"},
      {e:"🐿️", n:"definitely_a_dog_92", st:"woof (as dogs say)", b:"Hello fellow dogs. I enjoy normal dog things like chasing balls and NOT hoarding acorns. Where do you keep your bones? Just asking. As a dog.", k:"spy"}
    ];
    return `<div class="sf-top"><span class="sf-logo">Sniffr</span><input placeholder="Search for good boys..." aria-label="Search"><span>🔔 ✉️</span></div>
    <div class="sf-grid">${P.map(p => `<div class="sf-card"><div class="sf-av">${p.img ? `<img alt="" src="${p.img}">` : p.e}</div><h3>${p.n}</h3><div class="st">${p.st}</div><p>${p.b}</p><button type="button" data-sniff="${p.k}">👃 Sniff back</button></div>`).join("")}</div>
    <div class="sf-feed"><h3>Feed</h3>
      <div class="sf-post"><b>Princess Waffles</b> · 2h<br>found a sunbeam. not sharing.</div>
      <div class="sf-post"><b>Sir Barksalot</b> · 3h<br>Reminder: please do not pet working dogs. Thank you. (I would love to be pet later.)</div>
      <div class="sf-post"><b>definitely_a_dog_92</b> · 4h<br>wow what a beautiful day to be a regular dog with no interest in trophy cases</div></div>`;
  },
  bind(root){
    root.addEventListener("click", async e => {
      const b = e.target.closest("[data-sniff]"); if(!b) return;
      const k = b.dataset.sniff;
      b.textContent = "✔ Sniffed!"; b.disabled = true; blip();
      if(k === "spy") await say([["bruiser","That’s a squirrel. That is one hundred percent a squirrel in a dog costume. Nobody says “as dogs say.”"]]);
      if(k === "biscuit") await say([["bruiser","So THAT’S Biscuit. Fluffy. Smug. I’m not jealous. I’m just noting it."]]);
      if(k === "bruiser") await say([["bruiser","You sniffed my profile! That’s so nice. That’s the nicest thing that’s happened on this site."]]);
    });
  }},

weather:{title:"Weather for Dogs", kind:"site",
  html:() => `<div class="wx-wrap"><h1 style="margin:0;font-weight:300">Weather for Dogs 🐾</h1><div>Maple Hollow School · Updated whenever we feel like it</div>
    <div class="wx-now"><span class="ic">⛅</span><span class="big">72°</span><div><b style="font-size:24px">Partly Squirrely</b><br>Feels like: a great day for a walk</div></div>
    <div class="wx-alert">⚠️ MAIL CARRIER ADVISORY in effect from 11 AM to 1 PM. Bark responsibly.</div>
    <div class="wx-cards"><div><b>Squirrel chance</b><span>90%</span></div><div><b>UV index</b><span>Nap</span></div><div><b>Wind</b><span>Ears flappy</span></div><div><b>Smells</b><span>Excellent</span></div><div><b>Vacuum risk</b><span>Low</span></div><div><b>Bath warning</b><span>None (yet)</span></div></div>
    <div class="wx-days"><div>MON<i>🌧️</i>Puddles!</div><div>TUE<i>☀️</i>Zoomies</div><div>WED<i>🍂</i>Leaf piles</div><div>THU<i>❄️</i>Snow? (sniff it)</div><div>FRI<i>🐿️</i>Squirrels</div></div></div>`},

museum:{title:"Museum of Very Modern Art", kind:"site",
  html:() => `<div class="mu-wrap"><div class="sub">The Museum of Very Modern Art · Curated by Ms. Vega</div><h1>Bones, Balls &amp; Other Feelings</h1>
    <div class="mu-grid">
      <div><div class="mu-art" style="background:radial-gradient(circle at 50% 50%,#e8513a 0 30%,transparent 30.5%),linear-gradient(90deg,#fff 50%,#f7e9c6 50%)"></div><div class="mu-plac"><b>Ball, Interrupted</b><br>Tempera on paper, 2026<br>The artist dropped a ball halfway through. She says that’s the point.</div></div>
      <div><div class="mu-art" style="background:linear-gradient(#1e4a8c 0 20%,transparent 20%),linear-gradient(90deg,transparent 30%,#1e4a8c 30% 70%,transparent 70%),#f4f1ea"></div><div class="mu-plac"><b>Mail Carrier (Enemy No. 1)</b><br>Acrylic, 2025<br>Commissioned by Bruiser. Paid for in tail wags.</div></div>
      <div><div class="mu-art" style="background:linear-gradient(160deg,#cfe4f7,#f7d9e7,#fff3c7)"></div><div class="mu-plac"><b>Nap #47</b><br>Watercolor, 2026<br>Painted during a nap. The artist does not remember painting it.</div></div>
      <div><div class="mu-art" style="background:radial-gradient(circle at 25% 30%,#f2ead8 0 12%,transparent 12.5%),radial-gradient(circle at 25% 70%,#f2ead8 0 12%,transparent 12.5%),radial-gradient(circle at 75% 30%,#f2ead8 0 12%,transparent 12.5%),radial-gradient(circle at 75% 70%,#f2ead8 0 12%,transparent 12.5%),linear-gradient(transparent 38%,#f2ead8 38% 62%,transparent 62%),#2f6e4f;background-size:100% 100%,100% 100%,100% 100%,100% 100%,60% 100%,100% 100%;background-position:0 0,0 0,0 0,0 0,center,0 0;background-repeat:no-repeat"></div><div class="mu-plac"><b>Self-Portrait as a Bone</b><br>Clay, regret, 2025<br>The original clay sculpture has a tooth mark in it. The museum considers this a collaboration.</div></div>
    </div>
    <div class="mu-shop"><b>GIFT SHOP</b><br>
      <button type="button" data-buy="A postcard of a postcard">Postcard of a postcard — $4</button>
      <button type="button" data-buy="A tote bag that says TOTE BAG">Tote bag that says “TOTE BAG” — $22</button>
      <button type="button" data-buy="A tiny clay bone (do not eat)">Tiny clay bone (DO NOT EAT) — $8</button></div></div>`,
  bind(root){ root.addEventListener("click", async e => { const b = e.target.closest("[data-buy]"); if(!b) return;
    await say([["","You try to buy: " + b.dataset.buy + "."],["","Payment declined. The museum only accepts acorns, compliments, or art."],["bruiser","Ms. Vega takes compliments. Tell her the clay bone is very realistic. It really, really is."]]); }); }},

copier:{title:"The Copier", kind:"site",
  html:() => `<div class="cp-body"><div class="cp-brand">COPYMASTER 9000 · TEACHERS’ LOUNGE</div>
    <div class="cp-lcd" id="cpLcd">PAPER JAM IN TRAY 2.\nPLEASE OPEN DOOR B.</div>
    <div class="cp-btns"><button type="button" data-c="clear">Clear jam</button><button type="button" data-c="code">Teacher code</button><button type="button" data-c="help">Help</button><button type="button" data-c="hit">Hit it</button>
    <button type="button" data-c="1">1 copy</button><button type="button" data-c="30">30 copies</button><button type="button" class="stop" data-c="stop">Stop</button><button type="button" class="go" data-c="go">COPY ▶</button></div></div>`,
  bind(root){
    const lcd = root.querySelector("#cpLcd"); let jams = 0, n = 1;
    const R = {
      clear:() => (++jams === 1 ? "JAM CLEARED.\nNEW JAM DETECTED IN TRAY 5.\n(YOU DO NOT HAVE A TRAY 5.)" : jams === 2 ? "JAM CLEARED.\nJAM DETECTED IN... YOUR HEART." : pick(["JAM CLEARED.\nJUST KIDDING.","THERE IS NO JAM.\nTHERE WAS NEVER A JAM.\nTHE JAM WAS INSIDE YOU.","OPEN DOOR B.\nCLOSE DOOR B.\nOPEN DOOR B.\nGOOD. NOW YOU KNOW."])),
      code:() => "TEACHER CODE ACCEPTED.\nCOPIES REMAINING THIS MONTH: 0\nCOPIES REMAINING THIS LIFE: 4",
      help:() => pick(["HELP IS NOT AVAILABLE.\nHAVE YOU TRIED THE COPIER\nIN THE LIBRARY?\n(IT IS ALSO JAMMED.)","FOR SERVICE, CALL\n1-800-NOT-TODAY.","SERVICE APPOINTMENT:\nJUNE 2031."]),
      hit:() => { root.querySelector(".cp-body").classList.remove("gm-shake"); void root.offsetWidth; root.querySelector(".cp-body").classList.add("gm-shake"); tone(90, .2, "square", .1); return pick(["OW.","THAT WAS UNCALLED FOR.","...OKAY THAT ACTUALLY HELPED.\nNO WAIT. JAM.","ERROR 0xB0NE:\nDOG DETECTED IN SERVICE AREA."]); },
      1:() => { n = 1; return "COPIES: 1"; }, 30:() => { n = 30; return "COPIES: 30\nARE YOU SURE?\nI AM TIRED."; },
      stop:() => "STOPPED.\nTHANK YOU.\nI NEEDED THAT.",
      go:() => n === 30 ? "COPYING 1 OF 30...\nCOPYING 2 OF 30...\nPAPER JAM IN TRAY 2.\n(WE’VE BEEN HERE BEFORE.)" : "COPYING 1 OF 1...\n...\n...\nHERE IS YOUR COPY:\n[ a perfectly blank page ]"
    };
    root.addEventListener("click", async e => { const b = e.target.closest("[data-c]"); if(!b) return; blip(); lcd.textContent = R[b.dataset.c]();
      if(b.dataset.c === "go" && !F.copied){ flag("copied"); await say([["bruiser","A blank page. It took four minutes to print a blank page. This is why teachers look tired."]]); } });
  }},

pa:{title:"PA System", kind:"site",
  html:() => `<div class="pa-panel"><h2>📢 EAST MIDDLE PUBLIC ADDRESS</h2><div style="color:#bbb">Microphone: <b style="color:#3f3">LIVE</b> · Speakers: every room · Volume: TOO LOUD</div>
    <div class="pa-vu" id="paVu">${"<i></i>".repeat(24)}</div>
    <div class="pa-row"><button type="button" data-pa="morning">🌅 Morning announcements</button><button type="button" data-pa="lunch">🍽️ Lunch menu</button><button type="button" class="red" data-pa="bark">🐕 Emergency bark</button></div>
    <div class="pa-row"><input id="paIn" maxlength="120" placeholder="Type your own announcement..." aria-label="Announcement"><button type="button" data-pa="say">Broadcast</button></div>
    <div class="pa-out" id="paOut">[ microphone ready ]</div></div>`,
  bind(root){
    const out = root.querySelector("#paOut"), vu = root.querySelector("#paVu");
    const speak = t => { out.textContent = "📢 " + t; vu.classList.add("on"); setTimeout(() => vu.classList.remove("on"), Math.min(9000, 1200 + t.length * 60));
      try{ if(!S.mute && "speechSynthesis" in window){ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = .95; speechSynthesis.speak(u); } }catch(e){} };
    root.addEventListener("click", async e => {
      const b = e.target.closest("[data-pa]"); if(!b) return;
      const k = b.dataset.pa;
      if(k === "morning") speak("Good morning, Maple Hollow! Please remember: walk in the halls, be kind, and if you see a squirrel carrying a bone, please report it to the dog.");
      if(k === "lunch") speak("Today's lunch is Mystery Meat, with a side of corn. Tomorrow's lunch is also a mystery. Thank you.");
      if(k === "bark"){ out.textContent = "📢 WOOF! WOOF!"; vu.classList.add("on"); bark(); setTimeout(() => vu.classList.remove("on"), 900); await say([["bruiser","Did you hear that? The whole school heard that. I’ve never felt so powerful."]]); }
      if(k === "say"){ const v = root.querySelector("#paIn").value.trim(); if(!v) return; speak(v);
        setTimeout(() => say([["bruiser", /bone|bruiser|good boy/i.test(v) ? "You said my name on the PA! Or my bone’s name! Or my title! I’m famous!" : pick(["Somewhere, Mrs. Pruitt just sighed very loudly.","Seven hundred kids heard that. No pressure.","The squirrels heard that too. They’re always listening."])]]), 1500); }
    });
  }},

piano:{title:"The Piano", kind:"site",
  html:() => `<div class="pn-board">Bruiser’s favorite song (play it!):<br><b style="font-size:30px;letter-spacing:6px">E D C D E E E</b></div>
    <div class="pn-keys" id="pnKeys">${["C","D","E","F","G","A","B","C"].map((n, i) => `<button type="button" class="w" data-n="${n}${i === 7 ? "2" : ""}" aria-label="${n}">${n}</button>`).join("")}
    ${[0,1,3,4,5].map(i => `<button type="button" class="b" data-n="${["C#","D#","","F#","G#","A#"][i]}" aria-label="${["C sharp","D sharp","","F sharp","G sharp","A sharp"][i]}" style="left:calc(12px + (100% - 24px) / 8 * ${i + 1} - (100% - 24px) / 8 * .3)"></button>`).join("")}</div>
    <div class="pn-last" id="pnLast"></div><p style="text-align:center;color:#bbb">Keyboard works too: A S D F G H J K for white keys, W E T Y U for black keys</p>`,
  bind(root){
    const FREQ = {C:261.63,"C#":277.18,D:293.66,"D#":311.13,E:329.63,F:349.23,"F#":369.99,G:392,"G#":415.3,A:440,"A#":466.16,B:493.88,C2:523.25};
    let seq = [];
    const play = async n => {
      tone(FREQ[n], .7, "triangle", .2);
      const k = root.querySelector(`[data-n="${n}"]`); if(k){ k.classList.add("on"); setTimeout(() => k.classList.remove("on"), 180); }
      seq = seq.concat(n.replace("2","")).slice(-7);
      root.querySelector("#pnLast").textContent = seq.join(" ");
      if(seq.join("") === "EDCDEEE"){ seq = []; setTimeout(howl, 300);
        await say(F.piano ? [["bruiser","AROOOOOO! I will never get tired of that song."]] : [["bruiser","AROOOOOOOOO!"],["bruiser","That’s my song! That’s my song! Nobody’s ever played my song for me before."],["","Somewhere down the hall, Coach Rizzo shouts “GOOD HUSTLE!”"]]);
        flag("piano"); }
    };
    root.querySelector("#pnKeys").addEventListener("click", e => { const b = e.target.closest("[data-n]"); if(b && b.dataset.n) play(b.dataset.n); });
    const map = {a:"C",s:"D",d:"E",f:"F",g:"G",h:"A",j:"B",k:"C2",w:"C#",e:"D#",t:"F#",y:"G#",u:"A#"};
    const kh = e => { if(!root.isConnected) return document.removeEventListener("keydown", kh); if(talking || e.target.tagName === "INPUT") return; const n = map[e.key.toLowerCase()]; if(n){ e.preventDefault(); play(n); } };
    document.addEventListener("keydown", kh);
  }},

terminal:{title:"Server Closet", kind:"site",
  html:() => `<div class="tm-out" id="tmOut">BULLDOG-SRV-01  ·  (c) 1994 Maple Hollow Technology Dept. (Gus)\nWARNING: Authorized custodians only.\nType <help> for commands.\n\n</div><div class="tm-line"><span>gus@boiler:~$</span><input id="tmIn" autocomplete="off" spellcheck="false" aria-label="Terminal command"></div>`,
  bind(root){
    const out = root.querySelector("#tmOut"), inp = root.querySelector("#tmIn");
    setTimeout(() => inp.focus(), 500);
    const C = {
      help:"commands: ls, cat <file>, whoami, find bone, squirrels, bark, date, sudo, clear, exit",
      ls:"bone.txt   lunch_menu.csv   DO_NOT_READ.txt   squirrels/   gus_playlist.m3u",
      "cat bone.txt":"Nice try. The bone is not on the server.\nBones are physical objects. You cannot download a bone.\n(We tried. In 2003. It did not go well.)",
      "cat lunch_menu.csv":"MON,Mystery Meat\nTUE,Mystery Meat\nWED,Mystery Meat (Spicy)\nTHU,Mystery Meat\nFRI,Pizza (also somehow Mystery Meat)",
      "cat do_not_read.txt":"You read it. Gus is disappointed.\n---\nGROCERY LIST: milk, eggs, more mop, a new ladle for Dottie (or find the old one??)",
      "cat gus_playlist.m3u":"1. Sounds of a Quiet Hallway (3 hrs)\n2. Boiler Hum (Extended Mix)\n3. The Last Bell of Friday (Live)",
      "ls squirrels":"permission denied: folder is encrypted with acorns",
      "cd squirrels":"permission denied: folder is encrypted with acorns",
      squirrels:"ALERT: squirrel activity detected in: cafeteria, lounge, library, art room, music room, gym, science lab.\nRecommended action: click them.",
      whoami:"a very good friend of a dog",
      "find bone":"searching...\nsearching...\n1 result: [UNCONFIRMED] /west_hall/trophy_case\nsource: SquirrelNet (unreliable, but chatty)",
      date:new Date().toDateString() + "\n(the server thinks it is still 1998, but it is being polite)",
      sudo:"Nice try. You are not Gus. Nobody is Gus except Gus.",
      bark:"WOOF.",
      woof:"BARK."
    };
    inp.addEventListener("keydown", e => {
      if(e.key !== "Enter") return;
      e.preventDefault();
      const raw = inp.value.trim(); inp.value = "";
      const c = raw.toLowerCase().replace(/\s+/g, " ");
      if(c === "clear"){ out.textContent = ""; return; }
      if(c === "exit"){ const p = hist.pop(); go(p || "boiler", false); return; }
      if(c === "bark" || c === "woof") bark();
      let r = C[c];
      if(!r && c.startsWith("sudo")) r = C.sudo;
      if(!r && c.startsWith("cat ")) r = "cat: " + raw.slice(4) + ": no such file (or it was eaten)";
      if(!r && c) r = raw + ": command not found. Try barking at it? (type help)";
      out.textContent += "gus@boiler:~$ " + raw + "\n" + (r || "") + "\n\n";
      root.scrollIntoView({block:"end"}); view.scrollTop = view.scrollHeight;
    });
  }},

bruisersched:{title:"Bruiser’s Schedule", kind:"site",
  html:() => {
    const B = [["06:00","06:01","Wake up (briefly)"],["06:01","08:05","Nap"],["08:05","08:25","Supervise breakfast (beg)"],["08:30","08:35","Homeroom (present, good boy)"],["08:35","10:05","Nap (advanced)"],["10:05","10:06","Bark at nothing"],["10:06","11:32","Nap"],["11:32","12:02","LUNCH (everyone’s)"],["12:02","12:40","Pudding incident (unscheduled)"],["12:40","15:05","Look for bone"],["15:05","15:25","Bus duty (chase)"],["15:25","23:59","Guard the building (nap)"]];
    const t = new Date(), m = t.getHours() * 60 + t.getMinutes();
    return `<div class="bs-col"><div class="bs-head"><h2>Bruiser</h2><p>Grade: Dog · Lunch: yes</p></div><ol>${B.map(b => `<li class="${m >= toMin(b[0]) && m < toMin(b[1]) ? "cur" : ""}"><span class="t">${fmt12(b[0])}–${fmt12(b[1])}</span><span><b>${esc(b[2])}</b><small>${toMin(b[1]) - toMin(b[0])} min</small></span></li>`).join("")}</ol></div>
    <p class="bs-foot">These times match nobody’s schedule. Bruiser does not accept edits.</p>`;
  }},

credits:{title:"Case Closed", kind:"site",
  html:() => `<div class="cr-card"><img alt="" src="${LOGO}"><h1>CASE CLOSED 🦴</h1>
    <p>You found Bruiser’s bone. He has not stopped wagging. He may never stop wagging.</p>
    <div class="cr-stats"><div><b>${cnt(S.seen)}/${SCENE_TOTAL}</b>places found</div><div><b>${cnt(S.herrings)}/${HERRING_TOTAL}</b>red herrings</div><div><b>${cnt(S.squirrels)}/${SQ_TOTAL}</b>squirrels</div></div>
    <p style="font-size:14px;color:#5b6a61">${cnt(S.seen) < SCENE_TOTAL ? "Some places only open from the schedule page itself. Try dark mode. Try the clock. Try the footer. Try Edit times. Try typing “squirrel.”" : "You found EVERY place. You might know this school better than the principal."}</p>
    <div class="row"><button type="button" data-go="west">Keep exploring</button><button type="button" class="alt" data-cr="exit">Back to the schedule</button><button type="button" class="alt" data-cr="reset">Reset the hunt</button></div></div>`,
  bind(root){ root.addEventListener("click", async e => { const b = e.target.closest("[data-cr]"); if(!b) return;
    if(b.dataset.cr === "exit") closeGame();
    if(b.dataset.cr === "reset"){ const r = await say([{who:"bruiser", text:"Reset everything? I’ll lose my bone again. On purpose. For you.", choice:[["Yes, start over","y"],["No, keep the bone","n"]]}]);
      if(r === "y"){ try{ localStorage.removeItem(GM_KEY); }catch(e){} S = blank(); saveG(); closeGame(); location.reload(); } } }); }}
};

/* ---------- main-path characters ---------- */
async function dottie(){
  if(has("ladle")){
    take("ladle"); flag("ladleBack");
    await say([["dottie","Is that... MY LADLE? Where was it?!"],["bruiser","Boiler room. Behind a pipe. Gus has been living with it."],["dottie","That man. Oh, thank you, thank you. Here, take a pudding cup. Don’t tell anyone. Especially not the dog."],["bruiser","I’m RIGHT HERE."],["","You got: Pudding cup. 🍮"]]);
    give("pudding"); return;
  }
  if(!F.dottie){
    flag("dottie");
    const r = await say([["dottie","Well, if it isn’t Bruiser! Honey, you look like somebody stole your bone."],["bruiser","SOMEBODY STOLE MY BONE."],["dottie","Oh no. Let me think. Seventh grade lunch got messy today. There was a pudding incident. Big one. We don’t talk about it."],
      ["dottie","After that, Gus came through with his big broom and swept up everything that wasn’t nailed down."],["bruiser","Including... my bone?"],
      ["dottie","Probably your bone. Gus is always down in the Boiler Room. Gray door at the end of the East Hall. And tell him to give back my ladle!"],
      {who:"dottie", text:"Anything else, sugar?", choice:[["Thanks, Ms. Dottie!","t"],["What’s for lunch tomorrow?","l"],["What IS Mystery Meat?","m"]]}]);
    if(r === "l") await say([["dottie","Mystery Meat. It’s always Mystery Meat. The mystery is part of the nutrition."]]);
    if(r === "m") await say([["dottie","...I’ve worked here nineteen years, baby. Some questions don’t have answers."]]);
    return;
  }
  await say(pick([[["dottie","Gus is in the Boiler Room, hon. East Hall, gray door. Go get that bone!"]],[["dottie","If you see my ladle anywhere, I will owe you a pudding. A BIG pudding."]],[["dottie","Bruiser, stop looking at the tater tots. I can see you looking at the tater tots."]]]));
}
async function vending(){
  const r = await say([{who:"", text:"The vending machine glows. Most slots are empty. Three still have something in them.", choice:[["A1 — “Snack”","a"],["B4 — Bone-shaped cookie","b"],["C7 — ???","c"],["Walk away","n"]]}]);
  if(r === "a") await say([["","Slot A1 turns. Nothing falls out. Slot A1 was full of air the whole time."]]);
  if(r === "b"){ await say([["","Clunk. A bone-shaped cookie drops into the tray."],["bruiser","It’s shaped like a bone. It smells like a cookie. My brain is very confused right now."],["bruiser","Not my bone. But I’ll allow it."]]);
    if(!S.herrings.cookie){ S.herrings.cookie = 1; saveG(); hud(); chip(`🐟 Red herring! (${cnt(S.herrings)}/${HERRING_TOTAL})`); } }
  if(r === "c") await say([["","Slot C7 dispenses a single raisin, sealed in its own plastic bag."],["bruiser","Who did this. Who stocked this machine."]]);
}
async function gus(){
  if(!has("ticket") && !F.gotTicket){
    flag("gotTicket");
    await say([["gus","Who’s there? Oh. The dog. And... whoever you are, with the flashlight."],["bruiser","Gus! Did you sweep up a bone today? Long. Beautiful. Smells like victory?"],
      ["gus","I sweep up a lot of things. Pudding. Pencils. Somebody’s retainer. Twice. Same retainer."],
      ["gus","But yeah. There was a bone. I don’t throw away anything that looks loved. I took it straight up to the Lost & Found in the Main Office."],
      ["gus","Here. Claim ticket. Mrs. Pruitt won’t hand over so much as a mitten without one."],["","You got: Claim ticket #314. 🎟️"],
      ["bruiser","Gus, you are a legend."],["gus","I know. Nobody says it. But I know."]]);
    give("ticket"); return;
  }
  await say(pick([[["gus","Main Office. West Hall, first door. Mrs. Pruitt runs the Lost & Found like Fort Knox."]],[["gus","Don’t touch the door that says DO NOT OPEN. I mean it. ...Mostly."]],[["gus","You ever just listen to the boiler? It’s peaceful. Like a big warm cat."]],
    has("ladle") ? [["gus","Is that Dottie’s ladle? Huh. I wondered what that was. I’ve been stirring my soup with a wrench."]] : [["gus","People think custodians just clean. We know everything. Every single thing."]]]));
}
async function pruitt(){
  if(has("ticket") && !F.sawNote){
    take("ticket"); flag("sawNote");
    await say([["pruitt","Ticket three-fourteen. Let’s see what Gus brought up..."],["","She unlocks the Lost & Found bin, digs around, and frowns."],
      ["pruitt","That’s odd. The bone was right here at 12:40. Now there’s just... this."],
      ["","A tiny note, written in what looks like acorn ink: “TY 4 the snack. — NUTZ4BONEZ. See SquirrelNet 4 details. 🐿️”"],
      ["bruiser","A SQUIRREL. I KNEW it. I always know it! Nobody ever believes me!"],
      ["pruitt","Those squirrels post everything on SquirrelNet. You can get on it from the computer in the Library. Mr. Hollis keeps it in the back."],
      ["pruitt","And please don’t print anything. The printer has... feelings."],["","You got: Squirrel note. 📝"]]);
    give("note"); return;
  }
  if(!has("ticket") && !F.sawNote){ await say([["pruitt","Hi, sweetie. Lost & Found? I’ll need a claim ticket. No ticket, no treasure. Rules are rules."],["bruiser","Gus. Gus would have a ticket. Gus has everything."]]); return; }
  await say(pick([[["pruitt","The Library computer, honey. SquirrelNet. Mr. Hollis pretends he doesn’t know what it’s for."]],[["pruitt","If one more person asks me if it’s a snow day, I am moving to Florida."]],[["pruitt","I’ve worked in this office for twenty-two years. I have seen things. I have seen a trombone go missing three separate times."]]]));
}
let shh = 0;
async function hollis(){
  shh++;
  const L = [
    [["hollis","Shhh. This is a library. ...Oh, Bruiser. Hello. Shhh."],["hollis","The computer’s in the back. It’s for research. Only research. Not SquirrelNet. Definitely don’t go on SquirrelNet."]],
    [["hollis","SHHH."],["bruiser","I didn’t say anything!"],["hollis","You were thinking loudly."]],
    [["hollis","SHHHHHHHHHHH."],["","He’s shushing an empty corner of the room. It shushes back. It’s a squirrel."]],
    [["hollis","I’ve read every book in this library. Twice. The best one is still “Advanced Napping.” Don’t tell the English department."]]];
  await say(L[Math.min(shh - 1, L.length - 1)]);
}
async function trophyCase(){
  if(S.done){ await say([["","The trophy case. The spot behind the 1987 Spelling Bee trophy is empty now, except for a faint smell of victory."],["bruiser","The scene of my greatest triumph. Someday there will be a plaque."]]); return; }
  if(!F.readPost){
    await say([["","The trophy case: “1987 Spelling Bee — 2nd Place.” “Most Improved Hallway, 2004.” “Participation (Everyone), 2019.”"],["bruiser","Hm. Something in there smells weird. Kind of... squirrel-weird. But I don’t see anything. Let’s keep looking."]]);
    return;
  }
  await say([["","You press your face to the glass. Behind the 1987 Spelling Bee trophy... something long. Something beautiful."],["bruiser","Is that... IS THAT..."],["","The case isn’t even locked. It never was."]]);
  bark(); fanfare(); S.done = true; F.doneAt = Date.now(); give("bone"); take("note"); saveG(); syncTracker();
  try{ confetti(true); }catch(e){}
  const r = await say([["bruiser","MY BONE!!! MY BEAUTIFUL BONE!!!"],["","Bruiser does six laps around the West Hall. Mrs. Pruitt pokes her head out of the office, sees what’s happening, and quietly goes back in."],
    ["bruiser","You did it. You actually did it. I’m going to chew this for six straight hours."],
    {who:"bruiser", text:"And hey... thanks for not giving up on me. Most people just say “good boy” and walk away.", choice:[["Good boy.","g"],["Best boy.","b"],["Who’s Biscuit?","q"]]}]);
  if(r === "g") await say([["bruiser","...Okay. That one’s fine. That one I’ll allow."]]);
  if(r === "b") await say([["bruiser","BEST. BOY. I’m going to think about that for the rest of my life."]]);
  if(r === "q") await say([["bruiser","We don’t talk about Biscuit."]]);
  await say([["bruiser","The school’s still full of stuff to find, you know. Squirrels. Weird rooms. Some places only open from the schedule page. I’ll be in the logo if you need me. With my BONE."]]);
  go("credits");
}

/* ---------- totals ---------- */
const allProps = Object.values(SCENES).flatMap(s => s.props || []);
const SCENE_TOTAL = Object.keys(SCENES).filter(k => k !== "credits").length;
const HERRING_TOTAL = new Set(allProps.filter(p => p.herring).map(p => p.herring).concat("cookie")).size;
const SQ_TOTAL = new Set(allProps.filter(p => p.squirrel).map(p => p.squirrel)).size;

/* =================== hooks into the tracker page =================== */
const logoWrap = document.getElementById("logoWrap");
// Pill in the header controls after the hunt starts
const pill = document.createElement("button");
pill.type = "button"; pill.className = "gm-pill gm-only"; pill.id = "gmPill";
document.querySelector(".controls").appendChild(pill);
pill.addEventListener("click", e => openGame(S.done ? "west" : (S.last && SCENES[S.last] && S.last !== "credits" ? S.last : "west"), e));
// Glowing paw prints in dark mode
const paws = document.createElement("div"); paws.className = "gm-paws"; paws.setAttribute("aria-hidden","false");
paws.innerHTML = Array.from({length:7}, (_, i) => `<span style="--i:${i}">🐾</span>`).join("") + `<button type="button" aria-label="Follow the glowing paw prints" title="Follow the paw prints">🐾</button>`;
document.getElementById("top").appendChild(paws);
paws.querySelector("button").addEventListener("click", e => openGame("doghouse", e));
// Bone badge on the logo after it's found
const badge = document.createElement("span"); badge.className = "gm-bone-badge"; badge.textContent = "🦴"; badge.hidden = true;
logoWrap.appendChild(badge);
// A paw link in the editor
const edPaw = document.createElement("button");
edPaw.type = "button"; edPaw.className = "btn link gm-only"; edPaw.textContent = "🐾"; edPaw.title = "Somebody else has a schedule too..."; edPaw.setAttribute("aria-label","Bruiser’s schedule");
document.querySelector("#editor .ed-foot:last-child").appendChild(edPaw);
edPaw.addEventListener("click", e => { document.getElementById("editor").close(); openGame("bruisersched", e); });
// Footer art opens the school paper; the clock opens the bell room
document.querySelector("footer img").addEventListener("click", e => { if(S.started) openGame("bugle", e); });
document.getElementById("clock").addEventListener("click", e => { if(S.started) openGame("bellroom", e); });
// Lunch blocks open the cafeteria
document.getElementById("board").addEventListener("click", e => {
  const li = e.target.closest("li[data-lunch]");
  if(li && S.started) openGame("cafeteria", e);
});
// Type "squirrel" to make one run across the header
(() => { let buf = "";
  document.addEventListener("keydown", e => {
    if(!S.started || gmOpen() || talking || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.key.length !== 1) return;
    buf = (buf + e.key.toLowerCase()).slice(-8);
    if(buf === "squirrel"){ buf = "";
      const r = document.createElement("button"); r.type = "button"; r.className = "gm-runner"; r.textContent = "🐿️"; r.setAttribute("aria-label","Catch the squirrel");
      document.getElementById("top").appendChild(r);
      r.addEventListener("click", ev => { r.remove(); openGame("squirrelnet", ev); });
      setTimeout(() => r.remove(), 6200);
    }
  });
})();
// Little comments when tracker features get used during the hunt
let seenDone = new Set(timers.filter(t => t.done).map(t => t.id));
setInterval(() => {
  if(!S.started) return;
  timers.filter(t => t.done && !seenDone.has(t.id)).forEach(t => { seenDone.add(t.id); bubble(pick(["Your timer went off! I barked for you. You’re welcome.","DING! Timer! ...Wait, that wasn’t a bell. I’m still learning."]), [], 6000); bark(); });
}, 1000);
document.getElementById("schedSel").addEventListener("change", e => {
  if(!S.started) return;
  const v = e.target.value;
  if(v === "assembly") bubble("Ooh, an assembly. I ate a microphone at one once. Long story. Short microphone.", [], 6000);
  if(v === "delay") bubble("Snow covers smells. Two-hour delays are a DISASTER for detectives.", [], 6000);
  if(v === "early") bubble("Early dismissal! More time for naps. And for finding bones.", [], 6000);
});
document.getElementById("themeBtn").addEventListener("click", () => {
  if(S.started && currentTheme() === "dark" && !S.seen.doghouse) setTimeout(() => bubble("Ooh, it’s dark. Do you see that glowing up there? Paw prints...", [], 6000), 300);
});

function syncTracker(){
  document.body.classList.toggle("gm-on", S.started);
  document.body.classList.toggle("gm-hunt", S.started && !S.done && !S.seen.cafeteria);
  pill.textContent = S.done ? "🦴 Explore the school" : S.started ? "🦴 Bruiser’s hunt" : "";
  badge.hidden = !S.done;
}

/* ---------- the intro ---------- */
async function startHunt(){
  S.started = true; saveG(); syncTracker();
  bark();
  const r = await say([["bruiser","Oh, thank goodness. Somebody finally noticed me. Do you know how long I’ve been stuck in this logo? Since AUGUST."],
    ["bruiser","I’m Bruiser. Maple Hollow Bulldog. Professional good boy. And today... today is the worst day of my whole life."],
    {who:"bruiser", text:"Somebody took my bone.", choice:[["Your bone?","bone"],["Isn’t this a schedule tracker?","tracker"],["Who would do such a thing?","who"]]}]);
  if(r === "bone") await say([["bruiser","My BONE. Long. Beautiful. Smells like victory. I’ve had it since I was a puppy. Well. Since Tuesday. But it FEELS like since I was a puppy."]]);
  if(r === "tracker") await say([["bruiser","It WAS a schedule tracker. Now it’s a crime scene. Don’t worry, the bells still work. I checked."]]);
  if(r === "who") await say([["bruiser","I have a theory. It has a bushy tail. But I can’t prove anything. Yet."]]);
  await say([["bruiser","Here’s what I know. I had it at lunch. Then there was a pudding incident. Then... nothing. Gone."],
    ["bruiser","This school is way bigger than it looks. There are whole places hiding behind this page that the teachers don’t even know about."],
    ["bruiser","Start where I last had it. Click any LUNCH block on the schedule. It’s glowing. I made it glow. With my mind."],
    ["bruiser","If you get stuck, hit the Sniff button. My nose has never been wrong. Not ONCE. Except the clay thing. We don’t talk about the clay thing."]]);
  const lunch = document.querySelector(".day li[data-lunch]");
  if(lunch) lunch.scrollIntoView({block:"center", behavior: reduce() ? "auto" : "smooth"});
}
function offerHunt(){
  if(S.done) bubble("<b>I got my bone!</b><br>Want to keep poking around the school?", [["Explore", e => openGame("west", e)],["Not now", () => {}]]);
  else if(S.started) bubble("<b>Back on the case?</b><br>My bone is still out there...", [["Let’s go", e => openGame(S.last && SCENES[S.last] ? S.last : "west", e)],["Not now", () => {}]]);
  else bubble("<b>Psst! Hey... you.</b><br>Yeah, YOU. I need help. It’s an emergency.", [["Help Bruiser", () => startHunt()],["Not now", () => { S.snoozed = todayIso(); saveG(); }]], 20000);
}
// One click on the logo brings Bruiser back (five quick clicks still makes him bark)
(() => { let clicks = 0, t;
  logoWrap.addEventListener("click", () => { clicks++; clearTimeout(t); t = setTimeout(() => { if(clicks <= 2 && !talking) offerHunt(); clicks = 0; }, 450); });
})();

const sm = location.hash.match(/scene=(\w+)/);
if(sm && SCENES[sm[1]]){ S.started = true; setTimeout(() => openGame(sm[1]), 300); }
syncTracker();
if(!S.started && S.snoozed !== todayIso()) setTimeout(() => { if(!talking && !document.querySelector("dialog[open]")) offerHunt(); }, 2500);

// Testing aid: open any scene with #scene=name
window.__bruiser = {go:id => openGame(id), state:() => S, cues};
})();

