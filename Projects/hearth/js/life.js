// Hearth — the turn of village life — newDay, buildings, boats, the works, and the wildlife.
// Classic scripts sharing one global scope; the load order in index.html is the old single file’s order and it matters.
// ---------- life ----------
function newDay(){saidToday=new Set();pullsNow();
  const yr=yearOf(dayCount),s=sea();
  wakeDreams();
  // sprint 16: the day comes round again. On the anniversary of a death, whoever lost a partner or a parent walks up the hill —
  // the same mourn plumbing every grave visit uses, so the stone keeps its own count of who still comes.
  // Phase 2 found the once-a-year record being dropped: this used to skip anybody already mourning, so a widow who happened to be up
  // the hill for her own reasons on the anniversary itself got no line for it. Being already there is not a reason to forget the day.
  for(const p of people){if(p.dead||isKid(p))continue;
    for(const r of p.rels){if(r.k!=='partner'&&r.k!=='parent')continue;
      const gr=graves.find(g2=>g2.name===r.who);if(!gr||dayCount<=gr.d||((dayCount-gr.d)%YEAR)!==0)continue;
      // and names recycle here — a child gets named for an ancestor — so "is anybody by that name alive" is not the question. It was
      // the second thing dropping this record: a widow whose new daughter was named for her dead husband was read as not a widow.
      // A living namesake was born after the stone went up; nobody living can have carried the name before it.
      const q=byName(r.who);if(q&&q.born<gr.d)continue;
      if(!p.mourn)p.mourn=gr;
      if(dayCount-gr.d===YEAR){p.hist.push({d:dayCount,s:`walked up the hill a year to the day after ${gr.name} died, without anyone suggesting it`});
        if(R()<.6)say(`${B(p)} is up the hill early. It is a year to the day, and ${p.name} did not need the book to know it.`,false,'anniv')}
      break}}
  // the island shows its temper early, and once
  if(dayCount===8){const TL={kind:'It is, on the whole, a kind island; the weather forgives more than it punishes. Everyone has privately decided this, and nobody says it out loud, in case that changes it.',
    rainy:'It rains here more than anywhere anyone remembers living. The green is the payment, and the mud is the price.',
    dry:'It is a dry island. The sky here is generous with light and stingy with everything else. A well will matter, when there is one.',
    windy:'The wind never entirely stops on this island. Everything grows leaning slightly the same way, and by now so do the people.',
    cold:'It is a cold island. The winters will be long here, and wood will be worth more than it looks.'};
    say(TL[temper],true);addEvent('temper','the temper of the island',TL[temper])}
  // the year turns up its fortune card, at most one a year
  if(!arc&&yr!==arcYr&&seaDay()===1&&dayCount>YEAR&&R()<.32){const cands=[];
    if(s==='summer'&&temper!=='rainy')cands.push(['drought',temper==='dry'?3:1,6,10]);
    if(s==='winter')cands.push(['longwinter',temper==='cold'?3:1,3,3]);
    if((s==='spring'||s==='autumn')&&people.length>=10)cands.push(['fever',1,4,7]);
    if((s==='spring'||s==='summer')&&hasB('hut'))cands.push(['shoal',temper==='kind'?2:1,4,6]);
    if(cands.length){let sum=cands.reduce((a,c)=>a+c[1],0),r=R()*sum,c=cands[0];for(const cc of cands){r-=cc[1];if(r<=0){c=cc;break}}
      arcYr=yr;startArc(c[0],c[2]+((R()*(c[3]-c[2]+1))|0))}}
  arcDay();
  illDay();feudDay(); /* phase 6: the sickness has its own clock now, so a stray flag is not something the arc's ending sweeps up — see illDay */
  if(!want&&people.some(p=>p.short))people.forEach(p=>p.short=0); // and no rations, nobody eating last: the off-ramp is unconditional, not a roll
  wayDay(yr);faithDay();
  // the morning after a fire night, someone may walk out to stand where a grown story happens — and the first walk names the ground (sprint 13).
  // walkP only queues the errand; step() launches it once the light is up. An unnamed place is walked for certain; a named one, sometimes, again.
  if(storyDay===dayCount-1)queueStoryWalk();
  // and once a year, in spring, with enough named ground and an elder to lead and children to show: the walking of the bounds (sprint 14)
  if(s==='spring'&&seaDay()===3&&yr!==boundsYr&&lorePl.length>=2&&people.some(p=>isElder(p)&&!p.dead)&&people.some(p=>isKid(p)&&ageOf(p)>=5)&&R()<.6){boundsYr=yr;boundsP={d:dayCount}}
  // paths where people walk; cobbles once the village is big
  {let ch=false;const cob=houses.length>=10;for(let i=0;i<W*H;i++){const h=heat[i];heat[i]=h*.8;const t=tiles[i];if(t===WATER||t===FARM||t===ROCK)continue;
      if(h>26&&road[i]===0){road[i]=1;ch=true}else if(cob&&h>60&&road[i]===1){road[i]=2;ch=true}}
    if(ch){roadV++;if(roadV===1)say('There is a path now, worn between the fire and the fields, that nobody made on purpose.');else if(cob&&!saidToday.has('cob')&&road.some(r=>r===2)&&R()<.3)say(`Someone has started laying stones on the muddy stretch by the well. ${V()} has a street.`,false,'cob')}}
  // the old stones get noticed, and named
  if(ruin&&!ruinSeen&&dayCount>=2){ruinSeen=dayCount;const p=pick(people.filter(q=>!q.dead&&!isKid(q))||people);const what=ruin.kind==='circle'?'a ring of standing stones, some fallen, that nobody living set':'a length of old wall, tumbled, that nobody living built';
    say(`Beyond the trees there is ${what}. ${B(p)} says it is ${ruin.legend}, and that is what it will be called.`,true);p.hist.push({d:dayCount,s:`named the old stones: ${ruin.legend}`})}
  // once, someone decides to see the far island
  if(farIsle&&!voyage&&dayCount>=16&&people.length>=8&&landings.length&&R()<.09){const cand=people.filter(p=>!p.dead&&!isKid(p)&&!isElder(p)&&!p.partner&&!people.some(k=>k.parents.includes(p.name)));
    if(cand.length>=2){const wts=cand.map(p=>(has(p,'restless')?3:0)+(has(p,'brave')?2:0)+(has(p,'homesick')?2:0)+(has(p,'dreamy')?1.5:0)+(p.dreamFar?4:0)+.3);let sum=wts.reduce((a,b)=>a+b,0),r=R()*sum,p=cand[0];for(let i=0;i<cand.length;i++){r-=wts[i];if(r<=0){p=cand[i];break}}
      voyage={name:p.name,st:'decided',p,day:dayCount,back:R()<(has(p,'brave')?.75:has(p,'homesick')?.3:has(p,'restless')?.45:.55)}}}
  if(voyage&&voyage.st==='away'&&dayCount>=voyage.day+(voyage.back?voyage.n:4)){
    if(voyage.back){const l=landings[0];spawnBoat('return',l,{p:voyage.p})}
    else{voyage.st='stayed';farIsle.lit=true;say(`${B(voyage.p)} has not come back from the far island. Nobody says it at the fire, but at dusk they look that way.`,true);addEvent('stayed',`the ${sea()} ${voyage.name} did not come back from the far island`,`${voyage.name} did not come back from the far island. After that there was a light out there on clear nights, and everyone had an opinion about it.`);
      for(const q of people){const r=q.rels.find(r=>r.who===voyage.name);if(r)q.hist.push({d:dayCount,s:`stopped waiting for ${voyage.name} to come back from the far island`})}}}
  if(dayCount===10&&!village){village=pick(NAME1)+pick(NAME2);say(`By now the place has a name. Nobody decided it; it is simply ${village}, and has been for a while.`,true);addEvent('name',`the naming of ${village}`,`The place turned out to be called ${village}. Nobody decided it and nobody argued.`);document.getElementById('seedlbl').textContent=village+' · island '+seed.toString(36)}
  // The village keeps its own fire nights, and the stories get told whether the watcher is watching or not (sprint 12). Sprint 12 gave
  // it one a year, at midwinter, and thirty-five game-years of that is twenty-six tellings against five hundred chronicle entries:
  // seed 7 grew exactly one story in the whole time and so never had the two named places the walking of the bounds needs. A village
  // with a hall and something to tell does not wait for midwinter. Winter keeps its near-certainty; the other three seasons get a
  // night of it too, once there are enough people to sit round one fire.
  if(seaDay()===2&&people.length>=6&&chron.length>=4&&R()<(s==='winter'?.75:.4))tellStory(true);
  if(s!==lastSea){lastSea=s;say(SEASON_LINE[s],true);if(s==='winter'){const need=people.length*13;say(granary+food>=need?`The store holds ${granary}. It should see the village through.`:granary+food>=need*.5?`The store holds ${granary}. It will be a thin winter.`:`The store holds ${granary}, and that is not enough. Someone will have to go down to the ice with a line.`,true)}}
  // the works: once the village has its buildings, smaller ambitions surface, about one a year
  if(seaDay()===0&&dayCount>YEAR&&bldg.length>=6&&!bldgTgt&&!works.some(w=>!w.done)&&R()<.35){
    for(const k of WORK_ORDER){if(hasW(k))continue;const D=WORKS[k];if(!D.cond())continue;const s0=D.site();if(!s0)continue;
      works.push({wk:k,x:s0.x,y:s0.y,y0:yearOf(dayCount),done:false,prog:0});break}}
  // what the orchard and the hives give
  if(hasW('orchard')&&s==='autumn'){food+=1;if(seaDay()===0)say('The orchard lets go of its first windfalls, and the ground under the three trees is suddenly a place worth checking every morning.',false,'windfall')}
  if(hasW('hives')&&s==='summer'&&seaDay()===2){food+=3;say('The hives are opened, carefully, by whoever has the steadiest nerves this year. There is honey on the bread by evening.',false,'honey')}
  // ---------- the short winter (phase 6) ----------
  // Everything that has ever gone wrong on this island was weather, and weather is nobody's fault. This is the one that is somebody's.
  // When the store will not cover the winter a person counts it and says the number out loud, and after that every measure is a
  // decision: rations on everyone, one who takes more than a share in the dark and is seen, and an elder who quietly takes less.
  // Two doors, once a year at most. The reckoning is held at the turn of winter, where the village already counts the store out loud,
  // and it is measured against the cold season rather than against winter: nothing grows between the first frost and several days
  // into spring, and the island eats 2.8 measures a head a day (`.02` a step, 140 steps to the day), so a store that has to cover
  // about seven such days wants 19 a head — not the 13 the season line quotes for the five days of winter by themselves. Measured at
  // every turn of winter across ten game-years on seeds 7, 20260819 and 42, the store stands at 1.32 to 1.75 times that 13: never
  // once short by the old number, and short about one winter in four by this one. The second door is for a store that empties later
  // however it got that way, which is also the door the harness's starvation windows come through.
  if(!want&&wantYr!==yr&&people.length>=5&&
     ((s==='winter'&&seaDay()===0&&granary+food<people.length*COLD)||(s!=='spring'&&s!=='summer'&&granary+food<people.length*4)))declareWant();
  if(want){
    if(!want.raid&&granary>=4&&dayCount>want.d0&&R()<.16)wantRaid();
    if(want.gave<3&&R()<.2)wantShort()}
  // and the thaw, which is not a roll and not conditional on the store: spring comes whether the counting worked or not
  if(want&&(s==='spring'||s==='summer'||granary+food>=people.length*COLD))endWant();
  // hunger drives people away
  /* TG-26: not off the beach they landed on this week. The first ten days are the only stretch where a run of storms can empty the
     store before anyone has fished, and a held thunder from day 1 to 10 took one to three people off six islands in ten; natural
     weather never gets near it (30 islands, at most 6% of the first twenty days in thunder, nobody gone by day 40). The test comes
     before the draw, so an island that is not starving in its first ten days is on the stream it always was. */
  if(hunger>.7&&dayCount>FIRST_DAYS&&R()<hunger*.4){const cand=people.filter(p=>!p.dead&&!isKid(p)&&!people.some(k=>k.parents.includes(p.name)));if(cand.length>1){const wts=cand.map(p=>(has(p,'restless')?2.5:1)*(has(p,'homesick')?2.5:1)*(p.partner?.4:1));let sum=wts.reduce((a,b)=>a+b,0),r=R()*sum,p=cand[0];for(let i=0;i<cand.length;i++){r-=wts[i];if(r<=0){p=cand[i];break}}leave(p)}}
  if(yr!==lastYear){lastYear=yr;const oldest=people.filter(p=>!p.dead).sort((a,b)=>ageOf(b)-ageOf(a))[0];say(`A new year begins. ${oldest?B(oldest)+' is the eldest now, at '+ageI(oldest)+'.':''}`,true);
    {const yn=yearName(yr-1);if(yn&&yn!=='a quiet year')say(`The year that ended is already being called ${yn}. Nobody decided that either.`,true)} /* sprint 16: the year's name arrives the way the village's did */
    forgetSongs();
    if(hasWay(3)&&bookYr!==yr){bookYr=yr;addEvent('book',`the book of days, year ${yr-1}`,`The book of days for year ${yr-1}: ${people.length} people, ${houses.length} ${houses.length===1?'house':'houses'}, ${graves.length} ${graves.length===1?'stone':'stones'} on the hill, ${granary} in the store at the turn. Written fair, and argued over anyway.`)}
    // sometimes, in a kind year, one of the ones who left comes back
    if(gone.length&&retYr!==yr&&people.length<popCap()&&food+granary>people.length*5&&landings.length&&R()<.4){retYr=yr;
      const g=gone[gone.length-1];if(!names.has(g.name))spawnBoat('return2',landings[0],{ret:g})}}
  const alive=people.filter(p=>!p.dead);
  // grow up
  for(const p of alive)if(p.child&&!isKid(p)){p.child=false;p.tr=[];const par=p.parents.map(byName).filter(Boolean);
    if(par.length&&R()<.5)p.tr.push(pick(par[0].tr));while(p.tr.length<2){const t=pick(TRAITS);if(!p.tr.includes(t))p.tr.push(t)}
    p.hist.push({d:dayCount,s:'grown now, and took up work beside the others'});meet(p,0,2);feudInherit(p);say(`${B(p)} is fourteen and grown, and no longer follows anyone around the fields.`);addEvent('grown',`the year ${p.name} came of age`,`${p.name} turned fourteen and went to work beside the others.`);
    const m0=p.shadN?byName(p.shadN):null; // the years of following someone around, asking why, were an apprenticeship all along
    if(m0&&m0.craft>=0){p.craft=m0.craft;p.cxp=.1;p.hist.push({d:dayCount,s:`took up ${CRAFT_WORK[m0.craft]}, the way ${m0.name} does it`});say(`${B(p)} goes first to ${m0.name}'s work, having watched it for years.`)}}
  // friendships drift into being
  if(alive.length>2&&R()<.35){const a=pick(alive),b=pick(alive);if(a!==b&&!isKid(a)&&!isKid(b)&&a.rels.length<5&&b.rels.length<6&&!a.rels.some(r=>r.who===b.name)){relate(a,b,'friend');say(`${B(a)} and ${B(b)} have started eating together. Nobody comments.`)}}
  // sprint 16: the dead get said out loud. An elder who knew somebody under a stone tells a child about them, so the names keep working.
  // Two things were wrong with it and the decade run found both. The elder was picked blind and then asked whether they had known any
  // of the dead, so most days the roll landed on somebody with nothing to tell; the elders who knew somebody are the ones who get
  // picked now. And the telling was only written down three times in ten, which left the whole system with almost no durable trace —
  // thirty-five game-years on seed 20260819 produced not one. What the child keeps is the only record there is, so the child keeps it.
  // Phase 5: knowing somebody is symmetric and this only ever asked one side of it — an elder counted only if the *dead* person's
  // rels named them. Those lists cap at five or six entries, so on 543 to 618 days out of 700, measured on two seeds and unchanged by
  // anything phase 5 did, there was no elder who qualified and the whole system fired about once per thirty-five game-years. A living
  // person's rels keep pointing at the dead — nothing strips them when somebody dies — so the other half was there the whole time.
  // knewDead() is what the filter and the pick both ask, which is also what stops pick() ever being handed an empty array: the two
  // used to be hand-copied predicates, and one of them widening without the other is an undefined `d2` and a thrown newDay().
  // Phase 7: "knew" is "outlived". An elder has somebody to tell about if they were on the island the day that person was carried up
  // the hill — the death day comes off the grave, which is packed; the dead pack as a name and a rels list — and the ones they actually
  // knew are still told about first. Measured on the decade run against main's own islands, this widening is small: an elder with
  // somebody to tell about on 92 days of the 92 with an elder and a child alive at all on seed 7 (90 under the rels rule), and 199 of
  // 284 on 20260819 (168 before). Phase 5's symmetric rels had already done most of it, and "fired zero times in 240 days" was stale —
  // main tells 3 and 4 children in 700 days. What throttles it is the island making an elder at all, and the roll stays .05.
  // The child, for their part, has to have been unborn or under five on that day — five is the age a child can be told at all, so this is
  // "somebody from before you can remember" — or the elder is telling them about somebody they carried up the hill themselves, which
  // the old line ("who died before you were born") called a thing it was not. The line the child keeps says which side of the birth it fell.
  tellOfDead(alive);
  // partnerships
  const single=alive.filter(p=>!p.partner&&!isKid(p)&&ageOf(p)>=18&&ageOf(p)<58);
  for(const a of single){if(a.partner)continue;const fr=a.rels.filter(r=>r.k==='friend').map(r=>byName(r.who)).filter(b=>b&&!b.partner&&!isKid(b)&&ageOf(b)>=18&&ageOf(b)<58&&!b.dead&&!a.parents.includes(b.name)&&!b.parents.includes(a.name));
    if(fr.length&&R()<.16){const b=pick(fr);a.partner=b.name;b.partner=a.name;a.rels=a.rels.filter(r=>r.who!==b.name);b.rels=b.rels.filter(r=>r.who!==a.name);relate(a,b,'partner');
      const s=`decided, with ${b.name}, to build a house together`;a.hist.push({d:dayCount,s});b.hist.push({d:dayCount,s:`decided, with ${a.name}, to build a house together`});a.wantHouse=b.wantHouse=true;
      // give up separate homes
      for(const p of[a,b])if(p.home){p.home.owners=p.home.owners.filter(n=>n!==p.name);p.home=null}
      say(`${B(a)} and ${B(b)} have decided to build a house together. There is a lot of nodding around the fire.`);addEvent('partner',`the spring ${a.name} and ${b.name} built their house`.replace('the spring','the '+seasonOf(dayCount)),pick([`${a.name} and ${b.name} decided to build a house together, which surprised nobody.`,`${a.name} and ${b.name} paced out a plot for the two of them, and there was a lot of nodding about it.`,`${a.name} and ${b.name} stopped pretending and started building.`]))}}
  // births
  for(const a of alive){if(!a.partner||a.child)continue;const b=byName(a.partner);if(!b||b.dead||a.name>b.name)continue;
    if(a.home&&a.home===b.home&&ageOf(a)<46&&ageOf(b)<46&&people.length<popCap()+BIRTH_OVER&&food>people.length*3&&R()<(people.length<28?.025:.01)){
      const kids=people.filter(p=>p.parents.includes(a.name)&&!p.dead).length;if(kids>=3)continue;
      let nm=null;const anc=dead.filter(d=>d.rels.some(r=>r.who===a.name||r.who===b.name)&&!names.has(d.name));
      if(anc.length&&R()<.6)nm=pick(anc).name;
      const k=addPerson(a.home.x+1,a.home.y+2.4,{child:true,age:0,name:nm,parents:[a.name,b.name],how:`born in the ${seasonOf(dayCount)} of year ${yearOf(dayCount)}, to ${a.name} and ${b.name}`+(nm?`, and named for ${nm} who came before`:'')});
      relate(a,k,'child');relate(b,k,'child');k.home=a.home;k.col=R()<.5?a.col:b.col;k.hair=R()<.5?a.hair:b.hair;k.fSk=R()<.5?skinOf(a):skinOf(b); /* sprint 16: the face carries the family */
      const s=`a child, ${k.name}, was born`;a.hist.push({d:dayCount,s});b.hist.push({d:dayCount,s});
      say(`A child is born to ${B(a)} and ${B(b)}. They call the child ${B(k)}${nm?', after '+nm:''}.`);addEvent('birth',`the ${seasonOf(dayCount)} ${k.name} was born`,`A child, ${k.name}, was born to ${a.name} and ${b.name} in the ${seasonOf(dayCount)}.`);birthCue()}}
  // old age
  for(const p of alive){const a=ageOf(p);if(a<55)continue;const u=(a-54)/18,chance=u*u*u;if(R()<chance)die(p)}
  feudDay(); /* TG-48: and again, because the old die after the first call at the top of this day, and a feud naming somebody just buried is not one for another day. No draw is made here. */
  for(const p of people)trimHist(p); /* a long life earns more lines than anyone reads; the first one and the last HIST_MAX-1 keep */
  autoSaveTick();
}
// The morning's story walk, split out of newDay so unit.mjs can call it. The first unnamed story that has ground today is walked for
// certain; with none, a named one is walked again one morning in four. A story with no ground (a grown kiln or book of days, a mill
// story with the mill gone) used to be taken as the head of the queue every morning and walked nowhere, so nothing behind it was
// ever named and nothing named was ever walked again (#922). It is passed over now. No draw from R() that the old line did not make
// on an island with no such story, so those islands are the same islands.
function queueStoryWalk(){const cand=chron.filter(e=>e.gr&&LORE_PLACE[e.kind]);if(!cand.length)return;
  const named=cand.filter(e=>lorePl.includes(e.kind)),un=cand.find(e=>!lorePl.includes(e.kind)&&LORE_PLACE[e.kind].at());
  const e=un||(named.length&&R()<.25?named[(R()*named.length)|0]:null);
  if(e){const D=LORE_PLACE[e.kind],pos=D.at();if(pos)walkP={d:dayCount,k:e.kind,l:D.l,x:pos.x,y:pos.y,named:lorePl.includes(e.kind)}}}
