'use strict';
// Reconcile verified tournament registrations into the central career store.
// An observed roster date is evidence of participation, not an invented transfer date.
const {build}=require('../js/laff-career-bridge.js');
const keyTeam=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const aliasesTeam={kbmfds:'KABUM! FDS',civissports:'CIVIS',teamantisocial:'ANTISOCIAL TEAM',vascoesports:'VASCO ESPORTS',mazegg:'MAZE',sxgg:'SX TET'};
const editionOrder=v=>{const y=String(v||'').match(/20\d\d/),s=String(v||'').match(/S\s*([12])/i);return y?Number(y[0])*10+Number(s?.[1]||0)*2+(/LAFF/i.test(v)?1:0):0};
function protectAffiliation(profile,row,observed,day,records=[]){
 if(profile.affiliationSource==='manual'){
  const dates=[profile.freeAgentSince?.date,...records.filter(t=>['active','loan','substitute'].includes(t.status)&&!t.deleted).map(t=>t.start?.date)].filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')).sort();
  const date=dates.at(-1)||day(profile.affiliationChangedAt||row.updated_at||0);
  return date>=observed;
 }
 return editionOrder(profile.affiliationEdition)>editionOrder('LAFF 2026 S2');
}
module.exports=function({sql,rows,transaction,data,key,now,day,saveTeam,records,snapshot,audit,active}){
 let ready=false;const redirects=new Map((data?.registry?.crossProfiles||[]).flatMap(c=>(c.redirectIds||[]).map(id=>[id,c.canonicalId])));
 function canonical(id){return redirects.get(id)||id}
 function ensure(){
  if(ready||!data){ready=true;return}
  const {first,second,registry,routes,aliases}=data,initial=second.rosterObservedAt||'2026-12-11',observed=second.updatedAt||initial;
  if(day(now())<initial){ready=true;return}
  const b=build(first,second,registry,routes,aliases);
  sql.exec('CREATE TABLE IF NOT EXISTS career_laff_registrations(person TEXT PRIMARY KEY,team TEXT,observed TEXT,uid TEXT);');
  sql.exec('CREATE TABLE IF NOT EXISTS career_roster_participations(person TEXT,competition TEXT,team TEXT,role TEXT,tenure TEXT,source TEXT,PRIMARY KEY(person,competition,team,role));');
  transaction(()=>{
   const initialized=rows('SELECT value FROM career_meta WHERE id=?','laff-registration-initialized-v1').length>0;
   sql.exec('INSERT OR IGNORE INTO career_competitions VALUES(?,?,?,?)','laff2026s2','LAFF 2026 S2','laff2026s2','LAFF');
   function teamFor(name,logo){let t;try{t=saveTeam(aliasesTeam[keyTeam(name)]||name)}catch{return null}if(logo&&!t.metadataManaged&&(!t.logo||/escudo\.webp$/.test(t.logo))){const next={...t,logo};sql.exec('UPDATE career_teams SET data=? WHERE id=?',JSON.stringify(next),t.id);t=next}return t}
   function saveTenure(id,t){sql.exec('INSERT OR REPLACE INTO career_tenures VALUES(?,?,?,?,?)',t.id,id,t.teamId,t.order,JSON.stringify(t))}
   function addParticipation(id,team,edition,t){const comp=key(edition),prev=rows('SELECT tenure FROM career_roster_participations WHERE person=? AND competition=? AND team=? AND role=?',id,comp,team.id,'player')[0];if(prev?.tenure===t.id)return false;sql.exec('INSERT OR REPLACE INTO career_roster_participations VALUES(?,?,?,?,?,?)',id,comp,team.id,'player',t.id,'LAFF · resultados consolidados');return true}
   const boundary=edition=>({date:'',edition:edition||'',precision:edition?'edition':'unknown',certainty:edition?'estimated':'unknown'});
   for(const e of b.entries){
    const id=e.id,oldId=e.confirmed?.redirectIds?.find(x=>rows('SELECT id FROM career_people WHERE id=?',x).length),row=rows('SELECT * FROM career_people WHERE id=?',id)[0];
    // If an administrator created an independent legacy record, do not delete its data.
    if(oldId&&oldId!==id&&records(oldId).some(t=>!t.deleted&&t.source&&!/LAFF|Planilha/i.test(t.source)))continue;
    if(row&&row.kind!=='player')continue;
    const target=teamFor(e.t.name,e.t.logo);if(!target)continue;
    const before=row?snapshot(id):null,all=row?records(id):[],prev=rows('SELECT * FROM career_laff_registrations WHERE person=?',id)[0],same=prev?.team===target.id;
    const evidenceDate=same?prev.observed:(prev||initialized)?observed:initial;
    let profile=row?JSON.parse(row.data):{id,name:e.p.name,kind:'player',defaultRole:'player',photo:'silhueta.webp',availability:'unknown',aliases:[]};
    const prior=JSON.stringify(profile);
    const accepted=[id,e.p.name,e.old?.jogador,...(e.confirmed?.aliases||[]),...(e.confirmed?.redirectIds||[])].filter(Boolean);
    for(const alias of accepted){if(!rows('SELECT person FROM career_aliases WHERE alias=? AND person<>? LIMIT 1',key(alias),id).length)sql.exec('INSERT OR IGNORE INTO career_aliases VALUES(?,?)',key(alias),id)}
    profile.aliases=[...new Set([...(profile.aliases||[]),profile.name,...accepted].filter(Boolean))];profile.uid=e.p.uid||profile.uid;profile.name=e.p.name;
    if(!row)sql.exec('INSERT INTO career_people VALUES(?,?,?,?,?,?,?)',id,profile.name,key(profile.name),'player',JSON.stringify(profile),1,now());
    let changed=!row;
    const protect=protectAffiliation(profile,row||{updated_at:0},evidenceDate,day,all);
    const canUpdate=!same&&!protect;
    function participation(team,edition,current){
     if(!team)return;
     let t=all.find(x=>!x.deleted&&x.role==='player'&&x.teamId===team.id&&(x.start?.edition===edition||x.end?.edition===edition||x.registrationEdition===edition));
     if(!t&&current)t=all.find(x=>!x.deleted&&x.role==='player'&&x.teamId===team.id&&active(x));
     if(!t){t={id:'laff-'+key(edition)+'-'+id+'-'+team.id,teamId:team.id,teamName:team.name,role:'player',status:current&&canUpdate?'active':'ended',order:Math.max(0,...all.map(x=>x.order||0))+1,start:boundary(edition),end:current&&canUpdate?boundary(''):boundary(edition),source:'Registro de participação '+edition,sourceUrl:'',notes:'Equipe observada na competição. Datas de transferência não informadas.',registrationEdition:edition};all.push(t);saveTenure(id,t);changed=true}
     else if(current&&canUpdate&&!active(t)){t.status='active';t.end=boundary('');t.registrationEdition=edition;saveTenure(id,t);changed=true}
     if(addParticipation(id,team,edition,t))changed=true;
     return t;
    }
    if(e.old){const old=teamFor(e.old.equipe);participation(old,'LAFF 2026 S1',false)}
    const t=participation(target,'LAFF 2026 S2',true);
    if(canUpdate&&t){
     for(const other of all){if(other.id===t.id||!active(other)||other.role!=='player')continue;other.status='ended';if(!other.end?.date)other.end=boundary(other.registrationEdition||profile.affiliationEdition||other.start?.edition||'');saveTenure(id,other);changed=true}
     profile.availability='active';profile.currentTeamHint=target.name;profile.affiliationSource='laffRegistration';profile.affiliationEdition='LAFF 2026 S2';profile.affiliationObservedAt=evidenceDate;delete profile.freeAgentSince;delete profile.freeAgentReason;
    }
    if(!same)sql.exec('INSERT OR REPLACE INTO career_laff_registrations VALUES(?,?,?,?)',id,target.id,evidenceDate,e.p.uid||'');
    if(changed||prior!==JSON.stringify(profile)){sql.exec('UPDATE career_people SET name=?,norm=?,data=? WHERE id=?',profile.name,key(profile.name),JSON.stringify(profile),id);audit(id,{uid:'laff-registration-sync'},'laffRegistrationSync',before)}
   }
   sql.exec('INSERT OR IGNORE INTO career_meta VALUES(?,1)','laff-registration-initialized-v1');
  });ready=true;
 }
 return {ensure,canonical};
};
module.exports.protectAffiliation=protectAffiliation;
module.exports.editionOrder=editionOrder;
