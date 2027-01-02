const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers'),staffRoster=require('../career-staff-s2.json');
// What production imported before the correction.
const imported={...staffRoster,people:staffRoster.people.map(p=>p.name==='Ninja'&&p.team==='LOOPS'?{...p,name:'VT'}:p)};
test('LOOPS keeps the LAFF line-up, Ninja replaces VT and later edits are respected',()=>{
 const db=new DatabaseSync(':memory:');try{
  const sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
  const make=()=>C.create({sql,staffRoster:imported,transaction:fn=>fn(),now:()=>Date.parse('2027-01-02T12:30:00Z')}),person=id=>make().publicRead('person',{id}).person;
  const team=make().publicRead('team',{id:'LOOPS',view:'roster-v1',scope:'current'}).entries.filter(e=>e.isCurrent).map(e=>e.personId).sort();
  assert.deepEqual(team,['brota10','laff2-uid-198288938','lost21','ninja','pa-o7','staff-s2-bryan']);
  for(const id of ['draxx7','iguinmvp']){const p=person(id),t=p.tenures.find(t=>t.teamId==='loops');assert.equal(p.availability,'free_agent');assert.equal(t.status,'ended');assert.equal(t.end.edition,'WB 2026 S2');}
  const ninja=person('ninja');assert.deepEqual(ninja.current.map(t=>t.teamId+':'+t.role),['loops:head_coach']);assert(ninja.tenures.some(t=>t.teamId==='godesports'));
  assert.deepEqual(ninja.current[0].competitions.map(c=>c.id).sort(),['ffwsbr2026s2','laff2026s2']);
  assert(JSON.parse(db.prepare("SELECT data FROM career_tenures WHERE id='staff-s2-tenure-staff-s2-vt-loops-head_coach'").get().data).deleted);
  const vt=person('staff-s2-vt');assert.equal(vt.current.length,0);assert(!vt.tenures.some(t=>t.teamId==='loops'));assert(vt.tenures.some(t=>t.teamId==='loudsnickers'));
  // A return saved later in the admin must survive the next start.
  const row=db.prepare("SELECT id,data FROM career_tenures WHERE person='draxx7' AND team='loops'").get();
  db.prepare('UPDATE career_tenures SET data=? WHERE id=?').run(JSON.stringify({...JSON.parse(row.data),status:'active',end:{}}),row.id);
  const data=JSON.parse(db.prepare("SELECT data FROM career_people WHERE id='draxx7'").get().data);db.prepare("UPDATE career_people SET data=? WHERE id='draxx7'").run(JSON.stringify({...data,availability:'active'}));
  assert.equal(person('draxx7').current.length,1);
 }finally{db.close();}
});