// ---------- the short winter: the reckoning, the raid, the one who eats last, and the thaw (phase 6) ----------
// Whoever keeps the store counts it. If nobody keeps the store the eldest does, because somebody has to, and the saying of the number
// out loud is the whole point: hunger on this island used to be a stat that went up.
function declareWant(){const cand=people.filter(p=>!p.dead&&!isKid(p));if(!cand.length)return;
  const keep=cand.filter(p=>p.craft===4).sort((a,b)=>b.cxp-a.cxp)[0]||cand.slice().sort((a,b)=>ageOf(b)-ageOf(a))[0];
  const need=people.length*COLD,have=granary+food,yr=yearOf(dayCount);
  wantYr=yr;want={d0:dayCount,by:keep.name,gave:0,raid:0,rv:0};
  say(`${B(keep)} counts the store twice, and out loud the second time: ${have} against a cold season that wants ${need}. From tonight everyone eats a little less, and everyone knows exactly why.`,true);
  addEvent('want',`the short winter of year ${yr}`,`In year ${yr} ${keep.name} counted the store against the cold season and found ${have} where ${need} was wanted. ${V()} went onto rations that night, and every measure taken out of the store after that was a decision somebody had made.`);
  keep.hist.push({d:dayCount,s:'counted the store against the cold season and said the number out loud'})}
// One person takes more than the share, in the dark, and one person sees it. What it costs is not the measures. A partner and
// anyone in a parent-or-child line are out of the witness pool: turning either of those into a rival would break the kinship they are.
function wantRaid(){if(!want)return;const cand=people.filter(p=>!p.dead&&!isKid(p));if(cand.length<2)return;
  let p,w;
  // a second short winter inside a feud is the same feud's doing: it is the same one at the store and the same one who sees, and
  // nobody on the island is surprised. That is the raid attached to the feud that is already open rather than a second pair, so the
  // chronicle's raids and its endings still account for each other (a raid labelled `again` is inside an open feud, not the start of one).
  const again=!!feud;
  if(again){p=byName(feud.rv[0]);w=byName(feud.rv[1]);if(!p||!w||p.dead||w.dead)return;feud.n++}
  else{
  const wts=cand.map(p=>(people.some(k=>!k.dead&&isKid(k)&&k.parents.includes(p.name))?3:1)*(has(p,'restless')?1.5:1)*(has(p,'gentle')?.4:1)*(has(p,'patient')?.6:1));
  let sum=wts.reduce((a,b)=>a+b,0),r=R()*sum;p=cand[0];for(let i=0;i<cand.length;i++){r-=wts[i];if(r<=0){p=cand[i];break}}
  const kin=q=>p.parents.includes(q.name)||q.parents.includes(p.name);
  const pool=cand.filter(q=>q!==p&&q.name!==p.partner&&!kin(q));if(!pool.length)return;
  const keep=byName(want.by);
  w=(keep&&keep!==p&&!keep.dead&&keep.name!==p.partner&&!kin(keep)&&R()<.5)?keep:pool[(R()*pool.length)|0]}
  const took=Math.min(granary,3+((R()*3)|0));granary-=took;want.raid=1;want.rv=[p.name,w.name];
  if(!again)startFeud(p,w); /* phase 6, third increment: the pair has somewhere to live now, between this night and whatever ends it */
  if(again){say(`Somebody has been at the store in the dark again, and again it is ${B(w)} who knows who. ${B(p)} came out of it carrying more than a measure, the same as last time, and the two of them go on not speaking about it, the same as last time.`,true);
    addEvent('raid',`the ${sea()} ${p.name} went to the store in the dark again`,`In the short winter of year ${yearOf(dayCount)} ${p.name} went to the store at night a second time and took ${took} measures, and it was ${w.name} who saw it, a second time. Nobody in ${V()} was surprised, and that was its own kind of cost.`);
    p.hist.push({d:dayCount,s:'went to the store in the dark a second winter, and was seen by the same person'});
    w.hist.push({d:dayCount,s:`saw ${p.name} come out of the store at night a second winter, and said nothing a second time`});return}
  say(`Somebody has been at the store in the dark. ${B(w)} knows who, having seen ${B(p)} come out of it carrying more than a measure, and neither of them has said one word about it since.`,true);
  addEvent('raid',`the ${sea()} ${p.name} went to the store in the dark`,`In the short winter of year ${yearOf(dayCount)}, ${p.name} took ${took} measures out of the store at night, and ${w.name} saw it happen and said nothing. It cost the store ${took} measures and cost the two of them rather more, and only one of those was ever going to be got back.`);
  p.hist.push({d:dayCount,s:'took more than a share out of the store one night in the short winter, and was seen'});
  w.hist.push({d:dayCount,s:`saw ${p.name} come out of the store at night, and said nothing, which was its own decision`})}
