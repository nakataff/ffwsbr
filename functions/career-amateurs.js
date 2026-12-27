'use strict';
// Spelling variations of one nick: Mlk1ng7, Mlk1ing7 and mlking share the same form.
const loose=(value,key)=>{const base=key(value).replace(/\d+[a-z]?$/,''),form=base.replace(/(awp|mvp|wp|xp|zk|rlq|ftw)$/,'');return (form.length>2?form:base).replace(/1/g,'i').replace(/0/g,'o').replace(/3/g,'e').replace(/4/g,'a').replace(/(.)\1+/g,'$1');};
// Amateur tournaments: one small row each, outside official titles, results and rankings.
module.exports=function({sql,rows,key,text,fail,now,boundary,findTeam,person,canonicalPerson,storeLogo,resolveTeam,teamCode}){
 const LIMIT=500,TEAMS=48;let cached;
 const all=()=>rows('SELECT data FROM career_amateurs').map(r=>JSON.parse(r.data)).filter(e=>!e.deletedAt);
 const newest=(a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt;
 // The first record of the team LYON used "lyon.webp", which is the photo of the player Lyon.
 function lyonLogo(){
  const row=rows("SELECT data FROM career_teams WHERE id='lyon'")[0],team=row&&JSON.parse(row.data),logo='home-assets/teams/global/lyon-gold.webp',old=v=>/^\/?lyon\.webp$/.test(v||'');
  if(team&&(old(team.logo)||(team.identityHistory||[]).some(p=>old(p.logo)))){
   const next={...team,logo:old(team.logo)?logo:team.logo,...(team.identityHistory?{identityHistory:team.identityHistory.map(p=>old(p.logo)?{...p,logo}:p)}:{}),revision:(team.revision||1)+1};
   sql.exec("UPDATE career_teams SET data=? WHERE id='lyon'",JSON.stringify(next));sql.exec("UPDATE career_meta SET value=value+1 WHERE id='version'");
  }
 }
 // Codes informed by the administrator before the form could save them; kept once, as names of each team.
 let reviewed=false;
 function firstCodes(){
  if(reviewed)return;reviewed=true;
  const done=new Set(rows("SELECT id FROM career_meta WHERE id IN ('amateur-codes-1','amateur-lyon-logo-1')").map(r=>r.id));
  if(!done.has('amateur-lyon-logo-1')){sql.exec("INSERT INTO career_meta VALUES('amateur-lyon-logo-1',1)");lyonLogo();}
  if(done.has('amateur-codes-1'))return;
  sql.exec("INSERT INTO career_meta VALUES('amateur-codes-1',1)");
  for(const [code,name] of [['VP','VIRTUS PRO'],['E1','E1 SPORTS']]){const team=known(name);if(team&&!rows('SELECT team FROM career_team_aliases WHERE alias=?',key(code)).length)teamCode({uid:'system'},{teamId:team.id,code});}
 }
 const known=name=>{try{return findTeam(name);}catch(error){if(error.status===409)return null;throw error;}};
 // A team saved without a page follows it as soon as that name or code belongs to one.
 function linked(e){
  if(e.teams.every(t=>t.teamId)&&(e.ranking||[]).every(r=>r.teamId||!r.team))return e;
  const used=new Set(e.teams.map(t=>t.teamId));
  return {...e,teams:e.teams.map(t=>{const team=t.teamId?null:known(t.name);if(!team||used.has(team.id))return t;used.add(team.id);return {...t,teamId:team.id,name:team.name};}),ranking:(e.ranking||[]).map(r=>{const team=r.teamId||!r.team?null:known(r.team);return team?{...r,teamId:team.id,team:team.name}:r;})};
 }
 const list=()=>{firstCodes();return {ok:true,entries:all().sort(newest).map(({updatedBy,...e})=>linked(e))};};
 // Rebuilt only when a tournament, a person or a team changes; names always follow the current records.
 function publicRead(){
  firstCodes();
  const meta=Object.fromEntries(rows("SELECT id,value FROM career_meta WHERE id IN ('amateurs','version')").map(r=>[r.id,r.value])),version=(meta.amateurs||0)+'-'+(meta.version||0);
  if(cached?.version===version)return cached;
  const teams={},people=new Map();
  const nick=p=>{
   if(!p.id)return p;
   const id=canonicalPerson(p.id);if(!people.has(id))people.set(id,rows('SELECT name FROM career_people WHERE id=?',id)[0]?.name||p.name);
   return {id,name:people.get(id)};
  };
  // Teams follow the current record too, with every known name for the organization's own page.
  const current=(t,field)=>{
   if(!t.teamId)return t;
   if(!teams[t.teamId]){
    const saved=findTeam(t.teamId);
    teams[t.teamId]={name:saved?.name||t[field],pageName:saved?.pageName||saved?.name||t[field],logo:saved?.logo||'',keys:rows('SELECT alias FROM career_team_aliases WHERE team=?',t.teamId).map(r=>r.alias)};
   }
   return {...t,[field]:teams[t.teamId].name};
  };
  const entries=all().sort(newest).map(linked).map(({id,name,date,organizer,link,logo='',prize='',mvp=null,ranking=[],teams:list})=>({id,name,date,organizer,link,logo,prize,mvp:mvp?nick(mvp):ranking.length?nick({id:ranking[0].id,name:ranking[0].name}):null,ranking:ranking.map(r=>({...current(r,'team'),...nick({id:r.id,name:r.name})})),teams:list.map(t=>({...current(t,'name'),players:t.players.map(nick)}))}));
  return cached={ok:true,version,teams,entries};
 }
 // Typed nicks against the names and "outros nicks" already kept in each person's record.
 function matchPlayers(b){
  if(!Array.isArray(b.names)||!b.names.length||b.names.length>30)throw fail(400,'Confira os nicks informados.');
  return {ok:true,players:b.names.map(raw=>{
   const name=text(raw,60),q=key(name),ids=q?rows('SELECT DISTINCT person AS id FROM career_aliases WHERE alias=? LIMIT 6',q).map(r=>canonicalPerson(r.id)):[];
   return {name,matches:[...new Set(ids)].map(person).map(p=>({id:p.id,name:p.name,current:p.current.map(t=>({id:t.teamId,name:t.teamName}))}))};
  })};
 }
 // Whole form in one request: teams by any of their names, their players and close spellings of unknown nicks.
 function lookup(b){
  firstCodes();
  if(!Array.isArray(b.teams)||!b.teams.length||b.teams.length>TEAMS)throw fail(400,'Consulte de 1 a '+TEAMS+' equipes.');
  let nicks;
  const close=name=>{
   const form=loose(name,key);if(form.length<3)return [];
   if(!nicks){
    nicks=new Map();const add=(alias,p)=>{const k=loose(alias,key);if(k.length>2)nicks.set(k,[...nicks.get(k)||[],p]);};
    for(const r of rows('SELECT alias,person FROM career_aliases'))add(r.alias,{id:r.person});
    for(const e of all().sort(newest))for(const t of e.teams)for(const p of t.players)if(!p.id)add(p.name,{id:'',name:p.name,team:t.name});
   }
   const found=new Map();
   for(const p of nicks.get(form)||[]){const id=p.id&&canonicalPerson(p.id),k=id||'nick:'+key(p.name);if(!found.has(k)&&key(p.name)!==key(name))found.set(k,id?{id}:p);}
   return found.size>3?[]:[...found.values()].map(p=>{if(!p.id)return p;const saved=person(p.id);return {id:saved.id,name:saved.name,team:saved.current.map(t=>t.teamName).join(' · ')};});
  };
  return {ok:true,teams:b.teams.map(raw=>{
   if(!Array.isArray(raw?.names)||!raw.names.length||raw.names.length>5||raw.players!==undefined&&(!Array.isArray(raw.players)||raw.players.length>15))throw fail(400,'Confira as equipes informadas.');
   let team=null;for(const name of raw.names){team=known(text(name,100));if(team)break;}
   const found=resolveTeam({name:team?.id||raw.names.reduce((a,b)=>String(b).length>String(a).length?b:a)});
   return {team:found.team,similar:found.similar,players:raw.players?.length?matchPlayers({names:raw.players}).players.map(p=>p.matches.length?p:{...p,similar:close(p.name)}):[]};
  })};
 }
 function cleanPlayer(raw,where){
  const nick=text(raw?.name,60);if(!nick)throw fail(400,'Há um jogador sem nome em '+where+'.');
  if(!raw.id)return {id:'',name:nick};
  const id=canonicalPerson(text(raw.id,100)),saved=rows('SELECT name FROM career_people WHERE id=?',id)[0];
  if(!saved)throw fail(404,'Jogador não encontrado: '+nick+'.');
  return {id,name:saved.name};
 }
 // Top 5 in the order informed. Kills are required, drops are optional and the average is never stored.
 function cleanRanking(list){
  if(list===undefined||list===null)return [];
  if(!Array.isArray(list)||list.length>5)throw fail(400,'O top MVP aceita até 5 jogadores.');
  const count=(value,label,name,min)=>{const n=Number(value);if(value===''||value===null||value===undefined||!Number.isInteger(n)||n<min||n>9999)throw fail(400,'Confira '+label+' de '+name+' no top MVP.');return n;};
  const ranking=list.map(raw=>{
   const player=cleanPlayer(raw,'top MVP'),typed=text(raw.team,100),saved=typed?findTeam(typed):null;
   return {...player,teamId:saved?.id||'',team:saved?.name||typed,kills:count(raw.kills,'os abates',player.name,0),matches:raw.matches===null||raw.matches===undefined||raw.matches===''?null:count(raw.matches,'as quedas',player.name,1)};
  });
  if(new Set(ranking.map(p=>p.id||'nick:'+p.name.toLowerCase())).size!==ranking.length)throw fail(400,'O mesmo jogador aparece duas vezes no top MVP.');
  return ranking;
 }
 // File names of the logo versions in the wiki page, only to offer the choice again when editing.
 function cleanLogoFiles(list){
  return (Array.isArray(list)?list:[]).slice(0,4).filter(o=>typeof o?.file==='string'&&/^[^\/\\|<>[\]{}#?]{1,160}\.(png|jpe?g|webp|svg)$/i.test(o.file)).map(o=>({file:o.file,label:text(o.label,40)||'Logo',on:o.on===true}));
 }
 function cleanTeam(raw){
  const name=text(raw?.name,100);if(!key(name))throw fail(400,'Informe o nome da equipe.');
  let saved=null;
  if(raw.teamId){saved=findTeam(text(raw.teamId,100));if(!saved)throw fail(404,'Equipe não encontrada: '+name+'.');}
  else saved=findTeam(name);
  const place=raw.place===null||raw.place===undefined||raw.place===''?null:Number(raw.place);
  if(place!==null&&(!Number.isInteger(place)||place<1||place>99))throw fail(400,'Confira a colocação de '+name+'.');
  if(!Array.isArray(raw.players)||raw.players.length>15)throw fail(400,'Use até 15 jogadores por equipe.');
  const players=raw.players.map(p=>cleanPlayer(p,name));
  return {teamId:saved?.id||'',name:saved?.name||name,place,players};
 }
 function save(identity,b){
  const id=text(b.id,120),row=id?rows('SELECT data FROM career_amateurs WHERE id=?',id)[0]:null,old=row&&JSON.parse(row.data);
  if(id&&(!old||old.deletedAt))throw fail(404,'Torneio não encontrado. Reabra a lista.');
  if(old&&b.revision!==old.revision)throw fail(409,'Este torneio foi alterado em outra janela. Reabra antes de salvar.');
  const name=text(b.name,100);if(key(name).length<2)throw fail(400,'Informe o nome do torneio.');
  const date=boundary({date:b.date}).date;if(!date)throw fail(400,'Informe a data ou pelo menos o ano.');
  if(!Array.isArray(b.teams)||!b.teams.length||b.teams.length>TEAMS)throw fail(400,'Registre de 1 a '+TEAMS+' equipes.');
  const teams=b.teams.map(cleanTeam).sort((x,y)=>(x.place??100)-(y.place??100));
  if(new Set(teams.map(t=>t.teamId||key(t.name))).size!==teams.length)throw fail(400,'A mesma equipe aparece duas vezes.');
  const people=teams.flatMap(t=>t.players),keys=people.map(p=>p.id||'nick:'+p.name.toLowerCase());
  const repeated=people.find((p,i)=>keys.indexOf(keys[i])!==i);if(repeated)throw fail(400,'O mesmo jogador aparece duas vezes: '+repeated.name+'.');
  const link=text(b.link,1500);
  if(link){let u;try{u=new URL(link);}catch{}if(u?.protocol!=='https:'||u.username||u.password)throw fail(400,'O link precisa começar com https://.');}
  const mvp=b.mvp?.name?people.find(p=>b.mvp.id?p.id===canonicalPerson(text(b.mvp.id,100)):!p.id&&p.name.toLowerCase()===text(b.mvp.name,60).toLowerCase()):null;
  if(b.mvp?.name&&!mvp)throw fail(400,'O MVP precisa estar entre os jogadores registrados.');
  if(!old&&rows('SELECT COUNT(*) AS n FROM career_amateurs')[0].n>=LIMIT)throw fail(400,'O limite é de '+LIMIT+' torneios amadores.');
  const next={id:old?.id||freeId(name,date),name,date,organizer:text(b.organizer,80),link,prize:text(b.prize,60),logo:b.logo?storeLogo(text(b.logo,95000)):'',mvp:mvp||null,ranking:cleanRanking(b.ranking),teams,revision:(old?.revision||0)+1,createdAt:old?.createdAt||now(),updatedAt:now(),updatedBy:identity.uid};
  const logoFiles=cleanLogoFiles(b.logoFiles);if(logoFiles.length>1)next.logoFiles=logoFiles;
  store(next);const {updatedBy,...entry}=next;return {ok:true,entry};
 }
 function freeId(name,date){
  const slug=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'torneio',base=slug.includes(date.slice(0,4))?slug:slug+'-'+date.slice(0,4);
  for(let n=1;;n++){const id=n===1?base:base+'-'+n;if(!rows('SELECT id FROM career_amateurs WHERE id=?',id).length)return id;}
 }
 // Deleting only hides the row, so a mistake can still be recovered from the database.
 function remove(identity,b){
  const row=rows('SELECT data FROM career_amateurs WHERE id=?',text(b.id,120))[0],old=row&&JSON.parse(row.data);
  if(!old||old.deletedAt)throw fail(404,'Torneio não encontrado. Reabra a lista.');
  if(b.revision!==old.revision)throw fail(409,'Este torneio foi alterado em outra janela. Reabra antes de excluir.');
  store({...old,revision:old.revision+1,deletedAt:now(),updatedBy:identity.uid});return {ok:true,id:old.id};
 }
 // Undo of a deletion, from the same row.
 function restore(identity,b){
  const row=rows('SELECT data FROM career_amateurs WHERE id=?',text(b.id,120))[0],old=row&&JSON.parse(row.data);
  if(!old?.deletedAt)throw fail(404,'Este torneio não está excluído. Atualize a lista.');
  const {deletedAt,...rest}=old,next={...rest,revision:old.revision+1,updatedAt:now(),updatedBy:identity.uid};
  store(next);const {updatedBy,...entry}=next;return {ok:true,entry};
 }
 function store(entry){
  sql.exec('INSERT OR REPLACE INTO career_amateurs VALUES(?,?)',entry.id,JSON.stringify(entry));
  sql.exec("INSERT INTO career_meta VALUES('amateurs',1) ON CONFLICT(id) DO UPDATE SET value=value+1");
 }
 return {list,matchPlayers,lookup,publicRead,save,remove,restore};
};
