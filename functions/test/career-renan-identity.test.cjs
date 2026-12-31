const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers'),seed=require('../career-seed.json'),registration=require('../career-registrations.json'),staffRoster=require('../career-staff-s2.json'),history=require('../career-staff-history.json'),competitionsSeed=require('../career-competitions-seed.json');
const now=()=>Date.parse('2026-12-31T12:00:00Z'),ID='renan-staff';
function fixture(){
 const db=new DatabaseSync(':memory:');
 const sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 const transaction=fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 // The register as published before: the technical name, no LBFF 8 and a manager passage only for the WB 2025 S2.
 const oldSeed=structuredClone(seed);Object.assign(oldSeed.people.find(p=>p.id===ID),{name:'Renan_Staff'});
 const oldHistory=structuredClone(history),renan=oldHistory.people.find(p=>p.id===ID);oldHistory.version='before';
 renan.records=renan.records.filter(r=>r.competitionId!=='lbff8').map(r=>r.competitionId==='ffwsbr2025s2'?{...r,role:'manager'}:r);
 const make=(s,h,repairIdentities)=>C.create({sql,transaction,seed:s,registration,staffRoster,staffHistory:h,repairIdentities,competitionsSeed,now});
 return {db,old:()=>make(oldSeed,oldHistory,false),fixed:()=>make(seed,history,true)};
}
const person=(c,id=ID)=>c.publicRead('person',{id}).person;
const editions=(p,team,role)=>p.tenures.filter(t=>t.teamId===team&&t.role===role).flatMap(t=>t.competitions.map(c=>c.id)).sort();
test('Renan is the analyst beside LUUUKING in every edition since LBFF 8, under his own name',()=>{
 const x=fixture();try{
  const before=person(x.old());assert.equal(before.name,'Renan_Staff');assert(before.tenures.some(t=>t.role==='manager'));
  const core=x.fixed(),renan=person(core),coach=person(core,'luuuking');
  assert.equal(renan.name,'Renan');assert(!renan.tenures.some(t=>t.role==='manager'));assert.deepEqual(renan.current.map(t=>t.teamId+':'+t.role),['fluxow7m:analyst']);
  assert.deepEqual(editions(renan,'fluxow7m','analyst'),editions(coach,'fluxow7m','head_coach'));assert(editions(renan,'fluxow7m','analyst').includes('ffwsglobalfinals2026'));
  assert.deepEqual(editions(renan,'magicsquad','analyst'),editions(coach,'magicsquad','head_coach').filter(id=>id!=='lbff7'));
  for(const name of ['Renan','Renan_Staff'])assert.equal(core.publicRead('person',{name}).person.id,ID);
  const changes=()=>x.db.prepare('SELECT COUNT(*) AS n FROM career_changes').get().n,n=changes();person(x.fixed());assert.equal(changes(),n);
 }finally{x.db.close();}
});
