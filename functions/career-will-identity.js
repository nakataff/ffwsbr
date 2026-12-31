'use strict';
// LOUD's Will also played as WILL777 (DR3 PIT, LAFF 2026 S1). WillProdigy/WILL7
// is another player; the LAFF registry had joined the two.
module.exports=function({sql,rows,transaction,enabled,key,now,records,snapshot,audit,aliases,saveTeam}){
 const marker='identity-split:will-loud-v1',ID='will',OTHER='willprodigy',NICK='will777',LAFF='LAFF 2026 S1',START=Date.parse('2026-12-12T00:00:00Z');
 const edition=value=>({date:'',edition:value,precision:'edition',certainty:'estimated'}),blank=v=>!v?.date&&!v?.edition;
 function ensure(){
  // Runs only after the LAFF 2026 S2 registrations are in the store.
  if(!enabled||now()<START||rows('SELECT value FROM career_meta WHERE id=?',marker).length)return;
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
 return {ensure};
};
