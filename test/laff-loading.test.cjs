'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM,VirtualConsole}=require('jsdom');
const read=p=>fs.readFileSync(p,'utf8'),wait=ms=>new Promise(r=>setTimeout(r,ms));
async function editor({fail=false,failKills=false,shell=false,page="classificatoria"}={}) {
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(['classificatoria','equipes','mvp','stats','datas','selecoes','team-profile','player-profile'].map(id=>`<div class="page ${id===page?'active':''}" id="laff-${id}"><div id="laff-${id}-content"></div></div>`).join(''),{url:'https://centralfreefire.com.br/index.html#laff-'+page,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
 const w=dom.window,calls=[],scripts=[];let offline=fail,killsOffline=failKills;
 w.scrollTo=()=>{};w.alert=()=>{};w.navigate=id=>w.document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===id));
 w.loadMercado=()=>{throw Error('Historical LAFF must not load the live market')};w.loadTeamLogos=()=>{throw Error('LAFF must not wait for a Google Sheet')};
 w.fetch=async url=>{const path=decodeURI(new URL(String(url),w.location.href).pathname).slice(1);calls.push(path);if((offline&&path==='dados laff/classificacao.json')||(killsOffline&&path==='dados laff/abates.json'))return{ok:false,status:503};assert(/^(dados laff\/|team-data\/logo-map.json|player-data\/photo-map.json)/.test(path),'unexpected dependency '+path);const text=read(path);return{ok:true,text:async()=>text,json:async()=>JSON.parse(text)};};
 // Deliberately load after DOMContentLoaded: this is how the real lazy shell runs.
 await wait(0);
 if(shell){
  const append=w.document.head.appendChild.bind(w.document.head);
  w.document.head.appendChild=node=>{const result=append(node);if(node.tagName==='SCRIPT'){
   const path=new URL(node.src).pathname.slice(1);scripts.push(path);
   if(!['js/team-logo-resolver.min.js','js/player-photo-resolver.min.js','js/laff-pages.js','js/laff.min.js'].includes(path)){node.onerror?.();return result;}
   w.eval(read(path));node.onload?.();
  }return result;};
  w.eval(read('js/site-shell-fast.min.js'));await w.cffEnsureRoute('laff-'+page);
 }else{w.eval(read('js/player-photo-resolver.min.js'));w.eval(read('js/team-logo-resolver.min.js'));w.eval(read('js/laff-pages.js'));w.eval(read('js/laff.min.js'));}
 return {w,calls,scripts,errors,online:()=>{offline=false;killsOffline=false},close:()=>w.close()};
}
test('LAFF loads lazily after DOM ready, with official standings and no legacy/Sheets/market dependency',async()=>{
 const f=await editor({shell:true});try{
  await wait(950);const d=f.w.document;
  assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,24);assert(d.querySelector('#laff-classificatoria-content').textContent.includes('KABUM! FDS'));
  const row=[...d.querySelectorAll('.laff-classificacao-table tbody tr')].find(r=>r.textContent.includes('KABUM! FDS'));assert(row.textContent.includes('208'));assert(row.querySelector('img').src.includes('kabum-fds.webp'));
  assert.deepEqual(f.scripts,['js/team-logo-resolver.min.js','js/player-photo-resolver.min.js','js/laff-pages.js','js/laff.min.js']);assert.equal(f.calls.filter(p=>p==='dados laff/classificacao.json').length,1);
  const count=f.calls.length;await f.w.cffEnsureRoute('laff-equipes');await f.w.cffEnsureRoute('laff-classificatoria');await f.w.loadLAFFData();assert.equal(f.calls.length,count);assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('phase switches retain official rows and reuse previously loaded stages',async()=>{
 const f=await editor();try{
  await f.w.loadLAFFData();await wait(950);
  f.w.cffSetLAFFTablePhase('repescagem');await wait(30);let rows=f.w.document.querySelectorAll('.laff-classificacao-table tbody tr');assert.equal(rows.length,12);assert([...rows].some(r=>r.textContent.includes('KABUM! FDS')&&r.textContent.includes('48')));
  f.w.cffSetLAFFTablePhase('final');await wait(30);rows=f.w.document.querySelectorAll('.laff-classificacao-table tbody tr');assert.equal(rows.length,12);assert(rows[0].textContent.includes('CPT VOX'));assert(rows[0].textContent.includes('200'));
  f.w.cffSetLAFFTablePhase('repescagem');await wait(30);assert.equal(f.calls.filter(p=>p==='dados laff/repescagem.json').length,1);assert.equal(f.calls.filter(p=>p==='dados laff/final.json').length,1);assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('an unavailable classification shows recovery, and a retry loads real results instead of invented zeroes',async()=>{
 const f=await editor({fail:true});try{
  await assert.rejects(f.w.loadLAFFData());await wait(950);const root=f.w.document.getElementById('laff-classificatoria-content');assert(root.textContent.includes('Não foi possível carregar'));assert.equal(root.querySelectorAll('tbody tr').length,0);
  f.online();root.querySelector('button[onclick]').click();await wait(60);assert.equal(root.querySelectorAll('tbody tr').length,24);assert(root.textContent.includes('309'));
 }finally{f.close();}
});
test('statistics open directly without legacy modules, filter every phase and paginate locally',async()=>{
 const f=await editor({shell:true,page:'stats'});try{
  await wait(60);const root=f.w.document.getElementById('laff-stats-content');assert.equal(root.querySelectorAll('[data-laff-ranking-card]').length,3);assert(root.textContent.includes('309'));
  const stage=root.querySelector('#laff-stats-stage');stage.value='final';stage.dispatchEvent(new f.w.Event('change',{bubbles:true}));await wait(30);assert(root.textContent.includes('CPT VOX'));assert(root.textContent.includes('200'));assert.equal(root.querySelector('[data-laff-ranking-card]').dataset.total,'12');
  const calls=f.calls.length;root.querySelector('[data-laff-stats-view=averages]').click();await wait(30);assert(root.textContent.includes('15,38'));assert.equal(f.calls.length,calls);
  const card=root.querySelector('[data-laff-ranking-card]');card.querySelector('[data-laff-page-step="1"]').click();assert.equal(card.dataset.page,'1');assert.equal(card.querySelector('[data-laff-page-label]').textContent,'5–8');assert.equal(f.calls.length,calls);assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('native LAFF hash navigation updates the active page, and dates link to the chosen results',async()=>{
 const f=await editor({shell:true});try{
  await wait(950);f.w.location.hash='#laff-stats';await wait(40);assert.equal(f.w.document.querySelector('.page.active').id,'laff-stats');assert(f.w.document.querySelector('#laff-stats-stage'));
  f.w.location.hash='#laff-datas';await wait(40);const root=f.w.document.getElementById('laff-datas-content');assert(root.textContent.includes('Torneio encerrado'));assert(root.textContent.includes('24 equipes'));assert(!root.textContent.includes('Confirmação gradual'));
  root.querySelector('[data-laff-open-stage=final]').click();await wait(50);assert.equal(f.w.document.querySelector('.page.active').id,'laff-classificatoria');assert(f.w.document.getElementById('laff-classificatoria-content').textContent.includes('200'));assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('team rosters retain homonymous players and stage results are shown without individual drop data',async()=>{
 const f=await editor({shell:true,page:'equipes'});try{
  const players=f.w.getLAFFPlayers();assert.equal(players.length,110);assert.equal(players.filter(p=>p.name.toLowerCase()==='biel7').length,2);
  for(const name of ['RS TET','GOD E-SPORTS'])assert(f.w.getLAFFTeams().find(t=>t.name===name).players.some(p=>p.name==='biel7'));
  const opened=[];f.w.openPlayerProfile=(name,team)=>opened.push([name,team]);await f.w.openLAFFPlayerProfile('biel7','RS TET');await f.w.openLAFFPlayerProfile('biel7','GOD E-SPORTS');assert.deepEqual(opened,[['biel7','RS TET'],['biel7','GOD E-SPORTS']]);
  assert.equal(f.w.getLAFFTeams().find(t=>t.name==='KABUM! FDS').grupo,'A');
  f.w.cffGetTeamMercadoDepartures=()=>[{jogador:'Saída atual que não pertence a esta edição'}];
  await f.w.openLAFFTeamProfile('KABUM! FDS');await wait(50);const root=f.w.document.getElementById('laff-team-profile-content');assert(root.textContent.includes('Elenco na LAFF'));const stages=root.querySelectorAll('.laff-team-stage');assert.equal(stages.length,3);assert(stages[0].textContent.includes('208'));assert(stages[1].textContent.includes('48'));assert(stages[2].textContent.includes('Não participou'));assert(!root.textContent.includes('Sem informação.'));assert(!root.textContent.includes('Histórico de jogadores'));assert(!root.textContent.includes('Saída atual'));assert(!root.textContent.includes('Em breve'));assert(!root.textContent.includes('RSUHER'));assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('MVP phase and position filters, team-scoped player links and selections share one static kills response',async()=>{
 const f=await editor({shell:true,page:'mvp'});try{
  await wait(250);let root=f.w.document.getElementById('laff-mvp-content');assert(root.querySelector('.laff-kills-table'));assert(root.querySelector('.laff-rk-stage'));assert.equal(f.calls.filter(p=>p==='dados laff/jogadores.json').length,1);
  const select=root.querySelector('.laff-rk-stage');select.value='final';select.dispatchEvent(new f.w.Event('change',{bubbles:true}));await wait(40);assert.equal(root.querySelectorAll('tbody tr').length,53);
  const position=root.querySelector('.laff-rk-position');position.value='rush';position.dispatchEvent(new f.w.Event('change',{bubbles:true}));await wait(40);assert(root.querySelectorAll('tbody tr').length>0);assert(root.querySelectorAll('tbody tr').length<53);
  const opened=[];f.w.openLAFFPlayerProfile=(name,team)=>opened.push({name,team});const player=root.querySelector('.laff-player-link');player.click();assert.equal(opened[0].team,player.dataset.team);
  f.w.location.hash='#laff-selecoes';await wait(80);root=f.w.document.getElementById('laff-selecoes-content');assert(root.querySelector('h1'));assert.equal(root.querySelectorAll('.laff-selection-stage').length,3);assert.equal(root.querySelectorAll('.laff-selection-player').length,15);assert.equal(f.calls.filter(p=>p==='dados laff/abates.json').length,1);assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});
test('failed MVP and selection requests recover on demand without a permanent empty cache or polling',async()=>{
 for(const page of ['mvp','selecoes']){
  const f=await editor({shell:true,page,failKills:true});try{
   await wait(250);let root=f.w.document.getElementById('laff-'+page+'-content');assert(root.textContent.includes('Não foi possível carregar'));
   const calls=f.calls.length;await wait(250);assert.equal(f.calls.length,calls,'a failed request must wait for the user to retry');
   f.online();[...root.querySelectorAll('button')].find(b=>b.textContent.includes('Tentar novamente')).click();await wait(200);
   assert(root.querySelector(page==='mvp'?'.laff-kills-table':'.laff-selection-stage'));assert(!root.textContent.includes('Não foi possível carregar'));assert.deepEqual(f.errors,[]);
  }finally{f.close();}
 }
});
test('LAFF selections and rosters reuse existing portraits with one static map and keep homonyms separate',async()=>{
 const f=await editor({shell:true,page:'selecoes'});try{
  await wait(120);const d=f.w.document;
  const portraits=[...d.querySelectorAll('.laff-selection-player img')];
  assert(portraits.some(img=>img.alt==='IsackSR'&&img.getAttribute('src')==='player-photos/s2/isacksr.webp'));
  assert(portraits.some(img=>img.alt==='Trevor9'&&img.getAttribute('src')==='player-photos/s2/trevor9.webp'));
  const files=JSON.parse(read('player-data/photo-map.json')).photos;
  for(const p of f.w.getLAFFPlayers()){
   const k=f.w.cffNormalizePlayerPhotoKey(p.name),expected=files[k];
   if(expected&&k!=='biel7'){assert.equal(f.w.CFF_LAFF_VIEWS.photo(p.name,p.team,p.photo),expected);assert(/^https:\/\//.test(expected)||fs.existsSync(expected),'missing portrait '+expected);}
  }
  await f.w.openLAFFTeamProfile('CPT VOX');await wait(40);
  const images=d.querySelectorAll('#laff-team-profile-content .laff-player-photo');
  assert([...images].some(img=>img.alt==='Ângelo7'&&img.getAttribute('src')==='player-photos/s2/angelo7.webp'));
  assert([...images].some(img=>img.alt==='bad9'&&img.getAttribute('src')==='player-photos/s2/bad9.webp'));
  for(const team of ['RS TET','GOD E-SPORTS'])assert.equal(f.w.CFF_LAFF_VIEWS.photo('biel7',team),'silhueta.webp');
  assert.equal(f.w.CFF_LAFF_VIEWS.photo('biel7','GOD E-SPORTS','specific-person.webp'),'specific-person.webp');
  assert.equal(f.w.CFF_LAFF_VIEWS.photo('Jogador sem foto','CPT VOX'),'silhueta.webp');
  assert.equal(f.w.CFF_LAFF_VIEWS.photo('Ângelo7','CPT VOX','tournament-photo.webp'),'tournament-photo.webp');
  await f.w.cffEnsureRoute('laff-selecoes');await wait(40);
  assert.equal(f.calls.filter(p=>p==='player-data/photo-map.json').length,1);
  assert.deepEqual(f.errors,[]);
 }finally{f.close();}
});

test('S2 reuses S1 views with isolated data, logos and all subpages',async()=>{
 const dom=new JSDOM(read('laff-2026-s2/index.html'),{url:'https://centralfreefire.com.br/laff-2026-s2/#equipes',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,calls=[];try{
 w.alert=()=>{};w.scrollTo=()=>{};w.fetch=async url=>{const p=decodeURI(new URL(String(url),w.document.baseURI).pathname).slice(1);calls.push(p);assert(!p.startsWith('dados laff/'),'S1 data leaked into S2 standings');const text=read(p);return {ok:true,text:async()=>text,json:async()=>JSON.parse(text)}};
 await wait(0);
 for(const p of ['js/team-logo-resolver.min.js','js/player-photo-resolver.min.js','js/laff-classificatoria.js','js/laff-s2-data.js','js/laff-season-router.js','js/laff-pages.js','js/laff.min.js'])w.eval(read(p));
 await w.loadLAFFData();await wait(300);
 const d=w.document,go=async hash=>{w.location.hash=hash;await wait(350)};
 assert.equal(d.querySelectorAll('.laff-participant-card').length,24);
 assert.equal(w.getLAFFPlayers().length,116);
 const localLogos={"ALT F4":"/laff-2026-s2/logos%20laff%20s2/alt%20f4.webp","BELLIGOL":"/laff-2026-s2/logos%20laff%20s2/belligol.webp","CPT VOX ACADEMY":"/laff-2026-s2/logos%20laff%20s2/cpt%20vox%20academy.webp","DUX INVICTUS":"/laff-2026-s2/logos%20laff%20s2/dux.webp","FUTURY E-SPORTS":"/laff-2026-s2/logos%20laff%20s2/futury.webp","K9 E-SPORTS":"/laff-2026-s2/logos%20laff%20s2/k9.webp","LEOPARDOS RUSH AC":"/laff-2026-s2/logos%20laff%20s2/leopardos.webp","OUTPLAY":"/laff-2026-s2/logos%20laff%20s2/outplay.webp","PHOENIX HAWK":"/laff-2026-s2/logos%20laff%20s2/phoenix%20hawk.webp","REAL SD6":"/laff-2026-s2/logos%20laff%20s2/real%20sd6.webp","RS GAMING":"/laff-2026-s2/logos%20laff%20s2/rs%20gaming.webp","SANA ESPORTES":"/laff-2026-s2/logos%20laff%20s2/sana.webp","TET":"/laff-2026-s2/logos%20laff%20s2/tet%20rosa.webp","TL RISE":"/laff-2026-s2/logos%20laff%20s2/tl%20rise.webp","VISION STCZ":"/laff-2026-s2/logos%20laff%20s2/vision%20stcz.webp"};
 for(const [name,url] of Object.entries(localLogos)){assert.equal(w.cffResolveTeamLogo(name),url);assert.equal(w.cffResolveTeamLogo(name.toLowerCase(),'old.webp'),url);assert(fs.existsSync(decodeURIComponent(url.slice(1))),'Missing local logo '+url);}
 for(const team of JSON.parse(read('laff-2026-s2/data.json')).teams)assert(!/escudo\.webp$/.test(w.cffResolveTeamLogo(team.name)),team.name+' has no crest');
 for(const team of w.getLAFFTeams())if(localLogos[team.name])assert.equal(team.logo,localLogos[team.name]);
 assert(w.cffResolveTeamLogo('CIVIS SPORTS').includes('Civis.webp'));assert(w.cffResolveTeamLogo('TEAM ANTISOCIAL').includes('ast.webp'));
 const choose=async(selector,value)=>{const node=d.querySelector(selector);assert(node,selector);node.value=value;node.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(100)};
 // With the tournament over, rankings and standings open on the final.
 await go('#abates');assert.equal(d.querySelector('.laff-rk-stage').value,'final');assert.equal(d.querySelectorAll('.laff-kills-table tbody tr').length,56);assert(d.querySelector('.laff-kills-table tbody tr').textContent.includes('Carlinwp21'));await choose('.laff-rk-stage','classificatoria');
 assert.equal(d.querySelectorAll('.laff-kills-table tbody tr').length,111);assert(d.querySelector('.laff-kills-table tbody tr').textContent.includes('DVzin7zz'));assert(d.querySelector('.laff-kills-table tbody tr').textContent.includes('103'));assert.equal(d.querySelector('.laff-kills-table tbody tr img').getAttribute('src'),localLogos['TL RISE']);assert(!d.querySelector('.laff-kills-table thead').textContent.includes('ID'));assert(d.querySelector('.laff-kills-table thead').textContent.includes('Dano'));assert(d.querySelector('.laff-kills-table tbody tr').textContent.includes('46.660'));const sort=d.querySelector('.laff-rk-stat');sort.value='dano';sort.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(100);assert(d.querySelector('.laff-kills-table tbody tr').textContent.includes('Carlinwp21'));const sort2=d.querySelector('.laff-rk-stat');sort2.value='assistencias';sort2.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(100);assert(d.querySelector('.laff-kills-table tbody tr').textContent.includes('brota10'));
 await go('#classificacao');assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,12);assert(d.querySelector('.laff-classificacao-table tbody tr').textContent.includes('LOOPS'));assert(d.querySelector('.laff-classificacao-table tbody tr').textContent.includes('Campeã'));w.cffSetLAFFTablePhase('classificatoria');await wait(80);
 assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,24);assert(d.querySelector('.laff-classificacao-table tbody tr').textContent.includes('381'));assert.equal([...d.querySelectorAll('.laff-classificacao-table tbody tr')].find(r=>r.textContent.includes('VISION STCZ')).querySelector('img').getAttribute('src'),localLogos['VISION STCZ']);
 w.cffSetLAFFTablePhase('final');await wait(80);assert(!d.querySelector('#laff-classificatoria-content').textContent.includes('ainda não foram publicados'));assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,12);
 await go('#diarias');w.cffSetLAFFTablePhase('classificatoria');await wait(80);
 assert.equal(d.querySelector('.page.active').id,'laff-classificatoria');assert(!d.querySelector('.season-tabs [data-view=diarias]'));
 const select=(id,v)=>{const node=d.getElementById(id);node.value=String(v);node.dispatchEvent(new w.Event('change',{bubbles:true}))};
 assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,24);assert(d.getElementById('laff-drop-filter').disabled);
 select('laff-day-filter',1);assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,12);assert(!d.querySelector('.qual-legend'));
 assert.equal([...d.querySelectorAll('.laff-classificacao-table tbody tr')].reduce((sum,r)=>sum+Number(r.cells[5].textContent),0),571);
 select('laff-drop-filter',1);assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,12);assert([...d.querySelectorAll('.laff-classificacao-table tbody tr')].every(r=>r.cells[6].textContent==='1'));
 for(const day of [4,5,6]){select('laff-day-filter',day);assert(!d.getElementById('laff-drop-filter').disabled);assert.equal(d.getElementById('laff-drop-filter').options.length,7);select('laff-drop-filter',6);assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,12);assert([...d.querySelectorAll('.laff-classificacao-table tbody tr')].every(r=>r.cells[6].textContent==='1'));}
 d.querySelector('[data-laff-period-reset]').click();assert.equal(d.querySelectorAll('.laff-classificacao-table tbody tr').length,24);assert(d.querySelector('.qual-legend'));
 await go('#datas');assert(d.querySelector('#laff-datas-content').textContent.includes('11/12/2026'));assert(!d.querySelector('#laff-datas-content').textContent.includes('28 de junho'));
 await go('#stats');assert.equal(d.getElementById('laff-stats-stage').value,'final');await choose('#laff-stats-stage','classificatoria');assert.equal(d.querySelectorAll('#laff-stats-content [data-laff-ranking-card]').length,5);assert(d.querySelector('#laff-stats-content').textContent.includes('Dano'));assert(d.querySelector('#laff-stats-content').textContent.includes('Assistências'));const mapSelect=d.getElementById('laff-stats-map');assert(mapSelect);mapSelect.value='Bermuda';mapSelect.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(100);assert.equal(d.querySelectorAll('#laff-stats-content [data-laff-ranking-card]').length,3);assert(d.querySelector('#laff-stats-content').textContent.includes('Bermuda'));assert(d.querySelector('#laff-stats-content').textContent.includes('8 quedas com resultados detalhados'));const mapResult=w.CFF_LAFF_EDITION.mapStats(await w.CFF_LAFF_EDITION.load(),'Bermuda');assert.equal(mapResult.coverage.length,8);assert.equal(mapResult.rows.reduce((s,r)=>s+r.quedas,0),96);assert(mapResult.rows.every(r=>r.dano===null&&r.assistencias===null));
 await go('#selecoes');assert(d.querySelector('#laff-selecoes-content').textContent.includes('DVzin7zz'));
 const openedTeams=[];w.cffOpenLAFFTeamInTraditionalProfile=async name=>{openedTeams.push(name);return true};await w.openLAFFTeamProfile('CIVIS SPORTS');assert.deepEqual(openedTeams,['CIVIS SPORTS']);assert(read('js/laff-season-router.js').includes("location.replace('/equipe.html?'") );
 const opened=[];w.openPlayerProfile=(name,team)=>opened.push([name,team]);await w.openLAFFPlayerProfile('roveX','CIVIS SPORTS');await w.openLAFFPlayerProfile('Kazuma','MAZE GG');assert.deepEqual(opened,[['roveX','CIVIS SPORTS'],['Kazuma','MAZE GG']]);assert(read('js/laff-season-router.js').includes("location.href='/jogador.html?'+new URLSearchParams"));assert(!read('js/laff-season-router.js').includes('return window.CFF_LAFF_EDITION.player'));
 assert.equal(calls.filter(p=>p==='laff-2026-s2/data.json').length,1);
 }finally{w.close()}
});

test('LAFF S2 shared workbook totals reconcile between players and teams',()=>{const d=JSON.parse(read('laff-2026-s2/data.json'));assert.equal(d.players.length,111);assert.equal(d.teams.length,24);for(const t of d.teams){const ps=d.players.filter(p=>p.teamId===t.id);assert.equal(ps.reduce((s,p)=>s+p.damage,0),t.damage);assert.equal(ps.reduce((s,p)=>s+p.assists,0),t.assists)}assert.equal(d.players.reduce((s,p)=>s+p.damage,0),2141846);assert.equal(d.players.reduce((s,p)=>s+p.assists,0),3770);});

test('LAFF map order covers six scheduled rounds without fabricating drop results',()=>{const d=JSON.parse(read('laff-2026-s2/data.json'));assert.equal(d.mapSchedule.length,6);assert(d.mapSchedule.every(r=>r.maps.length===6));assert.equal(d.days.length,6);assert.equal(d.aggregateDays.length,0);assert.deepEqual(d.schedule.map(x=>x.day),[]);assert.deepEqual(d.days[0].maps,['Kalahari','Purgatório','Nova Terra','Bermuda','Solara','Purgatório']);});

test('conventional LAFF profile resolves one identity per registered player across all phases and hydrates current stats on demand',()=>{
 const w={},data=p=>JSON.parse(read(p));new Function('window',read('js/laff-career-bridge.js'))(w);
 const [s1,s2,ids,routes,aliases]=['dados laff/abates.json','laff-2026-s2/data.json','laff-2026-s2/player-identities.json','player-data/routes.json','player-data/aliases.json'].map(data),B=w.CFF_LAFF_CAREER.build(s1,s2,ids,routes,aliases);
 const roster=new Set([s2,...Object.values(s2.stages)].flatMap(s=>s.players.map(p=>p.teamId+'|'+p.name)));assert.equal(roster.size,116);assert.equal(B.entries.length,roster.size);assert.equal(new Set(B.entries.map(e=>e.id)).size,roster.size);assert.equal(B.entries.filter(e=>e.old).length,41);
 const will=B.lookup(new URLSearchParams({jogador:'WILL7',time:'VISION STCZ',laff:'2'}));assert.equal(will.id,'willprodigy');assert.equal(B.byId.get('will777').id,will.id);assert.equal(B.lookup(new URLSearchParams({jogador:'WILL777',time:'DR3 PIT'})).id,will.id);
 const p=B.create(will);B.hydrate(p,will,'basic');assert.equal(p.competitions[0].kills,13);assert.equal(p.competitions[0].damage,null);assert.equal(p.competitions[1].kills,95);assert.equal(p.competitions[1].damage,null);assert.deepEqual(Object.values(p.competitions[1].stages).map(s=>[s.kills,s.matches,s.damage]),[[64,18,29865],[11,6,null],[20,12,null]]);
 const actual=data('player-data/basic/laff-2026-s1.json').players.will777;B.hydrate(actual,will,'basic');assert.equal(actual.allTime.kills,108);assert.equal(actual.allTime.matches,54);
 const carlin=B.entries.find(e=>e.p.name==='Carlinwp21');assert.equal(B.lookup(new URLSearchParams({id:carlin.id})).id,carlin.id);const newcomer=B.create(carlin);B.hydrate(newcomer,carlin,'basic');assert.equal(newcomer.competitions.length,1);assert.equal(newcomer.allTime.kills,118);assert.equal(B.teammates(carlin).length,4);
 const future=JSON.parse(JSON.stringify(s2));future.players.find(x=>x.name==='WILL7').kills+=9;const updated=w.CFF_LAFF_CAREER.build(s1,future,ids,routes,aliases);const next=updated.byId.get(will.id);assert.equal(updated.oldCompetition(next).kills,13);assert.equal(updated.currentCompetition(next).kills,104);
 assert(B.entries.find(e=>e.p.name==='AZY').old===null);assert(B.entries.find(e=>e.p.name==='Luan7').old===null);
});

test('unified WILL7 career counts Elite, LAFF and Copa separately without legacy duplicate totals',()=>{
 const w={},data=p=>JSON.parse(read(p));for(const path of ['js/laff-career-bridge.js','js/player-year-history.js','js/player-career-divisions.js'])new Function('window',read(path))(w);
 const B=w.CFF_LAFF_CAREER.build(...['dados laff/abates.json','laff-2026-s2/data.json','laff-2026-s2/player-identities.json','player-data/routes.json','player-data/aliases.json'].map(data)),p=data('player-data/historical.json').players.willprodigy;
 B.hydrate(p,B.byId.get('will777'),'historical');p.copa2026=data('copa-ff-2026/player-data/willprodigy.json');w.CFF_COPA_2026_BRIDGE={eligible:()=>true};const rows=w.CFF_PLAYER_YEAR_HISTORY.collect(p);
 assert.equal(p.currentTeam,'VISION STCZ');assert.equal(p.name,'WILL7');assert.equal(rows.find(r=>r.name==='LBFF 9').team,'GOD ESPORTS');
 for(const [scope,k,q] of [['all',228,182],['elite',89,104],['laff',108,54],['copa',31,24],['international',null,null]]){const m=w.CFF_CAREER_TOTALS.summarize(rows,scope);assert.equal(m.kills,k);assert.equal(m.matches,q)}
});

test('LAFF detailed team drops reconcile all 36 matches with the published standings',()=>{const d=JSON.parse(read('laff-2026-s2/data.json'));assert.equal(d.days.flatMap(day=>day.maps).length,36);for(const day of d.days){assert.equal(day.rows.length,12);for(let i=0;i<6;i++){assert.equal(day.rows.filter(r=>r.drops[i][0]===12).length,1);assert.equal(day.rows.reduce((n,r)=>n+r.drops[i][0],0),57);}}for(const t of d.teams){const drops=d.days.flatMap(day=>day.rows.filter(r=>r.teamId===t.id).flatMap(r=>r.drops));assert.equal(drops.length,t.matches);assert.equal(drops.reduce((n,r)=>n+r[1],0),t.kills);assert.equal(drops.reduce((n,r)=>n+r[0]+r[1],0),t.points);assert.equal(drops.filter(r=>r[0]===12).length,t.booyahs);}const w={};new Function('window','document',read('js/laff-s2-data.js'))(w,{addEventListener(){}});const result=w.CFF_LAFF_EDITION.mapStats(d,'all');assert.equal(result.coverage.length,36);assert.equal(result.rows.reduce((n,r)=>n+r.kills,0),3339);assert.equal(result.rows.reduce((n,r)=>n+r.pontos,0),5391);assert.equal(result.rows.reduce((n,r)=>n+r.booyah,0),36);assert(result.rows.every(r=>r.dano===null&&r.assistencias===null));});

test('LAFF S2 final keeps both days, reconciles player and team kills and crowns the Champion Point winner',async()=>{
 const d=JSON.parse(read('laff-2026-s2/data.json')),f=d.stages.final;
 assert.equal(f.complete,true);assert.equal(f.teams.length,12);assert.deepEqual(f.teams.map(t=>t.rank),[1,2,3,4,5,6,7,8,9,10,11,12]);
 for(const t of f.teams){
  assert.equal(t.drops.length,12);assert.equal(t.matches,12);
  assert.equal(t.points,t.drops.reduce((n,x)=>n+x[0]+x[1],0));assert.equal(t.booyahs,t.drops.filter(x=>x[0]===12).length);
  const ps=f.players.filter(p=>p.teamId===t.teamId);assert.equal(ps.reduce((n,p)=>n+p.kills,0),t.kills);assert.equal(ps.reduce((n,p)=>n+p.matches,0),48);
 }
 for(let i=0;i<12;i++){assert.equal(f.teams.filter(t=>t.drops[i][0]===12).length,1);assert.equal(f.teams.reduce((n,t)=>n+t.drops[i][0],0),57)}
 // Champion Point: first Booyah by a team that started the drop with the required points.
 const total=new Map(f.teams.map(t=>[t.teamId,0])),winners=[];
 for(let i=0;i<12;i++){const w=f.teams.find(t=>t.drops[i][0]===12);if(total.get(w.teamId)>=f.championPoint)winners.push([i+1,w.teamId]);for(const t of f.teams)total.set(t.teamId,total.get(t.teamId)+t.drops[i][0]+t.drops[i][1])}
 assert.deepEqual(winners,[[12,f.championTeamId]]);assert.equal(f.teams[0].teamId,f.championTeamId);
 const rest=f.teams.slice(1).map(t=>t.points);assert.deepEqual(rest,[...rest].sort((a,b)=>b-a));
});
