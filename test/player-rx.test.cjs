const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');const {JSDOM}=require('jsdom');const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p)),idx=json('player-rx-data/2026/index.json'),bench=json('player-rx-data/2026/benchmark.json');
const ctx={window:{}};vm.runInNewContext(read('raio-x-jogador/model.js'),ctx);const M=ctx.window.CFF_PLAYER_RX_MODEL;
const player=id=>{const p=idx.players.find(p=>p.id===id);assert(p);return M.extract(p,p.teams.map(t=>json('team-rx-data/2026/'+t.id+'.json')))};
test('annual totals match independently consolidated data and EWC is not counted twice',()=>{const annual=json('team-data/annual-player-stats-2026.json');for(const id of ['mt7','bops','proxx7','nickz']){const d=player(id),s=M.scoped(d,{}),v=M.stats(s.totals),expected=Object.values(annual.teams[d.person.teams[0].id].events).flat().filter(r=>r[0]===id).reduce((a,r)=>a.map((v,i)=>v+r[i+2]),[0,0,0,0]);assert.deepEqual([v.q,v.k,v.d,v.a],expected);assert(s.games.length<=v.q);const o=M.overall(id,{},bench,['s1','copa','ewc','s2','world']);assert(o.score>=65&&o.score<=92)}assert.equal(M.stats(M.scoped(player('bops'),{event:'ewc'}).totals).k,27);assert.equal(M.stats(M.scoped(player('nickz7'),{event:'ewc'}).totals).k,20);assert.equal(M.stats(M.scoped(player('proxx7'),{event:'ewc'}).totals).q,0)});
test('unknown metrics stay null and incomplete lineups are excluded from impact',()=>{const s=M.stats([{q:2,k:0,d:null,a:null}]);assert.equal(s.k,0);assert.equal(s.d,null);assert.equal(s.aavg,null);const r=M.regularity([{k:0,e:'s1',ph:'final',day:1,drop:1},{k:3,e:'s1',ph:'final',day:1,drop:2}]);assert.equal(r.zero,50);assert.equal(r.three,50);assert.equal(M.impact({games:[{complete:false,k:3,tk:10}],context:[]}).rates.k.value,null)});
test('page loads player, filters competition and renders analytics tabs',async()=>{const dom=new JSDOM(read('raio-x-jogador/index.html'),{url:'https://centralfreefire.com.br/raio-x-jogador/?jogador=mt7',runScripts:'outside-only'});const w=dom.window,d=w.document;try{w.fetch=async url=>({ok:true,json:async()=>json(String(url).replace(/^\//,''))});w.eval(read('raio-x-jogador/model.js'));w.eval(read('raio-x-jogador/player-rx.js'));await new Promise(r=>setTimeout(r,50));assert.equal(d.querySelector('#prx-name').textContent,'MT7');assert.match(d.querySelector('#prx-panel').textContent,/906/);const sel=d.querySelector('#prx-event');sel.value='copa';sel.dispatchEvent(new w.Event('change',{bubbles:true}));assert.match(d.querySelector('#prx-scope').textContent,/Copa FF/);assert(!d.querySelector('#prx-panel').textContent.includes('906'));d.querySelector('[data-action=reset]').click();d.querySelector('#prx-groups [data-tab=games]').click();assert(d.querySelector('#prx-panel table'));d.querySelector('[data-tab=trend]').click();assert(d.querySelector('#prx-panel svg'));d.querySelector('#prx-groups [data-tab=regularity]').click();assert.match(d.querySelector('#prx-panel').textContent,/Quedas zeradas/);d.querySelector('[data-tab=impact]').click();assert.match(d.querySelector('#prx-panel').textContent,/Com jogador/);d.querySelector('[data-tab=dna]').click();await new Promise(r=>setTimeout(r,30));assert.match(d.querySelector('#prx-dna').textContent,/OVERALL CENTRAL/);d.querySelector('[data-tab=compare]').click();const add=d.querySelector('#prx-add');add.value='Bops';add.dispatchEvent(new w.Event('input',{bubbles:true}));d.querySelector('[data-compare-pick=bops]').click();await new Promise(r=>setTimeout(r,30));assert.match(d.querySelector('#prx-compare-body').textContent,/Bops/);assert.match(d.querySelector('#prx-compare-body').textContent,/579/)}finally{w.close()}});

test('season panorama totals, records, and coverage-aware leaderboards',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);const P=ctx.window.CFF_RX_PANORAMA,d={summary:json('player-rx-data/2026/panorama.json').scopes,players:bench.scopes},scope={event:'all',phase:'all'};
 const players=P.aggregate(d,scope,'player'),teams=P.aggregate(d,scope,'team');
 assert.equal(players.rows.length,291);assert.equal(teams.rows.length,61);
 const mt7=players.rows.find(r=>r.id==='mt7');assert.equal(mt7.q,333);assert.equal(mt7.k,906);assert.equal(mt7.d,685337);
 assert(players.records.player_k.length);assert(teams.records.team_k.length);
 assert.equal(P.aggregate(d,{event:'world',phase:'final'},'team').records.team_k[0][0],23);
 assert.equal(P.aggregate(d,{event:'copa',phase:'all'},'team').records.team_k,undefined);
 assert.equal(P.leaders([{id:'partial',q:20,a:99,aq:10},{id:'complete',q:20,a:30,aq:20}],'a',10)[0].id,'complete');
});

test('nationality scope separates verified Brazilians, foreigners and all players including unknowns',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);const P=ctx.window.CFF_RX_PANORAMA,s=json('player-rx-data/2026/panorama.json'),countries=json('player-rx-data/2026/nationalities.json').countries,d={summary:s.scopes,regional:s.regional,countries,players:bench.scopes};
 const scope={event:'all',phase:'all'};
 for(const [region,count] of [['br',128],['foreign',163],['all',291]]){const a=P.aggregate(d,{...scope,region},'player');assert.equal(a.rows.length,count);const eligible=id=>region==='all'||(region==='br'?countries[id]==='br':!!countries[id]&&countries[id]!=='br');assert(a.rows.every(r=>eligible(r.id)));assert(Object.values(a.records).flat().every(r=>eligible(r[1])));}
 assert.equal(P.aggregate({...d,brTeams:new Set(['fluxo-w7m'])},{...scope,region:'br'},'team').rows.length,1);
});

test('optional LAFF uses both splits without inventing individual damage or merging duplicate nicks',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);
 const P=ctx.window.CFF_RX_PANORAMA,s=json('player-rx-data/2026/panorama.json'),countries=json('player-rx-data/2026/nationalities.json').countries,pi=json('player-rx-data/2026/index.json'),ti=json('team-rx-data/2026/index.json');
 const d=P.integrateLaff({summary:s.scopes,regional:s.regional,teamRegional:s.teamRegional,countries,players:json('player-rx-data/2026/benchmark.json').scopes,playerIndex:new Map(pi.players.map(p=>[p.id,p])),teamIndex:new Map(ti.teams.map(t=>[t.id,t])),brTeams:new Set(ti.teams.filter(t=>t.events.some(e=>['s1','s2','copa'].includes(e))).map(t=>t.id))},json('dados laff/abates.json'),json('dados laff/classificacao.json'),json('dados laff/repescagem.json'),json('dados laff/final.json'),json('laff-2026-s2/data.json'));
 const all={event:'all',phase:'all',region:'all'};
 assert.equal(P.aggregate(d,all,'player').rows.length,pi.players.length);
 for(const [e,source] of [['laff1',json('dados laff/abates.json').geral.map(p=>p.abates)],['laff2',json('laff-2026-s2/data.json').players.map(p=>p.kills)]]){
  const r=P.aggregate(d,{...all,event:e,laff:true},'player').rows;
  assert.equal(r.reduce((n,p)=>n+p.k,0),source.reduce((n,k)=>n+k,0));if(e==='laff1'){assert(r.every(p=>p.d===null&&p.a===null))}else{const src=json('laff-2026-s2/data.json');assert.equal(r.reduce((n,p)=>n+p.d,0),src.players.reduce((n,p)=>n+p.damage,0));assert.equal(r.reduce((n,p)=>n+p.a,0),src.players.reduce((n,p)=>n+p.assists,0));assert(r.every(p=>p.dq===p.q&&p.aq===p.q));}assert(r.every(p=>d.countries[p.id]===(d.playerIndex.get(p.id)?.name.toLowerCase()==="mexico"?"mx":"br")));
 }
 const br=P.aggregate(d,{...all,region:'br'},'team');assert(br.rows.every(r=>d.brTeams.has(r.id)));assert(Object.values(br.records).flat().every(r=>d.brTeams.has(r[1])));
 const biels=P.aggregate(d,{...all,event:'laff1',laff:true},'player').rows.filter(r=>d.playerIndex.get(r.id)?.name.toLowerCase()==='biel7');assert.equal(biels.length,2);
});

test('Panorama pagination preserves ranking position and averages exclude tiny samples',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);const P=ctx.window.CFF_RX_PANORAMA;
 const rows=Array.from({length:43},(_,i)=>({id:String(i),q:20,k:43-i,kq:20,ka:(43-i)/20}));
 const a=P.paginate(rows,2),b=P.paginate(rows,99);assert.equal(a.rows.length,20);assert.equal(a.start,20);assert.equal(a.rows[0].id,'20');assert.equal(b.page,3);assert.equal(b.rows.length,3);assert.equal(P.paginate([],1).pages,1);
 const tiny={id:'tiny',q:1,k:4,kq:1,ka:4};assert.equal(P.leaders([...rows,tiny],'ka',20).some(r=>r.id==='tiny'),false);assert.equal(P.leaders([...rows,tiny],'k',1).some(r=>r.id==='tiny'),true);assert(P.isAverage('ka'));assert(!P.isAverage('k'));
});