// The same winter decided the other way. An elder stands down from their measure and calls it not being hungry, which fools nobody.
function wantShort(){if(!want)return;const eld=people.filter(p=>!p.dead&&isElder(p)&&!p.short);
  if(!eld.length||!people.some(p=>!p.dead&&isKid(p)))return;
  const e=eld[(R()*eld.length)|0];e.short=1;want.gave++;
  say(`${B(e)} has taken to eating after everyone else, and less, and calling it not being hungry. Nobody is fooled and nobody says so.`,true);
  e.hist.push({d:dayCount,s:'ate last and ate less through the short winter, so that the children would not have to'});
  if(want.gave===1)addEvent('gave',`the short winter ${e.name} ate last`,`Through the short winter of year ${yearOf(dayCount)}, ${e.name} took to eating after everyone else and taking less, and called it not being hungry. The children ate what was not taken. The whole of ${V()} knew, and nobody made ${e.name} stop.`)}
// The thaw. Every state the famine turned on turns off here — the rations, the elders eating last, and the rivalry the raid made,
// which mends more often than it does not and is written down either way, because a thing that did not mend is a fact about a village too.
function endWant(){if(!want)return;const w0=want;want=null;
  for(const p of people)if(p.short){p.short=0;p.hist.push({d:dayCount,s:'went back to a full measure at the thaw, and said nothing about that either'})}
  say(`The store is not empty and the winter is behind. ${V()} goes back to full measures, and the first meal of it is eaten far too fast by everybody.`,true);
  addEvent('thaw',`the end of the short winter of year ${yearOf(w0.d0)}`,`The short winter of year ${yearOf(w0.d0)} ended the way they do: the ground softened, the boats went out, and the store stopped being counted twice a day. ${V()} came out of it lean, and ${plural(people.length,'person','people')} still standing on it.`);
  // no raid this winter — or the thing the raid made has already ended some other way, at a fire or a bedside, and was written down
  // when it did (phase 6, third increment: the feud is the record now, and endFeud is its one door out)
  if(!w0.rv||!feud)return;
  const a=byName(feud.rv[0]),b=byName(feud.rv[1]);
  // three endings, not two: the third is that one of them is not here to square it with, and a village keeps that as a fact too
  if(!a||!b||a.dead||b.dead){endFeud('thawgone');return}
  if(R()<.6)endFeud('thaw');
  else{feud.kept=1;say(`The winter is over and ${B(a)} and ${B(b)} are still not speaking. It stopped being about the store some time ago.`,true);
    addEvent('kept',`the ${sea()} it was not squared`,`The short winter ended and ${b.name} went on looking at ${a.name} a certain way across the fire. It had stopped being about the store well before that.`);
    a.hist.push({d:dayCount,s:`came out of the short winter with ${b.name} still not speaking to them`});
    b.hist.push({d:dayCount,s:`came out of the short winter still not speaking to ${a.name}`})}}
// ---------- the feud: a rival pair given somewhere to live between the night at the store and whatever ends it (phase 6) ----------
// Before this a rivalry was a label on two people that the flavour lines read and nothing else did. The raid made one on purpose and
// the thaw ended it three ways, and between those two moments nothing on the island was any different for it. Now the pair has
// somewhere to live. `feud` is the record, on the shape `want` and `ill` already have; while it lives the two work at .8 (workRate),
// neither goes where the other is standing (`shunned`, read by the idle detours in sim.js), the two never stop to talk (`apart`),
// and their children keep the distance without being told — and one who comes of age while it is still going takes it up
// (`feudInherit`). One door in, which only the raid walks through, and one door out, and the endings copy endWant's three: squared,
// at the thaw or a fire night or by somebody sitting up with the other one or in a dream; walked off at the walking of the bounds;
// parted, because one of the two is not on the island to settle it with; and worn, at FEUDD days, which is the cap (#73). Every
// ending is one chronicle entry, so the raids and the endings account for each other and `strain` can hold them to it.
const feudWith=p=>{if(!feud||!p)return null;const o=p.name===feud.rv[0]?feud.rv[1]:p.name===feud.rv[1]?feud.rv[0]:null;return o?byName(o)||null:null};
const feudSide=p=>!feud||!p?0:(p.name===feud.rv[0]||p.parents.includes(feud.rv[0]))?1:(p.name===feud.rv[1]||p.parents.includes(feud.rv[1]))?2:0;
const apart=(p,q)=>{if(!feud)return false;const a=feudSide(p),b=feudSide(q);return !!(a&&b&&a!==b)};   /* the two, or their children, across the line from each other */
const shunned=(p,x,y)=>{const o=feudWith(p);return !!(o&&!o.dead&&!o.inBoat&&hyp(o.x-x,o.y-y)<FEUDR)};   /* would going there mean standing near the other one */
function startFeud(a,b){if(feud||!a||!b||a===b)return false;feud={d0:dayCount,rv:[a.name,b.name],kept:0,n:1};
  for(const [x,y] of [[a,b],[b,a]]){const r=x.rels.find(r2=>r2.who===y.name);if(r)r.k='rival';else x.rels.push({who:y.name,k:'rival'})}
  return true}
// How likely the two are to end it at a fire, as a number, for the reason illChance is one: the harness asserts on the rule itself.
// Gentle helps, proud and stubborn hurt, and every year it has gone on makes the two of them a little more tired of it.
function feudChance(a,b){const any=t=>has(a,t)||has(b,t);
  return .4+(any('gentle')?.2:0)-((any('stubborn')||any('proud'))?.2:0)+Math.min(.2,(feud?dayCount-feud.d0:0)/YEAR*.1)}
function feudDay(){if(!feud)return;const a=byName(feud.rv[0]),b=byName(feud.rv[1]);
  if(!a||!b||a.dead||b.dead){endFeud('gone');return}
  if(dayCount-feud.d0>=FEUDD)endFeud('worn')}
// A child of one of them who comes of age while it is still going takes it up. Nobody asks them to. That is how these are inherited.
function feudInherit(p){if(!feud)return false;const s=feudSide(p);if(!s||p.name===feud.rv[0]||p.name===feud.rv[1])return false;
  const o=byName(feud.rv[2-s]);if(!o||o.dead)return false;
  const r=p.rels.find(r2=>r2.who===o.name),r2=o.rels.find(x=>x.who===p.name);
  if(r)r.k='rival';else p.rels.push({who:o.name,k:'rival'});if(r2)r2.k='rival';else o.rels.push({who:p.name,k:'rival'});
  p.hist.push({d:dayCount,s:`grew up on one side of the thing between ${feud.rv[0]} and ${feud.rv[1]}, and took it up without being asked`});
  o.hist.push({d:dayCount,s:`found ${p.name}, grown now, not speaking to them either, and understood exactly why`});
  return true}
function endFeud(how,who){if(!feud)return;const f=feud;feud=null;
  const a=byName(f.rv[0]),b=byName(f.rv[1]),yrs=dayCount-f.d0,since=f.kept?'the short winter':'the night at the store';
  const long=yrs>=YEAR?(yrs<YEAR*2?'a year and more':`${Math.floor(yrs/YEAR)} years`):'a season or two';
  if(how==='gone'||how==='thawgone'){const g=a&&!a.dead?f.rv[1]:f.rv[0],h=g===f.rv[0]?f.rv[1]:f.rv[0],s=byName(h);
    if(how==='thawgone'){say(`Whatever there had been between ${f.rv[0]} and ${f.rv[1]} since that night at the store ends here, and not by being settled.`,true);
      addEvent('parted',`the ${sea()} it was left unsettled`,`${f.rv[0]} and ${f.rv[1]} never squared what happened at the store in the short winter. ${g} is not on the island to square it with any more, and whoever is left carries both halves of it.`)}
    else{say(`Whatever there was between ${f.rv[0]} and ${f.rv[1]} ends this morning, with ${g} gone, and it does not end by being settled.`,true);
      addEvent('parted',`the ${sea()} it was left unsettled`,`${f.rv[0]} and ${f.rv[1]} never settled what was between them since ${since}. ${g} is not on the island to settle it with any more, and ${h} carries both halves of it.`)}
    if(s)s.hist.push({d:dayCount,s:`was left carrying both halves of the thing with ${g}, there being nobody to settle it with`});
    return}
  if(how==='worn'){
    say(`Nobody can say any more what ${B(a)} and ${B(b)} fell out over, the two of them included. It has stopped being a feud and become a habit, and the village stops counting it.`,true);
    addEvent('worn',`the ${sea()} nobody could remember what it was about`,`After ${long} nobody in ${V()} could say what ${a.name} and ${b.name} had fallen out over, and neither could they. It was not settled. It was worn out, which is a different thing, and the village stopped counting it.`);
    a.hist.push({d:dayCount,s:`stopped being able to say what the thing with ${b.name} had been about, and did not stop`});
    b.hist.push({d:dayCount,s:`stopped being able to say what the thing with ${a.name} had been about, and did not stop`});return}
  // everything else mends it, and the only difference is how
  for(const [x,y] of [[a,b],[b,a]]){const r=x.rels.find(r2=>r2.who===y.name);if(r)r.k='friend'}
  if(how==='thaw'){
    say(`${B(b)} says, out of nothing in particular, that a hungry winter is not a character. ${B(a)} does not answer, and the two of them stack wood together the whole afternoon.`,true);
    addEvent('squared',`the ${sea()} ${a.name} and ${b.name} squared it`,`What ${a.name} took out of the store in the short winter was never mentioned again, and by the thaw ${b.name} had decided that a hungry winter is not a character. They stacked wood together all one afternoon on it, and that was the whole of the conversation.`);
    a.hist.push({d:dayCount,s:`squared it with ${b.name} at the thaw, without either of them saying what it was about`});
    b.hist.push({d:dayCount,s:`squared it with ${a.name} at the thaw, without either of them saying what it was about`})}
  else if(how==='fire'){
    say(`Near the end of it ${B(a)} and ${B(b)} are on the same log, which nobody saw happen, and are passing the one cup between them.`,true);
    addEvent('squared',`the night ${a.name} and ${b.name} sat on the same log`,`It was at a fire night, ${long} after ${since}, that ${a.name} and ${b.name} ended up on the same log. Nobody saw it happen and nobody mentioned it, and it was over.`);
    a.hist.push({d:dayCount,s:`ended up on the same log as ${b.name} at a fire night, and let it stay ended`});
    b.hist.push({d:dayCount,s:`ended up on the same log as ${a.name} at a fire night, and let it stay ended`})}
  else if(how==='nursed'){const n=who===b?b:a,s=n===a?b:a;
    say(`${B(n)} sits up with ${B(s)}, who has not had a word for ${n.name} since ${since}. Neither of them mentions that either, and by morning it is over.`,true);
    addEvent('squared',`the ${sea()} ${n.name} sat up with ${s.name}`,`${s.name} took the sickness, and it was ${n.name} who sat up with them — the same ${n.name} who had not spoken to them since ${since}. Neither of them ever explained it, and neither of them went back to it afterwards.`);
    n.hist.push({d:dayCount,s:`sat up with ${s.name}, who had not been speaking to them until that night`});
    s.hist.push({d:dayCount,s:`was nursed through it by ${n.name}, of all people, and stopped not speaking to them`})}
  else if(how==='dreamt'){
    say(`${B(a)} and ${B(b)}, who have not spoken since ${since}, walk down to the fields together. Neither of them mentions a dream.`,true);
    addEvent('squared',`the ${sea()} ${a.name} and ${b.name} made it up`,`${a.name} and ${b.name} stopped not speaking overnight, ${long} after ${since}, and neither would explain it.`);
    a.hist.push({d:dayCount,s:`made it up with ${b.name}, and could not say why`});b.hist.push({d:dayCount,s:`made it up with ${a.name}, and could not say why`})}
  else if(how==='bounds'){
    say(`${B(a)} and ${B(b)} walk the bounds in the same line, at the same pace, because they were told to, and by the last stone it is not being kept up any more.`,true);
    addEvent('walked',`the spring ${a.name} and ${b.name} walked the bounds`,`In the spring of year ${yearOf(dayCount)} the elder leading the walking of the bounds put ${a.name} and ${b.name} in the same line, behind the children, and walked them round every named place at the same pace. It was not discussed. By the last stone there was nothing left to keep up.`);
    a.hist.push({d:dayCount,s:`was walked round the bounds in the same line as ${b.name}, and let it go somewhere along the way`});
    b.hist.push({d:dayCount,s:`was walked round the bounds in the same line as ${a.name}, and let it go somewhere along the way`})}}
