// node scripts/build-team-rx-support.mjs
import fs from 'node:fs';
import path from 'node:path';
const root=new URL('../',import.meta.url);
const paths={"rank":"ranking-data/brasil-2026-source.json","copa":"novos-torneios/copa-ff-2026.json","photo":"player-data/photo-map.json","aliases":"player-data/aliases.json","extraAliases":"player-aliases.json","s2":"ffws-br-s2/stats/raio-x/resumo.json","catalog":"data/career-photo-catalog.json","index":"team-rx-data/2026/index.json"};
function support(d,files){
 const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const present=p=>typeof p==="string"&&files.has(p.replace(/^\//,""))&&!/silhueta|escudo/i.test(p);
 const canon=new Map(d.index.teams.flatMap(t=>[[norm(t.name),t.id],[norm(t.id),t.id]]));canon.set("loudsnickers","loud-snickers");canon.set("loud","loud-snickers");
 const copa={};for(const r of d.rank.copa.standings){let id=canon.get(norm(r.team));if(!id)throw Error("Missing Copa team "+r.team);copa[id]={position:r.position,champion:r.position===1,phases:{}}}
 for(const [phase,rank] of Object.entries(d.copa.playerRankings)){const totals=new Map();for(const r of rank.rows){const [_,name,team,k,q,avg,dm,a]=r,id=canon.get(norm(team));if(!id||!copa[id])throw Error("Unknown Copa team "+team);let x=totals.get(id)||[0,0,0,0];if(![k,q,dm,a].every(Number.isFinite))throw Error("Incomplete Copa totals "+team);x[0]+=q;x[1]+=k;x[2]+=dm;x[3]+=a;totals.set(id,x)}for(const [id,x] of totals){if(x[0]%4)throw Error("Non-integer Copa matches "+id);copa[id].phases[phase]={q:x[0]/4,k:x[1],d:x[2],a:x[3]}}}
 for(const [id,x] of Object.entries(copa)){const g=x.phases.geral;for(const k of ["q","k","d","a"])if(Object.entries(x.phases).filter(([p])=>p!=="geral").reduce((s,[p,v])=>s+v[k],0)!==g[k])throw Error("Copa mismatch "+id+" "+k)}
 const photos={},known=d.photo.photos||{},s2={};for(const p of Object.values(d.s2.players)){let id=p.href?.match(/^\/jogador\/([^/?#]+)$/)?.[1];if(id&&present(p.photo))s2[norm(id)]=p.photo.replace(/^\//,"")}
 const catalog=new Map();for(const p of d.catalog.photos){if(p.kind!=="player"||!present(p.path))continue;let k=norm(p.name),old=catalog.get(k);if(!old||p.path.includes("player-photos/s2/"))catalog.set(k,p.path.replace(/^\//,""))}
 const idsByName=new Map();for(const p of d.aliases.players)for(const a of [p.id,p.name,...p.aliases]){const k=norm(a);if(!idsByName.has(k))idsByName.set(k,new Set());idsByName.get(k).add(p.id)}
 const safe=(p)=>present(p)?p.replace(/^\//,""):null;
 for(const p of d.aliases.players){let key=norm(p.id),uniqueNames=[p.name,...p.aliases].map(norm).filter(k=>idsByName.get(k)?.size===1);let extra=Object.entries(d.extraAliases).filter(([n])=>norm(n)===norm(p.name)&&idsByName.get(norm(n))?.size===1).flatMap(([,a])=>a.map(norm)).filter(k=>!idsByName.has(k)||idsByName.get(k)?.size===1);
 const keys=[key,...uniqueNames,...extra],value=s2[key]||safe(known[key])||keys.map(k=>safe(known[k])).find(Boolean)||keys.map(k=>catalog.get(k)).find(Boolean);if(value){photos[p.id]=value;for(const k of [...uniqueNames,...extra])if(!photos[k])photos[k]=value}}
 for(const [id,p] of Object.entries(s2))photos[id]=p;
 return {schema:1,copa,photos,source:"ranking-data/brasil-2026-source.json + novos-torneios/copa-ff-2026.json"};
}
const d=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,JSON.parse(fs.readFileSync(new URL(p,root),'utf8'))]));
const files=new Set();function walk(dir,rel=''){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){if(ent.name.startsWith('.')||ent.name==='node_modules')continue;const p=rel+ent.name;if(ent.isDirectory())walk(path.join(dir,ent.name),p+'/');else files.add(p)}}walk(new URL(root).pathname);
fs.writeFileSync(new URL('team-rx-data/2026/support.json',root),JSON.stringify(support(d,files))+'\n');
