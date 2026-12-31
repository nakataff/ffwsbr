'use strict';
// LOUD's Will also played as WILL777 (DR3 PIT, LAFF 2026 S1). WillProdigy/WILL7
// is another player; the LAFF registry had joined the two.
module.exports=function({sql,rows,transaction,enabled,key,now,records,snapshot,audit,aliases,saveTeam}){
 const marker='identity-split:will-loud-v1',ID='will',OTHER='willprodigy',NICK='will777',LAFF='LAFF 2026 S1',START=Date.parse('2026-12-12T00:00:00Z');
 const rosterMarker='roster:laff-2025-s1-will-v1',S1='LAFF 2025 S1';
 const edition=value=>({date:'',edition:value,precision:'edition',certainty:'estimated'}),blank=v=>!v?.date&&!v?.edition;
 function ensure(){
  // Runs only after the LAFF 2026 S2 registrations are in the store.
  if(!enabled||now()<START)return;
  // One lookup for both markers keeps every restart cheap.
  const done=rows('SELECT id FROM career_meta WHERE id IN(?,?)',marker,rosterMarker).map(r=>r.id);
  if(!done.includes(marker))split();
  if(!done.includes(rosterMarker))correctRosters();
 }
 function split(){
  transaction(()=>{
   const will=snapshot(ID),other=snapshot(OTHER);
   if(!will)return;
   const save=t=>sql.exec('INSERT OR REPLACE INTO career_tenures VALUES(?,?,?,?,?)',t.id,ID,t.teamId,t.order,JSON.stringify(t));
   const own=records(ID),next=()=>Math.max(0,...own.map(t=>t.order||0))+1;
   function passage(name,label){
    const team=saveTeam(name);if(own.some(t=>!t.deleted&&t.teamId===team.id))return;
    const t={id:'laff-'+key(label)+'-'+ID+'-'+team.id,teamId:team.id,teamName:team.name,role:'player',status:'ended',order:next(),start:edition(label),end:edition(label),source:'Registro de participação '+label,sourceUrl:'',notes:'Equipe observada na competição. Datas de transferência não informadas.',registrationEdition:label};
    own.push(t);save(t);
   }
   const juventus=own.find(t=>t.teamId==='juventus'&&!t.deleted);
   if(juventus&&blank(juventus.start)&&blank(juventus.end)){juventus.start=edition('WB 2024 F2');juventus.end=edition('WB 2024 F2');save(juventus);}
   passage('CIVIS','LAFF 2025');
   for(const t of records(OTHER).filter(t=>t.teamId==='dr3pit')){t.order=next();own.push(t);save(t);}
   passage('DR3 PIT',LAFF);
   const dr3=own.find(t=>t.teamId==='dr3pit'&&!t.deleted);
   sql.exec('CREATE TABLE IF NOT EXISTS career_roster_participations(person TEXT,competition TEXT,team TEXT,role TEXT,tenure TEXT,source TEXT,PRIMARY KEY(person,competition,team,role));');
   sql.exec('DELETE FROM career_roster_participations WHERE person=? AND team=?',OTHER,'dr3pit');
   if(dr3)sql.exec('INSERT OR REPLACE INTO career_roster_participations VALUES(?,?,?,?,?,?)',ID,key(LAFF),dr3.teamId,'player',dr3.id,'LAFF · resultados consolidados');
   function profile(id,before,edit){
    const p=JSON.parse(before.person.data);p.aliases=edit(p.aliases||[]);if(id===ID&&p.availability!=='active')p.currentTeamHint='DR3 PIT';
    sql.exec('UPDATE career_people SET data=? WHERE id=?',JSON.stringify(p),id);aliases(id,[id,p.name,...p.aliases]);audit(id,{uid:'identity-repair'},'identitySplit',before);
   }
   if(other)profile(OTHER,other,list=>list.filter(a=>key(a)!==NICK));
   profile(ID,will,list=>[...new Set([...list,'WILL777'])]);
   sql.exec('INSERT INTO career_meta VALUES(?,1)',marker);
  });
 }
 // LAFF 2025 S1 rosters: LOUD's Will played for Golpistas (never CIVIS) and WILL7 for MG7 Esports.
 function correctRosters(){
  transaction(()=>{
   for(const [id,name,previous] of [[ID,'Golpistas','juventus'],[OTHER,'MG7 Esports','godesports']]){
    const before=snapshot(id);if(!before)continue;
    const own=records(id),save=t=>sql.exec('INSERT OR REPLACE INTO career_tenures VALUES(?,?,?,?,?)',t.id,id,t.teamId,t.order,JSON.stringify(t));
    const wrong=id===ID&&own.find(t=>t.id==='laff-laff2025-'+ID+'-civis'&&!t.deleted);if(wrong){wrong.deleted=true;save(wrong);}
    const team=saveTeam(name);let t=own.find(x=>!x.deleted&&x.role==='player'&&x.teamId===team.id);
    if(!t){
     const after=own.find(x=>x.teamId===previous&&!x.deleted)?.order||0;
     for(const x of own)if((x.order||0)>after){x.order++;save(x);}
     t={id:'laff-'+key(S1)+'-'+id+'-'+team.id,teamId:team.id,teamName:team.name,role:'player',status:'ended',order:after+1,start:edition(S1),end:edition(S1),source:'Registro de participação '+S1,sourceUrl:'',notes:'Equipe observada na competição. Datas de transferência não informadas.',registrationEdition:S1};save(t);
    }
    sql.exec('CREATE TABLE IF NOT EXISTS career_roster_participations(person TEXT,competition TEXT,team TEXT,role TEXT,tenure TEXT,source TEXT,PRIMARY KEY(person,competition,team,role));');
    sql.exec('INSERT OR REPLACE INTO career_roster_participations VALUES(?,?,?,?,?,?)',id,key(S1),team.id,'player',t.id,'LAFF · resultados consolidados');
    audit(id,{uid:'identity-repair'},'rosterCorrection',before);
   }
   sql.exec('INSERT INTO career_meta VALUES(?,1)',rosterMarker);
  });
 }
 return {ensure};
};
