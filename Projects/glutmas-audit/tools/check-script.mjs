// Checks the script data and writes a readable copy. node tools/check-script.mjs [out.md]
import fs from "node:fs";
import {LOCATIONS} from "../js/locations.js"; import * as S from "../js/story.js"; import {CAST,ORNAMENTS,EARNED,CLUES} from "../js/collect.js";
const err=[]; const bad=m=>err.push(m); const got={}, clues={}; let words=0;
const give=(n,w)=>{(got[n]??=[]).push(w)};
const out=[]; const p=(...a)=>out.push(...a,"");
const line=t=>{ if(typeof t!=="string"||!t.trim()) return bad("empty line"),""; words+=t.split(/\s+/).length; if(t[0]==="@"){const i=t.indexOf(" "),w=t.slice(1,i); if(!CAST[w]) bad("unknown speaker "+w); return `> **${CAST[w]}:** ${t.slice(i+1)}`;} if(/[“”‘’—]/.test(t)) bad("odd punctuation: "+t); return t;};
const lines=a=>{if(!Array.isArray(a)) return bad("not a list: "+a); a.forEach(t=>p(line(t)))};
const choice=(c,w)=>{ if(c.length!==2||c[1].length!==2) bad("choice shape "+w); p("**Choice.** "+line(c[0]).replace(/^> /,"")); for(const [b,s,m,res] of c[1]){ if([s,m].some(x=>!Number.isInteger(x)||Math.abs(x)>2)) bad("meter "+w); p(`*[${b}]* (Solvency ${s>0?"+":""}${s}, Merriment ${m>0?"+":""}${m})`); lines(res);} };
const objs=(a,w,L)=>{ const ids=new Set(); for(const [id,name,txt,x,cl] of a){ if(ids.has(id)) bad("dup object "+w+id); ids.add(id); let tag=""; if(x==="orn"){tag=` [ornament ${L.orn}]`;give(L.orn,w)} else if(typeof x==="number"){tag=` [ornament ${x}]`;give(x,w)} if(cl){tag+=` [CLUE: ${cl}]`; if(!CLUES[cl]) bad("clue "+cl); clues[cl]=1} p(`**${name}**${tag}`); lines(txt);} return [...ids].join(); };
p("# The Glutmas Audit: full script","Generated from the game data by tools/check-script.mjs. Don't edit this copy; mark it up and I'll change the source.");
p("## Arrival"); lines(S.ARRIVAL.lines); objs(S.ARRIVAL.objects,"arrival");
p("## Your room"); lines(S.ROOM.first); objs(S.ROOM.objects,"room"); for(const [k,v] of Object.entries(S.ROOM.coat)){p(`**The coat** (${k}+ clues found)`);lines(v)} p(`**${S.ROOM.bed.label}** [ornament 33]`); lines(S.ROOM.bed.lines); give(33,"bed");
p("## Telegrams"); for(const [d,t] of Object.entries(S.TELEGRAMS)) p(`**Day ${d}.** ${t.join(" ")}`);
p("## The town square"); for(const [k,v] of Object.entries(S.SQUARE)){p("### "+k);p(line(v.intro));objs(v.objects,"square")}
p("# The twelve locations");
for(const L of LOCATIONS){ if(!CAST[L.keeper]) bad("keeper"); p(`## ${L.n}. ${L.name}`,`*Hidden goose:* ${L.goose}`);
 const ids=[]; for(const k of ["before","after"]){const v=L[k]; p(k==="before"?"### Days 1 and 2":"### Days 3 and 4"); lines(v.intro); ids.push(objs(v.objects,L.id+k,L)); for(const [q,a] of v.asks){p(`*You ask:* ${q}`);lines(a)} choice(v.choice,L.id+k);} if(ids[0]!==ids[1]) bad("objects differ before/after: "+L.id);
 p(`**Finding for the hearing:** ${line(L.finding)}`); p(line(L.rebuttal)); p(`**If you never went:** ${line(L.missed)}`); }
p("# The six allies",`## ${S.PITCH.name}`); lines(S.PITCH.intro); for(const a of Object.values(S.PITCH.allies)){p(`### ${CAST[a.who]}: ${a.slogan}`);lines(a.lines);p(`*[${a.button}]*`);lines(a.join)} lines(S.PITCH.after);
const TK=Object.keys(S.PITCH.allies); if(TK.join()!==Object.keys(S.TRACKS).join()) bad("tracks mismatch");
for(const k of TK){const t=S.TRACKS[k]; p(`# Track: ${t.name}`); for(const q of ["mid","climax"]){p("## "+t[q].title);lines(t[q].lines);objs(t[q].objects,k+q);choice(t[q].choice,k+q)} p("## Plea at the hearing");lines(t.plea);
 for(const e of ["endorse","dissent"]){const E=S.ENDINGS[k][e]; p(`## Ending ${E.n}: ${E.title} (${e}) [ornament ${E.orn}]`,`**Ruling:** ${E.ruling}`);lines(E.lines);p(`*${line(E.epitaph)}*`);give(E.orn,k+e)} }
p("# The hearing"); lines(S.HEARING.lines); lines(S.HEARING.noFindings); lines(S.HEARING.beforeRuling);
const X=S.ENDINGS.secret; p(`# Secret ending: ${X.title}`);lines(X.lines);p(`*${line(X.epitaph)}*`);give(36,"secret");
p("# Clues"); for(const [n,t] of Object.values(CLUES)) p(`**${n}.** ${t}`);
p("# Ornaments"); for(const o of ORNAMENTS) p(`**${o.n}. ${o.name}.** ${o.joke} *${o.fact}*${o.checked?"":" (fact not yet source-checked)"}`);
for(const n of Object.keys(EARNED)) give(+n,"earned");
for(let n=1;n<=36;n++) if(!got[n]) bad("ornament unobtainable "+n); for(const c in CLUES) if(!clues[c]) bad("clue unobtainable "+c);
const ns=Object.values(S.ENDINGS).flatMap(e=>e.n?[e.n]:[e.endorse.n,e.dissent.n]).sort((a,b)=>a-b).join(); if(ns!=="1,2,3,4,5,6,7,8,9,10,11,12,13") bad("endings "+ns);
if (process.argv[2]) fs.writeFileSync(process.argv[2], out.join("\n")); console.log({words,ornaments:Object.keys(got).length,clues:Object.keys(clues).length,errors:err});
process.exit(err.length?1:0);
