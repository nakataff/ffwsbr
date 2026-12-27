const {test}=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),{DatabaseSync}=require('node:sqlite'),C=require('../functions/careers');
const waitFor=async(check,label='')=>{for(let i=0;i<400;i++){if(check())return;await new Promise(r=>setTimeout(r,5));}assert.fail('tempo esgotado: '+(label||check));};
function backend(){
 const db=new DatabaseSync(':memory:'),sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 const person=(id,name,aliases=[])=>({id,name,kind:'player',aliases,tenures:[]});
 const core=C.create({sql,registration:null,seed:{teams:[{id:'loops',name:'LOOPS',aliases:['Loops Esports']}],people:[person('vtega','Vtega',['Vtrlq'])]},transaction:fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}});
 core.ensure();return core;
}
async function fixture(storage={}){
 const dom=new JSDOM('<main></main>',{url:'https://centralfreefire.com.br/admin-amadores.html'}),w=dom.window,core=backend(),calls=[];
 for(const [k,v] of Object.entries(storage))w.localStorage.setItem(k,v);
 Object.assign(globalThis,{window:w,document:w.document,location:w.location,localStorage:w.localStorage,confirm:()=>true,addEventListener:w.addEventListener.bind(w),removeEventListener:w.removeEventListener.bind(w),fetch:async()=>({ok:true})});
 const {mountAmateurAdmin}=await import('../js/amateur-admin.mjs'),root=w.document.querySelector('main'),state={valid:true};
 const close=mountAmateurAdmin({root,valid:()=>state.valid,call:async(operation,body={})=>{calls.push(operation);return core.admin({uid:'admin',admin:true},{...body,operation});}});
 const $=s=>root.querySelector(s),fire=(el,type)=>el.dispatchEvent(new w.Event(type,{bubbles:true,cancelable:true}));
 return {w,core,calls,root,$,fire,close,state,type(s,v){const el=$(s);el.value=v;fire(el,'input');fire(el,'change');},submit(){fire($('[data-form]'),'submit');},read:()=>core.publicRead('amateurs',{}).entries};
}
test('pasted results become teams, in several common formats',async()=>{
 const {parseResult}=await import('../js/amateur-admin.mjs');
 assert.deepEqual(parseResult('Copa X4\n1º LOOPS: a, b\n\n🥈 Fúria - c / d\n*3) 7 Lobos*: e'),{title:'Copa X4',teams:[{name:'LOOPS',place:1,players:['a','b']},{name:'Fúria',place:2,players:['c','d']},{name:'7 Lobos',place:3,players:['e']}]});
 assert.deepEqual(parseResult('LOOPS: a\n7 Lobos: b').teams.map(t=>[t.name,t.place]),[['LOOPS',1],['7 Lobos',2]]);
 assert.deepEqual(parseResult('Campeão: LOOPS').teams,[{name:'LOOPS',place:1,players:[]}]);assert.deepEqual(parseResult(' \n').teams,[]);
});
test('only the champions: preview, save, edit, delete and undo reach the public list',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>$('[data-list]').textContent.includes('Nenhum'));
 f.type('[name=name]','Copa Teste');f.type('[data-team]','loops esports');await waitFor(()=>$('[data-note]').textContent.includes('LOOPS'));
 f.type('[data-player]','VTRLQ, Sem Perfil');f.submit();
 await waitFor(()=>$('.am-row'));assert.match($('.am-row').textContent,/Copa Teste.*Campeão: LOOPS.*1 jogador sem perfil/);assert.match($('[data-toast]').textContent,/já está no site.*LOOPS.*Vtega/);
 assert.deepEqual(f.read()[0].teams[0].players,[{id:'vtega',name:'Vtega'},{id:'',name:'Sem Perfil'}]);assert.equal($('[name=name]').value,'');
 $('[data-edit]').click();await waitFor(()=>$('[data-players] li'));$('[data-mvp="0"]').click();assert.match($('[data-preview]').textContent,/Amador · MVP/);
 f.submit();await waitFor(()=>f.read()[0].mvp);assert.equal(f.read()[0].mvp.id,'vtega');assert.equal(f.read().length,1);
 await waitFor(()=>!$('[type=submit]').disabled);$('[data-delete]').click();await waitFor(()=>f.read().length===0);
 await waitFor(()=>$('[data-toast] button'));$('[data-toast] button').click();await waitFor(()=>f.read().length===1);f.close();
});
test('a missing player and a missing team get their pages without leaving the form',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));
 f.type('[name=name]','Copa Nova');f.type('[data-team]','Time da Rua');await waitFor(()=>$('[data-new-team]'));
 $('[data-new-team]').click();$('[data-confirm]').click();await waitFor(()=>$('[data-note]').textContent.includes('Aparece no perfil de Time da Rua'));
 $('[data-player]').value='Zezinho';$('[data-player]').dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await waitFor(()=>$('[data-create]'));$('[data-create]').click();await waitFor(()=>$('[data-players] .is-linked'));
 f.submit();await waitFor(()=>f.read().length);const [team]=f.read()[0].teams;assert.equal(team.teamId,'timedarua');assert.match(team.players[0].id,/^person-/);f.close();
});
test('errors keep the form and a draft comes back after leaving',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));
 f.type('[data-team]','LOOPS');f.submit();await waitFor(()=>$('[data-message]').classList.contains('is-error'));assert.equal(f.read().length,0);assert.equal($('[data-team]').value,'LOOPS');
 f.type('[name=name]','<b>Rascunho</b>');f.close();const draft=f.w.localStorage.getItem('cff-amadores-rascunho');assert.equal(f.root.textContent,'');
 const g=await fixture({'cff-amadores-rascunho':draft});assert.equal(g.$('[name=name]').value,'<b>Rascunho</b>');assert.equal(g.$('[data-team]').value,'LOOPS');assert.equal(g.$('[data-preview] b b'),null);g.close();
});
test('top MVP: average is automatic, drops are optional and incomplete lines are explained',async()=>{
 const f=await fixture(),{$}=f,row=i=>f.root.querySelectorAll('.am-rank-row')[i],set=(i,k,v)=>{const el=row(i).querySelector('[data-rank-'+k+']');el.value=v;f.fire(el,'input');};await waitFor(()=>f.calls.includes('amateurList'));
 f.type('[name=name]','Copa');f.type('[data-team]','LOOPS');f.type('[data-player]','vtega');
 set(0,'name','VTRLQ');set(0,'kills','39');set(0,'matches','10');assert.match(row(0).textContent,/Média 3,90/);
 set(1,'name','Fora do Elenco');f.submit();await waitFor(()=>/abates de Fora do Elenco/.test($('[data-message]').textContent));assert.equal(f.read().length,0);
 set(1,'kills','20');f.submit();await waitFor(()=>f.read().length);
 assert.deepEqual(f.read()[0].ranking.map(p=>[p.id,p.name,p.kills,p.matches]),[['vtega','Vtega',39,10],['','Fora do Elenco',20,null]]);assert.equal(f.read()[0].mvp.id,'vtega');f.close();
});
test('a nick without profile comes back exactly as in an earlier tournament',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));
 f.type('[name=name]','Copa do Bairro');f.type('[data-team]','Time da Rua');f.type('[data-player]','mlking');f.submit();await waitFor(()=>f.read().length===1);await waitFor(()=>!$('[type=submit]').disabled);
 const input=$('[data-player]');input.value='ml';f.fire(input,'input');await waitFor(()=>$('[data-player-menu] button'));assert.match($('[data-player-menu] button').textContent,/mlking.*Já registrado · Time da Rua/);
 $('[data-player-menu] button').click();assert.equal($('[data-players] strong').textContent,'mlking');
 f.type('[name=name]','Copa do Bairro 2');f.type('[data-team]','Outro Time');f.type('[data-player]','');input.value='MLKING';f.submit();await waitFor(()=>f.read().length===2);
 assert(f.read().every(e=>e.teams[0].players.length===1&&e.teams[0].players[0].name==='mlking'));f.close();
});
test('tournament and team logos accept a link, and a broken one is explained',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));
 // The remote site refuses a copy (no CORS), so the link itself is kept.
 globalThis.Image=class{set src(v){if(v)setTimeout(()=>this.crossOrigin||/quebrado/.test(v)?this.onerror():this.onload());}};
 const use=async(row,url)=>{row.querySelector('[data-link]').value=url;row.querySelector('[data-link-use]').click();await waitFor(()=>!row.isConnected||!row.querySelector('[data-link-use]').disabled);},cover=$('[data-cover-link-row]');
 await use(cover,'nada');assert.match($('[data-message]').textContent,/https:/);await use(cover,'https://img.test/quebrado.png');assert.match($('[data-message]').textContent,/Não consegui abrir/);
 await use(cover,'http://img.test/copa.png');assert.equal($('[data-cover-view] img').getAttribute('src'),'https://img.test/copa.png');
 f.type('[name=name]','Copa');f.type('[data-team]','Time da Rua');await waitFor(()=>$('[data-new-team]'));$('[data-new-team]').click();await use($('[data-note] .am-link-row'),'https://img.test/time.png');$('[data-confirm]').click();
 await waitFor(()=>/time\.png/.test($('[data-logo]').getAttribute('src')));f.submit();await waitFor(()=>f.read().length);
 assert.equal(f.read()[0].logo,'https://img.test/copa.png');assert.equal(f.core.publicRead('amateurs',{}).teams.timedarua.logo,'https://img.test/time.png');
 await waitFor(()=>!$('[type=submit]').disabled);f.type('[data-team]','LOOPS');await waitFor(()=>/Colocar escudo/.test($('[data-note]').textContent));$('[data-new-team]').click();await use($('[data-note] .am-link-row'),'https://img.test/loops.png');$('[data-confirm]').click();
 await waitFor(()=>/loops\.png/.test($('[data-logo]').getAttribute('src')));const {team}=await f.core.admin({uid:'admin',admin:true},{operation:'resolveTeam',name:'Loops Esports'});assert.equal(team.id,'loops');assert.equal(team.logo,'https://img.test/loops.png');f.close();
});
const wiki=name=>require('node:fs').readFileSync(__dirname+'/fixtures/liquipedia-'+name+'.txt','utf8');
test('Liquipedia pages: places, players, final date and MVP in the three layouts',async()=>{
 const {parseLiquipedia}=await import('../js/amateur-liquipedia.mjs'),team=(page,place)=>page.teams.find(t=>t.place===place),noPrizes=text=>text.replace(/\|\{\{Slot.*\n/g,'');
 const cpn=parseLiquipedia(wiki('cpn-2026'));
 assert.deepEqual([cpn.name,cpn.date,cpn.organizer,cpn.mvp,cpn.logos.map(l=>l.label).join(),cpn.teams.length],['CPN Favela Gaming 2026','2026-07-11','CPN / Favela Gaming','Carlin$','Ícone darkmode,Ícone lightmode,Logo darkmode,Logo lightmode',18]);
 assert.deepEqual(cpn.teams.map(t=>t.name),['Fury United','Fluxo W7M','Alpha7 Esports','LOS','Team Solid','LOUD','Influence Rage','CPT VOX','INTZ','AXS','Civis','Six Eight','Team Cauan7','RUSH Gaming','LOOPS','Rise Gaming','PEDR','Faz o C']);
 assert.deepEqual(team(cpn,1).players,['Carlin$','Mlk1ing7','brota10','vtrlq']);assert.ok(!cpn.teams.some(t=>t.players.includes('Wanheda')));assert.deepEqual(team(cpn,12).shared,['Prozin']);assert.deepEqual(team(cpn,18).players,[]);
 const enzo=parseLiquipedia(wiki('copa-enzo-13'));
 assert.deepEqual([enzo.date,enzo.teams.length,team(enzo,3).name,team(enzo,3).players],['2025-11-13',12,'A Nova Ordem',['BOLACHA1','Kingzj','Cascao','Seupai']]);
 const scored=parseLiquipedia(noPrizes(wiki('copa-enzo-13')));assert.equal(scored.scored,true);assert.deepEqual(scored.teams.map(t=>t.name),enzo.teams.map(t=>t.name));
 // Champion Rush: CKV won with fewer points than AST.
 const liga=parseLiquipedia(wiki('liga-carioca-2'));assert.deepEqual([1,2,7].map(n=>team(liga,n).name),['CKV','Antisocial Team','DEBOXE GG']);assert.equal(liga.teams.length,12);
 assert.ok(parseLiquipedia(noPrizes(wiki('liga-carioca-2'))).teams.every(t=>t.place===null));
 assert.throws(()=>parseLiquipedia(wiki('cpn-2026')+wiki('copa-enzo-13')),/mais de um torneio/);assert.deepEqual(parseLiquipedia('{{x').teams,[]);
});
test('a pasted Liquipedia page fills the form in few requests and completes a saved tournament',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));globalThis.Image=class{set src(v){if(v)setTimeout(()=>this.onerror());}};
 const paste=async text=>{$('[data-paste-open]').click();$('[data-paste-text]').value=text;$('[data-paste-apply]').click();await waitFor(()=>/Confira e salve\.$/.test($('[data-message]').textContent)&&!$('[type=submit]').disabled);};
 f.type('[name=name]','Copa do Bairro');f.type('[data-team]','Time da Rua');f.type('[data-player]','mlking');f.submit();await waitFor(()=>f.read().length===1);await waitFor(()=>!$('[type=submit]').disabled);
 const before=f.calls.length;await paste(wiki('copa-enzo-13'));assert.ok(f.calls.length-before<=2,f.calls.slice(before).join());
 assert.equal($('[name=date]').value,'13/11/2025');assert.equal(f.root.querySelectorAll('.am-team').length,12);assert.match($('[data-toast]').textContent,/Abrir a logo/);
 const first=$('[data-players]');assert.match(first.textContent,/Vtega/);assert.match(first.textContent,/É mlking\?/);first.querySelector('[data-similar-player]').click();assert.match(first.textContent,/mlking/);assert.doesNotMatch(first.textContent,/Mlk1ng7/);
 f.submit();await waitFor(()=>f.read().length===2);let saved=f.read().find(e=>e.name==='Copa Enzo Season 13');
 assert.equal(saved.mvp.name,'Carlin$');assert.equal(saved.teams.length,12);assert.deepEqual(saved.teams[0].players.map(p=>p.name),['Carlin$','Vtega','Rdzk1ng','mlking']);
 // Same page again: what was corrected stays, and no second tournament is created.
 await waitFor(()=>!$('[type=submit]').disabled);await paste(wiki('copa-enzo-13').replace('|p1=|p1flag=br','|p1=Vtega|p1link=Vtega (Outro)|p1flag=br|p6=Novato'));assert.match($('[data-heading]').textContent,/Editar/);assert.match($('[data-message]').textContent,/já estava registrado/);
 assert.match([...f.root.querySelectorAll('[data-players]')][3].textContent,/VtegaSem perfil no siteÉ Vtega\?/);
 f.submit();await waitFor(()=>f.read().some(e=>e.teams.some(t=>t.players.some(p=>p.name==='Novato'))));saved=f.read().find(e=>e.name==='Copa Enzo Season 13');
 assert.equal(f.read().length,2);assert.deepEqual(saved.teams[0].players.map(p=>p.name),['Carlin$','Vtega','Rdzk1ng','mlking']);f.close();
});
test('Liquipedia: another nick follows the linked player and the logo version can be chosen',async()=>{
 const {parseLiquipedia}=await import('../js/amateur-liquipedia.mjs'),text=wiki('cpn-2026').replace('{{Person|vtrlq|flag=br}}','{{Person|GYOMEI|flag=br|link=Vtega}}').replace('{{Opponent|Carlin$|','{{Opponent|GYOMEI|'),page=parseLiquipedia(text);
 assert.deepEqual(page.teams[0].players,['Carlin$','Mlk1ing7','brota10','Vtega']);assert.equal(page.mvp,'Vtega');assert.ok(page.teams[4].players.includes('Pitbull'));
 assert.deepEqual(parseLiquipedia('{{TeamCard|team=A|p1=GYOMEI|p1link=Trap|p2=X|p2link=X (Player)}}').teams[0].players,['Trap','X']);
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));
 // The light logo is broken and the wiki does not allow a copy.
 globalThis.Image=class{set src(v){if(v)setTimeout(()=>this.crossOrigin||/Cpn_favela_gaming_light/.test(v)?this.onerror():this.onload());}};
 $('[data-paste-text]').value=text;$('[data-paste-apply]').click();await waitFor(()=>f.root.querySelectorAll('[data-cover-option]').length);
 const options=[...f.root.querySelectorAll('[data-cover-option]')],pressed=()=>options.map(b=>b.getAttribute('aria-pressed')).join();
 assert.deepEqual(options.map(b=>b.textContent),['Ícone darkmode','Ícone lightmode','Logo darkmode']);assert.equal(pressed(),'true,false,false');
 options[1].click();assert.equal(pressed(),'false,true,false');assert.match($('[data-players]').textContent,/Vtega/);
 await waitFor(()=>!$('[type=submit]').disabled);f.submit();await waitFor(()=>f.read().length);assert.match(f.read()[0].logo,/CPN_icon_lightmode\.png$/);assert.equal(f.read()[0].mvp.id,'vtega');assert.equal(f.root.querySelectorAll('[data-cover-option]').length,0);assert.equal(f.read()[0].logoFiles,undefined);
 // The choice is still there when the tournament is edited, even for the ones saved with only one address.
 const again=()=>[...f.root.querySelectorAll('[data-cover-option]')];await waitFor(()=>!$('[type=submit]').disabled);$('[data-edit]').click();await waitFor(()=>again().length===3);assert.equal(again()[1].getAttribute('aria-pressed'),'true');assert.match($('[data-cover-options]').nextElementSibling.textContent,/Mais detalhes/);
 again()[0].click();f.submit();await waitFor(()=>/CPN_icon_darkmode/.test(f.read()[0].logo));
 await f.core.admin({uid:'admin',admin:true},{operation:'amateurSave',nonce:crypto.randomUUID(),name:'Antigo',date:'2027',logo:'https://liquipedia.net/commons/Special:FilePath/Copa_lightmode.png',teams:[{name:'LOOPS',place:1,players:[]}]});f.close();
 const {entries}=await f.core.admin({uid:'admin',admin:true},{operation:'amateurList'}),g=await fixture({'cff-amadores-rascunho':JSON.stringify({entry:entries[0]})});
 await waitFor(()=>g.root.querySelectorAll('[data-cover-option]').length===2);assert.deepEqual([...g.root.querySelectorAll('[data-cover-option]')].map(b=>[b.textContent,b.getAttribute('aria-pressed')]),[['Logo darkmode','false'],['Logo lightmode','true']]);g.close();
 // Only light versions in the page: the dark one is found by its name and comes first; the icon has none.
 globalThis.Image=class{set src(v){if(v)setTimeout(()=>this.crossOrigin||/icon_dark/.test(v)?this.onerror():this.onload());}};
 const h=await fixture();await waitFor(()=>h.calls.includes('amateurList'));h.$('[data-paste-text]').value='{{Infobox league|name=Liga Marinho|edate=2026-01-02|image=Liga marinho lightmode.png|icon=Liga marinho icon lightmode.png}}{{TeamCard|team=LOOPS|p1=Vtega}}';h.$('[data-paste-apply]').click();
 await waitFor(()=>h.root.querySelectorAll('[data-cover-option]').length);assert.deepEqual([...h.root.querySelectorAll('[data-cover-option]')].map(b=>[b.textContent,b.getAttribute('aria-pressed')]),[['Ícone lightmode','false'],['Logo darkmode','true'],['Logo lightmode','false']]);assert.match(h.$('[data-cover-view] img').getAttribute('src'),/Liga_marinho_darkmode/);h.close();
});
test('a code saved once leads to its team in the form, in saved tournaments and in the next import',async()=>{
 const f=await fixture(),{$}=f;await waitFor(()=>f.calls.includes('amateurList'));
 f.type('[name=name]','Copa');f.type('[data-team]','LPX');await waitFor(()=>$('[data-code]'),'sigla 1');f.submit();await waitFor(()=>f.read().length);assert.equal(f.read()[0].teams[0].teamId,'');
 await waitFor(()=>!$('[type=submit]').disabled);f.type('[data-team]','LPX');await waitFor(()=>$('[data-code]'),'sigla 2');$('[data-code]').click();
 f.type('[data-code-team]','loo');await waitFor(()=>$('[data-code-menu] button'));$('[data-code-menu] button').click();
 await waitFor(()=>$('[data-team]').value==='LOOPS'&&/LPX agora leva para LOOPS/.test($('[data-toast]').textContent));
 assert.deepEqual([f.read()[0].teams[0].teamId,f.read()[0].teams[0].name],['loops','LOOPS']);
 const {team}=await f.core.admin({uid:'admin',admin:true},{operation:'resolveTeam',name:'lpx'});assert.equal(team.id,'loops');assert.ok(team.aliases.includes('Loops Esports'));
 $('[data-toast] button').click();await waitFor(()=>f.read()[0].teams[0].teamId==='');assert.equal(f.read()[0].teams[0].name,'LPX');
 // Correcting a saved team by hand offers to keep the old name as a code.
 await waitFor(()=>/LPX/.test($('[data-list]').textContent));$('[data-edit]').click();await waitFor(()=>$('[data-code]'),'sigla 3');f.type('[data-team]','LOOPS');await waitFor(()=>$('[data-learn]'));$('[data-learn]').click();await waitFor(()=>f.read()[0].teams[0].teamId==='loops');f.close();
});
