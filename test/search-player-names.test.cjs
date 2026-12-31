const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const index=JSON.parse(read('search-index-lite.json')),known=JSON.parse(read('player-aliases.json'));
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),low=v=>v.toLowerCase().trim();
const players=index.items.filter(x=>x.type==='player');

function open(html,script,entries=()=>[]){
 const w=new JSDOM(html,{url:'https://centralfreefire.com.br/',runScripts:'outside-only'}).window;
 w.requestIdleCallback=()=>{};w.AbortSignal=AbortSignal;w.matchMedia=()=>({matches:false,addEventListener(){}});
 w.fetch=async url=>{
  const u=String(url);
  if(u.includes('search-index-lite.json'))return {ok:true,json:async()=>index};
  if(u.includes('careers/search'))return {ok:true,json:async()=>({entries:entries(new URL(u).searchParams.get('query'))})};
  return {ok:true,json:async()=>({teams:[]})};
 };
 w.eval(read(script));w.document.dispatchEvent(new w.Event('DOMContentLoaded',{bubbles:true}));
 return w;
}
const type=(w,id,q)=>{const el=w.document.getElementById(id);el.value=q;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
const homeHtml='<input id="global-search-desktop"><div id="search-results-desktop"></div>';

test('every known alternative name is in the search index',()=>{
 for(const [name,aliases] of Object.entries(known)){
  const item=players.find(x=>low(x.title)===low(name))||players.find(x=>x.aliases.some(a=>low(a)===low(name)));
  if(!item)continue;
  for(const alias of aliases)assert(item.aliases.some(a=>low(a)===low(alias)),`${name}: ${alias}`);
 }
});

test('home search opens Butzin by any of his names, in any letter case',async()=>{
 const w=open(homeHtml,'js/search-fast.min.js');
 try{for(const q of ['BuTton','button','BUTZIN','but']){
  type(w,'global-search-desktop',q);await sleep(450);
  assert.equal(w.document.querySelector('#search-results-desktop [data-fast-id]')?.dataset.fastId,'butzin',q);
 }}finally{w.close();}
});

test('home search keeps a player found by an old name after the live answer arrives',async()=>{
 const w=open(homeHtml,'js/search-fast.min.js',()=>[{id:'erick11',name:'Erick11',kind:'player',team:'LOUD',role:'player',status:'active'}]);
 try{
  type(w,'global-search-desktop','Erick1ng');await sleep(450);
  const rows=w.document.querySelectorAll('#search-results-desktop [data-fast-id=erick11]');
  assert.equal(rows.length,1);assert.match(rows[0].textContent,/LOUD/);
 }finally{w.close();}
});

test('search on the other pages opens Butzin by any of his names',async()=>{
 const w=open('<input id="cff-public-search-input"><div id="cff-public-search-results"></div>','js/public-shell.min.js');
 try{for(const q of ['BuTton','button','BUTZIN','but']){
  type(w,'cff-public-search-input',q);await sleep(120);
  assert.equal(w.document.querySelector('#cff-public-search-results a')?.getAttribute('href'),'jogador.html?id=butzin',q);
 }}finally{w.close();}
});

test('R7 and R7xy are one player and the old address opens the merged profile',()=>{
 const {build}=require('../js/laff-career-bridge.js'),json=p=>JSON.parse(read(p));
 const laff=build(...['dados laff/abates.json','laff-2026-s2/data.json','laff-2026-s2/player-identities.json','player-data/routes.json','player-data/aliases.json'].map(json));
 assert.equal(laff.redirects.get('r7xy'),'r7');
 const entry=laff.lookup(new URLSearchParams({id:'r7xy'}));assert.equal(entry.existingId,'r7');assert.equal(entry.old.jogador,'R7xy');
 const p=laff.hydrate(json('player-data/historical.json').players.r7,entry,'historical');
 assert.equal(p.name,'R7xy');assert.equal(p.editions.length,13);for(const edition of ['LBFF 3','LBFF 6','WB 2025 S2','LAFF 2026 S2'])assert(p.editions.find(e=>e.edition===edition).team,edition);
 assert.equal(json('copa-ff-2026/player-data/r7.json').generalId,'r7');
 assert.deepEqual(players.filter(x=>x.aliases.some(a=>['r7','r7xy'].includes(low(a)))).map(x=>x.id),['r7']);
});

test('different players with similar names stay separate',()=>{
 const ids=name=>players.filter(x=>[x.title,...x.aliases].some(a=>low(a)===name)).map(x=>x.id);
 assert.deepEqual(ids('pedro7'),['pedro7']);assert(!known['PEDRO.RS'].includes('Pedro7'));
 // Both played the EWC 2026: NICKZ for LOUD (br) and Nickz7 for Mia Corp (ve).
 const ewc=JSON.parse(read('player-data/ewc-2026-profile-stats.json')).players;
 assert.equal(ewc.nickz.team,'LOUD');assert.equal(ewc.nickz7.team,'Mia Corp');
 assert.equal(players.find(x=>x.id==='nickz7').image,'silhueta.webp');
});

test('confirmed pairs share one profile and the old address still opens it',()=>{
 const {build}=require('../js/laff-career-bridge.js'),json=p=>JSON.parse(read(p));
 const laff=build(...['dados laff/abates.json','laff-2026-s2/data.json','laff-2026-s2/player-identities.json','player-data/routes.json','player-data/aliases.json'].map(json));
 const pairs={xguto7:['xguto',78],pollux23:['pollux7',79],guifox7:['guifox',53],socax7:['soca',38],bielgod7:['bielgod',34]};
 for(const [old,[id,kills]] of Object.entries(pairs)){
  assert.equal(laff.redirects.get(old),id);
  assert(!players.some(x=>x.id===old),old);
  assert.deepEqual(players.filter(x=>x.aliases.some(a=>low(a)===old)).map(x=>x.id),[id]);
  assert.equal(laff.firstById.get(id).abates,kills,old);
 }
 // Never merged: confirmed as different people.
 assert(players.some(x=>x.id==='lobato')&&players.some(x=>x.id==='lobatozk'));
});

test('INTZ belongs to Soaress, not to SOARES, who is a different player',()=>{
 const people=JSON.parse(read('player-data/passagens.json')).players,teams=id=>people[id].history.map(x=>x.team);
 assert.deepEqual(teams('soares'),['AXS FUSION','CIVIS']);assert.deepEqual(teams('soaress'),['INTZ']);
 const intz=JSON.parse(read('team-data/history/intz.json')).history.players;
 assert(!intz.some(x=>x.id==='soares'));assert.equal(intz.find(x=>x.id==='soaress').kills,8);
});

test('every LAFF 2026 S2 player is in the search index with the id his page uses',()=>{
 const {update,current}=require('../scripts/build-search-laff.cjs'),laff=current();
 const bare=v=>v.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
 assert(laff.entries.length>=116);
 for(const e of laff.entries){
  const item=players.find(x=>x.id===e.id);assert(item,e.p.name);
  assert([item.title,...item.aliases].some(a=>bare(a)===bare(e.p.name)),e.p.name);
  assert.equal(laff.lookup(new URLSearchParams({id:item.id})),e);
 }
 assert.equal(new Set(players.map(x=>x.id)).size,players.length);
 assert.deepEqual(update(index,laff),index,'rode node scripts/build-search-laff.cjs');
});

test('both searches find Vtega, who only played the LAFF, without the live answer',async()=>{
 const id='laff2-uid-198288938',home=open(homeHtml,'js/search-fast.min.js'),other=open('<input id="cff-public-search-input"><div id="cff-public-search-results"></div>','js/public-shell.min.js');
 try{
  type(home,'global-search-desktop','vtega');type(other,'cff-public-search-input','vtega');await sleep(450);
  const row=home.document.querySelector('#search-results-desktop [data-fast-id]');
  assert.equal(row?.dataset.fastId,id);assert.match(row.textContent,/LAFF 2026 S2 · LOOPS/);
  assert.equal(other.document.querySelector('#cff-public-search-results a')?.getAttribute('href'),'jogador.html?id='+id);
 }finally{home.close();other.close();}
});

const shellHtml='<input id="cff-public-search-input"><div id="cff-public-search-results"></div>';
const bars=entries=>[
 [open(homeHtml,'js/search-fast.min.js',entries),'global-search-desktop','#search-results-desktop'],
 [open(shellHtml,'js/public-shell.min.js',entries),'cff-public-search-input','#cff-public-search-results']];
const found=(w,box)=>[...w.document.querySelectorAll(box+' [data-fast-id],'+box+' a')].map(n=>n.dataset.fastId||new URL(n.href).searchParams.get('id'));

test('both searches accept Vtrlq and a misspelled name for Vtega',async()=>{
 const all=bars();
 try{for(const [w,input,box] of all)for(const q of ['VTEGA','Vtrlq','vtga','vtgea','vtegaa','v7ega']){
  type(w,input,q);await sleep(420);assert.equal(found(w,box)[0],'laff2-uid-198288938',q);
  assert.equal(/Você quis dizer/.test(w.document.querySelector(box).textContent),!['VTEGA','Vtrlq'].includes(q),q);
 }for(const [w,input,box] of all){type(w,input,'brotta');await sleep(420);assert.equal(found(w,box)[0],'brota10');}}finally{all.forEach(([w])=>w.close());}
});

test('both searches show who the server found by a name saved only in the careers admin',async()=>{
 const all=bars(q=>q==='nomeantigo'?[{id:'mt7',name:'MT7',kind:'player',team:'FLUXO W7M',status:'active'}]:[]);
 try{for(const [w,input,box] of all){
  type(w,input,'nomeantigo');await sleep(500);assert.deepEqual(found(w,box),['mt7']);
  type(w,input,'xqzwkjhp');await sleep(500);assert.deepEqual(found(w,box),[]);
 }}finally{all.forEach(([w])=>w.close());}
});

test('MitoMVP10 (INTZ) and MITOmvp (ALPHA7) keep separate careers',()=>{
 const json=p=>JSON.parse(read(p)),ids=name=>players.filter(x=>[x.title,...x.aliases].some(a=>low(a)===name)).map(x=>x.id);
 assert.deepEqual(ids('mitomvp'),['mitomvp']);assert.deepEqual(ids('mitomvp10'),['mitomvp10']);
 const intz=json('player-data/historical.json').players.mitomvp10,alpha=json('player-data/s2/alpha7.json').players.mitomvp;
 assert.deepEqual(intz.editions.map(e=>[e.edition,e.team,e.kills]),[['LBFF 9','INTZ',86]]);
 assert.deepEqual(alpha.teamHistory.map(t=>t.team),['ALPHA7']);assert(!alpha.editions.some(e=>/LBFF/.test(e.edition)));
 assert(json('novos-torneios/abates/lbff-9.json').rows.some(r=>r[1]==='MitoMVP10'&&r[3]==='INTZ'&&r[4]===86));
});

test('the ALPHA7 history counts every WB once, including 2026 S2',()=>{
 const json=p=>JSON.parse(read(p)),s2=json('ffws-br-2026-s2/player-totals.json').players,own=json('player-data/s2/alpha7.json').players;
 for(const p of json('team-data/history/alpha7.json').history.players.filter(p=>own[p.id])){
  const past=Object.values(own[p.id].historical),sum=k=>past.reduce((n,e)=>n+e[k],0);
  assert.equal(own[p.id].allTime.kills,sum('kills'),p.id);
  assert.equal(p.kills,sum('kills')+s2[p.id].kills,p.id);assert.equal(p.matches,sum('matches')+s2[p.id].matches,p.id);
 }
});

test('both searches fill a missing photo from the careers register and draw circle photos round',async()=>{
 const photo='https://res.cloudinary.com/demo/image/upload/v1/caue.webp#circulo=0.5_0.35_1_a',all=bars(q=>q==='caue'?[{id:'caue',name:'CAUE',kind:'player',status:'free_agent',photo}]:[]);
 try{for(const [w,input,box] of all){
  type(w,input,'caue');await sleep(550);
  assert.equal(found(w,box).filter(id=>id==='caue').length,1);
  const image=[...w.document.querySelectorAll('img')].find(img=>img.getAttribute('src')===photo);
  assert(image);assert.equal(image.style.borderRadius,'50%');
 }}finally{all.forEach(([w])=>w.close());}
});