test('promoted teams and players exclude all LAFF totals until explicitly enabled',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);const P=ctx.window.CFF_RX_PANORAMA,s=json('player-rx-data/2026/panorama.json'),n=json('player-rx-data/2026/nationalities.json'),pi=json('player-rx-data/2026/index.json'),ti=json('team-rx-data/2026/index.json');
 const base={summary:s.scopes,regional:s.regional,teamRegional:s.teamRegional,countries:n.countries,players:bench.scopes,playerIndex:new Map(pi.players.map(p=>[p.id,p])),teamIndex:new Map(ti.teams.map(t=>[t.id,t])),brTeams:new Set(ti.teams.filter(t=>t.events.some(e=>['s1','s2','copa'].includes(e))).map(t=>t.id))};
 const scope={event:'all',phase:'all',region:'br'},combined=P.integrateLaff(P.optionalDataset(base),json('dados laff/abates.json'),json('dados laff/classificacao.json'),json('dados laff/repescagem.json'),json('dados laff/final.json'),json('laff-2026-s2/data.json'));
 for(const [id,offQ,offK,onQ,onK] of [['cpt-vox',121,644,152,913],['sx-tet',121,632,152,938],['afrogames',121,591,158,863]]){const off=P.aggregate(base,scope,'team').rows.find(r=>r.id===id),on=P.aggregate(combined,{...scope,laff:true},'team').rows.find(r=>r.id===id),again=P.aggregate(combined,{...scope,laff:false},'team').rows.find(r=>r.id===id);assert.deepEqual([off.q,off.k],[offQ,offK]);assert.deepEqual([on.q,on.k],[onQ,onK]);assert.deepEqual([again.q,again.k],[offQ,offK]);}
 for(const kind of ['team','player']){const a=P.aggregate(base,scope,kind),b=P.aggregate(combined,{...scope,laff:false},kind);assert.equal(a.rows.length,b.rows.length);for(const row of a.rows){const r=b.rows.find(x=>x.id===row.id);assert.equal(r.q,row.q);assert.equal(r.k,row.k)}assert(!a.keys.some(k=>k.startsWith('laff')));}
 assert(!Object.keys(base.summary).some(k=>k.startsWith('laff')));assert(!Object.keys(base.players).some(k=>k.startsWith('laff')));assert.equal(P.aggregate(combined,{...scope,event:'laff1',laff:false},'team').rows.length,0);
});

