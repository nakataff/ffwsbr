'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const read=name=>JSON.parse(fs.readFileSync('ffws-global-2026/'+name+'.json','utf8'));
const C=require('../js/global-camp-core.js'),meta=read('camp-model');
const expected=['p-esports','ag-al','fx','loud','lyon','team-flash','gundynasty','bru','rrq','blue-cheese','resurrection-esports','btr'];
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
test('complete Last Chance archive matches previously published totals and all individual scores',()=>{
 const s=read('stages'),rows=s.lastChance.rows,entries=read('players').entries.filter(e=>e.stage==='lastChance');
 assert.equal(s.lastChance.finished,true);assert.equal(s.lastChance.rounds.length,10);assert.equal(s.lastChance.coverage.individual,true);
 assert.deepEqual(rows.map(r=>[r.points,r.kills,r.booyahs]),[[161,85,3],[155,86,1],[149,104,1],[139,76,0],[138,84,2],[130,71,1],[124,88,1],[101,73,0],[101,58,0],[81,50,1],[80,44,0],[74,44,0]]);
 assert(rows.every((r,i)=>r.position===i+1&&r.matches===10&&r.points===r.kills+r.placementPoints));
 assert.equal(entries.length,480);assert.equal(new Set(entries.map(e=>e.playerId)).size,52);
 for(const row of rows)assert.equal(entries.filter(e=>e.team===row.team).reduce((s,e)=>s+e.kills,0),row.kills);
 const projection=read('stats/raio-x/projecao');assert.equal(projection.lastChance.started,true);assert.equal(projection.lastChance.result.length,12);
 assert.deepEqual(projection.lastChance.result.slice(0,4).map(r=>r.id),expected.slice(8));
});
test('Champion Rush keeps Fluxo first despite fewer total points and only ends after the tenth drop',()=>{
 assert.deepEqual(C.entrants('final-1',{},meta),expected);
 const backup=C.backup(require('../camp-ao-vivo/base.json'),meta,'final-1');
 assert.equal(backup.selectedTeams.length,12);assert.equal(backup.config.championEnabled,true);assert.equal(backup.config.date,'2026-11-28');
 assert(Object.values(backup.startingPoints).every(n=>n===0));assert.equal(backup.drops.length,10);
 const rec=meta.officialRounds['final-1'];
 assert.equal(C.champion({...rec,drops:rec.drops.slice(0,8)},110),null);
 assert.equal(C.champion(rec,110),'fx');
 const rows=read('stages').final.rows;
 assert.equal(rows[0].team,'FLUXO W7M');assert.equal(rows[0].points,145);assert.equal(rows[1].points,160);
 assert.deepEqual(read('inicio-resumo').tables.final.days[0].rows.map(r=>r.team),rows.map(r=>r.team));
 assert.deepEqual(C.rank([rec],meta,true).map(r=>r.id),['fx','p-esports','loud','team-flash','ag-al','btr','gundynasty','lyon','bru','blue-cheese','resurrection-esports','rrq']);
 const invalid={...meta,officialRounds:{},finalists:Array(12).fill('rrq')};assert.throws(()=>C.entrants('final-1',{},invalid));
});
test('official Bops MVP is independent of the kills leaderboard and reserves receive no invented final stats',()=>{
 const entries=read('players').entries.filter(e=>e.stage==='final');assert.equal(entries.length,480);assert.equal(new Set(entries.map(e=>e.playerId)).size,50);
 const final=read('stages').final,c=read('inicio-resumo').conclusion,p=read('player-data/fx-bops');
 assert.equal(final.mvp.playerId,'fx-bops');assert.deepEqual(c.mvp.stats,{kills:23,damage:14889,assists:32,matches:10});
 assert(p.awards.includes('MVP da Grande Final'));assert(p.awards.includes('Campeão mundial 2026'));assert.equal(p.campaign.final.position,1);
 assert.equal(p.ranks.final,6);assert.equal(read('inicio-mvp-top10').top10.final[0].name,'SAIFA');
 assert.equal(read('player-data/fx-proxx7').stats.final,null);assert(read('player-data/fx-proxx7').awards.includes('Campeão mundial 2026'));
 assert.deepEqual(new Set(c.lineup.map(p=>p.id)),new Set(['fx-bops','fx-butzin','fx-mt7','fx-giuh']));
 for(const row of final.rows)assert.equal(entries.filter(e=>e.team===row.team).reduce((sum,e)=>sum+e.kills,0),row.kills);
});
test('the champion home renders the actual lineup, MVP, final shortcut and no countdown on desktop and mobile',async()=>{
 for(const mobile of [false,true]){
  const w=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}).window;
  try{
   w.document.querySelector('.home-center-column').insertAdjacentHTML('afterbegin',fs.readFileSync('test/fixtures/home-global-board.html','utf8'));
   const requests=[];w.Date.now=()=>Date.parse('2026-11-28T17:00:00-03:00');w.matchMedia=()=>({matches:mobile,addEventListener(){}});w.setInterval=()=>0;w.setTimeout=()=>0;
   w.fetch=async url=>{requests.push(url);return {ok:true,json:async()=>read('inicio-resumo')}};
   w.eval(fs.readFileSync('js/home-global-finals.js','utf8'));await settle();
   const d=w.document;assert.match(d.querySelector('#home-global-title').textContent,/FLUXO.*CAMPEÃO/);
   assert.equal(d.querySelectorAll('.home-world-athlete').length,4);assert.equal(d.querySelectorAll('.home-world-athlete.is-mvp').length,1);
   assert.match(d.querySelector('.home-world-mvp').textContent,/Bops.*23 abates.*14.889/);
   assert.equal(d.querySelector('.home-global-shortcut').getAttribute('href'),'/ffws-global-2026/final/');
   assert.equal(d.querySelector('.home-global-countdown').hidden,true);assert.equal(d.querySelector('.home-global-predictions-link'),null);
   assert.equal(requests.length,1);
   assert.equal(d.querySelector('#home-global-classified').parentElement.className.includes(mobile?'home-left-rail':'home-center-column'),true);
  }finally{w.close();}
 }
});
test('sidebar uses the Champion Rush official result and keeps final scores separate from earlier phases',async()=>{
 const w=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}).window;
 try{
  for(const id of ['home-ranking-teams','home-ranking-kills'])w.document.getElementById(id).remove();w.document.querySelector('.home-left-rail').insertAdjacentHTML('afterbegin',fs.readFileSync('test/fixtures/home-global-rankings.html','utf8'));
  Object.defineProperty(w.document,'hidden',{get:()=>false});w.document.querySelector('#home').classList.add('active');w.setInterval=()=>0;
  w.fetch=async()=>({ok:true,json:async()=>read('home-resumo')});w.eval(fs.readFileSync('js/home-global-results.js','utf8'));w.document.dispatchEvent(new w.Event('DOMContentLoaded'));await settle();
  const rows=w.document.querySelectorAll('#home-tbody-teams tr');assert.equal(rows.length,6);
  assert.match(rows[0].textContent,/FLUXO W7M.*145.*83/);assert.match(rows[1].textContent,/P Esports.*160/);
  assert.match(w.document.querySelector('#home-ranking-teams h3').textContent,/Top 6/i);
 }finally{w.close();}
});
test('stage pages show full drop filters, champion and MVP without pending results or stale live replacement',()=>{
 const w=new JSDOM('<main id="ffws-global-2026-last-chance-content"></main><main id="ffws-global-2026-final-content"></main>',{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}).window;
 try{
  const script=fs.readFileSync('ffws-global-2026/global.js','utf8').replace("  if (document.readyState === 'loading')","  window.testFinal={state,renderPage,stageEvents};\n  if (document.readyState === 'loading')");
  w.eval(script);const {state,renderPage,stageEvents}=w.testFinal;Object.assign(state,{loaded:true,stages:read('stages'),teams:read('teams').teams,dates:read('dates'),groups:read('groups')});
  renderPage('ffws-global-2026-last-chance');let host=w.document.querySelector('#ffws-global-2026-last-chance-content');
  assert.equal(host.querySelectorAll('.ffws-global-table tbody tr').length,12);assert.match(host.textContent,/Classificação final/);assert(!host.textContent.includes('dados por queda e individuais'));assert.match(host.textContent,/Queda 10/);
  renderPage('ffws-global-2026-final');host=w.document.querySelector('#ffws-global-2026-final-content');
  assert.equal(host.querySelectorAll('.global-finalists-panel a').length,12);assert.match(host.textContent,/MVP da Grande Final: Bops/);assert.match(host.textContent,/CAMPEÃO MUNDIAL/i);assert(!host.textContent.includes('Aguardando resultados'));
  assert.match(host.querySelector('.ffws-global-table tbody tr').textContent,/FLUXO W7M.*145/s);assert.equal(stageEvents('final').length,10);
 }finally{w.close();}
});