// sprint 9: the island keeps itself. Written at each dawn; read back at boot when no link is pinned in the address bar.
function autoSave(){if(LIVE)return;try{store('auto',lzEnc(JSON.stringify(pack())))}catch(e){}}
// The LZ of a 500-day island measured 26 ms, and at the generational speed a day goes by in about half a second, so a dawn autosave
// there is a third of the frame budget spent on a thing nobody is waiting for. It writes every tenth day while the speed is up, and
// once more the moment the speed comes down (setSpeed). Nothing here draws from R(), and no decision in the simulation reads it.
let autoDay=-99;
function autoSaveTick(){if(speed>=FAST&&dayCount>=autoDay&&dayCount-autoDay<10)return;autoDay=dayCount;autoSave()} /* dayCount<autoDay is a new island started at speed */
// sprint 16: what passes between two people who stop to talk. Fresh news enters the world at whichever chat happens nearest to it —
// the elder of the two "was there" — and then walks person to person until a fire night collects it and it stops being news.
function chatNews(p,q){const fresh=h=>h&&h.d>=dayCount-3;
  if(!fresh(p.heard)&&!fresh(q.heard)){const e=events[events.length-1];
    if(e&&e.d>=dayCount-3&&R()<.5){(ageOf(p)>=ageOf(q)?p:q).heard={l:e.label,d:e.d,f:0}}}
  if(fresh(p.heard)&&(!fresh(q.heard)||p.heard.d>q.heard.d))q.heard={l:p.heard.l,d:p.heard.d,f:p.name};
  else if(fresh(q.heard)&&(!fresh(p.heard)||q.heard.d>p.heard.d))p.heard={l:q.heard.l,d:q.heard.d,f:q.name};
  if(R()<.05)p.hist.push({d:dayCount,s:`fell into talk with ${q.name} on the way past, and the work waited the little it took`})}
// A song nobody has called for in years starts to go. Sprint 16 built a song that could be lost and then handed it to every pair of
// ears on the island, which meant it never could be: thirty-five game-years produced a song with forty-seven knowers out of
// forty-eight people, and not one song has ever been lost outside a forced test. Two changes, phase 2. A tune is picked up only by
// the ones with a tune in them (tellStory), and one that has gone three years unsung slips out of the ones who never had much of an
// ear for it, faster than out of the ones who did. sg.d is the day it was last sung now, not the day it was made; an old save's
// composition day reads as an unsung song, which is what it is.
function forgetSongs(){for(const sg of songs){if(sg.lost||dayCount-sg.d<YEAR*3)continue;
    sg.kn=sg.kn.filter(n=>{const q=byName(n);return !q||R()>=(musical(q)?.28:.55)});   // names of the dead stay in the list; they are not the ones forgetting
    if(people.some(q=>!q.dead&&sg.kn.includes(q.name)))continue;
    sg.lost=1;const lbl=chron[sg.ci]?chron[sg.ci].label:'the island';
    say(`Nobody has asked for the song of ${lbl} in years, and this year nobody at the fire can find the start of it. The story is still told, plainly now.`,true);
    addEvent('songlost',`the losing of the song of ${lbl}`,`The song of ${lbl} went years without being sung, and then it could not be: the last of the ones who had the tune had stopped being able to find it. It was never written down, because it never needed to be, until it did.`)}}
// sprint 16: a song lives only in the people who carry it. When the last of them goes, it goes with them — the story stays; the tune does not.
function loseSongs(p,how){for(const sg of songs){if(sg.lost||!sg.kn.includes(p.name))continue;
    if(people.some(q=>!q.dead&&q!==p&&sg.kn.includes(q.name)))continue;
    sg.lost=1;const lbl=chron[sg.ci]?chron[sg.ci].label:'the island';
    say(`Nobody now knows the tune of ${lbl}. The story is still told, plainly now. The song went ${how==='left'?'out in the boat':'up the hill'} with ${p.name}.`,true);
    addEvent('songlost',`the losing of the song of ${lbl}`,`When ${p.name} ${how==='left'?'sailed':'died'}, the song of ${lbl} went too — ${p.name} was the last who had the tune. It was never written down, because it never needed to be, until it did.`)}}
function remove(p){p.dead=true;p.alive=false;names.delete(p.name);people=people.filter(q=>q!==p);
  if(p.home){p.home.owners=p.home.owners.filter(n=>n!==p.name)}
  if(p.tgt&&p.tgt.claimed)p.tgt.claimed=false;
  if(selected===p)showCard(null)}
// Phase 5: once there is a named place out there, the ones the island cannot feed have somewhere to go rather than only somewhere to
// leave. Who turns the boat that way is read off the person, not off a roll — the brave, the restless and the one who dreamt of it —
// so this costs no R() draw and the character does the deciding. p.far is what makes a returning boat able to bring somebody back.
function leave(p){remove(p);const s=sea();
  const far=!!(farIsle&&farKnown()&&(has(p,'brave')||has(p,'restless')||p.dreamFar));p.far=far?1:0;
  gone.push(p);loseSongs(p,'left');
  say(far?`${B(p)} takes the small boat at first light and turns it for ${farN()}, quietly, so as not to be talked out of it. There was not enough to go round.`
        :`${B(p)} takes the small boat at first light, quietly, so as not to be talked out of it. There was not enough to go round.`,true);
  if(far){addEvent('farleft',`the ${s} ${p.name} sailed for ${farN()}`,`${p.name} took the small boat in a hungry ${s} and turned it for ${farN()}, which at least is a place, and can be looked at from the shore afterwards.`);
    farCross('left',`${p.name} sailed for ${farN()} in a hungry ${s}`)}
  else addEvent('left',`the ${s} ${p.name} sailed away`,`${p.name} took the small boat and left in a hungry ${s}. There had not been enough to go round.`);
  for(const t of thingsOf(p.name)){t.holder=0;t.hist.push({d:dayCount,s:`left on the shelf in the hall the morning ${p.name} sailed, on purpose, where it would be found`})}
  for(const q of people){const r=q.rels.find(r=>r.who===p.name);if(!r)continue;q.hist.push({d:dayCount,s:`watched ${p.name} sail ${far?'for '+farN():'away'} in a hungry ${s}`});if(r.k==='partner')q.partner=null}}
// Phase 7: pulled out of newDay so the harness can roll it on its own, away from the old-age roll that takes a sixty-five-year-old one day in four.
function tellOfDead(alive){
  const knewDead=(p,d2)=>!!(d2.rels&&d2.rels.some(r=>r.who===p.name))||p.rels.some(r=>r.who===d2.name);
  const graveOf=d2=>graves.find(g=>g.name===d2.name),bornOn=p=>p.born-(p.age0||0)*YEAR;
  const outlived=(p,d2)=>{const g=graveOf(d2);return knewDead(p,d2)||(!!g&&g.d>p.born)};
  const tooSmall=(kd,d2)=>{const g=graveOf(d2);return !!g&&g.d<bornOn(kd)+5*YEAR};
  /* TG-26: the teller used to have to be an elder, and seed 7 has somebody past sixty on 57 days in 700, so the island's only
     durable record of a generation fired about once in thirty-five years. A grown adult who remembers the dead can tell it too —
     remembers: was five or more the day the stone went up, the same five the child is measured against — and an elder still goes
     first when there is one. The draws are the elder roll's draws, so a day with an elder to tell it is the stream it always was. */
  const recalls=(p,d2)=>{const g=graveOf(d2);return knewDead(p,d2)||(!!g&&g.d>=bornOn(p)+5*YEAR)};
  if(dead.length&&R()<.05){const kds=alive.filter(p=>isKid(p)&&ageOf(p)>=5);
    const can=(p,d2)=>outlived(p,d2)&&kds.some(kd=>tooSmall(kd,d2));
    let elds=alive.filter(p=>isElder(p)&&dead.some(d2=>can(p,d2)));
    if(!elds.length)elds=alive.filter(p=>!isKid(p)&&!isElder(p)&&dead.some(d2=>recalls(p,d2)&&can(p,d2)));
    if(elds.length){const el=pick(elds);const pool=dead.filter(d2=>can(el,d2)&&(isElder(el)||recalls(el,d2))),kn=pool.filter(d2=>knewDead(el,d2));
      const d2=pick(kn.length?kn:pool),kd=pick(kds.filter(kd=>tooSmall(kd,d2))),g=graveOf(d2);
      say(`${B(el)} tells ${B(kd)} about ${d2.name}, who is under one of the stones on the hill, and ${kd.name} repeats the name to get it right.`,false,'tolddead');
      kd.hist.push({d:dayCount,s:`was told about ${d2.name}, who died ${g.d<bornOn(kd)?`before ${kd.name} was born`:`when ${kd.name} was too small to remember`}`})}}
}
function die(p){remove(p);dead.push(p);loseSongs(p,'died');
  // grave on the hill
  const k=graves.length,gx=hill.x+((k%4)-1.5)*1.6,gy=hill.y+Math.floor(k/4)*1.4;const gr={x:gx,y:gy,name:p.name,d:dayCount,y2:yearOf(dayCount),age:ageI(p),vn:0};graves.push(gr);trees=trees.filter(t=>hyp(t.x-gx,t.y-gy)>1.6);
  const sea=seasonOf(dayCount);say(`${B(p)} died in the night, at ${ageI(p)}. The village carries ${p.name} up the hill in the ${sea} light.`,true);addEvent('death',`the ${sea} ${p.name} died`,`${p.name} died at ${ageI(p)}, and was carried up the hill in the ${sea} light.`);
  for(const q of people){const r=q.rels.find(r=>r.who===p.name);if(!r)continue;q.hist.push({d:dayCount,s:`lost ${r.k==='partner'?'their partner':r.k==='parent'?'their parent':r.k==='child'?'their child':r.k==='rival'?'an old rival':'a friend'}, ${p.name}`});
    if(r.k==='partner')q.partner=null;q.mourn=gr}
  // what p kept is handed down: partner first, then a grown child, then a friend, then the shelf in the hall (sprint 12)
  for(const t of thingsOf(p.name)){let h=p.partner?byName(p.partner):null;
    if(!h||h.dead)h=people.find(q=>!q.dead&&!isKid(q)&&q.parents.includes(p.name))||null;
    if(!h){const fr=p.rels.filter(r=>r.k==='friend').map(r=>byName(r.who)).filter(q=>q&&!q.dead&&!isKid(q));h=fr[0]||null}
    t.holder=h?h.name:0;
    if(h){t.hist.push({d:dayCount,s:`passed to ${h.name} when ${p.name} died`});h.hist.push({d:dayCount,s:`was given ${t.n} when ${p.name} died, and carries it`});
      say(`${Cap(t.n)} that ${p.name} kept goes to ${B(h)}, who holds it a long time before putting it away.`,true);
      if(!heirYr){heirYr=yearOf(dayCount);addEvent('heir','the first handing down',`When ${p.name} died, ${t.n} passed to ${h.name}. It was the first thing in ${V()} old enough to be handed down, and it will not be the last.`)}
      else if(R()<.4)addEvent('heir',`the ${sea} ${t.n} changed hands`,`${Cap(t.n)} — ${p.name}'s once — went to ${h.name}, with everything it remembers.`)}
    else{t.hist.push({d:dayCount,s:`set on the shelf in the hall when ${p.name} died, there being no one to take it`});
      say(`${Cap(t.n)} that ${p.name} kept goes onto the shelf in the hall, where things wait.`,true)}}}
// ---------- the sickness that walks the paths, the ones who sit up with it, and the getting over it (phase 6) ----------
// Before this, `p.sick` was set by the fever arc and cleared by it, and a stray flag was swept up by a line in newDay that healed
// everybody the moment the arc was over. That is a flag, not an illness: it could not start anywhere, it could not go anywhere, and
// it ended on a calendar the body had no say in. Now it starts in one house, travels by being near somebody, and ends per person —
// but it still ends, and the ending is not a roll: SICKD days is the longest anyone is in bed and WAVED days is the longest a wave
// can still find somebody new, so the worst case is bounded and assertable rather than hoped for (the same shape as #70's thaw).
const wellNow=p=>!!p.wellD&&dayCount<p.wellD+WELLD;                    // shook it off recently enough to be proof against this one
const canTake=p=>!p.dead&&!p.sick&&!wellNow(p);
function takeSick(p,from){if(!canTake(p))return false;
  p.sick=1;p.sickD=dayCount;p.wellD=0;
  if(!ill)ill={d0:dayCount,n:0,by:p.name,nu:0};
  ill.n++;
  p.hist.push({d:dayCount,s:from?`took it from ${from.name}, or from the same thing ${from.name} did`:'took the fever, and was made to lie down, eventually'});
  return true}
// Where the sick lie. Their own bed, unless there is a hall and more than one of them, in which case the hall — one room, one fire,
// and one person can sit with all of them at once, which is the whole of what a hall is for on a week like this.
const sickHall=()=>hasB('hall')&&people.filter(p=>p.sick&&!p.dead).length>=2?getB('hall'):null;
function sickBed(p){const hl=sickHall();
  if(hl)return{x:hl.x+1.5+rnd(-.8,.8),y:hl.y+hl.h+.4,hall:1};
  const h=homeOf(p);return h?{x:h.x+1+rnd(-.4,.4),y:h.y+2.2,hall:0}:{x:center.x+rnd(-1.5,1.5),y:center.y+rnd(-1,1),hall:0}}
