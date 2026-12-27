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
test('team profile gets one escaped section after the titles, and none without records',async()=>{
 const m=await load(),doc=dom('<main id="team-page-root"><nav class="cff-profile-nav"><a data-profile-section="titles" href="/equipe/loops#cff-profile-titles">Títulos</a></nav><section id="cff-profile-titles"></section></main>'),root=doc.querySelector('main');
 await m.mountTeam(root,'LOOPS');await m.mountTeam(root,'LOOPS');
 assert.equal(root.querySelectorAll('[data-amadores]').length,1);assert.equal(root.querySelector('#cff-profile-titles').nextElementSibling.id,'cff-profile-amateur');
 assert.equal(root.querySelector('.amador-nome').textContent,'Copa <b>');assert.equal(root.querySelectorAll('[data-amadores-link]').length,1);
 await m.mountTeam(root,'LOUD');assert.equal(root.querySelector('[data-amadores]'),null);assert.equal(root.querySelector('[data-amadores-link]'),null);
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
