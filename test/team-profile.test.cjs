const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const model=require('../js/team-profile-model.js');
const read=p=>JSON.parse(fs.readFileSync(p));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('campaign averages exclude bonus and compare the same played stages',()=>{
 const data={classificatoria:{rows:[{team:'A',points:100,kills:50,booyahs:2,matches:10},{team:'B',points:80,kills:40,booyahs:1,matches:10}]},segundaFase:{rows:[{team:'A',points:70,bonus:50,kills:10,booyahs:1,matches:2},{team:'B',points:62,bonus:42,kills:8,booyahs:0,matches:2}]},final:{rows:[{team:'A',points:0,matches:0}]}};
 const x=model.campaign(data,'A');assert.equal(x.totals.points,120);assert.equal(x.totals.matches,12);assert.equal(x.rates.points,10);assert.equal(x.benchmark.points,220/24);assert.equal(x.rounds.length,2);assert.equal(model.campaign(data,'missing').rates.points,null);
});
test('Fluxo championship is preserved while the trophy list prioritizes tier',()=>{
 const d=read('team-data/history/fluxo-w7m.json'),titles=model.titles(d.titles);
 const champion=titles.find(t=>t.event==='FFWS BR 2026 S2');assert.equal(titles[0].event,'FFWS Global Finals 2024');assert.equal(champion.date,'2026-10-11');assert.equal(d.titles.filter(t=>t.event===champion.event).length,1);assert(fs.existsSync(champion.url.slice(1)+'/index.html'));assert(fs.existsSync(champion.logo));assert.equal(d.results[0].place,'1º');assert.equal(model.titles([...d.titles,titles[0]]).length,d.titles.length);
});
function environment(query='fluxo-w7m',overrides={},laff=false){
 const nodes=new Map(),seasonButtons=new Map(),root={style:{setProperty(){}}};
 const element=id=>{if(nodes.has(id))return nodes.get(id);const e={id,dataset:{},hidden:false,events:{},style:{setProperty(){}},classList:{toggle(){},add(){},remove(){}},attributes:{},addEventListener(name,fn){this.events[name]=fn},setAttribute(k,v){this.attributes[k]=v},getAttribute(k){return this.attributes[k]},removeAttribute(k){delete this.attributes[k]},focus(){},getBoundingClientRect(){return {height:104}},scrollIntoView(options){this.scrollOptions=options},insertAdjacentHTML(where,markup){this.innerHTML=where==='afterbegin'?markup+this.innerHTML:this.innerHTML+markup}};let html='';Object.defineProperty(e,'innerHTML',{get(){return html},set(value){html=value;for(const match of value.matchAll(/id="([^"]+)"/g))element(match[1]);for(const match of value.matchAll(/data-team-season="([^"]+)"[^>]*aria-selected="([^"]+)"/g)){const b=element('season-'+match[1]);b.dataset.teamSeason=match[1];b.attributes['aria-selected']=match[2];seasonButtons.set(match[1],b)}}});nodes.set(id,e);return e};
 const page=element('team-page-root');page.style=root.style;
 const doc={readyState:'loading',documentElement:{},head:{appendChild(){}},body:{classList:{add(){},remove(){}}},addEventListener(){},getElementById:element,querySelector(sel){const hit=sel.match(/data-team-season="([^"\]]+)"/);return hit?seasonButtons.get(hit[1]):null},querySelectorAll(sel){return sel==='[data-team-season]'?[...seasonButtons.values()]:[]},createElement(){return element('canonical')}};
 const c={document:doc,window:{cffLoadPlayerPhotoMap:()=>new Promise(()=>{}),cffLoadTeamLogoMap:()=>new Promise(()=>{}),dispatchEvent(){},addEventListener(){}},location:{search:'?time='+query,pathname:'/equipe/'+query,origin:'https://centralfreefire.com.br'},history:{calls:[],replaceState(...args){this.calls.push(args)}},URLSearchParams,CustomEvent:class{},IntersectionObserver:class{observe(){}disconnect(){}},setTimeout,console,fetch:async url=>{const path=decodeURI(String(url).split('?')[0]).replace(/^\//,'');if(overrides[path])return overrides[path]();return{ok:true,json:async()=>read(path)}}};
 vm.createContext(c);vm.runInContext(fs.readFileSync('js/tournament-logos.js','utf8'),c);vm.runInContext(fs.readFileSync('js/perfil-competicoes.js','utf8'),c);vm.runInContext(fs.readFileSync('js/team-profile-model.js','utf8'),c);
 if(laff){vm.runInContext(fs.readFileSync('js/laff-career-bridge.js','utf8'),c);vm.runInContext(fs.readFileSync('js/laff-team-profile-bridge.js','utf8'),c)}let src=fs.readFileSync('js/team-page-fast.min.js','utf8');src=src.replace("document.readyState==='loading'?",'window.qa={init,state,selectSeason,renderTitles,renderCurrentRoster,s2Outcome,titleCard};\ndocument.readyState===\'loading\'?');vm.runInContext(src,c);
 return {qa:c.window.qa,nodes,seasonButtons,page,c};
}
test('profile renders before pending photo/logo maps and separates roster, results and trophies',async()=>{
 const e=environment();await e.qa.init();await tick();
 assert(e.page.innerHTML.includes('cff-profile-nav'),e.page.innerHTML.slice(0,1000));assert(e.page.innerHTML.includes('cff-profile-history'));
 assert(e.nodes.get('cff-current-roster').innerHTML.includes('Elenco atual'));assert(e.nodes.get('cff-season-panel').innerHTML.includes('Pontos por queda'));
 assert(e.nodes.get('cff-team-highlights').innerHTML.includes('WB 2026 S2'));assert(e.nodes.get('cff-team-titles-mount').innerHTML.includes('11/10/2026'));assert(e.nodes.get('cff-team-results-mount').innerHTML.includes('EWC 2026'));
 e.qa.state.titleYear='2024';e.qa.renderTitles(e.qa.state.historyData);assert(!e.nodes.get('cff-team-titles-mount').innerHTML.includes('FFWS BR 2026 S2'));assert(e.nodes.get('cff-team-highlights').innerHTML.includes('WB 2026 S2'));
 const p=e.qa.state.current.players.bops||Object.values(e.qa.state.current.players)[0];p.currentRoster.left=true;e.qa.renderCurrentRoster();const html=e.nodes.get('cff-current-roster').innerHTML;assert(!html.includes('<h3>'+p.name+'</h3>'));assert(html.includes('Saídas registradas'));
 assert(!e.qa.titleCard({event:'Unsafe',url:'javascript:alert(1)'}).includes('href='));
 // A tabela abre pela competição mais recente, com medalha, abates e link do campeonato.
 const table=e.nodes.get('cff-team-results-mount').innerHTML;assert(table.indexOf('FFWS Global Finals 2026')<table.indexOf('EWC 2026'));assert(table.includes('href="/ffws-br-s2/final"'));assert(table.includes('<b class="perfil-lugar is-p1">1º</b>'));assert(table.includes('>587<'));assert(table.includes('>962<'));
 assert.equal(e.qa.state.activeSeason,'global2026');assert(!e.nodes.get('cff-team-titles-mount').innerHTML.includes('D-Tier'));
});
test('all 14 current team routes and their historical competitions render without errors',async()=>{
 for(const t of read('ffws-br-2026-s2/teams.json').teams){const slug=model.norm(t.name)==='loudsnickers'?'loud-snickers':t.name.toLowerCase().replace(/ /g,'-');const e=environment(slug);await e.qa.init();assert(!e.page.innerHTML.includes('Equipe não encontrada'),t.name+' '+e.page.innerHTML.slice(0,700));assert(e.nodes.get('cff-current-roster').innerHTML.includes('Elenco atual'),t.name);for(const key of ['s1','ewc','s2']){await e.qa.selectSeason(key);assert(!e.nodes.get('cff-season-panel').innerHTML.includes('Não foi possível'),t.name+': '+key)}await tick();}
});
test('late season responses do not replace a newly selected season',async()=>{
 let resolve;const e=environment('fluxo-w7m',{'team-data/seasons/fluxo-w7m.json':()=>new Promise(r=>resolve=()=>r({ok:true,json:async()=>read('team-data/seasons/fluxo-w7m.json')}))});await e.qa.init();const pending=e.qa.selectSeason('s1');await e.qa.selectSeason('s2');resolve();await pending;assert(e.nodes.get('cff-season-panel').innerHTML.includes('WB 2026 S2'));assert(!e.nodes.get('cff-season-panel').innerHTML.includes('<h2>WB 2026 S1</h2>'));
 // A manually selected LAFF tab also invalidates the pending main competition response.
 e.qa.state.seasonData=null;const second=e.qa.selectSeason('ewc');e.seasonButtons.get('ewc').setAttribute('aria-selected','false');e.nodes.get('cff-season-panel').innerHTML='LAFF selected';resolve();await second;assert.equal(e.nodes.get('cff-season-panel').innerHTML,'LAFF selected');
});

test('profile anchors and highlights remain on the team page even with base href pointing to the home',async()=>{
 const e=environment();await e.qa.init();await tick();
 const links=[...e.page.innerHTML.matchAll(/href="([^"]+)" data-profile-section="([^"]+)"/g)];assert.equal(links.length,5);
 for(const [,href,section] of links){
  const resolved=new URL(href,'https://centralfreefire.com.br/');assert.equal(resolved.pathname,'/equipe/fluxo-w7m');assert.equal(resolved.hash,'#cff-profile-'+section);
  let prevented=false;const click={button:0,target:{closest(){return{dataset:{profileSection:section}}}},preventDefault(){prevented=true}};e.page.events.click(click);assert(prevented);assert.equal(e.c.history.calls.at(-1)[2],'/equipe/fluxo-w7m#cff-profile-'+section);assert.equal(e.nodes.get('cff-profile-'+section).scrollOptions.block,'start');
 }
 const highlight=e.nodes.get('cff-team-highlights').innerHTML;assert(highlight.includes('href="/equipe/fluxo-w7m#cff-profile-titles" data-profile-jump="titles"'));
 let prevented=false;e.page.events.click({button:0,target:{closest(){return{dataset:{profileJump:'titles'}}}},preventDefault(){prevented=true}});assert(prevented);assert.equal(e.c.history.calls.at(-1)[2],'/equipe/fluxo-w7m#cff-profile-titles');
 const count=e.c.history.calls.length;e.page.events.click({button:0,ctrlKey:true,target:{closest(){return{dataset:{profileSection:'roster'}}}},preventDefault(){assert.fail('Modified clicks must keep normal link behavior')}});assert.equal(e.c.history.calls.length,count);
});
test('team trophies use the shared global logo and preserve the Brazilian tournament logo',async()=>{
 const e=environment();await e.qa.init();await tick();
 assert(e.qa.titleCard({event:'Free Fire World Series - Global Finals 2024',logo:'trofeu.webp'}).includes('/ffws-global-2026/Free_Fire_World_Series_2021_icon_allmode.png'));
 assert(e.qa.titleCard({event:'FFWS BR 2026 S2',logo:'wb.webp'}).includes('src="wb.webp"'));
});

test('2026 annual snapshot and Global Finals history agree for Fluxo, LOUD and LOS',async()=>{
 const snapshot=read('team-data/annual-player-stats-2026.json');
 assert.equal(Object.keys(snapshot.teams).length,14);
 const fx=snapshot.teams['fluxo-w7m'];
 assert.equal(Object.keys(fx.events).length,5);
 const bops=Object.values(fx.events).flat().filter(row=>row[0]==='bops');
 assert.deepEqual([2,3,4,5].map(i=>bops.reduce((sum,row)=>sum+row[i],0)),[336,579,444183,1045]);
 for(const [slug,position] of [['fluxo-w7m',1],['loud-snickers',3],['los',5]]){
  const world=snapshot.teams[slug].world;
  assert.equal(world.result.position,position);
  const totals=model.rowTotals(world.stages);
  assert.equal(world.players.reduce((sum,p)=>sum+(p.kills||0),0),totals.kills);
  assert.equal(world.players.reduce((sum,p)=>sum+(p.matches||0),0),totals.matches*4);
  const e=environment(slug);await e.qa.init();await tick();
  assert(e.page.innerHTML.includes('Desempenho individual no ano'));
  assert(e.nodes.get('cff-team-results-mount').innerHTML.includes('FFWS Global Finals 2026'));
  await e.qa.selectSeason('global2026');
  assert(e.nodes.get('cff-season-panel').innerHTML.includes(world.result.label));
  if(slug==='fluxo-w7m')assert(e.nodes.get('cff-team-titles-mount').innerHTML.includes('Campeão mundial'));
 }
});

test('LAFF conventional team profile keeps LOOPS historical competitions and the current lineup separate',async()=>{
 const e=environment('loops',{},true);await e.qa.init();await tick();
 assert.equal(e.qa.state.activeSeason,'laff2');assert(e.page.innerHTML.includes('cff-profile-nav'));const panel=e.nodes.get('cff-season-panel').innerHTML;assert(panel.includes('381'));assert(panel.includes('237'));assert(panel.includes('Campeã da LAFF 2026 S2'));assert(panel.includes('Grande final'));assert(panel.includes('Final · Dia 2'));assert.equal(e.qa.state.historyData.titles.filter(t=>t.event==='LAFF 2026 S2').length,1);assert(panel.includes('134.195'));assert(panel.includes('Desempenho por mapa'));assert(panel.includes('Resultados por dia e queda'));const roster=e.nodes.get('cff-current-roster').innerHTML;for(const name of ['Vtega','LOST21','brota10','Pão7'])assert(roster.includes(name));assert(!roster.includes('Draxx7'));const history=e.qa.state.historyData;assert(history.results.some(r=>r.torneio==='LAFF 2026 S2'&&r.place==='1º'));assert(history.results.some(r=>r.torneio==='WB 2026 S1'&&r.place==='13º'));assert(history.results.some(r=>r.torneio==='Copa FF 2026'&&r.place==='13º'));assert(history.history.players.some(p=>p.id==='pa-o7'&&p.isCurrent));assert(history.history.players.some(p=>p.id==='draxx7'&&!p.isCurrent));await e.qa.selectSeason('s2');assert(e.nodes.get('cff-season-panel').innerHTML.includes('WB 2026 S2'));
});
test('LAFF-only organizations use the same page and all 24 routes resolve uniquely',async()=>{
 const e=environment('vision-stcz',{},true);await e.qa.init();await tick();assert.equal(e.qa.state.activeSeason,'laff2');assert.equal(e.qa.state.slug,'vision-stcz');assert(e.page.innerHTML.includes('vision%20stcz.webp'));assert(e.nodes.get('cff-season-panel').innerHTML.includes('247'));assert(e.nodes.get('cff-current-roster').innerHTML.includes('WILL7'));const B=e.qa.state.laffBridge;assert.equal(B.registered.length,24);assert.equal(new Set(B.registered.map(t=>B.find(t.name).slug)).size,24);for(const t of B.registered){const found=B.find(t.name);assert(found);assert.equal(B.find(found.slug).slug,found.slug);const s=B.season(found,'laff2');const total=k=>s.stages.reduce((n,x)=>n+x[k],0);assert.equal(s.players.reduce((n,p)=>n+p.kills,0),total('kills'));assert.equal(s.days.flatMap(d=>d.drops).length,total('matches'))}const places=B.registered.map(t=>B.season(B.find(t.name),'laff2').position).sort((a,b)=>a-b);assert.deepEqual(places,Array.from({length:24},(_,i)=>i+1));assert.equal(B.registered.filter(t=>B.season(B.find(t.name),'laff2').champion).length,1);const maze=B.find('MAZE GG');assert.equal(maze.slug,'maze');assert.equal(B.season(maze,'laff').position,13);assert(B.season(maze,'laff').players.every(p=>p.damage===null));assert.equal(B.find('KBM! FDS').slug,'kabum-fds');
});

test('team roster identity does not remove numeric suffixes or accept ambiguous names',()=>{const e=environment();const source=fs.readFileSync('js/team-page-fast.min.js','utf8'),start=source.indexOf('function uniquePlayerEntry('),end=source.indexOf('function playerStats(',start),match=new Function('norm',source.slice(start,end)+'return uniquePlayerEntry;')(model.norm),rows=[['a',{id:'a',name:'Player7'}],['b',{id:'b',name:'Player9'}]];assert.equal(match(rows,{name:'Player'}),null);assert.equal(match(rows,{id:'a',name:'Player9'}).id,'a');assert.equal(match(rows,{name:'Player7',aliases:['Player9']}),null);});
test('season tabs match the teams that really played the closed 2026 editions',()=>{
 const src=fs.readFileSync('js/team-page-fast.min.js','utf8'),set=name=>JSON.parse(src.match(new RegExp('const '+name+'=new Set\\((\\[.*?\\])\\)'))[1]).sort();
 const played=key=>fs.readdirSync('team-data/seasons').filter(f=>read('team-data/seasons/'+f).seasons[key]).map(f=>f.replace('.json','')).sort();
 assert.deepEqual(set('WB_S1_TEAMS'),played('s1'));assert.deepEqual(set('EWC_TEAMS'),played('ewc'));
});
