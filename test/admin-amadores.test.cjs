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
 $('[data-edit]').click();await waitFor(()=>$('[data-players] li'));$('[data-mvp="0"]').click();assert.match($('[data-preview]').textContent,/MVP do torneio/);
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