// Sitting up with somebody is the one thing in this game that turns a rival back into a friend on purpose. Everything else that has
// ever mended one was a dream (`mend`) or a thaw, and neither of those is a decision anybody made.
function nursedBy(p,q){if(feud&&feudWith(p)===q){endFeud('nursed',p);return} /* phase 6, third increment: the one deliberate mender takes the feud with it, and writes the one entry */
  const r=p.rels.find(r2=>r2.who===q.name),r2=q.rels.find(x=>x.who===p.name);
  if(r&&r.k==='rival'){r.k='friend';if(r2)r2.k='friend';
    say(`${B(p)} sits up with ${B(q)}, who has not had a word for ${p.name} since whenever it was. Neither of them mentions that either.`,true);
    p.hist.push({d:dayCount,s:`sat up with ${q.name}, who was a rival until that night`});
    q.hist.push({d:dayCount,s:`was nursed through it by ${p.name}, of all people`});
    addEvent('nursed',`the ${sea()} ${p.name} sat up with ${q.name}`,`${q.name} took the sickness, and it was ${p.name} who sat up with them — the same ${p.name} who had not had a word for them in a long time. Neither of them ever explained it, and neither of them went back to it afterwards.`);
    return}
  if(!r){relate(p,q,'friend');
    say(`${B(p)} carries broth to ${B(q)} and stays, and they end up talking about nothing for two hours, which neither of them has ever done before.`,true);
    p.hist.push({d:dayCount,s:`sat up with ${q.name} through the sickness, and came out of it a friend`});
    q.hist.push({d:dayCount,s:`was sat up with by ${p.name}, and came out of it a friend`});
    if(!chron.some(e=>e.kind==='nursed'))addEvent('nursed','the first time somebody sat up with somebody',`When ${q.name} took the sickness, ${p.name} sat up with them — carried the broth, kept the fire, and did not go home. It had not been done before on this island. It is done every time now.`);
    return}
  say(`${B(p)} sits with ${B(q)} a while, and makes them drink something, and does not ask whether they want it.`,false,'nurse')}
// One person's chance of getting up tomorrow, as a number rather than as an outcome, so the harness can assert on the rule itself —
// the same reason `workRate` is a function the first increment could check rations against directly. It gets better the longer it
// has gone on, better again if somebody sat up with them yesterday or today, better in the hall than alone in a house, and better if
// what was asked at the quiet stone was asked for them, which is the first thing prayer's `heal` has ever had to do: it has been at
// the top of that list, and idle, since sprint 11.
function illChance(p){const days=dayCount-p.sickD;
  return .18+days*.05+(p.nursed>=dayCount-1?.25:0)+(sickHall()?.1:0)+(prayer&&prayer.k==='heal'&&prayer.who===p.name?.2:0)
    -(isElder(p)?.12:0)-(hunger>.4?.1:0)}
function illDay(){if(!ill)return;
  for(const p of people){if(!p.sick||p.dead)continue;
    const days=dayCount-p.sickD;
    // an elder does not always come through it — but never on the first day, which would be a coin flipped on arrival rather than an illness
    if(isElder(p)&&days>=2&&R()<.05){p.hist.push({d:dayCount,s:'was taken by the sickness'});die(p);continue}
    if(days>=SICKD||R()<illChance(p))wellAgain(p,days)}
  if(!people.some(p=>p.sick&&!p.dead))endIll()}
function wellAgain(p,days){p.sick=0;p.wellD=dayCount;p.sickD=0;p.nursed=0;
  if(p.task==='abed'){p.task='idle';p.t=rnd(.5,2)}
  say(`${B(p)} is up again, thin and cross about the lost days, and goes back to work too early, and is watched.`,false,'feverup');
  p.hist.push({d:dayCount,s:days>=SICKD?`was a full week in bed with it, and got up because the week was over, not because it was`:days>=3?`was ${days} days in bed with it, and got up too early`:'shook it off in a day or two, and said it had never been anything'})}
// The wave ends when the last person gets up. A wave that took three or more of them is a thing the village will refer to afterwards;
// anything smaller was a bad week in one house, and gets a line and no more.
function endIll(){if(!ill)return;const w=ill;ill=null;const dz=dayCount-w.d0;
  if(w.n>=3){say(`Nobody is in bed this morning. Whatever it was went through ${plural(w.n,'person','people')} in ${plural(dz,'day','days')} and then ran out of houses, which is how they end.`,true);
    addEvent('ill',`the sickness of year ${yearOf(dayCount)}`,`A sickness went through ${V()} in year ${yearOf(dayCount)}, starting with ${w.by}. ${Cap(plural(w.n,'person','people'))} took it over ${plural(dz,'day','days')}${w.nu?`, and somebody sat up with somebody ${w.nu===1?'once':plural(w.nu,'time','times')}`:', and nobody sat up with anybody, which was noticed'}.`)}
  else say('Whatever was going round has gone. It was one house and a few bad nights, and it will not be remembered.',false,'illend')}
// ---------- buildings, boats, roads ----------
function nextBuild(){if(bldgTgt)return null;for(const k in BLD){if(hasB(k))continue;const d=BLD[k];if(wood<d.wood||!d.cond())continue;let s=null;
    if(k==='hut'){const l=landings[0];s={x:l.x,y:l.y}}
    else if(k==='light')s=lightSite;else if(k==='bridge')s=bridgeSite;
    else if(k==='smoke'){const h=getB('hut');for(let n=0;n<60&&!s;n++){const x=h.x+((rnd(-4,5))|0),y=h.y+((rnd(-4,5))|0),t=at(x,y),t2=at(x+1,y);if((t===SAND||t===GRASS)&&(t2===SAND||t2===GRASS)&&hyp(x-h.x,y-h.y)>=2&&!bAll().some(b=>x>=b.x-2&&x<=b.x+b.w&&y>=b.y-1&&y<=b.y+b.h)&&!houses.some(hh=>Math.abs(hh.x-x)<3&&Math.abs(hh.y-y)<3))s={x,y}}}
    else if(k==='well')s=freeSpot(2,5,1)||freeSpot(2,8,1);else if(k==='mill')s=freeSpot(5,11,2)||freeSpot(4,14,2);else if(k==='market')s=freeSpot(2,7,3)||freeSpot(2,12,3)||freeSpot(2,16,3);else if(k==='hall')s=freeSpot(3,9,3)||freeSpot(3,14,3)||freeSpot(3,18,3);
    if(s)return{kind:k,x:s.x,y:s.y,w:d.w,h:d.h,prog:0,work:d.work,done:false}}return null}
function finishBuilding(p,t){t.done=true;bldgTgt=null;bldg.push(t);craftUp(p,3);const nm=BLD[t.kind].name;
  const lines={hut:`${B(p)} hangs the last net on ${nm}. There is a boat now, and the sea is a little less far away.`,well:`${B(p)} draws the first bucket from ${nm}. It is cold and tastes of stone, and everyone has some.`,
    market:`${B(p)} sets the last stone of ${nm}. By noon there are three stalls and an argument about prices.`,mill:`${B(p)} lets go of the brake and the sail of ${nm} turns for the first time. The children run under it.`,
    smoke:`${B(p)} lights ${nm}. From now on the fish keep, and everything smells faintly of it.`,bridge:`${B(p)} lays the last plank of ${nm}. Nobody has to wade the stream any more, and several people do anyway.`,
    hall:`${B(p)} hangs the bell in ${nm}. It rings once, badly, and then rings properly at dawn.`,light:`${B(p)} climbs ${nm} at dusk and lights the lamp. Out on the water, something that was dark is not dark now.`};
  say(lines[t.kind],true);addEvent('build',`the ${sea()} ${nm} was built`,pick([`${p.name} finished ${nm}, and the place was different afterwards.`,`${nm} went up, and it was ${p.name} who set the last of it.`,`${p.name} put the last hand to ${nm}, and everyone found a reason to walk past it.`]));p.hist.push({d:dayCount,s:`finished ${nm}`});
  if(t.kind==='market'){for(let j=0;j<3;j++)for(let i=0;i<3;i++)road[idx(t.x+i,t.y+j)]=2;roadV++;spots.push({l:'the market',x:t.x+1.5,y:t.y+1.5})}
  if(t.kind==='well')spots.push({l:'the well',x:t.x+.5,y:t.y+.8});if(t.kind==='light')spots.push({l:'the lighthouse',x:t.x+.5,y:t.y+.8});if(t.kind==='bridge'){spots.push({l:'the bridge',x:t.x+.5,y:t.y+.5});bridgeUp=true}
  if(t.kind==='hall')bell(1);}
function bell(n){if(!AC||!audioOn)return;const m=storm?.3:rain?.6:wx==='fog'?.75:1;for(let i=0;i<n;i++){const t=AC.currentTime+i*1.6;for(const [f,v0] of [[880,.09],[1318,.04],[587,.03]]){const v=v0*m;const o=AC.createOscillator(),gn=AC.createGain();o.type='sine';o.frequency.value=f;gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.001,t+1.4);o.connect(gn).connect(sfxG||AC.destination);o.start(t);o.stop(t+1.5)}}}
// One of the ones in gone[] walks back up the beach. The village never forgot them, so the memory is rewoven both ways — a partner
// who waited years is a friend now, which is the honest version — and what they left on the shelf goes back in the pocket it knows,
// and a tune that went out in a boat comes back in one. Phase 5 pulled this out of the yearly return so the boat from the far island
// can bring somebody too; every line of it was already here, and the two callers write their own chronicle entry after.
function comeBack(g,land){gone=gone.filter(x=>x!==g);
  const aged=g.age0!==undefined?Math.min(72,(g.age0+(dayCount-g.born)/YEAR)|0):undefined;
  const p=addPerson(land.x,land.y,{name:g.name,age:aged,how:'came back, older, in a kind season, and was given bread before any questions, the same as the first day'});
  for(const q of people){if(q===p)continue;const r=q.rels.find(r=>r.who===p.name);if(!r)continue;
    if(r.k==='partner')r.k='friend';
    p.rels.push({who:q.name,k:{friend:'friend',rival:'rival',parent:'child',child:'parent'}[r.k]||'friend'})}
  return p}
// and what was waiting for them: the shelf in the hall, and a tune that went out in a boat and can come back in one. Called after the
// arrival is said and written down, because that is the order the chronicle has always had these in.
function comeBackKit(p){
  for(const t of things){if(t.holder===0&&t.hist.some(h=>h.s.includes(p.name+' sailed'))){t.holder=p.name;
    t.hist.push({d:dayCount,s:`came back off the shelf the day ${p.name} returned, from exactly where it was left`});
    say(`${B(p)} goes into the hall before going anywhere else, and comes out with ${t.n}, which has been waiting the whole time.`,true)}}
  for(const sg of songs){if(sg.lost&&sg.kn.includes(p.name)&&chron[sg.ci]){sg.lost=0;
    say(`At the fire that night it turns out ${B(p)} still carries the tune of ${chron[sg.ci].label}, which everyone had agreed was gone. It is sung twice.`,true);
    songTune(sg,sg.kn.length);
    addEvent('songback',`the ${sea()} the song of ${chron[sg.ci].label} came back`,`The song of ${chron[sg.ci].label} came back the day ${p.name} did — it had been away, not lost, the whole time.`)}}}
// ---------- phase 5: what crosses the water ----------
// The one boat that has ever gone out and come back does not come back empty. Four cargoes, and every one of them is a system that
// was already here taking a single new input: the news is the name, the thing is a things[] row, the tune is a songs[] row against the
// voyage's own chronicle entry (so it can be forgotten and lost like any other), and the passenger is somebody this island already
// lost to the water. One weighted draw; the passenger is only on the list when there is somebody out there to bring. `k` is forced
// only by the harness — the `wider` mode cannot wait for a 3-in-11 roll four times over.
function farReturn(p,ci,land,k){
  if(!farRec)return null;
  const backs=gone.filter(g=>g.far&&!names.has(g.name));
  if(!k){const opts=[['news',3],['thing',3],['song',2],['person',backs.length?3:0]];
    let sum=0;for(const o of opts)sum+=o[1];let r=R()*sum;k=opts[0][0];
    for(const o of opts){r-=o[1];if(r<=0){k=o[0];break}}}
  if(k==='person'&&!backs.length)k='news';
  if(k==='news'){
    if(!farLearn(`${p.name}, before the boat is even pulled up,`)){
      say(`${B(p)} has been to ${farN()} and has news of it, and gets to the fire before the boat is properly tied.`,true);
      addEvent('farnews',`the ${sea()} ${p.name} brought news of ${farN()}`,`${p.name} came back off ${farN()} with news of it, which is a thing this island has only ever had about itself.`);
      farCross('news',`${p.name} brought news of ${farN()}`)}}
  else if(k==='thing'){const av=FARGOODS.filter(f=>!things.some(t=>t.full===f[0]));
    if(!av.length)return farReturn(p,ci,land,'news');
    const f=av[(R()*av.length)|0];
    things.push({n:f[1],full:f[0],holder:p.name,src:'far',hist:[{d:dayCount,s:`came across the water in ${p.name}'s boat, off ${farN()}`}]});
    p.hist.push({d:dayCount,s:`brought ${f[1]} back over the water`});
    say(`${B(p)} lifts ${f[0]} out of the bottom of the boat. Nothing on this island made that, and everyone gets to hold it once.`,true);
    addEvent('fargood',`the ${sea()} ${f[1]} came across the water`,`${p.name} brought ${f[0]} back in the boat. It was the first thing in ${V()} that nobody here could have made, and it was handled by everybody before the day was out.`);
    farCross('thing',`${f[1]} came across in ${p.name}'s boat`)}
  else if(k==='song'){
    if(ci<0||ci>=chron.length||songs.some(sg=>sg.ci===ci))return farReturn(p,ci,land,'thing');
    songs.push({ci,comp:farN(),kn:[p.name],lost:0,d:dayCount});
    p.hist.push({d:dayCount,s:`came back off ${farN()} with a tune from it, and is the only one who has it`});
    say(`${B(p)} came back with a tune as well, off ${farN()}, and sings it at the fire that night. It is the only one of its kind here, and it is in one head.`,true);
    songTune(songs[songs.length-1],1);
    addEvent('farsong',`the ${sea()} a tune came across the water`,`${p.name} brought a tune back off ${farN()} and sang it at the fire. Nobody else had it. Whether it stays depends entirely on who learns it before ${p.name} stops being able to find the start of it.`);
    farCross('song',`a tune of ${farN()} came across in ${p.name}'s head`)}
  else{const g=backs[(R()*backs.length)|0],q=comeBack(g,land);
    say(`There are two people in that boat. The second is ${B(q)}, who sailed for ${farN()} in a hungry year and has been on it ever since.`,true);
    addEvent('farcame',`the ${sea()} ${q.name} came back off ${farN()}`,`${p.name} did not come back from ${farN()} alone. ${q.name}, who had sailed for it in a hungry year, came back in the same boat, older, and was given bread before any questions.`);
    comeBackKit(q);farCross('came',`${q.name} came back off ${farN()} in ${p.name}'s boat`)}
  return k}
