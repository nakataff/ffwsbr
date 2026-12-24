// Números individuais da WB 2026 S2 somando todas as fases, para os perfis de jogador e de equipe.
// Lê só arquivos locais já fechados (mvp-resumo.json) e confere com o Hall e com a classificatória.
// node scripts/build-s2-player-totals.cjs [--check]
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const BASE=path.resolve(__dirname,'..','ffws-br-2026-s2')+'/';
const read=file=>JSON.parse(fs.readFileSync(BASE+file,'utf8'));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
const METRICS=['kills','damage','assists','matches','mvp'];
function build(){
 const source=read('mvp-resumo.json'),hall=read('hall-player-stats.json'),old=read('player-stats.json').players;
 const who=p=>norm(p.name)+'|'+norm(p.team),ids=new Map(Object.entries(hall.players).map(([id,p])=>[who(p),id])),players={};
 for(const [stage,,,person,kills,damage,assists,matches,mvp] of source.rows){
  const name=source.players[person][0],team=source.teams[source.players[person][1]][0],id=ids.get(who({name,team}));
  assert(id,'Jogador sem id no Hall: '+name+' / '+team);
  const p=players[id]||={name:hall.players[id].name,team,kills:0,damage:0,assists:0,matches:0,mvp:0,record:0,stages:{}},key=source.stages[stage],s=p.stages[key]||={kills:0,damage:0,assists:0,matches:0,mvp:0};
  for(const [k,v] of Object.entries({kills,damage,assists,matches,mvp})){p[k]+=v;s[k]+=v;}
  p.record=Math.max(p.record,kills);
 }
 assert.equal(Object.keys(players).length,Object.keys(hall.players).length);
 for(const [id,p] of Object.entries(players)){
  assert.equal(p.kills,hall.players[id].kills,'Abates diferentes do Hall: '+id);assert.equal(p.matches,hall.players[id].matches,'Quedas diferentes do Hall: '+id);
  const first=old[id]?.stages?.classificatoria;if(first?.matches)for(const k of METRICS)assert.equal(p.stages.classificatoria?.[k],first[k],'Classificatória diferente: '+id+' '+k);
 }
 for(const [k,field] of [['kills','rankKills'],['damage','rankDamage'],['assists','rankAssists']])for(const p of Object.values(players))p[field]=1+Object.values(players).filter(x=>x[k]>p[k]).length;
 return JSON.stringify({tournament:hall.tournament,updatedAt:hall.updatedAt,coverage:hall.coverage,players})+'\n';
}
if(require.main===module){
 const text=build(),file=BASE+'player-totals.json';
 if(process.argv.includes('--check')){if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text)throw Error('Rode node scripts/build-s2-player-totals.cjs');}
 else fs.writeFileSync(file,text);
 console.log('Totais individuais da WB 2026 S2 conferidos.');
}
module.exports={build};
