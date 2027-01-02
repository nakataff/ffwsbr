const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers');
function open(){const db=new DatabaseSync(':memory:'),sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 return {db,make:()=>C.create({sql,transaction:fn=>fn(),now:()=>Date.parse('2027-01-02T12:30:00Z')})};}
test('CIVIS keeps who played the LAFF and the four departures are recorded once',()=>{
 const x=open();try{
  const ids=x.make().publicRead('team',{id:'CIVIS',view:'roster-v1',scope:'current'}).entries.filter(e=>e.isCurrent&&e.role==='player').map(e=>e.personId).sort();
  assert.deepEqual(ids,['goabe7','henry10','laff2-5-ryan10','laff2-uid-9748686739','rovex','zetsu9']);
  for(const id of ['soares','hugo7','destroi7','lukasz']){const p=x.make().publicRead('person',{id}).person;assert.equal(p.availability,'free_agent');assert.equal(p.tenures.find(t=>t.teamId==='civis').end.edition,'WB 2026 S2');}
 }finally{x.db.close();}
});
test('public photo list has only the photos set in the admin and no private data',async()=>{
 const x=open();try{
  const core=x.make(),before=core.publicRead('photos',{});assert.equal(before.photos.rojao,undefined);assert(!Object.values(before.photos).some(v=>!v||/^silhueta/.test(v)));
  const p=core.publicRead('person',{id:'rojao'}).person;
  await core.admin({uid:'private-admin-id',admin:true},{operation:'savePerson',nonce:crypto.randomUUID(),personId:p.id,revision:p.revision,name:p.name,kind:p.kind,availability:p.availability,aliases:p.aliases,photo:'https://i.postimg.cc/x/rojao.webp'});
  const q=core.publicRead('person',{id:'yago'}).person;await core.admin({uid:'private-admin-id',admin:true},{operation:'savePerson',nonce:crypto.randomUUID(),personId:q.id,revision:q.revision,name:q.name,kind:q.kind,availability:q.availability,aliases:q.aliases,photo:'/player-photos/wf9.webp',photoThumb:'/player-photos/thumbs/wf9.webp'});
  const after=core.publicRead('photos',{});assert.equal(after.photos.yago,'/player-photos/thumbs/wf9.webp');assert.equal(after.photos.rojao,'https://i.postimg.cc/x/rojao.webp');assert.notEqual(after.version,before.version);assert.deepEqual(Object.keys(after).sort(),['ok','photos','version']);
 }finally{x.db.close();}
});
test('public roster list has the current members of every team, like the team page',()=>{
 const x=open();try{
  const core=x.make(),all=core.publicRead('rosters',{}).teams;
  for(const id of ['loops','civis','phoenixhawk']){const page=core.publicRead('team',{id,scope:'current',limit:20}).entries;assert.deepEqual(all[id].list.map(e=>e[0]).sort(),[...new Set(page.map(e=>e.personId))].sort());assert(all[id].list.length);}
  assert(core.publicRead('rosters',{}).free.some(e=>e[0]==='soares'&&e[1]==='SOARES'&&e[2]==='player'));
  assert(!Object.values(all).some(t=>t.list.some(e=>e.length!==5||/^silhueta/.test(e[4]))));
 }finally{x.db.close();}
});