// The trader's boat has always come, been waved at, and gone. Sometimes now it has something aboard that this island could not make
// at any price, and the trade is four numbers: ten of timber and eight of meal out, one thing in, once a year at most. The wave, the
// talker, and the store it is paid out of were all already here.
// The floor is 34 timber, not the 14 this was written with, and the reason is measured. Timber is houses, houses are `popCap()`, and
// `popCap()` is the only thing standing between a village and no births at all. At a floor of 14 the trade was a tax on the housing
// stock rather than a use for a surplus: 35 game-years on seed 20260819 built 24 houses instead of 28 and spent 203 days of 700 at or
// over the cap with births shut off, which showed up two systems away as an island with no children in it for months at a time. The
// existing timber trade below already uses 30 as the mark of a genuine surplus; this is that, plus the ten it is about to spend.
function farTrade(talker){
  if(!farRec||wood<34||granary<24||farRecent())return null;
  const av=FARGOODS.filter(f=>!things.some(t=>t.full===f[0]));
  if(!av.length||R()>=.4)return null;
  wood-=10;granary-=8;
  const f=av[(R()*av.length)|0];
  const h=talker||people.filter(q=>!q.dead&&!isKid(q)).sort((a,c)=>(c.craft===4?1:0)-(a.craft===4?1:0))[0]||null;
  things.push({n:f[1],full:f[0],holder:h?h.name:0,src:'far',hist:[{d:dayCount,s:`came off the trader's boat for ten lengths of timber and eight of meal`}]});
  if(h)h.hist.push({d:dayCount,s:`took ${f[1]} off the trader, and had to be talked into keeping it`});
  say(`The trader has ${f[0]} in the bottom of the boat, and will take timber and meal for it. ${h?B(h)+' does the arguing.':'Somebody does the arguing.'} It comes ashore.`,true);
  addEvent('fartrade',`the ${sea()} ${f[1]} was traded for`,`The trader brought ${f[0]}, which nobody in ${V()} could have made, and went away with ten lengths of timber and eight of meal. Everyone agreed afterwards that it had been worth it, at different volumes.`);
  farCross('trade',`${f[1]} was traded off the boat for timber and meal`);
  if(!farKnown()&&R()<.6)farLearn('The trader, asked where the goods come from,');
  return f[1]}
function spawnBoat(kind,land,o){const b={kind,land,x:land.x+land.dx*17,y:land.y+land.dy*17,tx:land.x+land.dx*.9,ty:land.y+land.dy*.9,st:'in',t:0,...o};boats.push(b);return b}
// ---------- the works (sprint 10): what a village wants once it has what it needs ----------
const WORKS={
  orchard:{name:'an orchard',cond:()=>true,site:()=>freeSpot(6,14,2)},
  racks:{name:'drying racks by the hut',cond:()=>hasB('hut'),site:()=>{const h=getB('hut');return freeSpotNear(h.x,h.y,2,5,1)}},
  swing:{name:'a swing in the old tree',cond:()=>people.some(p=>isKid(p)),site:()=>{const o=spots.find(s=>s.l==='the old tree');return o?{x:o.x,y:o.y}:null}},
  ring:{name:'a ring of stones for the fire',cond:()=>true,site:()=>({x:center.x,y:center.y+1})},
  boat2:{name:'a second boat',cond:()=>hasB('hut')&&landings.length>1,site:()=>{const h=getB('hut');return{x:h.x,y:h.y+1}}},
  hives:{name:'beehives by the orchard',cond:()=>hasW('orchard'),site:()=>{const o=works.find(w=>w.wk==='orchard');return freeSpotNear(o.x,o.y,2,4,1)||freeSpot(6,14,1)}},
  bench:{name:'a bench at the lighthouse',cond:()=>hasB('light'),site:()=>{const l=getB('light');return freeSpotNear(l.x,l.y,1,4,1)}},
  shrine:{name:'the quiet stone',cond:()=>false,site:()=>freeSpot(2,5,1)||freeSpot(2,8,1)||{x:center.x+2,y:center.y+1}}, // never chosen by ambition — only by the noticing
  ruin1:{name:'the raising of the fallen stones',cond:()=>!!ruin&&ruinSeen>0,site:()=>({x:ruin.x,y:ruin.y+1.5})},
  ruin2:{name:'the mending of the old stones',cond:()=>hasW('ruin1')&&yearOf(dayCount)>workYear('ruin1'),site:()=>({x:ruin.x,y:ruin.y+1.5})},
  ruin3:{name:'a roof over the old stones',cond:()=>hasW('ruin2')&&yearOf(dayCount)>workYear('ruin2'),site:()=>({x:ruin.x,y:ruin.y+1.5})}};
const WORK_ORDER=['orchard','racks','swing','ring','boat2','hives','bench','ruin1','ruin2','ruin3'];
const workYear=k=>{const w=works.find(w=>w.wk===k&&w.done);return w?w.y0:99};
// state effects of a finished work, applied both at the finish and again on load (must be idempotent, no rnd())
function applyWork(w){
  if(w.wk==='orchard'){if(!trees.some(t=>t.o)){for(let i=0;i<3;i++)trees.push({x:w.x+.5+i*1.4,y:w.y+.8,s:.55,hp:3,b:true,a:.2+i*.3,o:1})}spots.push({l:'the orchard',x:w.x+1.5,y:w.y+1.6})}
  else if(w.wk==='bench')spots.push({l:'the bench',x:w.x+.5,y:w.y+.8});
  else if(w.wk==='shrine')spots.push({l:'the quiet stone',x:w.x+.5,y:w.y+1.2});
  else if(w.wk==='ruin1'){if(ruin)for(const st of ruin.st)st.f=false}
  else if(w.wk==='ruin2'){if(ruin&&!ruin.mended){ruin.mended=1;ruin.st.push({x:ruin.x-1.2,y:ruin.y+.6,h:2,f:false,w:1},{x:ruin.x+1.4,y:ruin.y-.8,h:2,f:false,w:1})}}
  else if(w.wk==='ruin3'){if(ruin){ruin.roof=1;spots.push({l:'the old house',x:ruin.x,y:ruin.y+1.6})}}}
const FOUND=['a bone comb, worked all over with waves','a child\'s wooden horse, smooth with handling','a blue glass bead on a rotted cord'];
function finishWork(p,w){w.done=true;w.y0=yearOf(dayCount);applyWork(w);
  const L={orchard:`${B(p)} firms the ground around the third sapling and stands back. Three trees in a row. An orchard, ${p.name} says, trying the word on.`,
    racks:`${B(p)} lashes the last of the drying racks by the hut. The catch will keep now, and the gulls have already noticed and been disappointed.`,
    swing:`${B(p)} hangs a swing from the old tree and tests it, alone, at some length, before any child is told.`,
    ring:`${B(p)} rolls the last stone in against the fire pit. The fire sits in its ring now like something kept, which it is.`,
    boat2:`${B(p)} turns the new boat over on the sand and steps back. Two boats. The sea is about to become half the larder.`,
    hives:`${B(p)} stands very still while the bees decide about the new hives, and they decide to stay.`,
    bench:`${B(p)} sets a bench by the lighthouse, facing the water, for whoever turns out to need it.`,
    ruin1:`${B(p)} levers the last of the fallen stones upright. They stand the way someone once meant them to stand, and the grass moves around them differently now.`,
    ruin2:`${B(p)} fits the last stone into the old work. Whole, for the first time in anyone's memory, or their grandmother's.`,
    ruin3:`${B(p)} lays the last of the roof over the old stones. There is an old house now, and it does not feel empty any more.`,
    shrine:`${B(p)} stands the flat stone upright and sets a hollowed stone at its foot, for whatever wants leaving, and does not explain, and is not asked to.`};
  say(L[w.wk],true);p.hist.push({d:dayCount,s:`made ${WORKS[w.wk].name} for ${V()}`});
  if(w.wk==='shrine'){faith=Math.min(1,faith+.1);stoneTap(w.x,w.y);
    addEvent('shrine','the raising of the quiet stone',`${p.name} set a flat stone upright near the hearth, with a hollow at its foot for whatever wants leaving. Nobody called it anything but the quiet stone, and nobody had to be told what it was for.`)}
  else addEvent('work',`the ${sea()} ${WORKS[w.wk].name.replace(/^(an?|the) /,'the ')} was made`,`${p.name} made ${WORKS[w.wk].name} in the ${sea()} of year ${yearOf(dayCount)}, because nobody needed it and everybody wanted it.`);
  if(w.wk==='ruin1'||w.wk==='ruin3'){const av=FOUND.filter(f=>!things.some(t=>t.full===f)),f=av[(R()*av.length)|0]||FOUND[0],sn=f.split(',')[0];
    say(`Under the stones there was ${f}. Everyone has held it once. It should go on the shelf in the hall, and it will, eventually; for now it stays in ${B(p)}'s pocket, and everyone pretends not to know.`,true);
    addEvent('found',`the finding of ${sn}`,`Working on the old stones, they turned up ${f}. Whoever it belonged to is long past asking for it back. It was ${p.name} who lifted it out, and ${p.name} who kept it.`);
    things.push({n:sn,full:f,holder:p.name,src:'found',hist:[{d:dayCount,s:`came up out of the old stones, into ${p.name}'s hands`}]});
    p.hist.push({d:dayCount,s:`lifted ${sn} out of the old stones, and kept it`})}}
function stepBoats(dt){for(const b of boats){
    if(!isFinite(b.x)||!isFinite(b.y)){try{console.warn('hearth: non-finite boat',b.kind)}catch(e){}b.gone=true;if(b.p){b.p.inBoat=false;b.p.x=b.land.x;b.p.y=b.land.y;b.p.task='idle';b.p.t=1}continue}
    if(b.gvx){const nx=b.x+b.gvx*dt,ny=b.y+b.gvy*dt;if(at(nx|0,ny|0)===WATER){b.x=nx;b.y=ny;if(b.p){b.p.x=nx;b.p.y=ny}}const k=dpow12(dt);b.gvx*=k;b.gvy*=k;if(Math.abs(b.gvx)+Math.abs(b.gvy)<.08)b.gvx=b.gvy=0}
    if(b.st==='in'||b.st==='out'||b.st==='back'){const dx=b.tx-b.x,dy=b.ty-b.y,d=hyp(dx,dy),sp=(b.kind==='trade'?2.2:b.kind==='away'||b.kind==='return'?2.4:2.8)*(hasWay(0)&&b.kind==='fish'?1.35:1)*dt*(storm?.6:1);
      if(d<sp){b.x=b.tx;b.y=b.ty;boatArrive(b)}else{b.x+=dx/d*sp;b.y+=dy/d*sp;if(R()<dt*6)fx.push({x:b.x-dx/d*.6,y:b.y-dy/d*.6+.2,vx:0,vy:0,c:'#cfe6ff',l:.8})}
      if(b.p){b.p.x=b.x;b.p.y=b.y}}
    else if(b.st==='wait'){b.t-=dt;if(b.t<=0){b.st='out';b.tx=b.land.x+b.land.dx*20;b.ty=b.land.y+b.land.dy*20;if(b.kind==='trade'){trader=null;say(`The trader's boat pulls out into the channel. A few people stay on the shore until it is small.`,false,'tradeout')}}}
    else if(b.st==='fishing'){b.t-=dt;if(R()<dt*.6)fx.push({x:b.x+rnd(-1,1),y:b.y+rnd(.4,1.2),vx:0,vy:-.3,c:'#cfe6ff',l:.4});if(b.t<=0||storm){b.st='back';b.tx=b.land.x+b.land.dx*.9;b.ty=b.land.y+b.land.dy*.9}}
  }
  boats=boats.filter(b=>!b.gone)}
