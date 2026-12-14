'use strict';
// Auditoria somente leitura. Não corrige fontes nem faz consultas externas.
const fs=require('node:fs'),path=require('node:path'),read=p=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',p),'utf8'));
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[Øø]/g,'o').replace(/[^a-z0-9]/gi,'').toUpperCase();
const editionKey=v=>norm(v).replace(/^FFWSBR(?:ASIL)?/,'WB').replace(/^WB(\d{2})([FS]\d)$/,'WB20$1$2');
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
function audit(){
 const historical=read('lbffData.json'),current=read('ffws-br-2026-s2/hall-player-stats.json').players,teams=read('player-data/edition-teams.json').players,people=read('player-data/aliases.json').players,teamAliases=read('team-aliases.json'),placement=read('ranking-data/hall-edition-placements.json'),org=read('team-data/player-team-career.json');
 const owners=new Map,keys=new Map,clubs=new Map,report={editions:{},unknownTeams:[],unknownPlacements:[],multipleTeams:[],invalidMetrics:[],ambiguousAliases:[],conflictingEditions:[],organizationMismatches:[],critical:[]};
 function add(map,key,value){if(!key)return;if(!map.has(key))map.set(key,new Set);map.get(key).add(value)}
 for(const p of people)for(const v of [p.id,p.name,...(p.aliases||[])])add(owners,norm(v),p.id);
 for(const id of Object.keys(teams))add(keys,norm(id),id);
 for(const [name,list] of Object.entries(teamAliases))for(const v of [name,...list])add(clubs,norm(v),norm(name));
 const one=set=>set?.size===1?[...set][0]:null,club=v=>one(clubs.get(norm(v)))||norm(v),owner=name=>one(owners.get(norm(name)));
 function teamFor(name,ed,r){
  if(r.team||r.equipe)return r.team||r.equipe;
  const id=owner(name),idx=id&&teams[id]||teams[one(keys.get(norm(name)))];
  if(!idx)return '';
  return idx[ed]||Object.entries(idx).find(([e])=>editionKey(e)===editionKey(ed))?.[1]||'';
 }
 function position(ed,team){
  if(!team)return null;
  const map=placement.positions[ed]||{},k=norm(team),alias=placement.aliasesByEdition?.[ed]?.[k];
  if(Object.hasOwn(map,k))return map[k];
  if(alias&&Object.hasOwn(map,alias))return map[alias];
  const hits=Object.keys(map).filter(n=>club(n)===club(team));
  return hits.length===1?map[hits[0]]:null;
 }
 const editionRecords=new Map,orgTotals=new Map,orgKeys=new Map;
 for(const [slug,t] of Object.entries(org.teams))add(orgKeys,club(t.name),slug);
 const explicitOrg={SANREAL:'santos',REALES:'real-e-sports',JACOBINA:'jacobina-ec-e-sports',MINERS:'miners-gg',NETSHOESMINERS:'miners-gg',BLACKDRAGONSESPORTS:'black-dragons',KEYDSTARS:'vivo-keyd'};
 function addRow(name,ed,r,explicitId,live=false){
  const m=report.editions[ed]||={rows:0,knownTeams:0,knownPlacements:0,knownKills:0,knownMatches:0};m.rows++;
  const k=r.k??r.kills,q=r.q??r.matches,id=explicitId||owner(name),team=teamFor(name,ed,r);
  if(valid(k))m.knownKills++;else if(k!=null)report.invalidMetrics.push({name,ed,metric:'kills',value:k});
  if(valid(q))m.knownMatches++;else if(q!=null)report.invalidMetrics.push({name,ed,metric:'matches',value:q});
  if(!team)report.unknownTeams.push({name,ed});
  else {m.knownTeams++;if(team.includes(' / '))report.multipleTeams.push({name,ed,team});const pos=position(ed,team);if(Number.isInteger(pos)&&pos>0)m.knownPlacements++;else report.unknownPlacements.push({name,ed,team,reason:ed==='WB 2024 F2'?'F2 aceita somente finalistas':'sem posição inequívoca'});}
  if(id){const key=id+'|'+editionKey(ed),previous=editionRecords.get(key);if(previous&&(previous.k!==k||previous.q!==q))report.conflictingEditions.push({id,ed,previous:previous.name,name});else editionRecords.set(key,{name,k,q});}
  if(!live&&id&&team&&valid(k)&&valid(q)){
   const slug=explicitOrg[norm(team)]||one(orgKeys.get(club(team)));
   if(slug&&org.teams[slug]){const key=slug+'|'+id,item=orgTotals.get(key)||{slug,id,editions:new Map};if(!item.editions.has(ed))item.editions.set(ed,{k,q});orgTotals.set(key,item);}
  }
 }
 for(const [name,eds] of Object.entries(historical))for(const [ed,r] of Object.entries(eds||{}))addRow(name,ed,r);
 for(const [id,r] of Object.entries(current))addRow(r.name||id,'WB 2026 S2',r,id,true);
 for(const [key,ids] of owners)if(ids.size>1)report.ambiguousAliases.push({alias:key,ids:[...ids]});
 for(const {slug,id,editions} of orgTotals.values()){
  const k=[...editions.values()].reduce((a,r)=>a+r.k,0),q=[...editions.values()].reduce((a,r)=>a+r.q,0),rows=org.teams[slug].players.filter(r=>r.id===id);
  if(rows.length!==1||rows[0].historicalKills!==k||rows[0].historicalMatches!==q)report.organizationMismatches.push({slug,id,source:{kills:k,matches:q},stored:rows.map(r=>({kills:r.historicalKills,matches:r.historicalMatches}))});
 }
 const assert=(condition,message)=>{if(!condition)report.critical.push(message)};
 assert(report.invalidMetrics.length===0,'Abates ou quedas inválidos na fonte');
 assert(Object.keys(placement.positions['WB 2024 F2']||{}).length===12,'WB 2024 F2 deve conter os 12 finalistas');
 for(const [ed,file] of [['WB 2026 S1','ffws-br-2026-s1/stages.json'],['WB 2026 S2','ffws-br-2026-s2/career-summary.json']]){
  const source=read(file),final=source.final.rows,finalists=new Set(final.map(r=>club(r.team)));
  for(const r of final)assert(position(ed,r.team)===r.position,ed+' final: '+r.team+' diverge');
  for(const r of source.classificatoria.rows.filter(r=>!finalists.has(club(r.team))&&r.position>final.length)){
   assert(position(ed,r.team)===r.position,ed+' classificatória: '+r.team+' diverge');
   assert(placement.stageByEdition?.[ed]?.[norm(r.team)]==='classificatória',ed+' '+r.team+' precisa de rótulo de fase');
  }
 }
 const tatu=historical.TATU13||{},tatuTeams=Object.entries(tatu).map(([ed,r])=>({ed,team:teamFor('TATU13',ed,r),kills:r.k,matches:r.q,place:position(ed,teamFor('TATU13',ed,r))}));
 assert(tatuTeams.length===7&&tatuTeams.every(r=>r.team),'TATU13 deve ter as sete equipes por edição identificadas');
 assert(tatuTeams.reduce((a,r)=>a+r.kills,0)===589&&tatuTeams.reduce((a,r)=>a+r.matches,0)===580,'TATU13: totais nacionais divergentes');
 const rank=1+Object.values(historical).filter(p=>p['LBFF 8']?.k>tatu['LBFF 8']?.k).length;
 assert(rank===12,'TATU13: ranking de abates LBFF 8 divergente');
 report.regression={tatuTeams,rankLBFF8:rank};return report;
}
if(require.main===module){
 const r=audit(),summary={editions:r.editions,unknownTeams:r.unknownTeams.length,unknownPlacements:r.unknownPlacements.length,multipleTeams:r.multipleTeams.length,ambiguousAliases:r.ambiguousAliases.length,conflictingEditions:r.conflictingEditions.length,organizationMismatches:r.organizationMismatches.length,invalidMetrics:r.invalidMetrics.length,critical:r.critical,regression:r.regression};
 console.log(JSON.stringify(process.argv.includes('--json')?r:summary,null,2));if(process.argv.includes('--check')&&r.critical.length)process.exitCode=1;
}
module.exports={audit};