test('verified LAFF identities consolidate both seasons without affecting main competition totals',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);const P=ctx.window.CFF_RX_PANORAMA,s=json('player-rx-data/2026/panorama.json'),pi=json('player-rx-data/2026/index.json'),ti=json('team-rx-data/2026/index.json'),n=json('player-rx-data/2026/nationalities.json'),registry=json('laff-2026-s2/player-identities.json'),first=json('dados laff/abates.json'),second=json('laff-2026-s2/data.json');
 const base={summary:s.scopes,regional:s.regional,teamRegional:s.teamRegional,countries:n.countries,players:bench.scopes,playerIndex:new Map(pi.players.map(p=>[p.id,p])),teamIndex:new Map(ti.teams.map(t=>[t.id,t])),brTeams:new Set(ti.teams.filter(t=>t.events.some(e=>['s1','s2','copa'].includes(e))).map(t=>t.id))};
 const d=P.integrateLaff(P.optionalDataset(base),first,json('dados laff/classificacao.json'),json('dados laff/repescagem.json'),json('dados laff/final.json'),second,registry),scope={event:'all',phase:'all',region:'all',laff:true};
 const a=P.aggregate(d,{...scope,event:'laff1'},'player').rows,b=P.aggregate(d,{...scope,event:'laff2'},'player').rows;
 assert.equal(a.filter(x=>b.some(y=>x.id===y.id)).length,41);
 for(const [e,rows,source,k,q] of [['laff1',a,first.geral,'abates','quedas'],['laff2',b,second.players,'kills','matches']]){assert.equal(rows.reduce((n,p)=>n+p.k,0),source.reduce((n,p)=>n+p[k],0),e);assert.equal(rows.reduce((n,p)=>n+p.q,0),source.reduce((n,p)=>n+p[q],0),e)}
 const x=b.find(r=>d.playerIndex.get(r.id)?.name==='Kazuma');assert(x);assert.equal(a.find(r=>r.id===x.id).k,37);assert.equal(x.k,29);
 const off=P.aggregate(d,{...scope,laff:false},'player'),orig=P.aggregate(base,{...scope,laff:false},'player');assert.deepEqual(off.rows.map(r=>[r.id,r.k,r.q]),orig.rows.map(r=>[r.id,r.k,r.q]));
});

