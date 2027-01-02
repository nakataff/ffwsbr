'use strict';
// LOOPS after the LAFF 2026 S2, confirmed by the site owner on 2027-01-02: Draxx7 and IguiNmvp left,
// and the head coach since the WB 2026 S2 is Ninja, not VT. Passages changed in the admin are kept.
module.exports=function({sql,rows,transaction,enabled,now,findTeam,records,ongoing,release,snapshot,audit}){
 const marker='reviewed-loops-roster-v1',EDITION='WB 2026 S2',SOURCE='Confirmado pelo administrador em 02/01/2027';
 const person=id=>JSON.parse(rows('SELECT data FROM career_people WHERE id=?',id)[0].data);
 const save=(id,data)=>sql.exec('UPDATE career_people SET data=?,updated_at=? WHERE id=?',JSON.stringify(data),now(),id);
 const edition=value=>({date:'',edition:value,precision:value?'edition':'unknown',certainty:value?'estimated':'unknown'});
 function ensure(){
  if(!enabled||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
  transaction(()=>{
   if(rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
   const team=findTeam('LOOPS');if(!team)return;
   for(const id of ['draxx7','iguinmvp']){
    const before=snapshot(id),open=records(id).filter(ongoing);
    if(!before||!open.length||open.some(t=>t.teamId!==team.id))continue;
    release(id,open.map(t=>t.id),{end:edition(EDITION),reason:'Saiu antes da LAFF 2026 S2',source:SOURCE,sourceUrl:''},team.id);
    audit(id,{uid:'reviewed-loops-roster'},'rosterReview',before);
   }
   const coach=snapshot('ninja');
   if(coach){
    const all=records('ninja');
    if(!all.some(t=>!t.deleted&&t.teamId===team.id)){
     const t={id:'staff-s2-tenure-ninja-'+team.id+'-head_coach',teamId:team.id,teamName:team.name,role:'head_coach',status:'active',order:Math.max(0,...all.map(t=>t.order||0))+1,
      start:edition(EDITION),end:edition(''),source:SOURCE,sourceUrl:'',notes:'Coach desde a WB 2026 S2; data exata de entrada não confirmada.'};
     const data={...person('ninja'),availability:'active',defaultRole:'head_coach',currentTeamHint:team.name,affiliationSource:'staffRoster',affiliationEdition:EDITION};
     delete data.freeAgentSince;delete data.freeAgentReason;
     sql.exec('INSERT OR IGNORE INTO career_tenures VALUES(?,?,?,?,?)',t.id,'ninja',team.id,t.order,JSON.stringify(t));
     save('ninja',data);audit('ninja',{uid:'reviewed-loops-roster'},'rosterReview',coach);
    }
    const VT='staff-s2-vt',before=snapshot(VT),wrong=before&&records(VT).find(t=>t.id==='staff-s2-tenure-staff-s2-vt-'+team.id+'-head_coach'&&!t.deleted&&t.status==='active');
    if(wrong){
     sql.exec('UPDATE career_tenures SET data=? WHERE id=? AND person=?',JSON.stringify({...wrong,deleted:true}),wrong.id,VT);
     if(!records(VT).some(ongoing))save(VT,{...person(VT),availability:'unknown',currentTeamHint:''});
     audit(VT,{uid:'reviewed-loops-roster'},'rosterReview',before);
    }
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 return {ensure};
};