function boatArrive(b){
  if(b.kind==='arrival'&&b.st==='in'){b.gone=true;
    if(b.fam){const a=addPerson(b.land.x,b.land.y,{age:rnd(24,38)|0,how:'came ashore with a whole family in one boat'}),c=addPerson(b.land.x,b.land.y,{age:rnd(24,38)|0,how:'came ashore with a whole family in one boat'});
      a.partner=c.name;c.partner=a.name;relate(a,c,'partner');a.wantHouse=c.wantHouse=true;
      const kd=addPerson(b.land.x+.5,b.land.y,{child:true,age:rnd(2,8)|0,parents:[a.name,c.name],how:'came ashore asleep in the bottom of the family\'s boat'});
      relate(a,kd,'child');relate(c,kd,'child');kd.col=R()<.5?a.col:c.col;kd.hair=R()<.5?a.hair:c.hair;kd.fSk=R()<.5?skinOf(a):skinOf(c);
      meet(a,1,2);meet(c,1,2);
      say(`A boat comes in carrying a whole family: ${B(a)}, ${B(c)}, and small ${B(kd)}, who sleeps through the entire business of arriving somewhere forever.`,true);
      addEvent('family',`the day ${a.name} and ${c.name} brought their boat in`,`${a.name} and ${c.name} came ashore with everything they had and a sleeping child, ${kd.name}, and by the next evening it was as if they had always been coming.`)}
    else{const p=addPerson(b.land.x,b.land.y,{age:b.age});meet(p,1,3);const f=p.rels[0]?byName(p.rels[0].who):null;
      say(`A stranger named ${B(p)} pulls a boat up on the sand and asks to stay.${f?' '+f.name+' is the first to walk down.':''}`);addEvent('arrival',`the day ${p.name} came ashore`,ARRIVED(p))}}
  else if(b.kind==='trade'&&b.st==='in'){b.st='wait';b.t=45;trader=b;
    // the trade answers the stock now, and whoever keeps the store does the talking
    const talker=people.filter(q=>!q.dead&&q.craft===4).sort((a,c)=>c.cxp-a.cxp)[0]||null;
    const bump=talker?1+talker.cxp*.15:1;let eff,paid=0; /* B3: paid is 1 when timber went out, and haulers carry it down */
    if(food+granary<people.length*4){granary+=Math.round(14*bump);if(wood>=4){wood-=4;paid=1}
      eff='sees how the store stands, says nothing about it, and leaves more meal than the timber was worth'}
    else if(wood>=30){wood-=10;paid=1;granary+=Math.round(12*bump);
      eff='takes ten lengths of good timber and pays in meal, fairly, after a long conversation about it'}
    else{wood+=4;granary+=Math.round(5*bump);
      eff='trades small things for smaller ones and leaves everyone feeling they did well out of it'}
    if(talker){craftUp(talker,4);if(R()<.5)talker.hist.push({d:dayCount,s:'did the talking when the trader came, and did it well'})}
    say(`A trader's boat comes in to ${V()} and everyone who can finds a reason to be on the shore. The trader ${eff}.`,true);addEvent('trade',`the ${sea()} the trader came`,pick([`The trader's boat came in and everyone who could find a reason was on the shore for it.`,`The trader came, and went, and the store was a little different after.`,`A trading boat put in for a day and left news behind as well as goods.`]));
    const wav=shuf(people.filter(p=>!p.dead&&p.task!=='sleep'&&p.task!=='boat'&&p.task!=='voyage'&&p.task!=='build'&&p.task!=='bounds'&&!p.inside)).slice(0,8); /* sprint 16: the procession does not break for the trader */
    for(const q of wav){const s=nearestShore(b.land.x+rnd(-3,3),b.land.y+rnd(-3,3))||b.land;goTo(q,s.x,s.y,'wave',rnd(12,30));if(q.tgt&&q.tgt.claimed)q.tgt.claimed=false;q.tgt=null}
    /* B3: the first four adults among them carry the trade. The numbers above are already applied; this is only who is seen to do it. No R(): the
       wave's own draws are reused, and a hauler's targets are set straight from the pile, the landing and the store. */
    {const sp=stockSpots(),hl=wav.filter(q=>!isKid(q)).slice(0,Math.min(4,wav.length));
      hl.forEach((q,i)=>{q.task='haul';q.haulSt=0;q.haulWood=paid;q.dwell=0;q.tx=sp.wood.x/T+(i-1.5)*.5;q.ty=sp.wood.y/T+.3})}
    if(R()<.5&&wav.length){const q=pick(wav);q.hist.push({d:dayCount,s:pick(['bought a length of red cloth off the trader','traded a carved bird to the trader for a knife','asked the trader for news of home and got some'])})}
    farTrade(talker)}                                                    /* phase 5: and once in a while the boat has something aboard that no hand here could make */
  else if(b.kind==='fish'){if(b.st==='in'){b.st='fishing';b.t=rnd(10,16)}else if(b.st==='back'){b.gone=true;const p=b.p;if(p){p.task='idle';p.t=1;p.inBoat=false;p.x=b.land.x;p.y=b.land.y;p.tx=p.x;p.ty=p.y;/* step ashore, not out at the mooring */const n=(sea()==='winter'?3:6)+(hasW('racks')?1:0)+(hasWay(0)?1:0)+(arcK()==='shoal'?5:0);if(hasB('smoke')&&(sea()==='autumn'||sea()==='winter'))granary+=n;else food+=n;craftUp(p,2);p.boats=(p.boats||0)+1;if(p.boats===1)p.hist.push({d:dayCount,s:'first took the boat out past the shallows'});if(R()<.3)say(`${B(p)} rows in with the bottom of the boat silver, and hands the fish up the beach.`,false,'boatin')}}}
  else if(b.kind==='return2'&&b.st==='in'){b.gone=true;const g=b.ret;const p=comeBack(g,b.land);
    say(g.far?`A boat comes in that nobody sent for. It is ${B(p)}, older, off ${farN()}, asking if the house is still short a pair of hands.`
             :`A boat comes in that nobody sent for. It is ${B(p)}, older, asking if the house is still short a pair of hands.`,true);
    if(g.far){addEvent('farcame',`the ${sea()} ${p.name} came back off ${farN()}`,`${p.name}, who sailed for ${farN()} in a hungry season, came back off it when the seasons turned kind, and was given bread before any questions.`);
      farCross('came',`${p.name} came back off ${farN()}`)}
    else addEvent('back',`the ${sea()} ${p.name} came back`,`${p.name}, who left in a hungry season, came back when the seasons turned kind, and was given bread before any questions.`);
    comeBackKit(p);
    for(const q of people){if(q===p)continue;const r=q.rels.find(r=>r.who===p.name);if(r)q.hist.push({d:dayCount,s:`was on the shore the day ${p.name} came back`})}}
  else if(b.kind==='away'&&b.st==='out'){b.gone=true;const p=b.p;p.inBoat=false;people=people.filter(q=>q!==p);if(selected===p)showCard(null)}
  else if(b.kind==='return'&&b.st==='in'){b.gone=true;const p=b.p;p.x=b.land.x;p.y=b.land.y;p.task='idle';p.t=2;p.inBoat=false;p.inside=false;p.tgt=null;people.push(p);if(voyage)voyage.st='back';if(farIsle)farIsle.lit=false;
    const found=pick(['a stone in each pocket, and says there is nothing there but gulls and a wall, and will not say more','a bird\'s skull and a story about a cold fire pit, older than any of ours','less than went out, and says the far island is only rock, and does not sound sure','a bit of green glass and says the sea goes on past it, further than anyone thought']);
    say(`A boat comes in from the far island. It is ${B(p)}, back with ${found}.`,true);p.hist.push({d:dayCount,s:`came back from the far island with ${found.split(',')[0]}`});addEvent('returned',`the ${sea()} ${p.name} came back from the far island`,`${p.name} came back from the far island, with ${found.split(',')[0]}.`);
    for(const q of people){const r=q.rels.find(r=>r.who===p.name);if(r&&q!==p)q.hist.push({d:dayCount,s:`was on the shore when ${p.name} came back from the far island`})}
    farReturn(p,chron.length-1,b.land)}                                 /* phase 5: and what the boat had in it. chron.length-1 is the entry addEvent just pushed — the voyage's own story, which is what a tune brought back would be a tune of */
  else if(b.st==='out')b.gone=true}
// ---------- wildlife (sprint 4) ----------
const landAt=(x,y)=>{const t=at(x|0,y|0);return t===GRASS||t===SAND||t===ROCK||t===FARM};
// TG-48: slide() never wades, so a flight whose straight line crosses water ends at the shore and the deer stands there, looking at it.
// A route is dry when every half-tile along it is land. Deer used to ask only that the far end was land, so across a narrow neck that
// was a way across, and they retargeted six times at random and then went anyway.
const dryRoute=(x0,y0,x1,y1)=>{const n=Math.max(1,Math.ceil(hyp(x1-x0,y1-y0)/.5));for(let i=1;i<=n;i++)if(!landAt(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n))return false;return true};
// no rnd(): sixteen compass points, two lengths, the dry one that ends farthest from what scared the deer; null when there is none
function dryFlight(w,th){let best=null,bd=-1;for(const len of[7,3.5])for(let i=0;i<16;i++){const a=i*Math.PI/8,x=w.x+dcos(a)*len,y=w.y+dsin(a)*len*.7;
  if(!dryRoute(w.x,w.y,x,y))continue;const d=hyp(x-th.x,y-th.y);if(d>bd){bd=d;best={x,y}}}return best}
function forestTree(){for(let k=0;k<30;k++){const t=pick(trees);if(t&&t.hp>0&&t.s>.6&&hyp(t.x-center.x,t.y-center.y)>9&&!houses.some(h=>hyp(h.x-t.x,h.y-t.y)<5))return t}return null}
function spawnWildlife(){wild=[];const nd=Math.min(5,1+((trees.length/45)|0));for(let i=0;i<nd;i++){const t=forestTree();if(t)wild.push({k:'deer',x:t.x+rnd(-1,1),y:t.y+rnd(.5,1.5),tx:0,ty:0,home:t,st:'graze',t:rnd(1,5),chk:R(),f:R()<.5?1:-1})}
  for(let i=0;i<4;i++){const s=freeSpot(6,22);if(s)wild.push({k:'rabbit',x:s.x+.5,y:s.y+.5,tx:0,ty:0,home:{x:s.x+.5,y:s.y+.5},st:'sit',t:rnd(1,3),chk:R(),f:1})}
  gulls=[];for(let i=0;i<4;i++)addGull();fishSh=[];const shal=[];for(let y=2;y<H-2;y+=2)for(let x=2;x<W-2;x+=2){const e=elev[idx(x,y)];if(at(x,y)===WATER&&e>.13&&e<.235&&(at(x-1,y)===WATER&&at(x+1,y)===WATER))shal.push({x,y})}
  for(let i=0;i<9&&shal.length;i++){const s=pick(shal);fishSh.push({x:s.x+.5,y:s.y+.5,tx:s.x+.5,ty:s.y+.5,n:2+((R()*3)|0),t:0,ph:R()*6})}
  for(let i=0;i<2&&stream.length>10;i++){const s=stream[(R()*stream.length)|0];fishSh.push({x:s.x+.5,y:s.y+.5,tx:s.x+.5,ty:s.y+.5,n:2,t:0,ph:R()*6,st:true})}}
