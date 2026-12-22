/* LAFF career bridge: use the original player profile and hydrate from tournament data. */
(()=>{'use strict';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const key=(n,t)=>norm(n)+'|'+norm(t),number=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const fetchJSON=async(url,cache='default')=>{const r=await fetch(url,{cache});if(!r.ok)throw Error(url);return r.json()};
let pending;
function build(first,second,registry,routeMap,aliasData){
 const routes=routeMap.routes||{},aliases=(aliasData.players||[]).filter(p=>routes[p.id]&&!routes[p.id].startsWith('f:')),teams=new Map(second.teams.map(t=>[t.id,t])),s1=first.geral||[],links=registry.links||[],cross=registry.crossProfiles||[],redirects=new Map(cross.flatMap(c=>(c.redirectIds||[]).map(id=>[id,c.canonicalId])));
 function existing(name,team,allowAliases=false){
  const matches=aliases.filter(p=>norm(p.name)===norm(name)||(allowAliases&&(p.aliases||[]).some(a=>norm(a)===norm(name))));
  const scoped=matches.filter(p=>norm(p.team)===norm(team));return scoped.length===1?scoped[0].id:matches.length===1?matches[0].id:null;
 }
 const phases={classificatoria:second,...second.stages};
 const roster=new Map;for(const s of Object.values(phases))for(const p of s.players){const k=key(p.name,p.teamId);if(!roster.has(k))roster.set(k,p)}
 const entries=[...roster.values()].map(p=>{
  const t=teams.get(p.teamId);if(!t)return null;
  const link=links.find(l=>l.s2.uid?String(l.s2.uid)===String(p.uid):key(l.s2.name,l.s2.team)===key(p.name,t.name));
  const old=link?s1.find(r=>key(r.jogador,r.equipe)===key(link.s1.name,link.s1.team)):null;
  const confirmed=cross.find(c=>c.uid?String(c.uid)===String(p.uid):c.s2&&key(c.s2.name,c.s2.team)===key(p.name,t.name));const oldId=old?existing(old.jogador,old.equipe,true):null;const names=[p.name,old?.jogador].filter(Boolean).map(norm),eliteCandidates=aliases.filter(a=>routes[a.id]!=='l'&&[a.name,...(a.aliases||[])].some(n=>names.includes(norm(n))));const existingId=confirmed&&routes[confirmed.canonicalId]?confirmed.canonicalId:oldId&&routes[oldId]!=='l'?oldId:eliteCandidates.length===1?eliteCandidates[0].id:oldId||existing(p.name,t.name,true);const review=eliteCandidates.length>1?eliteCandidates.map(a=>({id:a.id,name:a.name,team:a.team})):[];
  return {id:existingId||(p.uid?'laff2-uid-'+p.uid:'laff2-'+p.teamId+'-'+norm(p.name)),existingId,p,t,old,link,confirmed,review};
 }).filter(Boolean);
 const counts=new Map;for(const e of entries)counts.set(e.id,(counts.get(e.id)||0)+1);
 for(const e of entries)if(counts.get(e.id)>1){e.existingId=null;e.id=e.p.uid?'laff2-uid-'+e.p.uid:'laff2-'+e.p.teamId+'-'+norm(e.p.name)}
 const byId=new Map(entries.map(e=>[e.id,e]));for(const c of cross){const e=byId.get(c.canonicalId);if(e)for(const id of c.redirectIds||[])byId.set(id,e)}const firstById=new Map;for(const r of s1){if(!r.jogador||norm(r.jogador)==='na'||s1.filter(x=>norm(x.jogador)===norm(r.jogador)).length!==1)continue;const id=existing(r.jogador,r.equipe,true);if(id)firstById.set(redirects.get(id)||id,r)}
 function lookup(params){const direct=params.get('id')||(/^\/jogador\/([^/]+)\/?$/.exec(params.get('_path')||'')||[])[1],wanted=params.get('jogador')||params.get('player')||direct||'',team=params.get('time')||params.get('team')||'',uid=params.get('uid');if(direct&&byId.has(direct))return byId.get(direct);if(direct?.startsWith('laff2-')){const legacy=entries.find(e=>direct==='laff2-'+e.p.teamId+'-'+norm(e.p.name)||e.p.uid&&direct==='laff2-uid-'+e.p.uid);if(legacy)return legacy}if(uid){const m=entries.filter(e=>e.p.uid&&String(e.p.uid)===String(uid));if(m.length===1)return m[0]}if(!wanted)return null;
  const exact=entries.filter(e=>norm(e.p.name)===norm(wanted)||e.old&&norm(e.old.jogador)===norm(wanted));const scoped=team?exact.filter(e=>key(e.p.name,e.t.name)===key(wanted,team)||e.old&&key(e.old.jogador,e.old.equipe)===key(wanted,team)):exact;return scoped.length===1?scoped[0]:null;
 }
 function oldCompetition(e){if(!e.old)return null;const r=e.old,stages={};for(const [phase,rows] of Object.entries(first.fases||{})){const m=rows.filter(x=>key(x.jogador,x.equipe)===key(r.jogador,r.equipe));if(m.length)stages[phase]={kills:m.reduce((n,x)=>n+x.abates,0),matches:m.reduce((n,x)=>n+x.quedas,0),damage:null,assists:null,team:r.equipe}}return {key:'laff-2026-s1',name:'LAFF 2026 S1',team:r.equipe,nick:r.jogador,kills:r.abates,matches:r.quedas,damage:null,assists:null,stages,note:'Edição encerrada · dano e assistências não informados.'}}
 function currentCompetition(e){
 const stages={};let kills=0,matches=0;
 for(const [phase,s] of Object.entries(phases)){
 const p=s.players.find(r=>r.teamId===e.p.teamId&&(r.uid&&e.p.uid?String(r.uid)===String(e.p.uid):norm(r.name)===norm(e.p.name)));if(!p)continue;
 stages[phase]={team:e.t.name,kills:p.kills,matches:p.matches,damage:number(p.damage),assists:number(p.assists)};kills+=p.kills;matches+=p.matches}
 const full=!stages.repescagem&&!stages.final;
 return {key:'laff-2026-s2',name:'LAFF 2026 S2',team:e.t.name,nick:e.p.name,kills,matches,stages,damage:full?number(e.p.damage):null,assists:full?number(e.p.assists):null,note:'Classificatória completa com dano e assistências. Repescagem e final com abates e quedas.'}}
 function create(e){return {id:e.id,name:e.p.name,aliases:[e.p.name],profileType:'basic',country:'br',role:'Jogador',photo:'silhueta.webp',currentTeam:e.t.name,currentTeamLogo:e.t.logo,competitions:[],editions:[],teamHistory:[],allTime:{kills:0,matches:0,avg:0}}}
 function hydrate(p,e,type){
  if(!e)return p;const old=oldCompetition(e),current=currentCompetition(e),comps=[old,current].filter(Boolean);
  const isLaff=c=>['laff2026s1','laff2026s2','laff'].includes(norm(c.key||c.edition||c.name));
  const prior=(p.competitions||[]).filter(isLaff);
  p.competitions=[...(p.competitions||[]).filter(c=>!isLaff(c)),...comps];
  p.editions=[...(p.editions||[]).filter(c=>!isLaff(c)),...comps.map(c=>({...c,edition:c.name,avg:c.matches?c.kills/c.matches:0}))];
  p.laffCompetitions={...(old?{laff:old}:{}),laff2:current};
  if(type==='full')p.availableSeasons=[...new Set([...(p.availableSeasons||['s2']).filter(k=>k!=='laff'&&k!=='laff2'),...(old?['laff']:[]),'laff2'])];
  p.aliases=[...new Set([...(p.aliases||[]),p.name,e.p.name,e.old?.jogador].filter(Boolean))];
  p.name=e.p.name;p.country=p.country||'br';p.laffRegistration={team:e.t.name,logo:e.t.logo,edition:'LAFF 2026 S2',observedAt:second.rosterObservedAt||'2026-12-11',uid:e.p.uid??null};p.currentTeam=e.t.name;p.currentTeamLogo=e.t.logo;if(p.currentRoster)p.currentRoster={...p.currentRoster,left:false,rosterStatus:'',starter:false,captain:false,rookie:false};if(e.confirmed){for(const row of p.editions||[]){const tm=e.confirmed.teamByEdition?.[row.edition||row.name];if(tm&&!row.team)row.team=tm}}
  p.teamHistory=Array.isArray(p.teamHistory)?p.teamHistory:[];for(const c of comps){if(!p.teamHistory.some(t=>norm(t.team)===norm(c.team)&&norm(t.edition)===norm(c.name)))p.teamHistory.push({team:c.team,edition:c.name,cargo:'Jogador',logo:c===current?e.t.logo:undefined})}
  if(!e.existingId||type==='basic'&&prior.some(c=>norm(c.key||c.name)==='laff2026s1')&&!(p.competitions||[]).some(c=>!isLaff(c))){p.allTime={...(p.allTime||{}),kills:comps.reduce((n,c)=>n+c.kills,0),matches:comps.reduce((n,c)=>n+c.matches,0)};p.allTime.avg=p.allTime.matches?p.allTime.kills/p.allTime.matches:0}
  return p;
 }
 function hydrateFirst(p,id){const r=firstById.get(id);if(!r||byId.has(id))return p;const c=oldCompetition({old:r});if(!c)return p;const isFirst=e=>['laff2026s1','laff'].includes(norm(e.key||e.edition||e.name));p.competitions=[...(p.competitions||[]).filter(e=>!isFirst(e)),c];p.editions=[...(p.editions||[]).filter(e=>!isFirst(e)),{...c,edition:c.name,avg:c.matches?c.kills/c.matches:0}];p.laffCompetitions={...(p.laffCompetitions||{}),laff:c};if(p.availableSeasons)p.availableSeasons=[...new Set([...p.availableSeasons,'laff'])];p.teamHistory=p.teamHistory||[];if(!p.teamHistory.some(t=>norm(t.team)===norm(c.team)&&norm(t.edition)===norm(c.name)))p.teamHistory.push({team:c.team,edition:c.name,cargo:'Jogador'});return p}return {entries,byId,redirects,firstById,lookup,create,hydrate,hydrateFirst,oldCompetition,currentCompetition,teammates:e=>entries.filter(x=>x.id!==e.id&&x.p.teamId===e.p.teamId).map(create)};
}
function load(routeMap,aliases){return pending||=Promise.all([fetchJSON('/dados%20laff/abates.json'),fetchJSON('/laff-2026-s2/data.json?v=20261222-final-completa','no-cache'),fetchJSON('/laff-2026-s2/player-identities.json','no-cache')]).then(([a,b,c])=>build(a,b,c,routeMap,aliases)).catch(()=>{pending=null;return null})}
if(typeof module!=='undefined'&&module.exports)module.exports={build};else window.CFF_LAFF_CAREER={load,build};
})();