const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers'),seed=require('../career-seed.json'),registration=require('../career-registrations.json');
const now=()=>Date.parse('2026-12-29T20:30:00Z');
function fixture(){
 const db=new DatabaseSync(':memory:');
 const sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 const transaction=fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 // The database as published before the split: one record with both passages.
 const legacy=structuredClone(seed),split=legacy.people.find(p=>p.id==='mitomvp10');legacy.people=legacy.people.filter(p=>p!==split);
 legacy.people.find(p=>p.id==='mitomvp').tenures.unshift({...split.tenures[0],id:'seed-mitomvp-1'});
 const make=(s,repairIdentities)=>C.create({sql,transaction,seed:s,registration,staffRoster:null,staffHistory:null,repairIdentities,now});
 return {db,old:()=>make(legacy,false),fixed:()=>make(seed,true)};
}
const person=(c,id)=>c.publicRead('person',{id}).person;
function check(core){
 const intz=person(core,'mitomvp10'),alpha=person(core,'mitomvp');
 assert.equal(intz.name,'MitoMVP10');assert.equal(intz.availability,'free_agent');assert.equal(intz.current.length,0);
 assert.deepEqual(intz.tenures.map(t=>t.teamId),['intz']);assert.equal(intz.tenures[0].start.edition,'LBFF 9');
 assert.deepEqual(alpha.tenures.map(t=>t.teamId),['alpha7']);assert.deepEqual(alpha.current.map(t=>t.teamId),['alpha7']);
 assert.equal(core.publicRead('person',{name:'MITOmvp'}).person.id,'mitomvp');assert.equal(core.publicRead('person',{name:'MitoMVP10'}).person.id,'mitomvp10');
}
test('the published record is split once and the INTZ passage moves to MitoMVP10',()=>{
 const x=fixture();try{
  assert.deepEqual(person(x.old(),'mitomvp').tenures.map(t=>t.teamId),['intz','alpha7']);
  check(x.fixed());assert.equal(person(x.fixed(),'mitomvp10').tenures[0].id,'seed-mitomvp-1');
  const changes=()=>x.db.prepare('SELECT COUNT(*) AS n FROM career_changes').get().n,n=changes();check(x.fixed());assert.equal(changes(),n);
 }finally{x.db.close();}
});
test('a new database starts with the two players apart',()=>{const x=fixture();try{check(x.fixed());}finally{x.db.close();}});