function addGull(near){const s=near||(hasB('hut')&&R()<.5?getB('hut'):pick(shore))||center;gulls.push({cx:s.x+.5,cy:s.y+.5,r:rnd(2,5),a:rnd(6.28),sp:rnd(.7,1.3)*(R()<.5?1:-1),x:0,y:0,t:rnd(4,12),ph:rnd(6.28)})}
function stepWild(dt){const s=sea(),night=isNight();
  // nothing walks into the sea: take the step if it lands, slide along the shore if one axis does, refuse otherwise
  const slide=(w,nx,ny)=>{if(landAt(nx,ny)){w.x=nx;w.y=ny;return true}if(landAt(nx,w.y)){w.x=nx;return true}if(landAt(w.x,ny)){w.y=ny;return true}return false};
  // deer, rabbits, fox
  const ndeer=s==='winter'?2:Math.min(5,1+((trees.length/45)|0)), nrab=snowD>.6?2:5;
  const cd=wild.filter(w=>w.k==='deer').length,cr=wild.filter(w=>w.k==='rabbit').length;
  if(cd<ndeer&&R()<dt*.008){const t=forestTree();if(t)wild.push({k:'deer',x:t.x+rnd(-1,1),y:t.y+rnd(.5,1.5),tx:0,ty:0,home:t,st:'graze',t:rnd(1,5),chk:R(),f:1})}
  if(cr<nrab&&R()<dt*.012){const s=(farms.length&&R()<.6)?freeSpotNear(pick(farms).x,pick(farms).y,2,5,1):freeSpot(6,22);if(s)wild.push({k:'rabbit',x:s.x+.5,y:s.y+.5,tx:0,ty:0,home:{x:s.x+.5,y:s.y+.5},st:'sit',t:rnd(1,3),chk:R(),f:1})}
  const fox=wild.find(w=>w.k==='fox');
  if(!fox&&night&&!storm&&s!=='winter'&&R()<dt*.02){const t=forestTree();if(t){wild.push({k:'fox',x:t.x,y:t.y+.8,tx:t.x,ty:t.y+.8,st:'trot',t:0,chk:R(),f:1});if(R()<.25)say('A fox comes down through the trees after dark, low and quick, and the rabbits are already gone.',false,'fox')}}
  else if(fox&&!night){fox.st='leave';fox.tx=fox.x+(fox.x<center.x?-30:30);fox.ty=fox.y}
  for(const w of wild){w.chk-=dt;
    // anything that somehow ended up in the sea goes home (a fox just leaves)
    if(!landAt(w.x,w.y)&&w.st!=='leave'){if(w.k==='fox'){w.gone=true;continue}const hm=w.home||center;w.x=hm.x;w.y=hm.y;w.tx=hm.x;w.ty=hm.y;w.st=w.k==='deer'?'graze':'sit';w.t=rnd(1,3)}
    if(w.k==='deer'){if(w.chk<=0){w.chk=.35;if(w.st!=='flee'){let th=null;for(const p of people){if(p.inside||p.task==='sleep')continue;const d=hyp(p.x-w.x,p.y-w.y);if(d<(p.task==='chop'?5.5:3.2)){th=p;break}}
          if(!th&&fox&&hyp(fox.x-w.x,fox.y-w.y)<3)th=fox;
          if(th){w.st='flee';const dx=w.x-th.x,dy=w.y-th.y,d=hyp(dx,dy)||1;let tx=w.x+dx/d*8,ty=w.y+dy/d*6;for(let k=0;k<6&&!dryRoute(w.x,w.y,tx,ty);k++){const a=rnd(6.28);tx=w.x+dcos(a)*7;ty=w.y+dsin(a)*5}
            if(!dryRoute(w.x,w.y,tx,ty)){const dry=dryFlight(w,th);if(dry){tx=dry.x;ty=dry.y}} /* TG-48: no dry random pick, so look for one; none at all and the deer goes anyway */
            w.tx=tx;w.ty=ty;w.f=dx<0?-1:1;if(th.task==='chop'&&R()<.15)say(`A deer breaks from the trees at the sound of the axe and is gone before ${B(th)} has looked up.`,false,'deerflee')}}
        if(w.home&&(w.home.hp<=0||!trees.includes(w.home))){w.home=forestTree()}}
      if(w.st==='graze'){w.t-=dt;if(w.t<=0){w.st='move';const h=w.home||center;let tx=h.x+rnd(-4,4),ty=h.y+rnd(-2.5,3.5);for(let k=0;k<5&&!landAt(tx,ty);k++){tx=h.x+rnd(-4,4);ty=h.y+rnd(-2.5,3.5)}w.tx=tx;w.ty=ty;w.f=tx<w.x?-1:1;if(R()<.12&&w.home){w.home=forestTree()||w.home}}}
      else{const sp=(w.st==='flee'?7:night?.6:1.3)*dt,dx=w.tx-w.x,dy=w.ty-w.y,d=hyp(dx,dy);if(d<sp){if(landAt(w.tx,w.ty)){w.x=w.tx;w.y=w.ty}w.st='graze';w.t=rnd(2,7)}
        else if(!slide(w,w.x+dx/d*sp,w.y+dy/d*sp)){w.st='graze';w.t=rnd(1,3)}}} // a deer with nowhere to run stands at the edge
    else if(w.k==='rabbit'){if(w.chk<=0){w.chk=.3;if(w.st!=='hide'&&w.st!=='flee'){let th=null;for(const p of people){if(p.inside||p.task==='sleep')continue;if(hyp(p.x-w.x,p.y-w.y)<2.6){th=p;break}}if(!th&&fox&&hyp(fox.x-w.x,fox.y-w.y)<5)th=fox;
          if(th){w.st='flee';const dx=w.x-th.x,dy=w.y-th.y,d=hyp(dx,dy)||1;let tx=w.x+dx/d*5,ty=w.y+dy/d*3.5;for(let k=0;k<5&&!landAt(tx,ty);k++){tx=w.home.x+rnd(-2,2);ty=w.home.y+rnd(-2,2)}w.tx=tx;w.ty=ty;w.f=dx<0?-1:1}}}
      if(w.st==='hide'){w.t-=dt;if(w.t<=0&&!(snowD>.6&&R()<.7)){w.st='sit';w.t=rnd(1,3);const sx=w.home.x+rnd(-1,1),sy=w.home.y+rnd(-1,1);if(landAt(sx,sy)){w.x=sx;w.y=sy}else{w.x=w.home.x;w.y=w.home.y}}}
      else if(w.st==='sit'){w.t-=dt;if(w.t<=0){w.st='hop';let tx=w.home.x+rnd(-2.5,2.5),ty=w.home.y+rnd(-2,2);if(!landAt(tx,ty)){tx=w.home.x;ty=w.home.y}w.tx=tx;w.ty=ty;w.f=tx<w.x?-1:1;if(R()<.06){const s=farms.length&&R()<.6?freeSpotNear(pick(farms).x,pick(farms).y,2,5,1):freeSpot(6,22);if(s)w.home={x:s.x+.5,y:s.y+.5}}}}
      else{const sp=(w.st==='flee'?6:2.2)*dt,dx=w.tx-w.x,dy=w.ty-w.y,d=hyp(dx,dy);if(d<sp){if(landAt(w.tx,w.ty)){w.x=w.tx;w.y=w.ty}if(w.st==='flee'){w.st='hide';w.t=rnd(3,9);w.sc=(w.sc||0)+1;if(w.sc>3){w.sc=0;const s=freeSpot(9,24);if(s)w.home={x:s.x+.5,y:s.y+.5}}}else{w.st='sit';w.t=rnd(.6,3)}}else if(!slide(w,w.x+dx/d*sp,w.y+dy/d*sp)){w.tx=w.x;w.ty=w.y}}} // a blocked rabbit goes to ground where it is
    else if(w.k==='fox'){if(w.st==='leave'){const dx=w.tx-w.x,dy=w.ty-w.y,d=hyp(dx,dy),sp=4*dt;w.x+=dx/d*sp;w.y+=dy/d*sp;w.f=dx<0?-1:1;if(d<sp||w.x<0||w.x>W||!landAt(w.x,w.y))w.gone=true;continue}
      let prey=null;if(w.chk<=0){w.chk=.3;let bd=5;for(const r of wild)if(r.k==='rabbit'&&r.st!=='hide'){const d=hyp(r.x-w.x,r.y-w.y);if(d<bd){bd=d;prey=r}}if(prey){w.prey=prey;w.st='chase'}else if(w.st==='chase'){w.st='trot';w.t=0}}
      if(w.st==='chase'&&w.prey){if(w.prey.st==='hide'||w.prey.gone){w.st='trot';w.t=0;w.prey=null}else{w.tx=w.prey.x;w.ty=w.prey.y;const dx=w.tx-w.x,dy=w.ty-w.y,d=hyp(dx,dy),sp=5.5*dt;if(d<.4){w.prey.gone=true;w.prey=null;w.st='eat';w.t=rnd(4,8);if(R()<.4)say('Out past the fields something small stops running. The fox has one of the rabbits, and the night goes on.',false,'foxeat')}else if(slide(w,w.x+dx/d*sp,w.y+dy/d*sp)){w.f=dx<0?-1:1}else{w.st='trot';w.t=0;w.prey=null}}} // a fox does not swim for a rabbit
      else if(w.st==='eat'){w.t-=dt;if(w.t<=0){w.st='trot';w.t=0}}
      else{w.t-=dt;if(w.t<=0){w.t=rnd(2,5);let tx=w.x+rnd(-7,7),ty=w.y+rnd(-5,5);for(let k=0;k<6&&(!landAt(tx,ty)||houses.some(h=>hyp(h.x+1-tx,h.y+1-ty)<3)||hyp(tx-center.x,ty-center.y)<4);k++){tx=w.x+rnd(-7,7);ty=w.y+rnd(-5,5)}w.tx=tx;w.ty=ty;w.f=tx<w.x?-1:1}
        const dx=w.tx-w.x,dy=w.ty-w.y,d=hyp(dx,dy),sp=2.4*dt;if(d>sp&&!slide(w,w.x+dx/d*sp,w.y+dy/d*sp))w.t=0}}
  }
  wild=wild.filter(w=>!w.gone);
  // gulls
  const fb=boats.find(b=>b.kind==='fish'&&(b.st==='back'||b.st==='fishing'));const ng=storm?1:wx==='fog'?2:night?2:(fb?7:5)+(arcK()==='shoal'?3:0);
  if(gulls.length<ng&&R()<dt*.6)addGull(fb&&R()<.7?fb:null);else if(gulls.length>ng&&R()<dt*.4)gulls.pop();
  for(const gl of gulls){gl.a+=gl.sp*dt;gl.t-=dt;if(gl.t<=0){gl.t=rnd(5,14);const s=fb&&R()<.6?fb:R()<.4&&hasB('hut')?getB('hut'):pick(shore)||center;gl.nx=s.x+.5;gl.ny=s.y+.5}
    if(gl.nx!==undefined){const dx=gl.nx-gl.cx,dy=gl.ny-gl.cy,d=hyp(dx,dy),sp=1.6*dt;if(d<sp){gl.cx=gl.nx;gl.cy=gl.ny;gl.nx=undefined}else{gl.cx+=dx/d*sp;gl.cy+=dy/d*sp}}
    else if(fb&&R()<dt*.5){gl.nx=fb.x;gl.ny=fb.y}
    gl.x=gl.cx+dcos(gl.a)*gl.r;gl.y=gl.cy+dsin(gl.a)*gl.r*.55}
  // fish shadows: drift about the shallows
  if(!frozen)for(const f of fishSh){f.t-=dt;if(f.t<=0){f.t=rnd(3,8);for(let k=0;k<6;k++){const tx=f.x+rnd(-3,3),ty=f.y+rnd(-2,2);const e=elev[idx(tx|0,ty|0)]||0;if(at(tx|0,ty|0)===WATER&&(f.st?e<.2:(e>.11&&e<.235))){f.tx=tx;f.ty=ty;break}}}
    const dx=f.tx-f.x,dy=f.ty-f.y,d=hyp(dx,dy),sp=.7*dt;if(d>sp){f.x+=dx/d*sp;f.y+=dy/d*sp}
    for(const p of people)if(p.task==='fish'&&hyp(p.x-f.x,p.y-f.y)<1.5){f.tx=f.x+(f.x-p.x)*2;f.ty=f.y+(f.y-p.y)*2;break}}
  // fireflies: summer twilight over the grass
  const fl=s==='summer'&&!rain&&wx!=='fog'&&light()<.45&&light()>0&&!isNight()||(s==='summer'&&!rain&&isNight()&&dayFrac()>edges()[1]&&dayFrac()<edges()[1]+.06);
  if(fl&&flies.length<36&&R()<dt*20){const sp=freeSpot(3,20);if(sp)flies.push({x:sp.x+rnd(),y:sp.y+rnd(),ph:rnd(6.28),vx:0,vy:0,l:rnd(30,80)})}
  for(const f of flies){f.vx+=rnd(-.6,.6)*dt;f.vy+=rnd(-.4,.4)*dt;f.vx*=.98;f.vy*=.98;f.x+=f.vx*dt;f.y+=f.vy*dt;f.l-=dt*(fl?1:6)}flies=flies.filter(f=>f.l>0);
  // geese in autumn, at dawn or dusk
  if(!geese&&s==='autumn'&&geeseDay!==dayCount&&!storm&&wx!=='fog'&&!rain){const f=dayFrac(),e=edges();if(((f>e[0]+.02&&f<e[0]+.1)||(f>e[1]-.12&&f<e[1]-.02))&&R()<dt*.08){geeseDay=dayCount;const fromLeft=R()<.5;geese={x:fromLeft?-6:W+6,y:rnd(6,H*.5),vx:(fromLeft?1:-1)*rnd(4.5,6),vy:rnd(1.2,2.4),n:7+((R()*5)|0),ph:R()*6};
      say(pick(['A long V of geese goes over, high, calling to each other about the way south.','Geese go over in a ragged V, and everyone stops what they are doing to watch until they are gone.']),false,'geese')}}
  if(geese){geese.x+=geese.vx*dt;geese.y+=geese.vy*dt;if(geese.x<-14||geese.x>W+14||geese.y>H+8)geese=null}
  // the whale, far out
  if(!whale){whaleT-=dt;if(whaleT<=0){whaleT=rnd(140,420);if(deep.length&&!frozen&&!storm&&wx!=='fog'&&!night&&s!=='winter'){const d=pick(deep);whale={x:d.x+.5,y:d.y+.5,t:0,dur:rnd(5,8),dir:R()<.5?1:-1};whaleDay=dayCount;
      if(R()<.4)say(pick(['Far out past the shallows, something breathes. A spout goes up white against the water, hangs, and is gone.','Out where the water is dark, a back like a wet hill rolls over and goes under, and a while later the spout drifts off on the wind.']),false,'whale')}}}
  else{whale.t+=dt;if(whale.t<2.2&&R()<dt*40)fx.push({x:whale.x+rnd(-.2,.2),y:whale.y-.3-whale.t*.4,vx:rnd(-.3,.3)+(storm?.6:0),vy:-rnd(.6,1.4),c:'#eaf3ff',l:rnd(.5,1.1)});whale.x+=whale.dir*dt*.25;if(whale.t>whale.dur)whale=null}
}