test('unified career connects Will7 to elite without leaking LAFF when disabled',()=>{
 const ctx={window:{},location:{search:''},URLSearchParams};vm.runInNewContext(read('js/laff-career-bridge.js'),ctx);vm.runInNewContext(read('raio-x-jogador/panorama.js'),ctx);const P=ctx.window.CFF_RX_PANORAMA,s=json('player-rx-data/2026/panorama.json'),n=json('player-rx-data/2026/nationalities.json'),pi=json('player-rx-data/2026/index.json'),ti=json('team-rx-data/2026/index.json');
 const base={summary:s.scopes,regional:s.regional,teamRegional:s.teamRegional,countries:n.countries,players:bench.scopes,playerIndex:new Map(pi.players.map(p=>[p.id,p])),teamIndex:new Map(ti.teams.map(t=>[t.id,t])),brTeams:new Set(ti.teams.filter(t=>t.events.some(e=>['s1','s2','copa'].includes(e))).map(t=>t.id))};
 const d=P.integrateLaff(P.optionalDataset(base),...['dados laff/abates.json','dados laff/classificacao.json','dados laff/repescagem.json','dados laff/final.json','laff-2026-s2/data.json','laff-2026-s2/player-identities.json','player-data/routes.json','player-data/aliases.json'].map(json));
 const scope={event:'all',phase:'all',region:'all'},orig=P.aggregate(base,scope,'player').rows.find(r=>r.id==='willprodigy'),off=P.aggregate(d,scope,'player').rows.find(r=>r.id==='willprodigy'),on=P.aggregate(d,{...scope,laff:true},'player').rows.find(r=>r.id==='willprodigy');
 assert.equal(off.k,orig.k);assert.equal(off.q,orig.q);assert.equal(on.k,off.k+55);assert.equal(on.q,off.q+30);
});
