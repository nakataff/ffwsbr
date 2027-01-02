'use strict';
// PEREIRA is staff. INTZ listed him as the fifth player of the WB 2026 S2 only to complete the
// registration (no matches played). Reported by the site owner on 2027-01-02, with the card
// "INTZ → INTZ" the mass departure created for that listing. His staff passages are kept.
module.exports=function({sql,rows,transaction,enabled,now,records,ongoing,snapshot,audit,market}){
 const marker='reviewed-pereira-staff-v1',ID='pereira',TEAM='intz',LISTING='seed-pereira-1',actor={uid:'reviewed-pereira-staff'};
 function ensure(){
  if(!enabled||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
  transaction(()=>{
   if(rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
   const before=snapshot(ID),all=records(ID).filter(t=>!t.deleted),listing=all.find(t=>t.id===LISTING&&t.teamId===TEAM&&t.role==='player');
   if(before&&listing&&!ongoing(listing)&&all.some(t=>t.teamId===TEAM&&t.role==='assistant_coach')){
    for(const {id,revision} of rows("SELECT id,revision FROM career_market WHERE publication<>'deleted' AND person=? AND status='fechado' AND json_extract(data,'$.fromId')=? AND json_extract(data,'$.toId')=?",ID,TEAM,TEAM))market.remove(actor,{entryId:id,revision});
    sql.exec('UPDATE career_tenures SET data=? WHERE id=? AND person=?',JSON.stringify({...listing,deleted:true}),LISTING,ID);
    const data=JSON.parse(before.person.data);data.kind='staff';sql.exec('UPDATE career_people SET kind=?,data=?,updated_at=? WHERE id=?','staff',JSON.stringify(data),now(),ID);
    audit(ID,actor,'staffIdentityReview',before);
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 return {ensure};
};
