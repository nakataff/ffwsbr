const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process'),{JSDOM}=require('jsdom');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),tick=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setTimeout(r,0));};
const index=read('team-data/historical-index.json');
test('compiled team views stay current, share exactly one set of titles and exclude tenth place from championships',()=>{
 execFileSync('python3',['scripts/build-team-views.py','--check']);
 const entry=index.teams.find(t=>t.name==='LOUD SNICKERS'),historical=read('team-data/historical/'+entry.file),normal=read('team-data/history/loud-snickers.json');
 assert.equal(read('team-data/history/fluxo-w7m.json').titles.filter(t=>/Global Finals 2024/.test(t.event)).length,1);assert.deepEqual(historical.collectiveTitles,normal.titles);assert.equal(normal.titles.length,22);assert.equal(normal.titles.filter(t=>t.event==='FFCM BR 2026 S1').length,1);assert(!normal.titles.some(t=>t.event==='Goat League Season 1'));assert.equal(historical.participations.find(p=>p.event==='FFWS BR 2026 S1').position,1);
 assert.equal(historical.participations.filter(p=>p.event==='FFWS BR 2026 S1').length,1);assert(historical.staff.some(p=>p.id==='joker-coach'));assert(!normal.history.players.some(p=>p.id==='frois'));assert(normal.history.staff.some(p=>p.id==='frois'));
 assert(fs.statSync('team-data/historical-index.json').size<65000);assert(!fs.readFileSync('team-data/historical-index.json','utf8').includes('collectiveTitles'));
});
test('a historical profile fetches a small directory and just that team, with no full registry or title-sheet reads',async()=>{
 const dom=new JSDOM('<main id="historical-team-profile"></main>',{url:'https://centralfreefire.com.br/equipe-historica.html?time=W7M',runScripts:'outside-only'}),w=dom.window,calls=[];
 w.fetch=async url=>{const path=String(url).split('?')[0];calls.push(path);return {ok:true,json:async()=>read(path)};};
 try{w.eval(fs.readFileSync('js/historical-teams.min.js','utf8'));await tick();assert.equal(calls.length,3);assert.equal(calls[0],'team-data/historical-index.json');assert(calls[1].startsWith('team-data/historical/w7m-esports-'));assert(calls.some(p=>p.includes('team-data/competition-periods.json')));assert(!calls.some(p=>p.includes('workers.dev')||p.includes('historical-teams.json')));assert(w.document.body.textContent.includes('FFWS BR 2025 S1'));assert(w.document.body.textContent.includes('FFWS BR 2025 S2'));}finally{w.close();}
});
test('old current-team URLs redirect before downloading historical records, without merging W7M and Fluxo',async()=>{
 const redirects=[],calls=[],profile={innerHTML:''},context={document:{getElementById:id=>id==='historical-team-profile'?profile:null},location:{search:'?time=LOUD%20SNICKERS',hash:'',replace:path=>redirects.push(path)},URLSearchParams,fetch:async url=>{calls.push(String(url));return {ok:true,json:async()=>index};}};
 vm.createContext(context);vm.runInContext(fs.readFileSync('js/historical-teams.min.js','utf8'),context);await tick();assert.deepEqual(redirects,['/equipe/loud-snickers']);assert.equal(calls.length,1);assert.equal(profile.innerHTML,'');
 const {teamHref}=await import('../js/career-client.mjs');assert.equal(teamHref('LOUD'),'/equipe/loud-snickers');assert.equal(teamHref('FLUXO W7M'),'/equipe/fluxo-w7m');assert.equal(teamHref('W7M ESPORTS'),'/equipe-historica.html?time=W7M%20ESPORTS');
});
test('LAFF 2026 teams open the complete profile and appear in the search',async()=>{
 const laff=[...read('laff-2026-s2/data.json').teams,...read('dados laff/classificacao.json').laffStandings.map(t=>({name:t.team}))],items=read('search-index-lite.json').items,{teamHref}=await import('../js/career-client.mjs'),key=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 for(const t of laff){assert.match(teamHref(t.name),/^\/equipe\/[a-z0-9-]+$/,t.name);assert(items.some(x=>x.type==='team'&&[x.title,...x.aliases].some(a=>key(a)===key(t.name))),t.name);}
 assert.equal(teamHref('PHOENIX HAWK'),'/equipe/phoenix-hawk');assert.equal(teamHref('CIVIS SPORTS'),'/equipe/civis');assert.equal(items.find(x=>x.id==='phoenix-hawk').url,'/equipe/phoenix-hawk');
 const open=async search=>{const redirects=[],context={document:{getElementById:id=>id==='historical-team-profile'?{innerHTML:''}:null},location:{search,hash:'',replace:path=>redirects.push(path)},URLSearchParams,fetch:async()=>({ok:true,json:async()=>index})};vm.createContext(context);vm.runInContext(fs.readFileSync('js/historical-teams.min.js','utf8'),context);await tick();return redirects;};
 assert.deepEqual(await open('?time=PHOENIX%20HAWK'),['/equipe/phoenix-hawk']);
 // equipe.html já tentou e falhou: não volta para lá.
 assert.deepEqual(await open('?time=SIX%20EIGHT&perfil=historico'),[]);
});
