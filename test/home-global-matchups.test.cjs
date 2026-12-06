const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(file,'utf8');
const calendar=JSON.parse(read('ffws-global-2026/dates.json')),teamData=JSON.parse(read('ffws-global-2026/teams.json')),groupData=JSON.parse(read('ffws-global-2026/groups.json'));
const summary=JSON.parse(read('ffws-global-2026/inicio-resumo.json'));
delete summary.conclusion;summary.finished=false;summary.tables.final.finished=false;summary.tables.final.rows=[];summary.tables.final.days.forEach(day=>day.rows=[]);
summary.tables.lastChance.rows=[];summary.tables.lastChance.days.forEach(day=>day.rows=[]);summary.tables.lastChance.finished=false;
const beforePhaseTwo=structuredClone(summary);beforePhaseTwo.tables.segundaFase.days.forEach(day=>{day.rows=[];});
const sleep=()=>new Promise(resolve=>setImmediate(resolve));
async function mount(at,{mobile=false,offline=false,data=beforePhaseTwo}={}){
 const dom=new JSDOM(read('index.html'),{url:'https://centralfreefire.com.br/',runScripts:'outside-only'});
 dom.window.document.querySelector('.home-center-column').insertAdjacentHTML('afterbegin',read('test/fixtures/home-global-board.html'));
 const w=dom.window,requests=[];let now=Date.parse(at),interval=null,boundary=null;
 Object.defineProperty(w.document,'hidden',{get:()=>false});
 w.Date.now=()=>now;
 w.matchMedia=()=>({matches:mobile,addEventListener(){}});
 w.setInterval=fn=>{interval=fn;return 5;};w.clearInterval=()=>{interval=null;};
 w.setTimeout=(fn,delay)=>{boundary={fn,at:now+delay};return 6;};w.clearTimeout=()=>{boundary=null;};
 w.fetch=async url=>{
  requests.push(String(url));
  if(offline)throw Error('Fora do ar');
  return {ok:true,json:async()=>JSON.parse(JSON.stringify(data))};
 };
 w.document.getElementById('home').classList.add('active');
 vm.runInContext(read('js/home-global-finals.js'),dom.getInternalVMContext());
 await sleep();await sleep();
 return {w,requests,dom,get now(){return now;},setNow(value){now=Date.parse(value);},tick(){if(boundary&&boundary.at<=now)boundary.fn();else interval?.();},hasClock(){return interval!==null;},close(){dom.window.close();}};
}
test('official knockout groups use all 24 classified teams without duplicates or swapping P Esports and Pirate Esports',()=>{
 const teamIds=new Set(teamData.teams.map(t=>t.id)),groups=groupData.groups;
 assert.equal(Object.keys(groups).length,4);
 assert(Object.values(groups).every(v=>v.length===6));
 const ids=Object.values(groups).flat();
 assert.equal(ids.length,24);assert.equal(new Set(ids).size,24);
 assert(ids.every(id=>teamIds.has(id)));
 assert(groups.C.includes('pe')&&groups.C.includes('p-esports'));
 assert(groups.A.includes('stellar-esport')&&groups.A.includes('total-winner-esports'));
 assert(groups.B.includes('loud')&&groups.C.includes('fx')&&groups.D.includes('los'));
 assert.deepEqual(calendar.rounds.slice(0,6).map(r=>r.groups),[['A','B'],['C','D'],['A','C'],['B','D'],['A','D'],['B','C']]);
});
test('homepage opens on knockout matchups from published dates and displays correct crests and next sessions',async()=>{
 const x=await mount('2026-10-18T11:00:00-03:00');
 try{
  const d=x.w.document;
  assert.equal(d.querySelector('#home-global-tab-upcoming').getAttribute('aria-selected'),'true');
  assert.equal(d.querySelector('#home-global-panel-upcoming').hidden,false);
  assert.equal(d.querySelector('#home-global-panel-slots').hidden,true);
  const first=d.querySelector('.home-global-match-head');
  assert.match(first.textContent,/GRUPO A × GRUPO B/);
  assert.match(first.textContent,/06\/11\/2026 · 04:00h/);
  assert.equal(d.querySelectorAll('#home-global-upcoming-content > .home-global-matchup .home-global-match-group').length,2);
  assert.equal(d.querySelectorAll('#home-global-upcoming-content > .home-global-matchup .home-global-match-team').length,12);
  assert.equal(d.querySelectorAll('#home-global-upcoming-content > .home-global-matchup .home-global-match-team img[src^="/home-assets/teams/global/"]').length,12);
  assert.match(d.querySelector('.home-global-match-group').textContent,/STG/);
  assert.match(d.querySelectorAll('.home-global-match-group')[1].textContent,/LOUD/);
  assert.equal(d.querySelectorAll('.home-global-fixture-row').length,3);
  assert.match(d.querySelector('.home-global-fixture-row').textContent,/GRUPO C/);
  assert.match(d.querySelector('.home-global-fixture-row').textContent,/GRUPO D/);
  assert.equal(d.querySelector('.home-global-countdown').dataset.start,'2026-11-06T04:00:00-03:00');
  assert.equal(d.querySelector('.home-global-calendar-link').getAttribute('href'),'/ffws-global-2026/datas');
  // All matchup previews share the same native links, including upcoming rounds.
  for(const card of d.querySelectorAll('.home-global-match-team')){
   assert.equal(card.tagName,'A');
   const url=new URL(card.href),id=url.searchParams.get('time'),team=teamData.teams.find(t=>t.id===id);
   assert(team);assert.equal(url.pathname,'/ffws-global-2026/equipe');
   assert(card.getAttribute('aria-label').includes(team.name));
   assert.equal(card.querySelector('img').getAttribute('src'),'/'+team.logo);
   assert(!card.hasAttribute('onclick'));
  }
  assert.deepEqual(x.requests,['/ffws-global-2026/inicio-resumo.json']);
 }finally{x.close();}
});
test('upcoming fixture cards are clickable and expand to the same two six-team groups without changing the main matchup',async()=>{
 const x=await mount('2026-10-18T11:00:00-03:00');
 try{
  const d=x.w.document,panels=[...d.querySelectorAll('.home-global-fixture')];
  assert.equal(panels.length,3);
  assert.equal(panels[0].tagName,'DETAILS');
  assert.equal(panels[0].querySelector('summary').tagName,'SUMMARY');
  assert.equal(panels[0].open,false);
  const toggle=panel=>new Promise(resolve=>{panel.addEventListener('toggle',resolve,{once:true});panel.querySelector('summary').click();});
  await toggle(panels[0]);
  assert.equal(panels[0].open,true);
  assert.equal(panels[0].querySelectorAll('.home-global-match-group').length,2);
  assert.equal(panels[0].querySelectorAll('.home-global-match-team').length,12);
  assert.equal(panels[0].querySelectorAll('.home-global-match-team img').length,12);
  assert.match(panels[0].querySelector('.home-global-fixture-expanded').textContent,/GRUPO C/);
  assert.match(panels[0].querySelector('.home-global-fixture-expanded').textContent,/GRUPO D/);
  assert.equal(d.querySelectorAll('.home-global-upcoming-content>.home-global-matchup .home-global-match-team').length,12);
  await toggle(panels[1]);
  assert.equal(panels[1].open,true);
  assert.equal(panels[0].open,false);
  await toggle(panels[1]);
  assert.equal(panels[1].open,false);
  d.querySelector('#home-global-tab-slots').click();
  assert.equal(d.querySelector('#home-global-panel-slots').hidden,false);
  assert.equal(d.querySelectorAll('#home-global-panel-slots .home-global-team').length,24);
 }finally{x.close();}
});
test('tabs preserve original slot sections and support keyboard navigation on mobile',async()=>{
 const x=await mount('2026-10-18T11:00:00-03:00',{mobile:true});
 try{
  const d=x.w.document,board=d.querySelector('#home-global-classified'),slots=d.querySelector('#home-global-panel-slots');
  assert(board.parentElement.classList.contains('home-left-rail'));
  assert.equal(slots.querySelectorAll('.home-global-team').length,24);
  assert.equal(slots.querySelectorAll('.home-global-region').length,11);
  const tab=d.querySelector('#home-global-tab-slots');tab.click();
  assert.equal(slots.hidden,false);
  assert.equal(d.querySelector('#home-global-panel-upcoming').hidden,true);
  assert.equal(tab.getAttribute('aria-selected'),'true');
  tab.dispatchEvent(new x.w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  assert.equal(d.querySelector('#home-global-panel-upcoming').hidden,false);
  assert.equal(slots.hidden,true);
  assert.equal(d.querySelector('#home-global-tab-upcoming').getAttribute('tabindex'),'0');
 }finally{x.close();}
});
test('during each round the homepage highlights the matchup and stream instead of timing the switch',async()=>{
 const x=await mount('2026-11-06T03:59:59-03:00');
 try{
  const d=x.w.document,focus=()=>d.querySelector('.home-global-match-head').textContent,
   clock=d.querySelector('.home-global-countdown'),watch=()=>d.querySelector('.home-global-watch-live');
  assert.equal(clock.dataset.start,'2026-11-06T04:00:00-03:00');
  assert.equal(clock.hidden,false);
  x.setNow('2026-11-06T04:00:00-03:00');x.tick();
  assert.equal(clock.hidden,true);
  assert.equal(x.hasClock(),false);
  assert.match(focus(),/RODADA EM ANDAMENTO.*GRUPO A × GRUPO B/);
  assert.equal(watch().href,'https://www.youtube.com/@ffesportsbr/live');
  assert.equal(d.querySelector('#home-global-tab-upcoming').textContent,'CONFRONTO ATUAL');
  const previous=watch();
  x.setNow('2026-11-06T08:29:59-03:00');x.tick();
  assert.equal(watch(),previous);
  x.setNow('2026-11-06T08:30:00-03:00');x.tick();
  assert.equal(clock.hidden,false);
  assert.equal(clock.dataset.start,'2026-11-06T09:00:00-03:00');
  assert.match(focus(),/GRUPO C × GRUPO D/);
  assert.equal(watch(),null);
  x.setNow('2026-11-06T09:00:00-03:00');x.tick();
  assert.equal(clock.hidden,true);
  assert.equal(x.hasClock(),false);
  assert.match(focus(),/RODADA EM ANDAMENTO.*GRUPO C × GRUPO D/);
  assert(watch());
  assert.equal(d.querySelectorAll('.home-global-matchup')[0].querySelectorAll('.home-global-match-team').length,12);
  assert.equal(x.requests.length,1);
 }finally{x.close();}
});
test('Phase 2 opens with one 12-team grid and highlights the next day entrants separately',async()=>{
 const x=await mount('2026-11-18T12:00:00-03:00');
 try{
  const d=x.w.document,output=d.querySelector('#home-global-upcoming-content');
  const current=output.querySelector(':scope > .home-global-single-roster');
  assert.equal(current.querySelectorAll('.home-global-match-team').length,12);
  assert.match(current.textContent,/Equipes do Dia 1.*12 DE 12 CONFIRMADAS/);
  assert.equal(output.querySelector('.home-global-matchup'),null);
  const debut=output.querySelector('.home-global-entrants');
  assert.match(debut.textContent,/Estreiam no Dia 2/);
  assert.deepEqual([...debut.querySelectorAll('strong')].map(team=>team.textContent),['Resurrection Esports','GunDynasty']);
  assert.match(output.querySelector('.home-global-finalists').textContent,/Classificados para a Grande Final.*0 DE 12 VAGAS/);
  const future=output.querySelector('.home-global-fixture');
  assert.equal(future.querySelectorAll('.is-new').length,2);
  assert.match(future.querySelector('.home-global-roster-note').textContent,/Dia 1 da Fase 2/);
 }finally{x.close();}
});
test('Only completed days qualify finalists and fill the next lobby; Last Chance adds four more finalists',async()=>{
 const data=structuredClone(beforePhaseTwo),rounds=data.rounds.filter(round=>round.stage==='segundaFase');
 const days=data.tables.segundaFase.days;
 function standings(ids,matches){
  return ids.map((id,index)=>({team:data.teams.find(team=>team.id===id).name,position:index+1,matches}));
 }
 let ids=rounds[0].seededTeams;
 days[0].rows=standings(ids,6).reverse();
 days[1].rows=standings([...rounds[1].seededTeams,...ids.slice(2)],5);
 const x=await mount('2026-11-19T09:00:00-03:00',{data});
 const teamIds=(d,selector)=>[...d.querySelectorAll(selector)].map(a=>new URL(a.href).searchParams.get('time'));
 try{
  const d=x.w.document;
  assert.match(d.querySelector('.home-global-match-head').textContent,/Dia 2/);
  assert.deepEqual(teamIds(d,'.home-global-upcoming-content > .home-global-single-roster a'),[...rounds[1].seededTeams,...ids.slice(2)]);
  assert.deepEqual(teamIds(d,'.home-global-finalists a'),ids.slice(0,2));
  assert.match(d.querySelector('.home-global-finalists a small').textContent,/Fase 2 · Dia 1 · 1º/);
  assert.match(d.querySelector('.home-global-finalists').textContent,/2 DE 12 VAGAS/);
 }finally{x.close();}
 for(const [index,round] of rounds.entries()){
  if(index)ids=[...round.seededTeams,...ids.slice(2)];
  days[index].rows=standings(ids,6);
 }
 const lastChance=data.rounds.find(round=>round.stage==='lastChance'),lastIds=[...lastChance.seededTeams,...ids.slice(2)];
 data.tables.lastChance.days[0].rows=standings(lastIds,10);
 const final=await mount('2026-11-27T16:00:00-03:00',{data});
 try{
  const d=final.w.document,qualified=teamIds(d,'.home-global-finalists a');
  assert.match(d.querySelector('.home-global-match-head').textContent,/GRANDE FINAL/);
  assert.equal(new Set(qualified).size,12);
  assert.deepEqual(qualified.slice(-4),lastIds.slice(0,4));
  assert.equal(d.querySelectorAll('.home-global-single-roster').length,0,'do not duplicate the final roster');
  assert.equal(d.querySelectorAll('.home-global-finalists a').length,12);
 }finally{final.close();}
});
test('Last Chance shows its two known entrants; after final it shows results shortcut',async()=>{
 const x=await mount('2026-11-23T12:00:00-03:00');
 try{
  const d=x.w.document;
  assert.match(d.querySelector('.home-global-match-head').textContent,/LAST CHANCE/);
  assert.equal(d.querySelectorAll('.home-global-match-team').length,2);
  assert.match(d.querySelector('.home-global-roster-note').textContent,/Dia 4 da Fase 2/);
  x.setNow('2026-11-29T12:00:00-03:00');x.tick();
  assert(d.querySelector('.home-global-finished'));
  assert.equal(d.querySelector('.home-global-countdown').hidden,true);
 }finally{x.close();}
});
test('an unavailable static calendar gives a clear fallback and leaves qualification slots usable',async()=>{
 const x=await mount('2026-10-18T11:00:00-03:00',{offline:true});
 try{
  const d=x.w.document;
  assert(d.querySelector('.home-global-error'));
  assert(d.querySelector('.home-global-calendar-link'));
  d.querySelector('#home-global-tab-slots').click();
  assert.equal(d.querySelector('#home-global-panel-slots').hidden,false);
  assert.equal(d.querySelectorAll('.home-global-team').length,24);
 }finally{x.close();}
});

test('an outage during the round leaves the official stream available without a timer',async()=>{
 const x=await mount('2026-11-06T05:52:00-03:00',{mobile:true,offline:true});
 try{
  const d=x.w.document,clock=d.querySelector('.home-global-countdown');
  assert(clock.classList.contains('has-started'));
  assert.equal(x.hasClock(),false);
  assert.equal(clock.querySelector('a').href,'https://www.youtube.com/@ffesportsbr/live');
  assert(d.querySelector('.home-global-calendar-link'));
 }finally{x.close();}
});

test('published day one separates the two finalists and prepares the actual day two lobby',async()=>{
 const dayOneOnly=structuredClone(summary);dayOneOnly.tables.segundaFase.days.slice(1).forEach(day=>{day.rows=[];});
 const x=await mount('2026-11-20T08:00:00-03:00',{data:dayOneOnly});
 try{
  const d=x.w.document,roster=d.querySelector('#home-global-upcoming-content > .home-global-single-roster');
  const ids=[...roster.querySelectorAll('a')].map(a=>new URL(a.href).searchParams.get('time'));
  assert.equal(ids.length,12);assert.equal(new Set(ids).size,12);
  assert(ids.includes('resurrection-esports'));assert(ids.includes('gundynasty'));
  assert(!ids.includes('p-esports'));assert(!ids.includes('ag-al'));
  assert.match(d.querySelector('.home-global-match-head').textContent,/Dia 2/);
  assert.match(d.querySelector('.home-global-match-head').textContent,/09:00/);
  assert.deepEqual([...d.querySelectorAll('.home-global-finalists a')].map(a=>new URL(a.href).searchParams.get('time')),['p-esports','ag-al']);
 }finally{x.close();}
});

test('published day two displays four finalists and the next two newcomers in day three',async()=>{
 const dayTwoOnly=structuredClone(summary);dayTwoOnly.tables.segundaFase.days.slice(2).forEach(day=>{day.rows=[];});
 const x=await mount('2026-11-20T16:00:00-03:00',{data:dayTwoOnly});
 try{
  const d=x.w.document,roster=d.querySelector('#home-global-upcoming-content > .home-global-single-roster');
  const ids=[...roster.querySelectorAll('a')].map(a=>new URL(a.href).searchParams.get('time'));
  assert.equal(new Set(ids).size,12);assert(ids.includes('btr'));assert(ids.includes('blue-cheese'));
  for(const id of ['p-esports','ag-al','fx','loud'])assert(!ids.includes(id));
  assert.match(d.querySelector('.home-global-match-head').textContent,/Dia 3/);
  assert.deepEqual([...d.querySelectorAll('.home-global-finalists a')].map(a=>new URL(a.href).searchParams.get('time')),['p-esports','ag-al','fx','loud']);
 }finally{x.close();}
});

test('published day three separates six finalists and shows all twelve day four teams',async()=>{
 const dayThreeOnly=structuredClone(summary);dayThreeOnly.tables.segundaFase.days[3].rows=[];
 const x=await mount('2026-11-21T16:00:00-03:00',{data:dayThreeOnly});
 try{
  const d=x.w.document,roster=d.querySelector('#home-global-upcoming-content > .home-global-single-roster');
  const ids=[...roster.querySelectorAll('a')].map(a=>new URL(a.href).searchParams.get('time'));
  assert.equal(new Set(ids).size,12);assert(ids.includes('team-inf'));assert(ids.includes('tag'));
  const finalists=['p-esports','ag-al','fx','loud','lyon','team-flash'];
  for(const id of finalists)assert(!ids.includes(id));
  assert.match(d.querySelector('.home-global-match-head').textContent,/Dia 4/);
  assert.match(d.querySelector('.home-global-match-head').textContent,/22\/11\/2026/);
  assert.match(d.querySelector('.home-global-match-head').textContent,/09:00/);
  assert.deepEqual([...d.querySelectorAll('.home-global-finalists a')].map(a=>new URL(a.href).searchParams.get('time')),finalists);
 }finally{x.close();}
});

test('published day four prepares twelve Last Chance teams and shows all eight direct finalists',async()=>{
 const x=await mount('2026-11-22T16:00:00-03:00',{data:summary});
 try{
  const d=x.w.document,ids=[...d.querySelectorAll('#home-global-upcoming-content > .home-global-single-roster a')].map(a=>new URL(a.href).searchParams.get('time'));
  assert.equal(new Set(ids).size,12);assert(ids.includes('horaa-esports'));assert(ids.includes('stellar-esport'));assert(ids.includes('los'));assert(!ids.includes('gundynasty'));assert(!ids.includes('bru'));
  assert.equal(d.querySelectorAll('.home-global-finalists a').length,8);assert.match(d.querySelector('.home-global-match-head').textContent,/REPESCAGEM/);
 }finally{x.close();}
});

test('a newly published compact result advances the old calendar without another fetch or losing earlier finalists',async()=>{
 const old=structuredClone(summary);old.tables.segundaFase.days[3].rows=[];
 const x=await mount('2026-11-22T12:00:00-03:00',{data:old});
 try{
  const teams=new Map(summary.teams.map(t=>[t.name,t.id]));
  const publication={partial:false,dailyTeams:[{stage:'segundaFase',date:'2026-11-22',teams:summary.tables.segundaFase.days[3].rows.map(r=>[teams.get(r.team),r.points,r.kills,r.booyahs,r.matches,r.lastPlace])}]};
  x.w.dispatchEvent(new x.w.CustomEvent('cff:global-published-summary',{detail:publication}));
  assert.equal(x.w.document.querySelectorAll('.home-global-finalists a').length,8);
  assert.match(x.w.document.querySelector('.home-global-match-head').textContent,/REPESCAGEM/);assert.equal(x.requests.length,1);
 }finally{x.close();}
});

test('LAFF replaces the World Finals home card and renders correct participants and rankings',async()=>{
 const dom=new JSDOM(read('index.html'),{url:'https://centralfreefire.com.br/',runScripts:'outside-only'});const w=dom.window,d=w.document;
 try{w.matchMedia=()=>({matches:false,addEventListener(){}});let calls=[];w.fetch=async url=>{calls.push(url);return {ok:true,json:async()=>JSON.parse(read('laff-2026-s2/data.json'))}};
 vm.runInContext(read('js/home-laff-s2.js'),dom.getInternalVMContext());await sleep();await sleep();
 assert(!d.getElementById('home-global-classified'));assert(!d.getElementById('home-laff-s2-results'));assert.equal(d.querySelectorAll('#home-laff-panel-teams .home-laff-team').length,24);
 assert.equal(d.querySelectorAll('.home-laff-region.invited .home-laff-team').length,12);assert.equal(d.querySelectorAll('.home-laff-region.qualified .home-laff-team').length,12);
 assert.equal(d.querySelectorAll('#home-laff-panel-groups .home-laff-region').length,4);for(const group of d.querySelectorAll('#home-laff-panel-groups .home-laff-region'))assert.equal(group.querySelectorAll('.home-laff-team').length,6);
 d.querySelector('#home-laff-tab-groups').click();assert(!d.querySelector('#home-laff-panel-groups').hidden);assert(d.querySelector('#home-laff-panel-teams').hidden);
 assert.equal(d.querySelectorAll('#home-tbody-teams tr').length,6);assert.match(d.querySelector('#home-tbody-teams tr').textContent,/LOOPS.*217/);
 assert.equal(d.querySelectorAll('#home-tbody-players tr').length,6);assert.match(d.querySelector('#home-tbody-players tr').textContent,/WILL7.*42/);assert(d.querySelector('#home-ranking-damage').hidden);assert(d.querySelector('#home-ranking-assists').hidden);assert.equal(calls.length,1);
 }finally{w.close()}
});

test('LAFF weekly highlights and broadcast switch at scheduled boundaries',async()=>{
 const dom=new JSDOM(read('index.html'),{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}),w=dom.window,d=w.document;
 try{
  Object.defineProperty(d,'hidden',{get:()=>false});w.matchMedia=()=>({matches:false,addEventListener(){}});
  let now=Date.parse('2026-12-11T12:49:59-03:00'),tick;w.Date.now=()=>now;w.setInterval=fn=>{tick=fn;return 1};w.clearInterval=()=>{};
  w.fetch=async()=>({ok:true,json:async()=>JSON.parse(read('laff-2026-s2/data.json'))});
  vm.runInContext(read('js/home-laff-s2.js'),dom.getInternalVMContext());await sleep();await sleep();
  const card=d.getElementById('home-laff-broadcast'),selection=d.getElementById('home-laff-selection');
  assert.match(selection.textContent,/Seleção da semana/);assert.equal(selection.querySelectorAll('.home-laff-selection-player').length,5);assert.match(selection.textContent,/WILL7/);
  assert.match(card.textContent,/GRUPO B × GRUPO D/);assert(card.querySelector('.home-laff-clock'));assert(!card.querySelector('.home-laff-watch'));
  now=Date.parse('2026-12-11T12:50:00-03:00');tick();assert(card.querySelector('.home-laff-watch'));assert(!card.querySelector('.home-laff-clock'));
  now=Date.parse('2026-12-11T16:05:00-03:00');tick();assert(!card.querySelector('.home-laff-watch'));assert.match(card.textContent,/GRUPO A × GRUPO D/);
  now=Date.parse('2026-12-13T16:05:00-03:00');tick();assert.match(card.textContent,/Nenhuma próxima rodada/);
 }finally{w.close()}
});
