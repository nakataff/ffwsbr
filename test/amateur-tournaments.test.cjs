const {test}=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const DATA={ok:true,version:1,teams:{loops:{name:'LOOPS',pageName:'LOOPS',keys:['loops','loopsesports']}},entries:[
 {id:'copa-2026',name:'Copa <b>',date:'2026-12-20',organizer:'',link:'',teams:[{teamId:'loops',name:'LOOPS',place:1,players:[{id:'vtega',name:'Vtega'},{id:'',name:'Zé'}]},{teamId:'',name:'Time da Rua',place:null,players:[]}]}]};
const load=async()=>{globalThis.fetch=async()=>({ok:true,json:async()=>DATA});return import('../js/amateur-tournaments.mjs');};
function dom(html){const d=new JSDOM(html,{url:'https://centralfreefire.com.br/equipe/loops'});Object.assign(globalThis,{window:d.window,document:d.window.document,location:d.window.location});return d.window.document;}
test('a team is found by any registered name and an unregistered one only by its own',async()=>{
 const m=await load();
 assert.equal(m.forTeam(DATA,'Loops Esports').length,1);assert.equal(m.forTeam(DATA,'time da rua').length,1);assert.equal(m.forTeam(DATA,'LOUD').length,0);
 assert.equal(m.forPerson(DATA,'vtega')[0].team.name,'LOOPS');assert.equal(m.forPerson(DATA,'outro').length,0);
});
test('team results receive escaped amateur rows, without a separate section or tab',async()=>{
 const m=await load(),doc=dom('<main id="team-page-root"><div id="cff-team-results-mount"></div><nav class="cff-profile-nav"><a data-profile-section="titles" href="#t">Títulos</a></nav></main>'),root=doc.querySelector('main');let rows;
 window.CFF_TEAM_RESULTS={setAmateurs(r){rows=r;}};await m.mountTeam(root,'LOOPS');
 assert.equal(rows.length,1);assert.equal(rows[0].when,'2026-12-20');assert.match(rows[0].html,/Copa &lt;b&gt;/);assert.equal(root.querySelector('[data-amadores],[data-amadores-link]'),null);
 await m.mountTeam(root,'LOUD');assert.equal(rows.length,0);
});
test('historical organizations filter official, amateur and all participations',async()=>{
 const m=await load(),doc=dom('<main id="historical-team-profile"><section class="historical-section"><div class="historical-section-head"></div><div class="historical-participation-list"><div>LBFF 7</div></div></section></main>'),root=doc.querySelector('main');
 await m.mountTeam(root,'LOOPS');await m.mountTeam(root,'LOOPS');const shown=()=>[...root.querySelector('.historical-participation-list').children].filter(n=>!n.hidden).length,select=root.querySelector('select');
 assert.equal(root.querySelectorAll('select').length,1);assert.equal(shown(),1);select.value='amateur';select.onchange();assert.equal(shown(),1);assert(root.querySelector('[data-amador]').hidden===false);select.value='all';select.onchange();assert.equal(shown(),2);
});
test('top MVP fills the career row even for someone outside the registered rosters',async()=>{
 const m=await load(),data=structuredClone(DATA);data.entries[0].ranking=[{id:'outro',name:'Outro',teamId:'',team:'Time da Rua',kills:39,matches:10},{id:'vtega',name:'Vtega',teamId:'loops',team:'LOOPS',kills:20,matches:null}];dom('<main></main>');
 const cells=id=>{const [row]=m.forPerson(data,id);const t=document.createElement('table');t.innerHTML=m.personRow(row,id,data.teams).html;return [...t.querySelectorAll('td')].map(c=>c.textContent);};
 assert.deepEqual(cells('outro').slice(2,7),['Time da Rua','—','39','10','3,90']);assert.deepEqual(cells('vtega').slice(2,7),['LOOPS','1º','20','—','—']);
 const card=document.createElement('div');card.innerHTML=m.tournamentCard(data.entries[0],data.teams);assert.equal(card.querySelectorAll('.amador-top tbody tr').length,2);assert.match(card.querySelector('.amador-top').textContent,/Top 2 MVP/);
});
test('player profile names teammates and links only the ones with a profile',async()=>{
 const m=await load(),doc=dom('<main id="player-root"><section id="profile-trophies-section" hidden></section></main>'),root=doc.querySelector('main');
 await m.mountPerson(root,{id:'vtega'});const s=root.querySelector('#player-amateur');
 assert.match(s.textContent,/Campeão/);assert.match(s.textContent,/Zé/);assert.equal(s.querySelectorAll('.amador-elenco a').length,0);
});
test('directory searches players and keeps the shared tournament highlighted',async()=>{
 const m=await load(),doc=dom('<div></div>'),host=doc.querySelector('div');doc.defaultView.HTMLElement.prototype.scrollIntoView=()=>{};
 await m.mountDirectory(host,{selected:'copa-2026'});assert(host.querySelector('.amador-card.is-selected'));
 const input=host.querySelector('input');input.value='ninguém';input.dispatchEvent(new doc.defaultView.Event('input'));assert.equal(host.querySelectorAll('.amador-card').length,0);
});
test('open pages follow a new result without reloading',async()=>{
 const m=await load(),doc=dom('<main id="player-root"><section id="profile-trophies-section"></section></main>'),root=doc.querySelector('main');
 await m.mountPerson(root,{id:'novo'});assert.equal(root.querySelector('#player-amateur'),null);
 const next=structuredClone(DATA);next.version=2;next.entries[0].mvp={id:'novo',name:'Novo'};next.entries[0].teams[0].players.push({id:'novo',name:'Novo'});globalThis.fetch=async()=>({ok:true,json:async()=>next});
 await m.refresh(true);await new Promise(r=>setTimeout(r,5));assert.match(root.querySelector('#player-amateur').textContent,/MVP do torneio/);
});
test('player names open the statistics profile, and only hand-made records the career page',async()=>{
 const {playerHref}=await load();
 assert.equal(playerHref('laff2-uid-1'),'/jogador.html?id=laff2-uid-1');assert.equal(playerHref('person-1'),'/carreira.html?id=person-1');
});
test('a tournament with many teams starts with the podium and keeps the rest one tap away',async()=>{
 const {tournamentCard}=await import('../js/amateur-tournaments.mjs'),entry=n=>({id:'copa',name:'Copa',date:'2026-07-11',teams:Array.from({length:n},(_,i)=>({name:'T'+(i+1),place:i+1,players:[]}))}),long=tournamentCard(entry(18)),[top,rest]=long.split('<details');
 assert.equal(top.split('"amador-equipe"').length-1,3);assert.equal(rest.split('"amador-equipe"').length-1,15);assert.match(rest,/Mais 15 equipes/);
 assert.match(tournamentCard(entry(18),{},'copa'),/<details class="amador-mais" open>/);assert.doesNotMatch(tournamentCard(entry(6)),/<details/);
});
