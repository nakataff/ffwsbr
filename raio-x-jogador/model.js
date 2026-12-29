(function(root){
"use strict";
const valid=v=>typeof v==="number"&&Number.isFinite(v),sum=a=>a.reduce((s,v)=>s+(valid(v)?v:0),0),mean=a=>a.length?sum(a)/a.length:null;
const order={s1:0,copa:1,ewc:2,s2:3,world:4};
// Cada filtro aceita um valor, uma lista ou nada ("all" ou lista vazia = tudo). Fases iguais com nomes diferentes contam juntas.
const same={groups:"grupos",survival:"repescagem",lastChance:"repescagem"},samePhase=v=>same[v]||v;
const list=v=>v==null||v==="all"?[]:Array.isArray(v)?v:[v],pick=(sel,v)=>{const l=list(sel);return !l.length||l.includes(v)},pickPhase=(sel,v)=>pick(list(sel).map(samePhase),samePhase(v));
const pass=(r,s)=>pick(s.event,r.e)&&pickPhase(s.phase,r.ph)&&pick(s.team,r.team)&&(!s.events||s.events.includes(r.e));
function extract(person,teams){
 const games=[],ag=[],context=[];
 for(const ref of person.teams){const t=teams.find(t=>t.id===ref.id);if(!t)continue;
  for(const g of t.games){const p=g[10].find(x=>x[0]===ref.key);const complete=g[10].length===4&&new Set(g[10].map(x=>x[0])).size===4;const r={e:g[0],ph:g[1],date:g[2],day:g[3],drop:g[4],map:g[5],team:t.id,teamName:t.name,tk:g[6],pts:g[7],pos:g[8],win:g[9],complete,present:!!p,mates:g[10].filter(x=>x[0]!==ref.key).map(x=>({id:x[0],name:t.players[x[0]]?.name||x[0]})),td:complete&&g[10].every(x=>valid(x[2]))?sum(g[10].map(x=>x[2])):null,ta:complete&&g[10].every(x=>valid(x[3]))?sum(g[10].map(x=>x[3])):null};context.push(r);if(p)games.push({...r,q:1,k:p[1],d:p[2],a:p[3]});}
  for(const [e,ph,id,q,k,d,a] of t.aggregates)if(id===ref.key)ag.push({e,ph,team:t.id,teamName:t.name,q,k,d,a});
 }
 const cmp=(a,b)=>(order[a.e]??99)-(order[b.e]??99)||String(a.date||"").localeCompare(String(b.date||""))||a.day-b.day||a.drop-b.drop;
 games.sort(cmp);context.sort(cmp);
 return {person,games,ag,context};
}
function scoped(data,s={}){const games=data.games.filter(r=>pass(r,s)),ag=data.ag.filter(r=>pass(r,s));const aggregates=new Set(ag.map(r=>[r.team,r.e,r.ph].join("|")));return {games,ag,context:data.context.filter(r=>pass(r,s)),totals:[...games.filter(r=>!aggregates.has([r.team,r.e,r.ph].join("|"))),...ag]}}
function stats(rows){
 const q=sum(rows.map(r=>r.q)),o={q};for(const k of ["k","d","a"]){const known=rows.filter(r=>valid(r[k])),n=sum(known.map(r=>r.q));o[k]=n?sum(known.map(r=>r[k])):null;o[k+"q"]=n;o[k+"avg"]=n?o[k]/n:null;}return o;
}
function group(rows,key){const m=new Map;for(const r of rows){const k=key(r);if(k==null||k==="")continue;if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return [...m]}
function regularity(games){const g=games.filter(r=>valid(r.k));if(!g.length)return null;const k=g.map(r=>r.k),avg=mean(k),sd=Math.sqrt(mean(k.map(v=>(v-avg)**2)));let streak=0,longest=0,last=null;for(const r of g){const consecutive=last&&r.e===last.e&&r.ph===last.ph&&r.team===last.team&&r.day===last.day&&r.drop===last.drop+1;streak=r.k>0?(consecutive?streak+1:1):0;longest=Math.max(longest,streak);last=r}return {q:g.length,zero:100*k.filter(x=>x===0).length/k.length,three:100*k.filter(x=>x>=3).length/k.length,sd,longest,buckets:[0,1,2,3,4,5].map(n=>k.filter(x=>n===5?x>=5:x===n).length)}}
function impact(src){const g=src.games.filter(r=>r.complete),ctx=src.context.filter(r=>r.complete);const rates={};for(const [metric,total] of [["k","tk"],["d","td"],["a","ta"]]){const rows=g.filter(r=>valid(r[metric])&&valid(r[total])),den=sum(rows.map(r=>r[total]));rates[metric]={q:rows.length,value:den?100*sum(rows.map(r=>r[metric]))/den:null};}
 const contexts=new Set(g.map(r=>[r.team,r.e,r.ph].join("|")));const eligible=ctx.filter(r=>contexts.has([r.team,r.e,r.ph].join("|")));
 const side=rows=>({q:rows.length,k:mean(rows.filter(r=>valid(r.tk)).map(r=>r.tk)),p:mean(rows.filter(r=>valid(r.pts)).map(r=>r.pts)),win:mean(rows.filter(r=>valid(r.win)).map(r=>r.win*100))});
 return {rates,with:side(eligible.filter(r=>r.present)),without:side(eligible.filter(r=>!r.present)),mates:group(g.flatMap(r=>r.mates.map(p=>({...r,mate:p.name+" · "+r.teamName}))),r=>r.mate).map(([name,rows])=>({name,...stats(rows)})).sort((a,b)=>b.q-a.q)};
}
function percentile(v,arr){return arr.length?arr.reduce((n,x)=>n+(x<v?1:x===v?.5:0),0)/arr.length:null}
function benchBucket(bench,e,phase){
 if(!list(phase).length)return bench.scopes[e+"|all"]||{};
 const out={};for(const [key,rows] of Object.entries(bench.scopes)){const [ev,ph]=key.split("|");if(ev!==e||ph==="all"||!pickPhase(phase,ph))continue;for(const [id,r] of Object.entries(rows))out[id]=out[id]?out[id].map((v,i)=>v+r[i]):r}
 return out;
}
// Números somáveis usados no comparador com a posição.
const compareFields=["q","k","kq","d","dq","a","aq","detail","scored","three","share","shareTotal","wins","winq","five","top3","posq","pts","ptsq","shareD","shareDTotal","shareDq","shareA","shareATotal","shareAq"];
function compareRow(src){
 const t=stats(src.totals),g=src.games.filter(r=>valid(r.k)),full=src.games.filter(r=>r.complete&&valid(r.k)&&valid(r.tk)),w=src.games.filter(r=>valid(r.win)),pos=src.games.filter(r=>valid(r.pos)),pts=src.games.filter(r=>valid(r.pts)),fd=src.games.filter(r=>r.complete&&valid(r.d)&&valid(r.td)),fa=src.games.filter(r=>r.complete&&valid(r.a)&&valid(r.ta));
 return [t.q,t.k||0,t.kq,t.d||0,t.dq,t.a||0,t.aq,g.length,g.filter(r=>r.k>0).length,g.filter(r=>r.k>=3).length,sum(full.map(r=>r.k)),sum(full.map(r=>r.tk)),sum(w.map(r=>r.win)),w.length,g.filter(r=>r.k>=5).length,pos.filter(r=>r.pos<=3).length,pos.length,sum(pts.map(r=>r.pts)),pts.length,sum(fd.map(r=>r.d)),sum(fd.map(r=>r.td)),fd.length,sum(fa.map(r=>r.a)),sum(fa.map(r=>r.ta)),fa.length];
}
function overall(id,scope,bench,events){
 if(list(scope.team).length)return null;
 const rows=[];for(const e of events){if(!pick(scope.event,e))continue;const bucket=benchBucket(bench,e,scope.phase),own=bucket[id];if(!own||own[0]<10)continue;
  const components=[0,1,2].map(i=>{if(own[i+4]<10||own[i+4]!==own[0])return null;const peer=Object.values(bucket).filter(r=>r[0]>=10&&r[i+4]===r[0]).map(r=>r[i+1]/r[i+4]);return peer.length>=5?percentile(own[i+1]/own[i+4],peer):null});
  if(components.some(v=>v===null))continue;const value=mean(components),confidence=Math.min(1,own[0]/30);rows.push({e,q:own[0],components,score:65+27*(.5+(value-.5)*confidence)});
 }
 if(!rows.length)return null;const q=sum(rows.map(r=>r.q));return {q,score:sum(rows.map(r=>r.score*r.q))/q,components:[0,1,2].map(i=>sum(rows.map(r=>r.components[i]*r.q))/q),events:rows.map(r=>r.e)};
}
root.CFF_PLAYER_RX_MODEL={valid,sum,mean,extract,scoped,stats,group,regularity,impact,overall,compareRow,compareFields};
})(typeof window!=="undefined"?window:globalThis);
