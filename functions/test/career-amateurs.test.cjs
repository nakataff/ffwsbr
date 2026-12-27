const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite'),C=require('../careers');
function fixture(){
 const db=new DatabaseSync(':memory:');let stamp=Date.now();
 const sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 const person=(id,name,aliases=[])=>({id,name,kind:'player',aliases,tenures:[]});
 const core=C.create({sql,registration:null,now:()=>stamp,seed:{teams:[{id:'loops',name:'LOOPS',aliases:['Loops Esports']}],people:[person('vtega','Vtega',['Vtrlq']),person('nick2','Nick2')]},transaction:fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}});
 core.ensure();
 const run=(operation,extra={})=>core.admin({uid:'private-admin-id',admin:true},{operation,nonce:crypto.randomUUID(),...extra});
 const save=(extra={})=>run('amateurSave',{name:'Copa do Bairro',date:'20/12/2026',teams:[{name:'loops esports',place:1,players:[{id:'vtega',name:'x'},{name:'Sem Perfil'}]}],...extra});
 return {db,core,run,save,advance:()=>{stamp+=61000;}};
}
test('only the champions are needed; known team and player link to their profiles',async()=>{
 const f=fixture(),{entry}=await f.save();
 assert.equal(entry.id,'copa-do-bairro-2026');assert.equal(entry.date,'2026-12-20');
 assert.deepEqual(entry.teams,[{teamId:'loops',name:'LOOPS',place:1,players:[{id:'vtega',name:'Vtega'},{id:'',name:'Sem Perfil'}]}]);
 const read=f.core.publicRead('amateurs',{});
 assert(read.teams.loops.keys.includes('loopsesports'));assert(!JSON.stringify(read).includes('private-admin'));
 assert.equal((await f.save()).entry.id,'copa-do-bairro-2026-2');
});
test('teams outside the directory are accepted without creating a team record',async()=>{
 const f=fixture(),before=f.db.prepare('SELECT COUNT(*) n FROM career_teams').get().n;
 const {entry}=await f.save({date:'2025',teams:[{name:'Time da Rua',place:null,players:[]}]});
 assert.equal(entry.teams[0].teamId,'');assert.equal(entry.teams[0].place,null);assert.equal(f.db.prepare('SELECT COUNT(*) n FROM career_teams').get().n,before);
});
test('edits, deletion, retries and conflicts',async()=>{
 const f=fixture(),nonce=crypto.randomUUID(),first=await f.save({nonce}),again=await f.save({nonce});
 assert.deepEqual(first,again);assert.equal((await f.run('amateurList')).entries.length,1);
 const {id}=first.entry;
 const edited=await f.save({id,revision:1,name:'Outro nome'});assert.equal(edited.entry.id,id);assert.equal(f.core.publicRead('amateurs',{}).entries[0].name,'Outro nome');
 await assert.rejects(f.save({id,revision:1}),{status:409});await assert.rejects(f.run('amateurDelete',{id,revision:1}),{status:409});
 const version=f.core.publicRead('amateurs',{}).version;
 await f.run('amateurDelete',{id,revision:2});assert.equal(f.core.publicRead('amateurs',{}).entries.length,0);assert.notEqual(f.core.publicRead('amateurs',{}).version,version);
 await assert.rejects(f.save({id,revision:3}),{status:404});await f.run('amateurRestore',{id});assert.equal(f.core.publicRead('amateurs',{}).entries[0].name,'Outro nome');await assert.rejects(f.run('amateurRestore',{id}),{status:404});await f.run('amateurDelete',{id,revision:4});
 assert.equal((await f.save()).entry.id,id+'-2');
});
test('invalid records are refused and never written',async()=>{
 const f=fixture(),team=(extra={})=>({name:'LOOPS',place:1,players:[],...extra});
 for(const bad of [{name:''},{date:''},{date:'32/13/2026'},{teams:[]},{teams:[team(),team({name:'Loops Esports',place:2})]},{teams:[team({place:0})]},{teams:[team({players:[{id:'nobody',name:'x'}]})]},{teams:[team({players:[{id:'vtega',name:'a'}]}),team({name:'B',players:[{id:'vtega',name:'a'}]})]},{link:'javascript:alert(1)'}])
  await assert.rejects(f.save(bad),e=>[400,404].includes(e.status),JSON.stringify(bad));
 await assert.rejects(f.core.admin({uid:'x',admin:false},{operation:'amateurList'}),{status:403});
 assert.equal(f.core.publicRead('amateurs',{}).entries.length,0);
});
test('typed nicks reach the same profile by any saved name, without case or accents',async()=>{
 const f=fixture(),{players}=await f.run('amateurPlayers',{names:['VTEGA','vtrlq','ninguém']});
 assert.deepEqual(players.map(p=>p.matches.map(m=>m.id)),[['vtega'],['vtega'],[]]);assert.equal(players[1].matches[0].name,'Vtega');
 await assert.rejects(f.run('amateurPlayers',{names:[]}),{status:400});
});
test('MVP, prize and logo are kept; the MVP must be one of the players',async()=>{
 const f=fixture(),png='data:image/png;base64,iVBORw0KGgo=',{entry}=await f.save({prize:'R$ 500',logo:png,mvp:{id:'vtega',name:'qualquer'}});
 assert.deepEqual(entry.mvp,{id:'vtega',name:'Vtega'});assert.equal(entry.prize,'R$ 500');assert.match(entry.logo,/\/careers\/logo\/[a-f0-9-]{36}$/);
 assert.equal((await f.save({mvp:{id:'',name:'sem perfil'}})).entry.mvp.name,'Sem Perfil');
 for(const bad of [{mvp:{id:'nick2',name:'Nick2'}},{logo:'javascript:alert(1)'}])await assert.rejects(f.save(bad),{status:400});
});
test('the public list is rebuilt only after a change and follows a new nick',async()=>{
 const f=fixture();await f.save();const first=f.core.publicRead('amateurs',{});assert.equal(f.core.publicRead('amateurs',{}),first);
 const {person:p}=await f.run('person',{personId:'vtega'});await f.run('savePerson',{personId:p.id,revision:p.revision,name:'Vtega Novo',kind:p.kind,availability:p.availability,aliases:[]});
 const next=f.core.publicRead('amateurs',{});assert.notEqual(next.version,first.version);assert.equal(next.entries[0].teams[0].players[0].name,'Vtega Novo');
});
test('top MVP keeps the order, follows the profile and refuses wrong numbers',async()=>{
 const f=fixture();const {entry}=await f.save({ranking:[{id:'nick2',name:'x',team:'loops esports',kills:30,matches:12},{name:'Sem Perfil',kills:25}]});
 assert.deepEqual(entry.ranking,[{id:'nick2',name:'Nick2',teamId:'loops',team:'LOOPS',kills:30,matches:12},{id:'',name:'Sem Perfil',teamId:'',team:'',kills:25,matches:null}]);
 assert.deepEqual(f.core.publicRead('amateurs',{}).entries[0].mvp,{id:'nick2',name:'Nick2'});
 const p=(extra={})=>({name:'a',kills:1,...extra});
 for(const ranking of [[p({kills:''})],[p({kills:-1})],[p({kills:1.5})],[p({matches:0})],[p(),p({name:'A'})],Array.from({length:6},(_,i)=>p({name:'n'+i})),'x'])await assert.rejects(f.save({ranking}),{status:400},JSON.stringify(ranking));
});
