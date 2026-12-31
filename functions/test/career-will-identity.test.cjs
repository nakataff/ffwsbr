const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers'),seed=require('../career-seed.json'),registration=require('../career-registrations.json');
const read=p=>structuredClone(require('../../'+p));
const data=()=>({first:read('dados laff/abates.json'),second:read('laff-2026-s2/data.json'),registry:read('laff-2026-s2/player-identities.json'),routes:read('player-data/routes.json'),aliases:read('player-data/aliases.json')});
const now=()=>Date.parse('2026-12-31T20:30:00Z');
function fixture(){
 const db=new DatabaseSync(':memory:');
 const sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 const transaction=fn=>{db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 // The registry as published before the split joined WILL777 to WILL7.
 const joined=data();joined.registry.links.push(joined.registry.rejected.find(l=>l.s1.name==='WILL777'));
 joined.registry.crossProfiles=joined.registry.crossProfiles.filter(c=>c.canonicalId!=='will');
 Object.assign(joined.registry.crossProfiles.find(c=>c.canonicalId==='willprodigy'),{redirectIds:['will777'],aliases:['WillProdigy','WILL777','WILL7']});
 const make=(laffData,repairIdentities)=>C.create({sql,transaction,seed,registration,staffRoster:null,staffHistory:null,repairIdentities,laffData,now});
 return {db,old:()=>make(joined,false),fixed:()=>make(data(),true)};
}
const person=(c,id)=>c.publicRead('person',{id}).person,teams=p=>p.tenures.map(t=>t.teamId);
function check(core){
 const loud=person(core,'will'),seven=person(core,'willprodigy');
 assert.deepEqual(teams(loud),['loudsnickers','juventus','golpistas','dr3pit']);assert.equal(loud.current.length,0);assert.equal(loud.currentTeamHint,'DR3 PIT');
 assert.deepEqual(loud.tenures.at(-1).competitions.map(c=>c.name),['LAFF 2026 S1']);for(const t of [loud.tenures[2],seven.tenures[1]]){assert.equal(t.start.edition,'LAFF 2025 S1');assert.deepEqual(t.competitions.map(c=>c.name),['LAFF 2025 S1']);}
 assert.deepEqual(teams(seven),['godesports','mg7esports','civis','visionstcz']);assert.deepEqual(seven.current.map(t=>t.teamId),['visionstcz']);
 assert(!seven.aliases.some(a=>/will777/i.test(a)));
 assert.equal(person(core,'will777').id,'will');assert.equal(core.publicRead('person',{name:'WILL777'}).person.id,'will');assert.equal(core.publicRead('person',{name:'WILL7'}).person.id,'willprodigy');
}
test('the joined record is split once and the DR3 PIT passage goes to the LOUD player',()=>{
 const x=fixture();try{
  assert(teams(person(x.old(),'willprodigy')).includes('dr3pit'));
  check(x.fixed());const changes=()=>x.db.prepare('SELECT COUNT(*) AS n FROM career_changes').get().n,n=changes();check(x.fixed());assert.equal(changes(),n);
 }finally{x.db.close();}
});
test('a new database starts with the two players apart',()=>{const x=fixture();try{check(x.fixed());}finally{x.db.close();}});
