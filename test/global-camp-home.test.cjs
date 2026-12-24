const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../js/global-camp-core.js'),meta=require('../ffws-global-2026/camp-model.json'),base=require('../camp-ao-vivo/base.json');
const clone=x=>JSON.parse(JSON.stringify(x));
function round(key,records={},winner){const participants=C.entrants(key,records,meta),cfg=meta.rounds.find(r=>r.key===key);const order=winner?[winner,...participants.filter(id=>id!==winner)]:participants;const drops=Array.from({length:cfg.matches||10},()=>{const d=C.emptyDrop(participants);order.forEach((id,i)=>{d.placements[id]=i+1;d.kills[id]=i===0?20:0;d.points[id]=[12,9,8,7,6,5,4,3,2,1,0,0][i]+d.kills[id];d.top12[id]=i===11});d.booyah=order[0];return d});return C.validate({key,participants,drops,players:[]},meta)}
function full(){const r={};for(const cfg of meta.rounds)if(cfg.matches)r[cfg.key]=round(cfg.key,r);return r}
test('model tracks the original groups, days, flags and every team plays 36 drops',()=>{assert.deepEqual(meta.rounds,require('../ffws-global-2026/dates.json').rounds);assert.deepEqual(meta.groups,require('../ffws-global-2026/groups.json').groups);const total={};for(const r of meta.rounds.filter(r=>r.stage==='classificatoria'))for(const t of C.entrants(r.key,{},meta))total[t]=(total[t]||0)+r.matches;assert.equal(Object.keys(total).length,24);assert(Object.values(total).every(n=>n===36));assert.equal(meta.championPoint,110)});
test('pools admit 13-14, 15-16 and 17-18 and remove each pair of finalists',()=>{const records=full(),seeds=meta.rounds.flatMap(r=>r.seededTeams||[]),finalists=[];for(let d=1;d<=4;d++){const ids=C.entrants('segundaFase-'+d,records,meta);assert.equal(ids.length,12);assert(ids.every(id=>!finalists.includes(id)));assert.deepEqual(ids.slice(-2),d===1?seeds.slice(10,12):seeds.slice(8+d*2,10+d*2));finalists.push(...C.rank([records['segundaFase-'+d]],meta).slice(0,2).map(r=>r.id))}const lc=C.entrants('lastChance-1',records,meta);assert.deepEqual(lc.slice(0,2),seeds.slice(18,20));assert.equal(new Set(lc).size,12);assert.equal(C.entrants('final-1',records,meta).length,12);assert.deepEqual(C.entrants('final-1',records,meta).slice(0,8),finalists)});
test('incomplete rounds cannot unlock the next phase; invalid scores, duplicate places, missing kills are rejected',()=>{const unsown=clone(meta);for(const stage of unsown.rounds)delete stage.seededTeams;assert.throws(()=>C.entrants('segundaFase-1',{},unsown),/12 rodadas/);assert.equal(C.entrants('segundaFase-1',{},meta).length,12);assert.throws(()=>C.entrants('segundaFase-2',{},{...meta,officialRounds:{}}));const r=round('classificatoria-1');for(const mutate of [d=>d.drops[0].placements[d.participants[0]]=2,d=>d.drops[0].kills[d.participants[0]]=null,d=>d.drops[0].points[d.participants[0]]=999]){const bad=clone(r);mutate(bad);assert.throws(()=>C.validate(bad,meta))}});
test('Champion Rush only wins after prior activation, outranks points leader and has unlimited drops from day one',()=>{const a='bru',b='onic',d=(pa,pb,win)=>({points:{[a]:pa,[b]:pb},placements:{[a]:win===a?1:2,[b]:win===b?1:2},kills:{},booyah:win});const rec={participants:[a,b],drops:[d(110,400,a)]};assert.equal(C.champion(rec),null);rec.drops.push(d(12,40,a));assert.equal(C.champion(rec),a);assert.equal(C.rank([rec],meta,true)[0].id,a);const records=full(),backup=C.backup(base,meta,'final-1',records);assert.equal(backup.config.cp,'110');assert.equal(backup.config.v68ChampionRushUnlimited,true);assert.equal(backup.tournamentModeV1.enabled,false);assert.equal(backup.config.tournamentDays,1)});
test('second-phase scores reset each day, empty player stats stay unknown and day selections never borrow another day',()=>{const records=full(),a=meta.players.find(p=>C.team(meta,p.team)?.id===records['classificatoria-1'].participants[0]),b=meta.players.find(p=>C.team(meta,p.team)?.id===records['classificatoria-3'].participants[0]);records['classificatoria-1'].players=[{...a,kills:5,damage:null,assists:null,matches:6}];records['classificatoria-3'].players=[{...b,kills:9,damage:1000,assists:3,matches:6}];const only={...records};delete only['lastChance-1'];const home=C.summary(only,meta);assert.deepEqual(home.teams,C.rank([records['segundaFase-4']],meta).slice(0,6));const early=C.summary({'classificatoria-1':records['classificatoria-1']},meta);assert.equal(early.rankings.damage.length,0);assert.equal(early.rankings.assists.length,0);assert.equal(early.rankings.kills[0].kills,5);assert(early.days[0].players.every(p=>p.name!==b.name||a.name===b.name));assert.equal(home.days.length,10)});
test('Wiki reads balanced nested templates and rejects foreign, ambiguous, incomplete or duplicate teams',()=>{const r=round('classificatoria-1'),wiki='{{Match\n'+r.participants.map(id=>'|opponent={{TeamOpponent|'+meta.teams.find(t=>t.id===id).wikiName+'|m1={{MS|'+r.drops[0].placements[id]+'|'+r.drops[0].kills[id]+'}}}}').join('\n')+'}}';const overview='{{MatchSummary|{{TeamOpponent|'+r.participants[0]+'|r1=20}}}}';const drops=C.wiki(overview+wiki,meta,r.participants);assert.equal(drops.length,1);assert.deepEqual(drops[0].points,r.drops[0].points);assert.throws(()=>C.wiki(wiki.replace('TeamOpponent|','TeamOpponent|unknown'),meta,r.participants),/não reconhecidos/);assert.throws(()=>C.wiki(wiki+wiki,meta,r.participants),/mais de uma/);assert.throws(()=>C.wiki(wiki.slice(0,-4),meta,r.participants),/incompleto/);assert.throws(()=>C.wiki('{{Match|opponent1={{TeamOpponent|lyon|m1={{MS|1|2}}}}}}',meta,r.participants),/não joga/)});
test('blank backups never overwrite base objects and returning to a saved round restores results',()=>{const before=JSON.stringify(base),records={'classificatoria-1':round('classificatoria-1')},b=C.backup(base,meta,'classificatoria-1',records);assert.equal(JSON.stringify(base),before);assert.deepEqual(C.record(b,'classificatoria-1',meta).drops,records['classificatoria-1'].drops);assert.equal(b.selectedTeams.length,12);assert.equal(b.config.championEnabled,false);assert.equal(b.config.date,'2026-11-06');assert.equal(b.config.daySettings[0].time,'04:00');assert.equal(b.tournamentModeV1.days.length,0)});
test('Mundial home module and public/admin editor use the new bounded summary and shared versioned model',()=>{const html=fs.readFileSync('index.html','utf8');assert(!/<script[^>]+js\/home-global-(?:results|finals)\.js/.test(html));assert(!html.includes('js/home-current-results.min.js?'));const src=fs.readFileSync('js/home-global-results.js','utf8');assert(src.includes('/ffwsLive/global-2026/home.json'));assert(!/getLive|Durable|wallet|setInterval\([^\n]+1000/.test(src));assert(src.includes('if(loading)return loading'));assert(fs.readFileSync('admin-camp-ao-vivo/app-loader.js','utf8').includes('admin-camp-ao-vivo/global-series.js'));assert(!fs.readFileSync('camp-ao-vivo/loader.js','utf8').includes('global-series.js'));assert(fs.statSync('ffws-global-2026/camp-model.json').size<60000)});
test('final rejects extra drops after an eligible Booyah; Wiki map gaps cannot silently shift match numbers',()=>{assert.throws(()=>round('final-1',full()),/já terminou/);const r=round('classificatoria-1'),text='{{Match'+r.participants.map(id=>'|opponent={{TeamOpponent|'+id+'|m2={{MS|'+r.drops[0].placements[id]+'|'+r.drops[0].kills[id]+'}}}}').join('')+'}}',drops=C.wiki(text,meta,r.participants);assert.equal(drops.length,2);assert(drops[0]);assert.throws(()=>C.validate({...r,drops},meta),/queda vazia/)});

test('official phase-two day one prepares day two without live reads, excluding finalists and adding the pool',()=>{
 const historicalMeta=clone(meta);historicalMeta.officialRounds={'segundaFase-1':clone(meta.officialRounds['segundaFase-1'])};
 const expected=['rrq','loud','xprojekt','team-flash','lyon','onic','bru','los','fx','gow','resurrection-esports','gundynasty'];
 assert.deepEqual(C.entrants('segundaFase-2',{},historicalMeta),expected);
 const first=historicalMeta.officialRounds['segundaFase-1'];assert.equal(first.complete,true);assert.equal(first.drops.length,6);
 assert.deepEqual(C.rank([first],historicalMeta).slice(0,2).map(r=>[r.id,r.points]),[['p-esports',101],['ag-al',99]]);
 const next=C.backup(base,historicalMeta,'segundaFase-2');
 assert.deepEqual(next.selectedTeams.map(id=>C.team(historicalMeta,id).id),expected);
 assert.equal(next.config.daySettings[0].time,'09:00');assert.equal(next.config.date,'2026-11-20');
 assert(next.drops.every(d=>Object.values(d.points).every(v=>v===null)));
 assert(Object.values(next.startingPoints).every(v=>v===0));assert.equal(next.config.cffGlobalArchive['segundaFase-1'].drops.length,6);
 const opened=C.backup(base,historicalMeta,'segundaFase-1');assert.deepEqual(C.rank([C.record(opened,'segundaFase-1',historicalMeta)],historicalMeta).slice(0,2).map(r=>r.points),[101,99]);
});
test('official prerequisites preserve incomplete drafts and completed local corrections remain usable',()=>{
 const partial=clone(meta.officialRounds['segundaFase-1']);partial.drops=partial.drops.slice(0,1);partial.complete=false;
 const archive={'segundaFase-1':partial},before=JSON.stringify(archive);
 const reopened=C.backup(base,meta,'segundaFase-1',archive);assert.equal(reopened.drops[1].points[reopened.selectedTeams[0]],null);
 assert.equal(C.entrants('segundaFase-2',archive,meta).length,12);assert.equal(JSON.stringify(archive),before);
 const corrected=round('segundaFase-1',{},'rrq'),next=C.entrants('segundaFase-2',{'segundaFase-1':corrected},meta);
 assert(!next.includes('rrq'));assert.equal(next.length,12);
});

test('day two matches the official broadcast table and prepares day three with no scores carried over',()=>{
 const record=meta.officialRounds['segundaFase-2'];assert.equal(record.complete,true);
 const rows=C.rank([record],meta);
 assert.deepEqual(rows.map(r=>[r.id,r.points,r.kills,r.booyahs,r.points-r.kills]),[
  ['fx',106,61,1,45],['loud',101,48,3,53],['rrq',99,68,0,31],['lyon',92,65,0,27],['gow',92,50,0,42],['team-flash',76,46,1,30],
  ['los',74,42,1,32],['gundynasty',59,30,0,29],['bru',48,22,0,26],['resurrection-esports',40,33,0,7],['xprojekt',36,26,0,10],['onic',34,24,0,10]
 ]);
 assert.equal(record.drops[4].kills.bru,0);assert.equal(record.drops[4].kills.xprojekt,2);
 const historicalMeta=clone(meta);delete historicalMeta.officialRounds['segundaFase-3'];
 const next=C.backup(base,historicalMeta,'segundaFase-3'),ids=next.selectedTeams.map(id=>C.team(meta,id).id);
 assert.equal(ids.length,12);assert.equal(new Set(ids).size,12);assert(ids.includes('btr'));assert(ids.includes('blue-cheese'));
 for(const id of ['p-esports','ag-al','fx','loud'])assert(!ids.includes(id));
 assert.equal(next.config.date,'2026-11-21');assert.equal(next.config.daySettings[0].time,'09:00');
 assert(next.drops.every(d=>Object.values(d.points).every(v=>v===null)));assert(Object.values(next.startingPoints).every(v=>v===0));
});

test('day three matches the broadcast, respects the Booyah tiebreak and prepares a blank day four',()=>{
 const record=meta.officialRounds['segundaFase-3'];assert.equal(record.complete,true);assert.equal(record.drops.length,6);
 assert.deepEqual(C.rank([record],meta).map(r=>[r.id,r.points,r.kills,r.booyahs,r.points-r.kills]),[
  ['lyon',104,68,1,36],['team-flash',103,67,2,36],['los',96,52,1,44],['bru',88,58,0,30],['gundynasty',78,47,0,31],['btr',76,33,2,43],
  ['onic',76,40,0,36],['xprojekt',67,43,0,24],['rrq',61,39,0,22],['resurrection-esports',54,34,0,20],['gow',44,34,0,10],['blue-cheese',29,19,0,10]
 ]);
 assert.deepEqual(record.drops.map(d=>[d.map,d.booyah]),[['Nexterra','team-flash'],['Bermuda','btr'],['Kalahari','lyon'],['Solara','btr'],['Purgatório','team-flash'],['Nexterra','los']]);
 const historicalMeta=clone(meta);delete historicalMeta.officialRounds['segundaFase-4'];
 const next=C.backup(base,historicalMeta,'segundaFase-4'),ids=next.selectedTeams.map(id=>C.team(meta,id).id);
 assert.deepEqual(ids,['los','bru','gundynasty','btr','onic','xprojekt','rrq','resurrection-esports','gow','blue-cheese','team-inf','tag']);
 assert.equal(next.config.date,'2026-11-22');assert.equal(next.config.daySettings[0].time,'09:00');
 assert(next.drops.every(d=>Object.values(d.points).every(v=>v===null)));assert(Object.values(next.startingPoints).every(v=>v===0));
 assert.equal(next.config.cffGlobalArchive['segundaFase-3'].drops.length,6);
});
