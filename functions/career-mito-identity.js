'use strict';
// INTZ (2023) and ALPHA7 fielded two different players nicknamed MITOmvp.
// The INTZ one is shown as MitoMVP10; saved edits to the passage are kept.
module.exports=function({sql,rows,transaction,seed,enabled,key,now,records,snapshot,audit,aliases}){
 const marker='identity-split:mitomvp-intz-v1',OLD='mitomvp',ID='mitomvp10';
 function ensure(){
  if(!enabled||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
  transaction(()=>{
   if(rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
   const person=seed.people.find(p=>p.id===ID);
   if(!person)return;
   const moved=records(OLD).filter(t=>t.teamId==='intz'),existing=rows('SELECT id FROM career_people WHERE id=?',ID).length;
   if(moved.length||!existing){
    const before=snapshot(OLD),beforeNew=existing?snapshot(ID):null,{tenures,...data}=person;
    if(!existing){
     const edition=before?JSON.parse(before.person.data).affiliationEdition||'':'';
     const p={...data,...(edition?{availability:'free_agent',freeAgentSince:{date:'',edition,precision:'edition',certainty:'estimated'},affiliationSource:'registration',affiliationEdition:edition}:{})};
     sql.exec('INSERT INTO career_people VALUES(?,?,?,?,?,?,?)',ID,p.name,key(p.name),p.kind,JSON.stringify(p),1,now());
     aliases(ID,[ID,p.name,...p.aliases]);
     if(!moved.length)for(const t of tenures)sql.exec('INSERT OR IGNORE INTO career_tenures VALUES(?,?,?,?,?)',t.id,ID,t.teamId,t.order,JSON.stringify(t));
    }
    for(const t of moved)sql.exec('UPDATE career_tenures SET person=? WHERE id=? AND person=?',ID,t.id,OLD);
    if(moved.length)audit(OLD,{uid:'identity-repair'},'identitySplit',before);
    audit(ID,{uid:'identity-repair'},'identitySplit',beforeNew);
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 return {ensure};
};
