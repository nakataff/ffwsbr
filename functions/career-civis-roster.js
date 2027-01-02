'use strict';
// CIVIS after the LAFF 2026 S2, confirmed by the site owner on 2027-01-02: these four were in the
// WB 2026 S2 registration and left before the LAFF. Passages changed in the admin are kept.
module.exports=function({sql,rows,transaction,enabled,findTeam,records,ongoing,release,snapshot,audit}){
 const marker='reviewed-civis-roster-v1',EDITION='WB 2026 S2';
 function ensure(){
  if(!enabled||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
  transaction(()=>{
   if(rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
   const team=findTeam('CIVIS');if(!team)return;
   for(const id of ['soares','hugo7','destroi7','lukasz']){
    const before=snapshot(id),open=records(id).filter(ongoing);
    if(!before||!open.length||open.some(t=>t.teamId!==team.id))continue;
    release(id,open.map(t=>t.id),{end:{date:'',edition:EDITION,precision:'edition',certainty:'estimated'},reason:'Saiu antes da LAFF 2026 S2',source:'Confirmado pelo administrador em 02/01/2027',sourceUrl:''},team.id);
    audit(id,{uid:'reviewed-civis-roster'},'rosterReview',before);
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 return {ensure};
};
