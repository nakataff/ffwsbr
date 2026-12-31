'use strict';
// The analyst was imported as "Renan_Staff" to stay apart from the B4 player.
// He was the analyst in the WB 2025 S2 too, so the one-edition manager passage joins the Fluxo one.
// Confirmed by the site owner on 2026-12-31. Names and passages edited in the admin are kept.
module.exports=function({sql,rows,transaction,enabled,key,now,records,snapshot,audit,aliases}){
 const marker='reviewed-renan-analyst-v1',ID='renan-staff',MANAGER='staff-lbff-renan-staff-fluxow7m-manager-ffwsbr2025s2';
 function ensure(){
  if(!enabled||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
  transaction(()=>{
   if(rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
   const before=snapshot(ID);
   if(before){
    const data=JSON.parse(before.person.data);let changed=false;
    if(data.name==='Renan_Staff'){
     data.name='Renan';data.aliases=[...new Set(['Renan',...(data.aliases||[]),'Renan_Staff'])];
     sql.exec('UPDATE career_people SET name=?,norm=?,data=?,updated_at=? WHERE id=?',data.name,key(data.name),JSON.stringify(data),now(),ID);
     aliases(ID,[ID,...data.aliases]);changed=true;
    }
    const all=records(ID),manager=all.find(t=>t.id===MANAGER&&!t.deleted&&!Array.isArray(t.competitionIds));
    if(manager&&all.some(t=>!t.deleted&&t.teamId===manager.teamId&&t.role==='analyst')){
     sql.exec('UPDATE career_tenures SET data=? WHERE id=? AND person=?',JSON.stringify({...manager,deleted:true}),MANAGER,ID);changed=true;
    }
    if(changed)audit(ID,{uid:'reviewed-staff-identity'},'staffIdentityReview',before);
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 return {ensure};
};
