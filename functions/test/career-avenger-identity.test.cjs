const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers');
test('Avenger keeps the player career and becomes the current KaBuM coach once, respecting later edits',()=>{
 const db=new DatabaseSync(':memory:');try{
  const sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
  const make=()=>C.create({sql,transaction:fn=>fn(),now:()=>Date.parse('2026-12-31T12:30:00Z')}),person=()=>make().publicRead('person',{id:'avenger'}).person;
  const p=person();
  assert.deepEqual(p.current.map(t=>t.teamId+':'+t.role),['kabumfds:coach']);
  assert.deepEqual(p.tenures.find(t=>t.teamId==='kabumfds').competitions.map(c=>c.id),['laff2026s2']);
  assert(p.tenures.some(t=>t.teamId==='kabum'&&t.role==='player'));
  // A later departure saved in the admin must survive the next start.
  const row=db.prepare("SELECT id,data FROM career_tenures WHERE person='avenger' AND team='kabumfds'").get();
  db.prepare('UPDATE career_tenures SET data=? WHERE id=?').run(JSON.stringify({...JSON.parse(row.data),status:'ended'}),row.id);
  assert.equal(person().current.length,0);
 }finally{db.close();}
});
