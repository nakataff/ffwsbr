const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const C=require('../careers'),admin={uid:'private-admin-id',admin:true},nonce=()=>crypto.randomUUID();
const OTHERS=['gus','honeyzl','joao7','kauaxp'];
function open(){const db=new DatabaseSync(':memory:'),sql={exec(q,...args){let out=[];for(const query of q.split(';').filter(x=>x.trim())){const s=db.prepare(query);out=s.columns().length?s.all(...args):(s.run(...args),[]);}return out;}};
 return {db,sql,make:()=>C.create({sql,transaction:fn=>fn(),now:()=>Date.parse('2027-01-02T12:30:00Z')})};}
const person=(c,id)=>c.publicRead('person',{id}).person,intz=c=>c.publicRead('market',{}).entries.filter(e=>e.timeOrigem==='INTZ'&&e.atualizacao==='02/01/2027');
async function leave(core,ids){const members=ids.map(id=>{const p=person(core,id);return {personId:p.id,revision:p.revision,tenureIds:p.current.map(t=>t.id)};});
 return core.admin(admin,{operation:'bulkDeparture',teamId:'intz',nonce:nonce(),members,departure:{date:'2027-01-02',certainty:'confirmed'},publishMarket:true});}
test('closing a player and staff role together makes one departure line, never INTZ to INTZ',async()=>{
 const x=open();try{
  const core=x.make();assert.equal(person(core,'pereira').current.length,2);
  const r=await leave(core,['pereira','gus']),cards=intz(core);
  assert.equal(r.market.memberCount,2);assert.equal(cards.length,1);assert.equal(cards[0].timeDestino,'');
  assert.deepEqual(cards[0].jogador.split(', ').sort(),['GUS','PEREIRA']);assert.equal(cards[0].foto.split(',').length,2);
  // Both closed roles count as published, so a repeated export adds nothing.
  const p=person(core,'pereira'),ended=p.tenures.filter(t=>t.teamId==='intz');
  const again=await core.admin(admin,{operation:'marketExportDepartures',teamId:'intz',nonce:nonce(),members:ended.map(t=>({personId:p.id,tenureId:t.id,revision:p.revision}))});
  assert.equal(again.exported.length,0);assert.equal(intz(core).length,1);
 }finally{x.db.close();}
});
test('one person leaving both roles alone gets a single card linked to the profile',async()=>{
 const x=open();try{const core=x.make();await leave(core,['pereira']);const cards=intz(core);assert.equal(cards.length,1);assert.equal(cards[0].personId,'pereira');assert.equal(cards[0].jogador,'PEREIRA');assert.equal(cards[0].timeDestino,'');}finally{x.db.close();}
});
test('ending one role while the other continues in the team is not a departure',async()=>{
 const x=open();try{
  const core=x.make(),p=person(core,'pereira'),t=p.current.find(t=>t.role==='player'),body={operation:'saveTenure',personId:p.id,revision:p.revision,tenure:{...t,status:'ended',end:{date:'2027-01-02',certainty:'confirmed'}}};
  await assert.rejects(core.admin(admin,{...body,nonce:nonce(),publishMarket:true}),/continua na INTZ em outra função/);assert.equal(intz(core).length,0);
 }finally{x.db.close();}
});
test('PEREIRA loses only the INTZ player listing and its card, once; staff history and group card stay',async()=>{
 const x=open();try{
  let core=x.make();await leave(core,['pereira',...OTHERS]);
  // The production state before the fix: an extra card with the same origin and destination.
  const e={id:'career-exit-old',personId:'pereira',name:'PEREIRA',fromId:'intz',fromName:'INTZ',toId:'intz',toName:'INTZ',role:'player',date:'2027-01-02',status:'fechado',publication:'published',careerAppliedAt:1,members:[]};
  x.sql.exec('INSERT INTO career_market VALUES(?,?,?,?,?,?,?)',e.id,'pereira','published','fechado',1,JSON.stringify(e),1);assert.equal(intz(core).length,2);
  x.sql.exec("DELETE FROM career_meta WHERE id='reviewed-pereira-staff-v1'");
  core=x.make();const p=person(core,'pereira'),cards=intz(core);
  assert.equal(cards.length,1);assert(cards[0].jogador.includes('PEREIRA'));assert.equal(cards[0].timeDestino,'');
  assert.equal(p.kind,'staff');assert.equal(p.availability,'free_agent');assert(!p.tenures.some(t=>t.role==='player'));
  assert.deepEqual(p.tenures.map(t=>t.teamId+':'+t.role),['saopauloesports:analyst','magicsquad:other','influencerage:coach','intz:assistant_coach']);
  assert.equal(person(x.make(),'pereira').revision,p.revision);
  assert(!(await core.admin(admin,{operation:'marketPendingDepartures'})).entries.some(e=>e.personId==='pereira'));
 }finally{x.db.close();}
});
