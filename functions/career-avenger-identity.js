'use strict';
// Avenger (LBFF player) is AVG, the KaBuM coach in the LAFF 2026 S2: one person, two roles.
// Confirmed by the site owner on 2026-12-31. A staff passage recorded in the admin is kept as it is.
module.exports=function({sql,rows,transaction,enabled,now,findTeam,records,snapshot,audit}){
 const marker='reviewed-avenger-coach-v1',ID='avenger',EDITION='LAFF 2026 S2';
 function ensure(){
  if(!enabled||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
  transaction(()=>{
   if(rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
   const before=snapshot(ID),team=findTeam('KABUM! FDS');
   if(!before||!team)return;
   const all=records(ID);
   if(!all.some(t=>t.teamId===team.id&&t.role!=='player')){
    const t={id:'staff-laff-avenger-'+team.id,teamId:team.id,teamName:team.name,role:'coach',status:'active',order:Math.max(0,...all.map(t=>t.order||0))+1,
     start:{date:'',edition:EDITION,precision:'edition',certainty:'estimated'},end:{date:'',edition:'',precision:'unknown',certainty:'unknown'},
     source:'Confirmado pelo administrador em 31/12/2026',sourceUrl:'',notes:'Coach na LAFF 2026 S2; data exata de entrada não confirmada.'};
    const data={...JSON.parse(before.person.data),availability:'active',currentTeamHint:team.name,affiliationSource:'staffRoster',affiliationEdition:EDITION};
    delete data.freeAgentSince;delete data.freeAgentReason;
    sql.exec('INSERT INTO career_tenures VALUES(?,?,?,?,?)',t.id,ID,team.id,t.order,JSON.stringify(t));
    sql.exec('UPDATE career_people SET data=?,updated_at=? WHERE id=?',JSON.stringify(data),now(),ID);
    audit(ID,{uid:'reviewed-staff-identity'},'staffIdentityReview',before);
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 return {ensure};
};
